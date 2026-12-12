#!/usr/bin/env node
// Weekly email: new matching tenders for every manufacturer and distributor.
//
// Usage: node scripts/send_alerts.js <previous tenders.json> <current tenders.json>
//
// "New" means in the current feed but not in last week's. A profile gets an
// email only if it has at least one new match. Without RESEND_API_KEY the
// script runs in test mode: it prints what it would send and sends nothing.
//
// Environment:
//   SUPABASE_SECRET_KEY  required to read profiles
//   RESEND_API_KEY       optional; without it nothing is sent
//   ALERT_FROM           sender, e.g. "MedTender Watch <alerts@yourdomain.com>"
//   SITE_URL             default https://ted-tender-monitor.vercel.app

const fs = require('fs');
const { sb } = require('../api/_supabase');
const { matchTenders } = require('../shared/match');
const { attachReadiness, isReadyToBid } = require('../shared/readiness');
const { loadOwnerData } = require('../api/_register');

const SITE_URL = (process.env.SITE_URL || 'https://ted-tender-monitor.vercel.app').replace(/\/$/, '');
const FROM = process.env.ALERT_FROM || 'MedTender Watch <onboarding@resend.dev>';
const RESEND_KEY = process.env.RESEND_API_KEY || '';
const MAX_LISTED = 15;

function load(path) {
  try {
    return JSON.parse(fs.readFileSync(path, 'utf8')).tenders || [];
  } catch (e) {
    return [];
  }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtDate(d) {
  if (!d) return 'no deadline given';
  const x = new Date(d);
  return isNaN(x) ? String(d) : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function buildEmail(type, profile, matches) {
  const page = type === 'distributor' ? 'distributor-dashboard.html' : 'dashboard.html';
  const dash = `${SITE_URL}/${page}?token=${encodeURIComponent(profile.dashboard_token)}`;
  const listed = matches.slice(0, MAX_LISTED);
  const more = matches.length - listed.length;
  const n = matches.length;
  const nReady = matches.filter(isReadyToBid).length;
  const subject = `${n} new matching tender${n === 1 ? '' : 's'} this week${nReady ? ` (${nReady} ready to bid)` : ''}`;

  const rows = listed.map((t) => {
    const check = type === 'distributor'
      ? ` · <a href="${SITE_URL}/bid-check.html?${new URLSearchParams({ token: profile.dashboard_token, id: t.notice_id || '', title: t.original_title || '', url: t.tender_url || '' })}">Check this tender</a>`
      : '';
    return `<tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0">
      <div style="font-weight:600;font-size:14px">${isReadyToBid(t) ? '<span style="background:#0d9488;color:#fff;font-size:11px;padding:2px 7px;border-radius:9px;margin-right:6px">Ready to bid</span>' : ''}${esc(t.original_title)}</div>
      <div style="font-size:12px;color:#475569;margin-top:2px">${esc(t.country || '')} · Deadline: ${esc(fmtDate(t.deadline))}</div>
      <div style="font-size:12px;margin-top:4px">${t.tender_url ? `<a href="${esc(t.tender_url)}">View tender</a>` : ''}${check}${t.readiness ? ` · <a href="${SITE_URL}/readiness.html?${new URLSearchParams({ token: profile.dashboard_token, id: t.notice_id || '' })}">Regulatory checklist${isReadyToBid(t) ? '' : t.readiness.needs_products ? '' : ` (${t.readiness.gaps || 0} gap${t.readiness.gaps === 1 ? '' : 's'})`}</a>` : ''}</div>
    </td></tr>`;
  }).join('');

  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;color:#0f172a">
    <p>Hello ${esc(profile.contact_name || profile.company_name)},</p>
    <p>${n} new public tender${n === 1 ? '' : 's'} matched your profile this week.${nReady ? ` Your regulatory checklist is already complete for ${nReady} of them.` : ''}</p>
    <table style="width:100%;border-collapse:collapse">${rows}</table>
    ${more > 0 ? `<p style="font-size:13px">…and ${more} more on your dashboard.</p>` : ''}
    <p><a href="${dash}" style="background:#0d9488;color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none">Open my dashboard</a></p>
    <p style="font-size:11px;color:#94a3b8">You are receiving this because you signed up for MedTender Watch. Reply "stop" to stop these emails.</p>
  </div>`;

  const text = [
    `Hello ${profile.contact_name || profile.company_name},`, '',
    `${n} new public tender${n === 1 ? '' : 's'} matched your profile this week:`, '',
    ...listed.map((t) => `- ${isReadyToBid(t) ? '[READY TO BID] ' : ''}${t.original_title} (${t.country || ''}, deadline ${fmtDate(t.deadline)})\n  ${t.tender_url || ''}`),
    more > 0 ? `...and ${more} more on your dashboard.` : '', '',
    `Your dashboard: ${dash}`, '',
    'Reply "stop" to stop these emails.',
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const [prevPath, curPath] = process.argv.slice(2);
  if (!curPath) {
    console.error('Usage: node scripts/send_alerts.js <previous tenders.json> <current tenders.json>');
    process.exit(1);
  }
  if (!process.env.SUPABASE_SECRET_KEY) {
    console.log('SUPABASE_SECRET_KEY not set: skipping weekly emails.');
    return;
  }
  const prevIds = new Set(load(prevPath).map((t) => t.notice_id));
  const fresh = load(curPath).filter((t) => t.notice_id && !prevIds.has(t.notice_id));
  console.log(`${fresh.length} tenders are new this week.`);
  const testMode = !RESEND_KEY;
  if (testMode) console.log('RESEND_API_KEY not set: test mode, nothing will be sent.');

  let sent = 0, skipped = 0, failed = 0;
  for (const [type, table] of [['manufacturer', 'manufacturers'], ['distributor', 'distributors']]) {
    let profiles = [];
    try {
      profiles = await sb(`${table}?alerts_enabled=eq.true&select=*`);
    } catch (e) {
      console.log(`Could not read ${table}: ${e.message}`);
      continue;
    }
    for (const p of profiles) {
      let matches = matchTenders(fresh, { ...p, type });
      if (!matches.length || !p.contact_email) { skipped++; continue; }
      try {
        attachReadiness(type, await loadOwnerData(type, p), matches);
        // ready-to-bid tenders first, otherwise keep the match order
        matches = [...matches.filter(isReadyToBid), ...matches.filter((t) => !isReadyToBid(t))];
      } catch (e) { /* register not available: plain email */ }
      const mail = buildEmail(type, p, matches);
      if (testMode) {
        console.log(`[test] ${type} ${p.company_name}: ${mail.subject}`);
        continue;
      }
      try {
        await send(p.contact_email, mail);
        await sb(`${table}?id=eq.${encodeURIComponent(p.id)}`, { method: 'PATCH', body: { last_alert_at: new Date().toISOString() }, prefer: 'return=minimal' });
        sent++;
      } catch (e) {
        failed++;
        console.log(`Failed for ${type} ${p.company_name}: ${e.message}`);
      }
      await sleep(600); // stay under the email service's rate limit
    }
  }
  console.log(`Done. Sent ${sent}, no new matches ${skipped}, failed ${failed}.`);
}

if (require.main === module) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { buildEmail, main };
