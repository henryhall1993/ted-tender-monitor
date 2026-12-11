const { sb, findProfile } = require('./_supabase');
const { loadOwnerData, cleanProduct, cleanDocument } = require('./_register');

// Regulatory register: a manufacturer's products and certificates, or a
// distributor's national registrations. Access is by private dashboard link.
//
// GET  /api/register?token=...                 -> { type, company_name, products, documents }
// POST /api/register  (header x-dashboard-token)
//   { action: 'save_product', product: {...} }    manufacturers only
//   { action: 'delete_product', id }
//   { action: 'save_document', document: {...} }
//   { action: 'delete_document', id }

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const token = req.method === 'GET' ? req.query.token : req.headers['x-dashboard-token'];
  let found;
  try {
    found = await findProfile(token);
  } catch (e) {
    return res.status(500).json({ error: 'Could not load your profile. Please try again later.' });
  }
  if (!found) return res.status(404).json({ error: 'This link is missing or invalid.' });
  const { type, profile } = found;
  const ownerId = String(profile.id);

  try {
    if (req.method === 'GET') {
      const data = await loadOwnerData(type, profile);
      return res.status(200).json({ type, company_name: profile.company_name, countries: profile.countries || [], ...data });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use GET or POST.' });

    const b = req.body || {};
    if (b.action === 'save_product') {
      if (type !== 'manufacturer') return res.status(403).json({ error: 'Only manufacturers have products.' });
      const p = cleanProduct(b.product || {});
      if (!p.name) return res.status(400).json({ error: 'Please give the product a name.' });
      const id = b.product && b.product.id;
      if (id) {
        await sb(`products?id=eq.${encodeURIComponent(id)}&manufacturer_id=eq.${encodeURIComponent(ownerId)}`, { method: 'PATCH', body: p, prefer: 'return=minimal' });
      } else {
        await sb('products', { method: 'POST', body: { ...p, manufacturer_id: ownerId }, prefer: 'return=minimal' });
      }
    } else if (b.action === 'delete_product') {
      if (type !== 'manufacturer') return res.status(403).json({ error: 'Only manufacturers have products.' });
      await sb(`products?id=eq.${encodeURIComponent(b.id)}&manufacturer_id=eq.${encodeURIComponent(ownerId)}`, { method: 'DELETE', prefer: 'return=minimal' });
    } else if (b.action === 'save_document') {
      const d = cleanDocument(b.document || {});
      let productId = (b.document && b.document.product_id) || null;
      if (productId) {
        if (type !== 'manufacturer') productId = null;
        else {
          const own = await sb(`products?id=eq.${encodeURIComponent(productId)}&manufacturer_id=eq.${encodeURIComponent(ownerId)}&select=id`);
          if (!own || !own.length) return res.status(400).json({ error: 'That product is not in your register.' });
        }
      }
      const row = { ...d, product_id: productId };
      const id = b.document && b.document.id;
      if (id) {
        await sb(`documents?id=eq.${encodeURIComponent(id)}&owner_type=eq.${type}&owner_id=eq.${encodeURIComponent(ownerId)}`, { method: 'PATCH', body: row, prefer: 'return=minimal' });
      } else {
        await sb('documents', { method: 'POST', body: { ...row, owner_type: type, owner_id: ownerId }, prefer: 'return=minimal' });
      }
    } else if (b.action === 'delete_document') {
      await sb(`documents?id=eq.${encodeURIComponent(b.id)}&owner_type=eq.${type}&owner_id=eq.${encodeURIComponent(ownerId)}`, { method: 'DELETE', prefer: 'return=minimal' });
    } else {
      return res.status(400).json({ error: 'Unknown action.' });
    }
    const data = await loadOwnerData(type, profile);
    return res.status(200).json({ type, company_name: profile.company_name, countries: profile.countries || [], ...data });
  } catch (e) {
    return res.status(500).json({ error: 'Could not save. Please try again.' });
  }
};
