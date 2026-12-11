const Anthropic = require('@anthropic-ai/sdk');
const { findProfile } = require('./_supabase');
const { noticeText } = require('./_notice');

// Bid check: reads a tender's documents (and optionally the distributor's draft
// offer) and returns a compliance checklist grouped into four sections.
//
// POST JSON:
//   notice_id    (string, optional)  a tender in the feed: its published notice is
//                                    fetched and checked, no upload needed
//   tender_text  (string)            text of the tender documents (required
//                                    unless notice_id is given)
//   offer_text   (string, optional)  text of the draft offer and supporting documents
//   tender_title (string, optional)
//
// Access: either a valid private dashboard token in the "x-dashboard-token"
// header (distributors and manufacturers), or, if BIDCHECK_ACCESS_CODE is set,
// the same value in the "x-access-code" header (demo page). This keeps the
// public site from running up AI costs.

const MAX_TENDER_CHARS = 180000;
const MAX_OFFER_CHARS = 60000;

const SECTIONS = [
  'Specification match',
  'Eligibility and qualification',
  'Mandatory documents',
  'Price and award',
];

function buildPrompt(tenderText, offerText, title, noticeOnly) {
  const withOffer = Boolean(offerText);
  return `You are a public procurement compliance specialist helping a distributor of laboratory, analytical and medical equipment prepare a tender bid.

Read the tender documents below${withOffer ? ' and the distributor\'s draft offer' : ''}. List every requirement that could get a bid rejected or marked down, grouped into exactly these four sections, in this order:
1. "${SECTIONS[0]}" — technical specification lines, warranty, delivery, installation, training, service.
2. "${SECTIONS[1]}" — who may bid: manufacturer's authorisation, similar-contract experience, turnover, certifications (ISO, CE marking), registration, joint-venture rules.
3. "${SECTIONS[2]}" — forms, declarations, signatures, power of attorney, tax and social security certificates, bid security (amount, form, validity), bid validity, language, format, submission method and deadline.
4. "${SECTIONS[3]}" — price form, currency, budget or estimated value, how the award is decided (lowest price, scoring), lots.

For each requirement give:
- "req": the requirement in one short line, with the exact figures (amounts, dates, days, quantities).
- "src": where it appears (document name and section, clause or page number if shown).
${withOffer
    ? `- "s": "pass" if the draft offer clearly meets it, "gap" if it clearly does not or the document is missing, "warn" if unclear or partly met.
- "found": what the draft offer says or provides for it (one line; say "Not found in the draft offer" when absent).
- "fix": for gap or warn only, the concrete action to take before submitting (one or two sentences).`
    : `- "s": always "todo" (no draft offer was provided).
- "found": what the bidder must provide or prove for it (one line).
- "fix": a practical tip if this item commonly causes rejection (otherwise an empty string).`}

Rules:${noticeOnly ? `
- These are only the published notice and a summary of it, not the full tender documents. List what the notice states. Where the notice points to the tender documents for details (for example the technical specification or the forms), add one item saying what to look for there, with "src" naming the notice section. Mention in "summary" that the full documents may add requirements.` : ''}
- Use only what is in the documents. Never invent requirements, figures or clauses. If the documents do not state something important (for example, no bid security is mentioned), do not add it.
- Write in plain English even if the documents are in another language; keep official names and references as written.
- Keep each section to at most 8 items, most important first. Leave a section's items empty if the documents say nothing about it.
- Also return "title" (short English title of the tender), "buyer", "deadline" (as written, or ""), "summary" (two sentences: what is being bought and the main risk for bidders).

Respond with ONLY valid JSON in this shape:
{"title":"","buyer":"","deadline":"","summary":"","sections":[{"title":"${SECTIONS[0]}","items":[{"s":"","req":"","found":"","fix":"","src":""}]}]}

${title ? `Tender title given by the user: ${title}\n\n` : ''}<tender_documents>
${tenderText}
</tender_documents>
${withOffer ? `\n<draft_offer>\n${offerText}\n</draft_offer>\n` : ''}`;
}

function extractJson(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw e;
  }
}

function normalise(parsed, withOffer) {
  const allowed = withOffer ? ['pass', 'gap', 'warn'] : ['todo'];
  const byTitle = {};
  (parsed.sections || []).forEach((sec) => { byTitle[sec.title] = sec; });
  const sections = SECTIONS.map((title) => {
    const sec = byTitle[title] || { items: [] };
    const items = (sec.items || []).slice(0, 8).map((it) => ({
      s: allowed.includes(it.s) ? it.s : withOffer ? 'warn' : 'todo',
      req: String(it.req || '').trim(),
      found: String(it.found || '').trim(),
      fix: String(it.fix || '').trim(),
      src: String(it.src || '').trim(),
    })).filter((it) => it.req);
    return { title, items };
  });
  return {
    title: String(parsed.title || ''),
    buyer: String(parsed.buyer || ''),
    deadline: String(parsed.deadline || ''),
    summary: String(parsed.summary || ''),
    with_offer: withOffer,
    sections,
  };
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-access-code, x-dashboard-token');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed. Use POST.' });

  const code = process.env.BIDCHECK_ACCESS_CODE;
  const dashToken = req.headers['x-dashboard-token'];
  let allowed = !code || req.headers['x-access-code'] === code;
  if (!allowed && dashToken) {
    try {
      allowed = Boolean(await findProfile(dashToken));
    } catch (e) {
      allowed = false;
    }
  }
  if (!allowed) {
    return res.status(401).json({ error: 'Bid check needs an access code. Contact us to try it on your tender.' });
  }

  const { offer_text, notice_id } = req.body || {};
  let { tender_text, tender_title } = req.body || {};
  const uploaded = typeof tender_text === 'string' ? tender_text.trim() : '';
  let notice = null;
  if (notice_id) {
    try {
      notice = await noticeText(String(notice_id));
    } catch (e) {
      notice = null;
    }
    if (!notice && uploaded.length < 200) {
      return res.status(404).json({ error: 'This tender is no longer in the current feed. Upload its documents to check it.' });
    }
  }
  if (notice) {
    tender_title = tender_title || notice.title;
    tender_text = uploaded
      ? `${notice.text}\n\n=== Tender documents added by the bidder ===\n${uploaded}`
      : notice.text;
  }
  if (!tender_text || typeof tender_text !== 'string' || tender_text.trim().length < 200) {
    return res.status(400).json({ error: 'Add the tender documents (at least a few paragraphs of text).' });
  }
  const noticeOnly = Boolean(notice) && !uploaded;

  const tenderText = tender_text.slice(0, MAX_TENDER_CHARS);
  const offerText = typeof offer_text === 'string' ? offer_text.trim().slice(0, MAX_OFFER_CHARS) : '';
  const truncated = tender_text.length > MAX_TENDER_CHARS;

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 5000,
      messages: [{ role: 'user', content: buildPrompt(tenderText, offerText, tender_title, noticeOnly) }],
    });
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const result = normalise(extractJson(text), Boolean(offerText));
    result.truncated = truncated;
    result.notice_only = noticeOnly;
    if (notice) {
      result.notice_url = notice.url || '';
      result.document_url = notice.documentUrl || '';
    }
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      return res.status(502).json({ error: `AI service error (${err.status}). Please try again.` });
    }
    if (err instanceof SyntaxError) {
      return res.status(502).json({ error: 'The check did not return a readable result. Please try again.' });
    }
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
};

module.exports.buildPrompt = buildPrompt;
module.exports.normalise = normalise;
module.exports.extractJson = extractJson;
