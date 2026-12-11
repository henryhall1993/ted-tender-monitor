// Regulatory readiness: builds two separate checklists for a tender,
// one for the manufacturer and one for the distributor.
//
// Item statuses:
//   ok          evidence on file and valid through the tender deadline
//   expiring    on file but expires before the deadline or within 60 days
//   expired     on file but already expired
//   missing     required and not on file
//   check       on file but needs a look (e.g. export class may need a licence)
//   confirm     a step the holder confirms themselves (no document)
//   info        covered another way (explained in `note`)
//   specialist  outside current coverage (diagnostic or medical device rules)
//   other_party held by the other side; shown for awareness

const { MARKETS, DOC_TYPES, marketForCountry, rulesFor } = require('./regulatory_rules');

const SOON_DAYS = 60;
const PROBLEM = new Set(['missing', 'expired', 'specialist']);

function applies(rule, product) {
  if (rule.applies === 'all') return true;
  if (!product) return rule.applies === 'batteries'; // unknown product: show as conditional
  if (rule.applies === 'batteries') return Boolean(product.has_batteries);
  if (rule.applies === 'radio') return Boolean(product.has_radio);
  if (rule.applies === 'diagnostic') return product.intended_use === 'diagnostic';
  if (rule.applies === 'medical') return product.intended_use === 'medical';
  return false;
}

function daysBetween(a, b) {
  return Math.floor((Date.parse(b) - Date.parse(a)) / 864e5);
}

const NATIONAL = new Set(['weee_registration', 'battery_registration', 'packaging_registration']);

// Pick the best matching document: right type, right market, right product.
function findDoc(rule, docs, product) {
  const want = new Set(rule.evidence || []);
  const candidates = (docs || []).filter((d) => {
    if (!want.has(d.doc_type)) return false;
    // National registrations must be for this country; declarations and certificates are not national.
    if (NATIONAL.has(d.doc_type) && rule.market !== 'EU' && d.market !== rule.market) return false;
    // A product-specific document only counts for that product.
    if (d.product_id && product && String(d.product_id) !== String(product.id)) return false;
    if ((rule.id === 'eu-doc' || rule.id === 'GB-marking') && product && !d.product_id) return false;
    return true;
  });
  // Prefer the one valid longest (no expiry counts as longest).
  candidates.sort((a, b) => String(b.expires_on || '9999').localeCompare(String(a.expires_on || '9999')));
  return candidates[0] || null;
}

function docStatus(doc, today, deadline) {
  if (!doc) return { status: 'missing' };
  if (!doc.expires_on) return { status: 'ok', doc };
  const exp = String(doc.expires_on).slice(0, 10);
  if (exp < today) return { status: 'expired', doc };
  const limit = deadline && deadline > today ? deadline : null;
  if ((limit && exp < limit) || daysBetween(today, exp) <= SOON_DAYS) return { status: 'expiring', doc };
  return { status: 'ok', doc };
}

function evaluate(rule, ctx) {
  const { product, mfrDocs, distDocs, perspective, today, deadline } = ctx;
  const own = rule.holder === perspective;
  const base = {
    id: rule.id, market: rule.market, holder: rule.holder, requirement: rule.requirement,
    detail: rule.detail, renewal: rule.renewal, authority: rule.authority, source: rule.source,
    checked: rule.checked, tender: rule.tender, conditional: !product && rule.applies === 'batteries',
  };

  if (rule.kind === 'specialist') return { ...base, status: 'specialist' };

  // Items the other side holds.
  if (!own) {
    if (rule.holder === 'distributor') {
      if (distDocs) {
        const r = docStatus(findDoc(rule, distDocs, product), today, deadline);
        return { ...base, status: r.status === 'ok' ? 'ok' : 'other_party', doc: r.doc || null,
          note: r.status === 'ok' ? 'Your distributor has this on file.' : 'Your distributor must hold this. Ask them to confirm before bidding.' };
      }
      return { ...base, status: 'other_party', note: 'Your distributor must hold this. Ask them to confirm before bidding.' };
    }
    if (!product) return { ...base, status: 'other_party', note: 'The manufacturer must provide this. Ask them for it with the authorisation letter.' };
  }

  if (rule.kind === 'document') {
    const docs = rule.holder === 'manufacturer' ? mfrDocs : distDocs;
    const r = docStatus(findDoc(rule, docs, product), today, deadline);
    const out = { ...base, status: r.status, doc: r.doc || null };
    if (!own) out.status = r.status === 'ok' ? 'ok' : 'other_party';
    if (base.conditional && r.status === 'missing') out.status = 'confirm';
    return out;
  }

  if (rule.kind === 'product') {
    if (rule.field === 'eccn') {
      const v = String((product && product.eccn) || '').trim().toUpperCase();
      if (!v) return { ...base, status: own ? 'missing' : 'other_party' };
      if (v === 'EAR99') return { ...base, status: 'ok', value: v };
      return { ...base, status: 'check', value: v, note: `Classified ${v}: check whether a US export licence is needed for this country.` };
    }
    if (rule.field === 'manual_languages') {
      const langs = ((product && product.manual_languages) || []).map((l) => String(l).toLowerCase());
      if (langs.includes(rule.value)) return { ...base, status: 'ok' };
      return { ...base, status: own ? 'missing' : 'other_party' };
    }
  }

  if (rule.kind === 'confirm') {
    if (rule.alsoOk) {
      const mandate = (mfrDocs || []).find((d) => rule.alsoOk.includes(d.doc_type));
      if (mandate) return { ...base, status: 'ok', doc: mandate, note: 'Authorised representative appointed.' };
      return { ...base, status: 'info', note: 'Covered by your importing distributor, whose name must appear on the product or documents. Appoint an authorised representative only if you sell direct.' };
    }
    return { ...base, status: 'confirm' };
  }
  return { ...base, status: 'confirm' };
}

