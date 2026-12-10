// Tender matching shared by the API (dashboards) and the weekly email job.
//
// A tender matches a profile when:
//   - it is in one of the profile's countries (if the profile lists any), and
//   - at least one keyword matches as a phrase, or all of a keyword's
//     specific words appear somewhere in the tender text.
// Generic words such as "equipment" or "laboratory" never match on their own,
// so a keyword like "laboratory instruments" no longer pulls in every lab tender.

const { normaliseCountry, WORLD_BANK_ALL } = require('./countries');

const GENERIC = new Set([
  'equipment', 'equipments', 'instrument', 'instruments', 'device', 'devices',
  'system', 'systems', 'laboratory', 'laboratories', 'lab', 'labs', 'medical',
  'supply', 'supplies', 'product', 'products', 'apparatus', 'analysis',
  'service', 'services', 'solution', 'solutions', 'research', 'scientific',
  'hospital', 'clinical', 'unit', 'units', 'kit', 'kits', 'tool', 'tools',
  'and', 'or', 'for', 'of', 'the', 'with', 'to', 'in', 'on', 'a', 'an', 'by',
]);

function stem(token) {
  let t = token.replace(/yser/g, 'yzer').replace(/ysers/g, 'yzers');
  if (t.length > 4 && t.endsWith('ies')) t = t.slice(0, -3) + 'y';
  else if (t.length > 4 && t.endsWith('es') && /(ss|x|ch|sh)es$/.test(t)) t = t.slice(0, -2);
  else if (t.length > 4 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  return t;
}

function tokens(text) {
  return String(text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map(stem);
}

function tenderText(t) {
  return [t.original_title, t.what_they_want, t.english_summary]
    .filter((x) => x && x !== 'NOT FOUND').join(' ');
}

// Score one keyword against tender tokens. Returns 0, 2 (all specific words) or 3 (phrase).
// allowGeneric: a keyword made only of generic words (e.g. "laboratory equipment")
// may still match as an exact phrase. Used for distributors, who bid on broad
// lab-supply tenders; manufacturers need specific matches.
function scoreKeyword(keyword, hayTokens, haySet, allowGeneric) {
  const kw = tokens(keyword);
  if (!kw.length) return 0;
  const specific = kw.filter((w) => !GENERIC.has(w) && w.length >= 3);
  const hay = ' ' + hayTokens.join(' ') + ' ';
  const phrase = hay.includes(' ' + kw.join(' ') + ' ');
  if (!specific.length) return allowGeneric && kw.length >= 2 && phrase ? 2 : 0;
  if (phrase) return 3;
  if (specific.length >= 1 && specific.every((w) => haySet.has(w))) return 2;
  return 0;
}

function countryAllowed(tender, countries) {
  if (!countries || !countries.length) return true;
  if (countries.includes(WORLD_BANK_ALL) && tender.source === 'World Bank') return true;
  const code = normaliseCountry(tender.country);
  return Boolean(code && countries.includes(code));
}

function valueAllowed(tender, minValue) {
  const min = Number(minValue) || 0;
  if (!min) return true;
  const v = parseFloat(tender.estimated_value_eur);
  return !v || isNaN(v) || v >= min; // unknown value is kept
}

/**
 * @param {Array} tenders  rows from results/tenders.json
 * @param {Object} profile { type, keywords: [], countries: [], min_contract_value }
 * @returns matched tenders with match_score and matched_terms, best first
 */
function matchTenders(tenders, profile) {
  const keywords = (profile.keywords || []).filter(Boolean);
  const countries = (profile.countries || []).filter(Boolean);
  const allowGeneric = profile.type === 'distributor';
  const out = [];
  for (const t of tenders || []) {
    if (!countryAllowed(t, countries)) continue;
    if (!valueAllowed(t, profile.min_contract_value)) continue;
    const titleTokens = tokens(t.original_title);
    const hayTokens = tokens(tenderText(t));
    const haySet = new Set(hayTokens);
    const titleSet = new Set(titleTokens);
    let score = 0;
    const terms = [];
    for (const k of keywords) {
      const s = scoreKeyword(k, hayTokens, haySet, allowGeneric);
      if (s) {
        // A keyword found in the title counts for a little more.
        const inTitle = scoreKeyword(k, titleTokens, titleSet, allowGeneric) ? 1 : 0;
        score += s + inTitle;
        terms.push(k);
      }
    }
    if (score >= 2) out.push({ ...t, match_score: score, matched_terms: terms });
  }
  out.sort((a, b) => (b.match_score - a.match_score)
    || String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')));
  return out;
}

module.exports = { matchTenders, tokens, scoreKeyword, countryAllowed };
