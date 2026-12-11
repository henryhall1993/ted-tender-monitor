// Builds the text of a published tender notice for Bid check, so a bidder
// does not have to paste or upload anything for a first check.
//
// Sources:
//   EU (TED)    official TED search API, full notice fields (buyer's language)
//   World Bank  procurement notices API, full notice text
//   others      the fields stored in results/tenders.json
// Only public, openly available notice data is used. Tender documents on
// national portals (often behind a login) are not fetched.

const TENDERS_URL = process.env.TENDERS_URL
  || 'https://raw.githubusercontent.com/henryhall1993/ted-tender-monitor/main/results/tenders.json';

const TED_FIELDS = [
  'notice-title', 'buyer-name', 'procedure-type', 'description-proc', 'title-lot',
  'description-lot', 'selection-criterion-name-lot', 'selection-criterion-description-lot',
  'award-criterion-type-lot', 'award-criterion-name-lot', 'award-criterion-description-lot',
  'deadline-receipt-tender-date-lot', 'deadline-receipt-request-date-lot',
  'tender-validity-deadline-lot', 'guarantee-required-lot', 'guarantee-required-description-lot',
  'estimated-value-lot', 'contract-duration-period-lot', 'submission-language',
  'subcontracting-allowed-lot', 'reserved-procurement-lot', 'exclusion-grounds',
  'exclusion-grounds-description', 'additional-information-lot', 'eu-funds-programme-lot',
  'document-url-lot', 'submission-url-lot',
];

const LABELS = {
  'notice-title': 'Notice title', 'buyer-name': 'Buyer', 'procedure-type': 'Procedure',
  'description-proc': 'Description', 'title-lot': 'Lots', 'description-lot': 'Lot descriptions',
  'selection-criterion-name-lot': 'Selection criteria', 'selection-criterion-description-lot': 'Selection criteria details',
  'award-criterion-type-lot': 'Award criterion type', 'award-criterion-name-lot': 'Award criteria',
  'award-criterion-description-lot': 'Award criteria details', 'deadline-receipt-tender-date-lot': 'Tender deadline',
  'deadline-receipt-request-date-lot': 'Deadline for requests to participate', 'tender-validity-deadline-lot': 'Tender validity',
  'guarantee-required-lot': 'Bid guarantee required', 'guarantee-required-description-lot': 'Bid guarantee details',
  'estimated-value-lot': 'Estimated value', 'contract-duration-period-lot': 'Contract duration',
  'submission-language': 'Submission languages', 'subcontracting-allowed-lot': 'Subcontracting',
  'reserved-procurement-lot': 'Reserved procurement', 'exclusion-grounds': 'Exclusion grounds',
  'exclusion-grounds-description': 'Exclusion grounds details', 'additional-information-lot': 'Additional information',
  'eu-funds-programme-lot': 'EU funding', 'document-url-lot': 'Tender documents', 'submission-url-lot': 'Submission address',
};

// TED returns text as { lang: value } with English sometimes present.
function pick(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return [...new Set(v.map(pick).filter(Boolean))].join('; ');
  if (typeof v === 'object') {
    if (v.eng != null) return pick(v.eng);
    const keys = Object.keys(v);
    // notice-title comes in every EU language: prefer English, else the first.
    return keys.length ? pick(v[keys[0]]) : '';
  }
  return String(v);
}

const MARKS = { acute: '\u0301', grave: '\u0300', uml: '\u0308', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', ring: '\u030A', caron: '\u030C' };
const NAMED = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ldquo: '\u201C', rdquo: '\u201D',
  lsquo: '\u2018', rsquo: '\u2019', laquo: '\u00AB', raquo: '\u00BB', ndash: '\u2013', mdash: '\u2014',
  ordm: '\u00BA', ordf: '\u00AA', deg: '\u00B0', iquest: '\u00BF', iexcl: '\u00A1', euro: '\u20AC',
  szlig: '\u00DF', aelig: '\u00E6', oslash: '\u00F8', Oslash: '\u00D8', hellip: '\u2026', bull: '\u2022',
};

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([A-Za-z])(acute|grave|uml|circ|tilde|cedil|ring|caron);/g, (_, l, m) => (l + MARKS[m]).normalize('NFC'))
    .replace(/&([a-zA-Z]+);/g, (m, name) => (NAMED[name] != null ? NAMED[name] : m));
}

