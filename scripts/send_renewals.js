#!/usr/bin/env node
// Weekly renewal reminders for the regulatory register.
//
// Usage: node scripts/send_renewals.js <current tenders.json>
//
// Each certificate or registration with an expiry date gets one reminder when
// it first comes within 90 days, again within 60 and 30 days, and once more
// when it has expired. One email per company lists everything due, and names
// the open tenders that depend on each document.
//
// No extra database column is needed: the stage already reminded is worked
// out from reminder_sent_at. Renewing a document (a later expiry date) resets
// it automatically. Without RESEND_API_KEY it runs in test mode.
//
// Environment: SUPABASE_SECRET_KEY, RESEND_API_KEY, ALERT_FROM, SITE_URL

const fs = require('fs');
const { sb } = require('../api/_supabase');
const { matchTenders } = require('../shared/match');
const { marketForCountry } = require('../shared/regulatory_rules');

const SITE_URL = (process.env.SITE_URL || 'https://ted-tender-monitor.vercel.app').replace(/\/$/, '');
const FROM = process.env.ALERT_FROM || 'MedTender Watch <onboarding@resend.dev>';
const RESEND_KEY = process.env.RESEND_API_KEY || '';
const DAY = 864e5;

const DOC_NAMES = {
  eu_doc: 'EU declaration of conformity', iso9001: 'ISO 9001 certificate', iso13485: 'ISO 13485 certificate',
  authorised_rep_mandate: 'EU authorised representative mandate', weee_registration: 'Electronic-waste (WEEE) registration',
  battery_registration: 'Battery registration', packaging_registration: 'Packaging registration', other: 'Document',
};
const MARKET_NAMES = { CZ: 'Czechia', PL: 'Poland', HU: 'Hungary', RO: 'Romania', DE: 'Germany', IT: 'Italy', ES: 'Spain', NO: 'Norway', GB: 'the United Kingdom' };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (d) => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z');
const fmt = (d) => new Date(day(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// Reminder stage for a document on a given date: 90, 60, 30, 0 (expired) or null (not due).
function stage(expiresOn, onDate) {
  if (!expiresOn) return null;
  const days = Math.floor((day(expiresOn) - day(onDate)) / DAY);
  if (days < 0) return 0;
  if (days <= 30) return 30;
  if (days <= 60) return 60;
  if (days <= 90) return 90;
  return null;
}

// Is a reminder due today? Yes if the document is in a stage and we have not
// already reminded at this stage (or a later one) for this expiry date.
function reminderDue(doc, today) {
  const now = stage(doc.expires_on, today);
  if (now === null) return null;
  if (!doc.reminder_sent_at) return now;
  const before = stage(doc.expires_on, doc.reminder_sent_at);
  return before === null || before > now ? now : null;
}

// Open tenders (matched to this company, in a covered market) that rely on the document.
function dependentTenders(doc, tenders, today) {
  const open = tenders.filter((t) => marketForCountry(t.country) && (!t.deadline || day(t.deadline) >= day(today)));
  const relevant = doc.market ? open.filter((t) => marketForCountry(t.country) === doc.market) : open;
  return relevant.map((t) => ({ ...t, lapses: Boolean(doc.expires_on && t.deadline && day(doc.expires_on) < day(t.deadline)) }));
}

function buildEmail(type, profile, items, products) {
  const token = encodeURIComponent(profile.dashboard_token);
  const register = `${SITE_URL}/register.html?token=${token}`;
  const expired = items.filter((i) => i.stage === 0).length;
  const subject = expired
    ? `${expired} regulatory document${expired === 1 ? ' has' : 's have'} expired`
    : `${items.length} regulatory document${items.length === 1 ? '' : 's'} due for renewal`;
  const label = (i) => {
    const prod = i.doc.product_id && products[i.doc.product_id] ? ` for ${products[i.doc.product_id]}` : '';
    return `${DOC_NAMES[i.doc.doc_type] || 'Document'}${i.doc.market ? ' in ' + MARKET_NAMES[i.doc.market] : ''}${prod}${i.doc.number ? ' (' + i.doc.number + ')' : ''}`;
  };
  const when = (i) => (i.stage === 0 ? `expired on ${fmt(i.doc.expires_on)}` : `expires on ${fmt(i.doc.expires_on)}`);

  const rows = items.map((i) => {
    const ts = i.tenders.slice(0, 5).map((t) => `<li style="margin:2px 0">${t.tender_url ? `<a href="${esc(t.tender_url)}">${esc(t.original_title)}</a>` : esc(t.original_title)} · deadline ${esc(fmt(t.deadline))}${t.lapses ? ' · <strong style="color:#b91c1c">lapses before this deadline</strong>' : ''}
      · <a href="${SITE_URL}/readiness.html?token=${token}&id=${encodeURIComponent(t.notice_id || '')}">checklist</a></li>`).join('');
    const more = i.tenders.length > 5 ? `<li>…and ${i.tenders.length - 5} more</li>` : '';
    return `<tr><td style="padding:12px 0;border-bottom:1px solid #e2e8f0">
      <div style="font-weight:600;font-size:14px">${esc(label(i))}</div>
      <div style="font-size:13px;color:${i.stage === 0 ? '#b91c1c' : i.stage === 30 ? '#b45309' : '#475569'};margin-top:2px">${esc(when(i))}${i.doc.issuer ? ' · issued by ' + esc(i.doc.issuer) : ''}</div>
      ${ts ? `<div style="font-size:12px;margin-top:6px">Open tenders that rely on it:</div><ul style="font-size:12px;margin:4px 0 0 18px;padding:0">${ts}${more}</ul>` : ''}
    </td></tr>`;
  }).join('');

  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;color:#0f172a">
    <p>Hello ${esc(profile.contact_name || profile.company_name)},</p>
    <p>These documents in your regulatory register need attention. Tenders usually ask for valid certificates and registrations at the time you bid.</p>
    <table style="width:100%;border-collapse:collapse">${rows}</table>
    <p>Once renewed, update the expiry date in your register and the reminders stop.</p>
    <p><a href="${register}" style="background:#0d9488;color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none">Open my regulatory register</a></p>
    <p style="font-size:11px;color:#94a3b8">Guidance compiled from public sources, not legal advice. Reply "stop" to stop these emails.</p>
  </div>`;

  const text = [
    `Hello ${profile.contact_name || profile.company_name},`, '',
    'These documents in your regulatory register need attention:', '',
    ...items.map((i) => [`- ${label(i)}: ${when(i)}`, ...i.tenders.slice(0, 5).map((t) => `    tender: ${t.original_title} (deadline ${fmt(t.deadline)})${t.lapses ? ' - LAPSES BEFORE THIS DEADLINE' : ''}`)].join('\n')),
    '', 'Once renewed, update the expiry date in your register and the reminders stop.',
    `Your register: ${register}`, '', 'Reply "stop" to stop these emails.',
  ].join('\n');

  return { subject, html, text };
}

async function send(to, mail) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

async function main(argv = process.argv.slice(2), today = new Date().toISOString().slice(0, 10)) {
  if (!process.env.SUPABASE_SECRET_KEY) { console.log('SUPABASE_SECRET_KEY not set: skipping renewal reminders.'); return; }
  let tenders = [];
  try { tenders = JSON.parse(fs.readFileSync(argv[0], 'utf8')).tenders || []; } catch (e) { /* reminders still go out without tender links */ }
  const testMode = !RESEND_KEY;
  if (testMode) console.log('RESEND_API_KEY not set: test mode, nothing will be sent.');

  let docs = [];
  try { docs = await sb('documents?expires_on=not.is.null&select=*'); } catch (e) { console.log(`Could not read documents: ${e.message}`); return; }
  const due = docs.map((d) => ({ doc: d, stage: reminderDue(d, today) })).filter((x) => x.stage !== null);
  console.log(`${due.length} documents need a renewal reminder.`);
  if (!due.length) return;

  const byOwner = new Map();
  for (const x of due) {
    const k = `${x.doc.owner_type}:${x.doc.owner_id}`;
    if (!byOwner.has(k)) byOwner.set(k, []);
    byOwner.get(k).push(x);
  }

  let sent = 0, failed = 0, skipped = 0;
  for (const [key, items] of byOwner) {
    const [type, id] = key.split(':');
    const table = type === 'distributor' ? 'distributors' : 'manufacturers';
    let profile;
    try { [profile] = await sb(`${table}?id=eq.${encodeURIComponent(id)}&select=*&limit=1`); } catch (e) { profile = null; }
    if (!profile || !profile.contact_email || profile.alerts_enabled === false) { skipped++; continue; }

    const matched = matchTenders(tenders, { ...profile, type });
    for (const i of items) i.tenders = dependentTenders(i.doc, matched, today);
    items.sort((a, b) => a.stage - b.stage || day(a.doc.expires_on) - day(b.doc.expires_on));
    const products = {};
    if (type === 'manufacturer') {
      try { (await sb(`products?manufacturer_id=eq.${encodeURIComponent(id)}&select=id,name`)).forEach((p) => { products[p.id] = p.name; }); } catch (e) { /* names are optional */ }
    }
    const mail = buildEmail(type, profile, items, products);
    if (testMode) { console.log(`[test] ${type} ${profile.company_name}: ${mail.subject}`); continue; }
    try {
      await send(profile.contact_email, mail);
      const ids = items.map((i) => i.doc.id).join(',');
      await sb(`documents?id=in.(${ids})`, { method: 'PATCH', body: { reminder_sent_at: new Date(day(today)).toISOString() }, prefer: 'return=minimal' });
      sent++;
    } catch (e) {
      failed++;
      console.log(`Failed for ${type} ${profile.company_name}: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  console.log(`Done. Sent ${sent}, skipped ${skipped}, failed ${failed}.`);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });

module.exports = { stage, reminderDue, dependentTenders, buildEmail, main };