function summarise(items) {
  const own = items.filter((i) => i.status !== 'other_party');
  const count = (s) => own.filter((i) => i.status === s).length;
  const problems = own.filter((i) => PROBLEM.has(i.status)).length;
  const specialist = count('specialist');
  return {
    total: own.length,
    ok: count('ok') + count('info'),
    missing: count('missing'),
    expired: count('expired'),
    expiring: count('expiring'),
    to_confirm: count('confirm') + count('check'),
    status: specialist ? 'specialist' : problems ? 'gaps' : count('expiring') ? 'expiring' : 'ready',
    gaps: problems + count('expiring'),
  };
}

/**
 * @param {Object} o
 *   country       tender country (ISO3, name or 2-letter code)
 *   deadline      tender deadline (YYYY-MM-DD) or ''
 *   product       manufacturer product, or null when unknown
 *   mfrDocs       manufacturer documents, or null when unknown
 *   distDocs      distributor documents, or null when unknown
 *   perspective   'manufacturer' | 'distributor' (who is looking)
 *   today         YYYY-MM-DD (defaults to now)
 */
function readiness(o) {
  const market = marketForCountry(o.country);
  if (!market) return { covered: false, market: null, country: o.country || '' };
  const today = o.today || new Date().toISOString().slice(0, 10);
  const deadline = o.deadline ? String(o.deadline).slice(0, 10) : '';
  const ctx = { ...o, today, deadline };
  const rules = rulesFor(market).filter((r) => applies(r, o.product));
  const build = (holder) => {
    const items = rules.filter((r) => r.holder === holder).map((r) => evaluate(r, { ...ctx }));
    return { items, summary: summarise(items) };
  };
  return {
    covered: true,
    market,
    market_name: MARKETS[market].name,
    deadline,
    manufacturer: build('manufacturer'),
    distributor: build('distributor'),
  };
}

// Pick the product a tender most likely concerns: the one whose name or
// category words appear in the tender text; otherwise the first product.
function bestProduct(products, tender) {
  if (!products || !products.length) return null;
  const text = `${tender.original_title || ''} ${tender.what_they_want || ''} ${tender.english_summary || ''}`.toLowerCase();
  let best = null, bestScore = 0;
  for (const p of products) {
    const words = `${p.name || ''} ${p.category || ''}`.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    const score = words.filter((w) => text.includes(w)).length;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return best || products[0];
}


// Attach a short readiness badge to each tender in a covered market (mutates
// and returns the list). Used by the dashboard API and the weekly email.
function attachReadiness(type, register, tenders, today) {
  if (!register) return tenders;
  for (const t of tenders) {
    const product = type === 'manufacturer' ? bestProduct(register.products, t) : null;
    const r = readiness({
      country: t.country, deadline: t.deadline, product,
      mfrDocs: type === 'manufacturer' ? register.documents : null,
      distDocs: type === 'distributor' ? register.documents : null,
      perspective: type, today,
    });
    if (r.covered) {
      const own = r[type].summary;
      t.readiness = { market: r.market, status: own.status, gaps: own.gaps, needs_products: type === 'manufacturer' && !product };
    }
  }
  return tenders;
}

const isReadyToBid = (t) => Boolean(t.readiness && t.readiness.status === 'ready' && !t.readiness.needs_products);

module.exports = { attachReadiness, isReadyToBid, readiness, bestProduct, summarise, DOC_TYPES };
