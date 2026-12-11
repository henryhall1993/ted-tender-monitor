const { findProfile } = require('./_supabase');
const { matchTenders } = require('../shared/match');
const { loadOwnerData } = require('./_register');
const { readiness, bestProduct } = require('../shared/readiness');

// GET /api/matches?token=...
// Returns the profile behind a private dashboard link and its matching open tenders.

const TENDERS_URL = process.env.TENDERS_URL
  || 'https://raw.githubusercontent.com/henryhall1993/ted-tender-monitor/main/results/tenders.json';

async function loadTenders() {
  const r = await fetch(TENDERS_URL, { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not load the tender feed');
  const data = await r.json();
  const today = new Date().toISOString().slice(0, 10);
  // Belt and braces: never show a tender whose deadline has passed.
  return (data.tenders || []).filter((t) => !(t.deadline && String(t.deadline).slice(0, 10) < today));
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET.' });
  res.setHeader('Cache-Control', 'no-store');
  let found;
  try {
    found = await findProfile(req.query.token);
  } catch (err) {
    return res.status(500).json({ error: 'Could not load your profile. Please try again later.' });
  }
  if (!found) return res.status(404).json({ error: 'This dashboard link is missing or invalid.' });

  const { type, profile } = found;
  let tenders;
  try {
    tenders = await loadTenders();
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
  const matches = matchTenders(tenders, { ...profile, type });

  // Regulatory readiness badge for each tender in a covered market.
  let register = null;
  try {
    register = await loadOwnerData(type, profile);
  } catch (e) {
    register = null; // register tables not set up yet: no badges
  }
  if (register) {
    for (const t of matches) {
      const product = type === 'manufacturer' ? bestProduct(register.products, t) : null;
      const r = readiness({
        country: t.country, deadline: t.deadline, product,
        mfrDocs: type === 'manufacturer' ? register.documents : null,
        distDocs: type === 'distributor' ? register.documents : null,
        perspective: type,
      });
      if (r.covered) {
        const own = r[type].summary;
        t.readiness = { market: r.market, status: own.status, gaps: own.gaps, needs_products: type === 'manufacturer' && !product };
      }
    }
  }
  return res.status(200).json({
    type,
    profile: {
      company_name: profile.company_name,
      keywords: profile.keywords || [],
      cpv_codes: profile.cpv_codes || [],
      countries: profile.countries || [],
      brands: profile.brands || '',
      plan: profile.plan || profile.subscription_status || '',
    },
    total_open: tenders.length,
    register_ready: Boolean(register),
    matches,
  });
};
