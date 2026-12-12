// Shared helpers for the regulatory register (products and documents).
const { sb } = require('./_supabase');
const { DOC_TYPES, MARKETS } = require('../shared/regulatory_rules');

const USES = new Set(['research', 'general_lab', 'diagnostic', 'medical']);
const LANGS = new Set(['en', 'cs', 'pl', 'hu', 'ro', 'de', 'fr', 'es', 'it', 'no', 'sk']);

async function loadOwnerData(type, profile) {
  const ownerId = encodeURIComponent(String(profile.id));
  const documents = await sb(`documents?owner_type=eq.${type}&owner_id=eq.${ownerId}&select=*&order=expires_on.asc.nullslast`);
  const products = type === 'manufacturer'
    ? await sb(`products?manufacturer_id=eq.${ownerId}&select=*&order=created_at.asc`)
    : [];
  return { products: products || [], documents: documents || [] };
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

function cleanProduct(b) {
  return {
    name: str(b.name, 200),
    model: str(b.model, 200) || null,
    category: str(b.category, 200) || null,
    intended_use: USES.has(b.intended_use) ? b.intended_use : 'research',
    has_batteries: Boolean(b.has_batteries),
    has_radio: Boolean(b.has_radio),
    eccn: str(b.eccn, 20).toUpperCase() || null,
    manual_languages: Array.isArray(b.manual_languages) ? b.manual_languages.filter((l) => LANGS.has(l)) : [],
    standards: str(b.standards, 500) || null,
    notes: str(b.notes, 1000) || null,
  };
}

function cleanDocument(b) {
  return {
    doc_type: Object.prototype.hasOwnProperty.call(DOC_TYPES, b.doc_type) ? b.doc_type : 'other',
    market: MARKETS[b.market] ? b.market : null,
    number: str(b.number, 120) || null,
    issuer: str(b.issuer, 200) || null,
    issued_on: date(b.issued_on),
    expires_on: date(b.expires_on),
    notes: str(b.notes, 1000) || null,
  };
}

module.exports = { loadOwnerData, cleanProduct, cleanDocument };