function clean(raw) {
  return decodeEntities(String(raw || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

async function findTender(noticeId) {
  const r = await fetch(TENDERS_URL, { cache: 'no-store' });
  if (!r.ok) return null;
  const data = await r.json();
  return (data.tenders || []).find((t) => String(t.notice_id) === String(noticeId)) || null;
}

async function tedNotice(noticeId) {
  const r = await fetch('https://api.ted.europa.eu/v3/notices/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `publication-number=${noticeId}`, fields: TED_FIELDS, limit: 1 }),
  });
  if (!r.ok) return { text: '', documentUrl: '' };
  const n = ((await r.json()).notices || [])[0];
  if (!n) return { text: '', documentUrl: '' };
  const lines = TED_FIELDS.map((f) => {
    const val = pick(n[f]);
    return val ? `${LABELS[f]}: ${val}` : '';
  }).filter(Boolean);
  return { text: lines.join('\n'), documentUrl: pick(n['document-url-lot']).split('; ')[0] || '' };
}

async function worldBankNotice(noticeId) {
  const url = `https://search.worldbank.org/api/v2/procnotices?format=json&id=${encodeURIComponent(noticeId)}`
    + '&fl=id,notice_text,bid_description,project_name,project_ctry_name,submission_deadline_date,contact_organization,bid_reference_no,procurement_method_name';
  const r = await fetch(url);
  if (!r.ok) return { text: '', documentUrl: '' };
  let n = (await r.json()).procnotices;
  n = Array.isArray(n) ? n[0] : n && Object.values(n)[0];
  if (!n) return { text: '', documentUrl: '' };
  const text = [
    `Title: ${n.bid_description || ''}`,
    `Country: ${n.project_ctry_name || ''}`,
    `Project: ${n.project_name || ''}`,
    `Buyer: ${n.contact_organization || ''}`,
    `Reference: ${n.bid_reference_no || ''}`,
    `Method: ${n.procurement_method_name || ''}`,
    `Deadline: ${n.submission_deadline_date || ''}`,
    '',
    clean(n.notice_text),
  ].join('\n');
  return { text, documentUrl: '' };
}

function storedText(t) {
  const parts = [
    ['Title', t.original_title], ['Buyer', t.buyer_name], ['Country', t.country],
    ['Deadline', t.deadline], ['Estimated value (EUR)', t.estimated_value_eur],
    ['What they want', t.what_they_want], ['Summary', t.english_summary],
    ['Eligibility requirements', t.eligibility_requirements], ['Evaluation criteria', t.evaluation_criteria],
  ];
  return parts.filter(([, v]) => v && v !== 'NOT FOUND').map(([k, v]) => `${k}: ${v}`).join('\n');
}

/**
 * Returns { text, title, url, documentUrl, source } for a tender in the feed,
 * or null if the notice is not in the current feed.
 */
async function noticeText(noticeId) {
  if (!noticeId || typeof noticeId !== 'string' || noticeId.length > 80) return null;
  const t = await findTender(noticeId);
  if (!t) return null;
  let fetched = { text: '', documentUrl: '' };
  try {
    if (t.source === 'EU') fetched = await tedNotice(noticeId);
    else if (t.source === 'World Bank') fetched = await worldBankNotice(noticeId);
  } catch (e) {
    fetched = { text: '', documentUrl: '' };
  }
  const stored = storedText(t);
  const text = [
    `=== Published tender notice (${t.source}) ===`,
    fetched.text || stored,
    fetched.text ? `\n=== Summary prepared by MedTender Watch from the notice ===\n${stored}` : '',
    `\nNotice link: ${t.tender_url || ''}`,
  ].join('\n');
  return { text, title: t.original_title, url: t.tender_url, documentUrl: fetched.documentUrl, source: t.source };
}

module.exports = { noticeText, findTender, pick, storedText, clean };
