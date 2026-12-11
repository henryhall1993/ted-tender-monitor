const { findProfile } = require('./_supabase');
const { loadOwnerData } = require('./_register');
const { findTender } = require('./_notice');
const { readiness, bestProduct } = require('../shared/readiness');

// GET /api/readiness?token=...&id=<notice id>[&product=<product id>]
// Returns the manufacturer and distributor regulatory checklists for a tender.

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET.' });
  let found;
  try {
    found = await findProfile(req.query.token);
  } catch (e) {
    return res.status(500).json({ error: 'Could not load your profile. Please try again later.' });
  }
  if (!found) return res.status(404).json({ error: 'This link is missing or invalid.' });
  const { type, profile } = found;

  let tender;
  try {
    tender = await findTender(String(req.query.id || ''));
  } catch (e) {
    tender = null;
  }
  if (!tender) return res.status(404).json({ error: 'This tender is no longer in the current feed.' });

  let data;
  try {
    data = await loadOwnerData(type, profile);
  } catch (e) {
    return res.status(500).json({ error: 'Could not load your register.' });
  }

  let product = null;
  if (type === 'manufacturer') {
    product = data.products.find((p) => String(p.id) === String(req.query.product)) || bestProduct(data.products, tender);
  }
  const result = readiness({
    country: tender.country,
    deadline: tender.deadline,
    product,
    mfrDocs: type === 'manufacturer' ? data.documents : null,
    distDocs: type === 'distributor' ? data.documents : null,
    perspective: type,
  });

  return res.status(200).json({
    type,
    company_name: profile.company_name,
    tender: { id: tender.notice_id, title: tender.original_title, country: tender.country, deadline: tender.deadline, url: tender.tender_url },
    products: type === 'manufacturer' ? data.products.map((p) => ({ id: p.id, name: p.name })) : [],
    product: product ? { id: product.id, name: product.name } : null,
    readiness: result,
  });
};
