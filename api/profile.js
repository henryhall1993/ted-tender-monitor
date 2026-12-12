const { sb, findProfile, TABLES } = require('./_supabase');
const { COUNTRIES, WORLD_BANK_ALL } = require('../shared/countries');

// GET  /api/profile?token=...            -> the editable parts of a profile
// POST /api/profile (x-dashboard-token)   -> save changes, return the updated profile
//
// Distributors can change countries, keywords, contact details and email alerts.
// Manufacturers can change keywords, contact email and email alerts.

const VALID_COUNTRIES = new Set([...COUNTRIES.map((c) => c.code), WORLD_BANK_ALL]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function cleanKeywords(v) {
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\n]/) : [];
  const seen = new Set();
  const out = [];
  for (const k of raw) {
    if (typeof k !== 'string') continue;
    const t = k.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (t.length < 3 || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length >= 30) break;
  }
  return out;
}

function view(type, p) {
  return {
    type,
    company_name: p.company_name,
    contact_name: type === 'distributor' ? p.contact_name || '' : undefined,
    contact_email: p.contact_email || '',
    countries: type === 'distributor' ? p.countries || [] : undefined,
    keywords: p.keywords || [],
    alerts_enabled: p.alerts_enabled !== false,
  };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const token = req.method === 'GET' ? (req.query || {}).token : req.headers['x-dashboard-token'];
  let found;
  try { found = await findProfile(token); } catch (e) { return res.status(500).json({ error: 'Could not reach the database.' }); }
  if (!found) return res.status(404).json({ error: 'This link is not valid. Use the personal link from your sign-up.' });
  const { type, profile } = found;

  if (req.method === 'GET') return res.status(200).json(view(type, profile));
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use GET or POST.' });

  const b = req.body || {};
  const patch = {};

  const keywords = cleanKeywords(b.keywords);
  if (!keywords.length) return res.status(400).json({ error: 'Add at least one product line or keyword.' });
  patch.keywords = keywords;

  const email = str(b.contact_email, 200);
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  patch.contact_email = email;
  patch.alerts_enabled = b.alerts_enabled !== false;

  if (type === 'distributor') {
    const countries = [...new Set((Array.isArray(b.countries) ? b.countries : []).filter((c) => VALID_COUNTRIES.has(c)))].slice(0, 40);
    if (!countries.length) return res.status(400).json({ error: 'Choose at least one country you sell in.' });
    patch.countries = countries;
    patch.contact_name = str(b.contact_name, 200);
  }

  try {
    await sb(`${TABLES[type]}?id=eq.${encodeURIComponent(profile.id)}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' });
  } catch (e) {
    return res.status(500).json({ error: 'We could not save your changes. Please try again.' });
  }
  return res.status(200).json(view(type, { ...profile, ...patch }));
};
