const Anthropic = require('@anthropic-ai/sdk');
const { findProfile } = require('./_supabase');
const { DOC_TYPES, MARKETS } = require('../shared/regulatory_rules');

// POST /api/extract-certificate  (header x-dashboard-token)
// { text, filename } -> fields read from a certificate or registration, for the
// user to confirm before saving. Nothing is stored here.

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  let found;
  try {
    found = await findProfile(req.headers['x-dashboard-token']);
  } catch (e) {
    found = null;
  }
  if (!found) return res.status(401).json({ error: 'Open this page from your dashboard link.' });

  const text = typeof (req.body || {}).text === 'string' ? req.body.text.slice(0, 40000) : '';
  if (text.replace(/\s+/g, ' ').length < 40) return res.status(400).json({ error: 'No readable text found in this file. Enter the details by hand.' });

  const prompt = `Read this certificate, declaration or registration document and return the key fields.

Document types (pick one key): ${Object.entries(DOC_TYPES).map(([k, v]) => `${k} = ${v}`).join('; ')}.
Markets (only for national registrations): ${Object.keys(MARKETS).join(', ')} or null.

Return ONLY JSON:
{"doc_type":"","market":null,"number":"","issuer":"","issued_on":"YYYY-MM-DD or empty","expires_on":"YYYY-MM-DD or empty","products":"product names or models covered, or empty","standards":"standards or directives cited, or empty","summary":"one sentence"}

Use only what the document says; leave a field empty if it is not stated. File name: ${String((req.body || {}).filename || '').slice(0, 200)}

<document>
${text}
</document>`;

  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const r = await client.messages.create({ model: 'claude-sonnet-5-5', max_tokens: 800, messages: [{ role: 'user', content: prompt }] });
    const out = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const s = out.indexOf('{'), e = out.lastIndexOf('}');
    const j = JSON.parse(out.slice(s, e + 1));
    const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
    return res.status(200).json({
      doc_type: DOC_TYPES[j.doc_type] ? j.doc_type : 'other',
      market: MARKETS[j.market] ? j.market : null,
      number: String(j.number || '').slice(0, 120),
      issuer: String(j.issuer || '').slice(0, 200),
      issued_on: date(j.issued_on),
      expires_on: date(j.expires_on),
      products: String(j.products || '').slice(0, 300),
      standards: String(j.standards || '').slice(0, 500),
      summary: String(j.summary || '').slice(0, 300),
    });
  } catch (err) {
    return res.status(502).json({ error: 'Could not read this document. Enter the details by hand.' });
  }
};
