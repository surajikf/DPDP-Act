import { deleteLead, deleteRequest, listLeads, listRequests, mailFailing, mailScheduled, outboxCount, purgeOld, storageWarning, databaseKind } from '../../lib/db.js';
import { sendAfter } from '../../lib/after.js';
import { enrich } from '../../lib/leads.js';
import { queueDelete, queueDeleteRequest } from '../../lib/sheet.js';
import { escapeHtml as e } from '../../lib/http.js';
import { denied } from '../../lib/admin-auth.js';
import { CHECK_PATH, withBase } from '../../lib/base.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Quoted for spreadsheets, with formula characters neutralised.
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const CSV_COLUMNS = ['created', 'priority', 'name', 'email', 'phone', 'url', 'score', 'grade', 'risk', 'gap', 'opener', 'marketing'];

function csv(leads) {
  const rows = leads.map((l) => CSV_COLUMNS.map((c) => csvCell(c === 'marketing' ? (l.marketing ? 'yes' : 'no') : l[c])).join(','));
  return `﻿${[CSV_COLUMNS.join(','), ...rows].join('\r\n')}`;
}

const remove = (kind, id) => `<form method="post" onsubmit="return confirm('Delete this record for good?')">
  <input type="hidden" name="kind" value="${kind}"><input type="hidden" name="id" value="${e(id)}"><button>Delete</button></form>`;
const cells = (values) => values.map((v) => `<td>${e(v)}</td>`).join('');
const table = (heads, rows) => `<table><tr>${heads.map((h) => `<th>${h}</th>`).join('')}<th></th></tr>${rows.join('')}</table>`;

export async function GET(request) {
  const refused = denied(request);
  if (refused) return refused;
  await purgeOld();
  const leads = (await listLeads()).map(enrich);
  const [waiting, failing, scheduled, requests] = await Promise.all([outboxCount(), mailFailing(), mailScheduled(), listRequests()]);
  const warning = storageWarning();

  if (new URL(request.url).searchParams.get('format') === 'csv') {
    return new Response(csv(leads), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="leads.csv"', 'Cache-Control': 'no-store' },
    });
  }

  const html = `<!doctype html><meta charset="utf-8"><title>Leads</title>
  <style>body{font:14px Arial,sans-serif;margin:24px}table{border-collapse:collapse;width:100%}
  td,th{border:1px solid #d1d5db;padding:6px 8px;text-align:left;vertical-align:top}form{margin:0}
  td:nth-child(2){font-weight:700}small{color:#5a6478}</style>
  ${warning ? `<p style="background:#fde4e1;color:#b42318;padding:10px 12px;border-radius:6px"><b>Warning:</b> ${e(warning)} See DEPLOY.md.</p>` : ''}
  <h1>Leads</h1>
  <p>${leads.filter((l) => l.priority.startsWith('Hot')).length} hot of ${leads.length}. <a href="${withBase('/admin?format=csv')}">Download CSV</a>
  · Database: ${databaseKind()}
  · ${process.env.SHEET_WEBHOOK_URL ? `Google Sheet sync on${waiting ? `, ${waiting} rows waiting to send` : ', up to date'}` : 'Google Sheet sync off'}
  · ${!process.env.SHEET_WEBHOOK_URL ? 'Emails off' : failing ? `<b style="color:#b91c1c">${failing} email(s) failing: update the Apps Script and run setup (see google-sheet/SETUP.md)</b>` : 'Emails on'}${process.env.SHEET_WEBHOOK_URL && scheduled ? `, ${scheduled} recheck email(s) scheduled` : ''}</p>
  <form action="${CHECK_PATH}" method="get" target="_blank" style="margin:0 0 16px">
    <label>Link for a prospect: <input name="site" placeholder="clientwebsite.com" required maxlength="200" style="padding:4px 6px"></label>
    <button>Open link</button> <small>Opens ${CHECK_PATH}?site=… on this domain, with their site filled in. Copy it from the address bar.</small>
  </form>
  ${table(['Date', 'Priority', 'Name', 'Email', 'Phone', 'Website', 'Score', 'Biggest gap and opening line', 'Marketing'], leads.map((l) =>
    `<tr>${cells([l.created.slice(0, 10), l.priority, l.name, l.email, l.phone, l.url, `${l.score ?? ''} ${l.grade}`])}
    <td><b>${e(l.gap)}</b><br><small>${e(l.opener)}</small></td><td>${l.marketing ? 'Yes' : 'No'}</td><td>${l.kind === 'review' ? '<small>Check failed</small>' : `<a href="${withBase(`/api/report/${e(l.token)}`)}">Complete PDF</a>`}<br>${remove('lead', l.id)}</td></tr>`))}
  <h1>Data requests</h1>
  ${table(['Date', 'Email', 'Type', 'Message'], requests.map((r) =>
    `<tr>${cells([r.created.slice(0, 10), r.email, r.type, r.message])}<td>${remove('request', r.id)}</td></tr>`))}`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const refused = denied(request);
  if (refused) return refused;
  // Browsers resend the password automatically, so reject posts from other sites.
  const origin = request.headers.get('origin');
  // Behind a proxy (Plesk, nginx) the public host may arrive in X-Forwarded-Host instead.
  const hosts = [request.headers.get('host'), ...(request.headers.get('x-forwarded-host') || '').split(',')].map((h) => (h || '').trim()).filter(Boolean);
  let from = '';
  try { from = new URL(origin).host; } catch { /* not a URL */ }
  if (!from || !hosts.includes(from)) return new Response('Forbidden', { status: 403 });
  const form = await request.formData();
  const id = Number(form.get('id'));
  if (form.get('kind') === 'lead') {
    await deleteLead(id);
    await queueDelete(id);
  }
  if (form.get('kind') === 'request') {
    await deleteRequest(id);
    await queueDeleteRequest(id);
  }
  sendAfter();
  return new Response(null, { status: 303, headers: { Location: withBase('/admin') } });
}
