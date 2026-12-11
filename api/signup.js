const crypto = require('crypto');
const { sb, TABLES } = require('./_supabase');
const { COUNTRIES, WORLD_BANK_ALL } = require('../shared/countries');

// POST /api/signup
// Saves a manufacturer or distributor profile and returns its private dashboard link.
// The browser never writes to the database directly.

const VALID_COUNTRIES = new Set([...COUNTRIES.map((c) => c.code), WORLD_BANK_ALL]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
function list(v, maxItems, maxLen) {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, maxItems).map((x) => x.trim().slice(0, maxLen)) : [];
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const b = req.body || {};
  const type = b.type === 'distributor' ? 'distributor' : b.type === 'manufacturer' ? 'manufacturer' : null;
  if (!type) return res.status(400).json({ error: 'Unknown sign-up type.' });

  const company = str(b.company_name, 200);
  const email = str(b.contact_email, 200);
  const description = str(b.product_description, 2000);
  if (!company) return res.status(400).json({ error: 'Please enter your company name.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (description.length < 20) return res.status(400).json({ error: 'Please describe your products in a little more detail.' });

  const prefix = type === 'distributor' ? 'dst_' : 'mfr_';
  const token = prefix + crypto.randomBytes(18).toString('base64url');

  const row = {
    company_name: company,
    contact_email: email,
    product_description: description,
    cpv_codes: list(b.cpv_codes, 20, 20),
    keywords: list(b.keywords, 30, 80),
    dashboard_token: token,
  };

  if (type === 'distributor') {
    const countries = list(b.countries, 40, 10).filter((c) => VALID_COUNTRIES.has(c));
    if (!countries.length) return res.status(400).json({ error: 'Please choose at least one country you sell in.' });
    Object.assign(row, {
      contact_name: str(b.contact_name, 200),
      countries,
      brands: str(b.brands, 1000),
      category_summary: str(b.category_summary, 300),
      plan: 'pilot_pro',
    });
  } else {
    Object.assign(row, {
      country: str(b.country, 20),
      min_contract_value: Math.max(0, parseInt(b.min_contract_value, 10) || 0),
      subscription_status: 'trial',
    });
  }

  try {
    await sb(TABLES[type], { method: 'POST', body: row, prefer: 'return=minimal' });
  } catch (err) {
    return res.status(500).json({ error: 'We could not save your profile. Please try again.' });
  }

  const page = type === 'distributor' ? 'distributor-dashboard.html' : 'dashboard.html';
  return res.status(200).json({ token, dashboard_path: `/${page}?token=${encodeURIComponent(token)}` });
};
