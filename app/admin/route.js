import { accessOf, addContact, addNote, decideAccess, deleteContact, deleteLead, deleteNote, deleteNotesFor, deleteRequest, deleteSite, finishRequest, getLead, getScan, listRequests, listTeam, mailFailing, mailsForLead, notesFor, purgeOld, saveFollowup, siteKey, storageWarning, updateContact, updateLead, updateNote } from '../../lib/db.js';
import { sendAfter } from '../../lib/after.js';
import { mailEnabled } from '../../lib/send.js';
import { clean, escapeHtml as e, isEmail } from '../../lib/http.js';
import { currentUser, googleOn, safeNext, sameOrigin, signOutCookie } from '../../lib/admin-auth.js';
import { dayText, istDay, istStamp } from '../../lib/dates.js';
import { afterCall, callLine, loadSites, monthlyResults, OUTCOMES, STATUSES, statusLine } from '../../lib/pipeline.js';
import { addPage, chosenEnquiries, chosenWebsites, confirmPage, enquiriesPage, loginPage, menuCounts, messagePage, requestsPage, resultsPage, sitePage, teamPage, todayPage, websitesPage } from '../../lib/admin-view.js';
import { withBase } from '../../lib/base.js';
import { BRAND } from '../../lib/brand.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Nothing from other websites may run here, and these pages may not be put inside others.
// Forms go to the admin itself, or open the checker.
// Pictures are allowed because the copies of sent emails show the IKF logo.
const csp = () => `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data: https:; frame-src 'self'; form-action 'self' ${BRAND.publicUrl ? new URL(BRAND.publicUrl).origin : ''}; base-uri 'none'; frame-ancestors 'none'`;
const html = (body, status = 200, headers = {}) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': csp(), ...headers } });
const go = (path, headers = {}) => new Response(null, { status: 303, headers: { Location: withBase(path), 'Cache-Control': 'no-store', ...headers } });

// ---------- CSV ----------

// Quoted for spreadsheets, with formula characters neutralised.
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
function csvFile(name, columns, rows) {
  const lines = [columns.map(([title]) => csvCell(title)), ...rows.map((r) => columns.map(([, value]) => csvCell(value(r))))];
  return new Response(`﻿${lines.map((l) => l.join(',')).join('\r\n')}`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}-${istDay(Date.now())}.csv"`, 'Cache-Control': 'no-store' },
  });
}
const SITE_COLUMNS = [['Status', ({ s }) => STATUSES[s.status]], ['Next call', ({ s }) => s.nextCall], ['Looked after by', ({ s }) => s.owner]];
const ENQUIRY_COLUMNS = [
  ['Date', ({ l }) => istStamp(l.created)], ['Priority', ({ l }) => l.priority], ['Name', ({ l }) => l.name], ['Email', ({ l }) => l.email], ['Phone', ({ l }) => l.phone],
  ['Website', ({ s }) => s.host], ['Score', ({ l }) => l.score], ...SITE_COLUMNS, ['Agreed to updates and offers', ({ l }) => (l.marketing ? 'Yes' : 'No')],
];
const WEBSITE_COLUMNS = [
  ['Website', ({ s }) => s.host], ['Score', ({ s }) => s.score], ['Times checked', ({ s }) => s.scans.length], ['Last activity', ({ s }) => istStamp(s.last)],
  ['Contact', ({ s }) => s.person?.name], ['Phone', ({ s }) => s.person?.phone], ['Email', ({ s }) => s.person?.email], ...SITE_COLUMNS, ['What to do', ({ s }) => s.next.why],
];

// ---------- Pages ----------

// Only shown when something needs attention.
async function notices(requests, ctx) {
  const failing = await mailFailing();
  const list = [];
  const warning = storageWarning();
  if (warning) list.push(`${warning} See DEPLOY.md.`);
  if (!mailEnabled()) list.push('Emails are off, so visitors and sales get none. Set MAIL_WEBHOOK_URL and MAIL_SECRET (see email-script/SETUP.md).');
  else if (failing) list.push(`${failing} email${failing === 1 ? '' : 's'} could not be sent yet. The app keeps trying. If this stays, check the email script (email-script/SETUP.md).`);
  const open = requests.filter((r) => !r.done_at).length;
  return list.map((text) => `<p class="alert">${e(text)}</p>`).join('')
    + (open ? `<p class="alert"><a href="${withBase('/admin?view=requests')}">${open === 1 ? '1 person is' : `${open} people are`} waiting for an answer about their personal data</a></p>` : '')
    + (ctx.owner && ctx.counts.team ? `<p class="alert"><a href="${withBase('/admin?view=team')}">${ctx.counts.team === 1 ? '1 person is' : `${ctx.counts.team} people are`} asking to use this admin</a></p>` : '');
}

async function showSite(sites, host, ctx, status = 200) {
  const site = sites.find((s) => s.host === siteKey(host));
  if (!site) return html(messagePage('That website is not here', 'It may have been deleted, or the address has a typing mistake.', ctx), 404);
  // The newest full result: the last check, or the copy kept with an enquiry.
  const reported = site.leads.find((l) => l.kind !== 'review');
  const [result, notes, ...mails] = await Promise.all([
    site.scans[0] ? getScan(site.scans[0].id) : reported ? getLead(reported.id).then((l) => JSON.parse(l.result)) : null,
    notesFor(site.host), ...site.leads.map((l) => mailsForLead(l.id)),
  ]);
  const owners = [...new Set([ctx.user, ...sites.map((s) => s.owner)].filter(Boolean))].sort();
  return html(sitePage({ site, result, notes, mails: mails.flat(), owners, ctx }), status);
}

const ownersOnly = (ctx) => messagePage('Only the owner can do that', 'Ask the owner to approve or remove people. Nothing was changed.', ctx);

async function show(request, { name: user, owner }) {
  await purgeOld();
  const query = new URL(request.url).searchParams;
  const view = query.get('view');
  const [sites, requests, team] = await Promise.all([loadSites(), listRequests(), owner ? listTeam() : []]);
  const ctx = { user, owner, counts: menuCounts(sites, requests, team), ok: query.get('ok') };
  if (query.get('format') === 'csv') {
    return view === 'websites' ? csvFile('websites', WEBSITE_COLUMNS, chosenWebsites(sites, query, user).list.map((s) => ({ s })))
      : csvFile('enquiries', ENQUIRY_COLUMNS, chosenEnquiries(sites, query).list);
  }
  if (view === 'requests') return html(requestsPage({ requests, sites, ctx }));
  if (view === 'results') return html(resultsPage({ months: await monthlyResults(), ctx }));
  if (view === 'team') return owner ? html(teamPage({ team, ctx })) : html(ownersOnly(ctx), 403);
  if (query.get('site')) return showSite(sites, query.get('site'), ctx);
  if (view === 'websites') return html(websitesPage({ sites, query, ctx }));
  if (view === 'enquiries') return html(enquiriesPage({ sites, query, ctx }));
  if (view === 'add') return html(addPage({ ctx }));
  return html(todayPage({ sites, notices: await notices(requests, ctx), ctx }));
}

// ---------- Changes ----------

// A form the team must correct. Shown again with what they typed.
class Refused extends Error {
  constructor(form, message) { super(message); this.form = form; }
}

function person(form, id, emailNeeded) {
  const p = { name: clean(form.get('name'), 100), role: clean(form.get('role'), 60), email: clean(form.get('email'), 200), phone: clean(form.get('phone'), 20) };
  if (!p.name) throw new Refused(id, 'Enter a name.');
  if ((p.email || emailNeeded) && !isEmail(p.email)) throw new Refused(id, 'Enter a valid email address.');
  if (p.phone && !/^\+?[\d\s()-]{7,20}$/.test(p.phone)) throw new Refused(id, 'Enter a valid phone number, such as +91 98765 43210.');
  if (!p.email && !p.phone) throw new Refused(id, 'Enter a phone number or an email address.');
  return p;
}
function callDay(form, id, unchanged = '') {
  const day = String(form.get('next_call') || '');
  if (!day || day === unchanged) return day;
  const time = Date.parse(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) throw new Refused(id, 'Choose a valid date.');
  if (day < istDay(Date.now())) throw new Refused(id, 'Choose today or a later date.');
  return day;
}

// Each change returns the address to show next. A website's changes get { site }.
const onSite = (host, ok) => `/admin?site=${encodeURIComponent(host)}&ok=${ok}`;
const SITE_CHANGES = {
  async call({ form, user, site }) {
    const note = clean(form.get('note'), 1000);
    const outcome = String(form.get('outcome'));
    if (outcome === 'note') {
      if (!note) throw new Refused('call', 'Write a note first.');
      await addNote(site.host, note, { author: user });
      return onSite(site.host, 'note');
    }
    if (!Object.hasOwn(OUTCOMES, outcome)) throw new Refused('call', 'Choose how the call went.');
    const after = afterCall(outcome, site.status, callDay(form, 'call'));
    await saveFollowup({ host: site.host, ...after, owner: site.owner || user });
    if (note) await addNote(site.host, note, { author: user });
    await addNote(site.host, `${callLine(outcome)}${after.nextCall ? ` Next call ${dayText(after.nextCall)}.` : ''}`, { author: user, kind: 'log' });
    return form.get('back') === 'today' ? '/admin?ok=call' : onSite(site.host, 'call');
  },
  async followup({ form, user, site }) {
    const status = String(form.get('status'));
    if (!Object.hasOwn(STATUSES, status)) throw new Refused('followup', 'Choose a status.');
    const nextCall = callDay(form, 'followup', site.nextCall);
    const owner = clean(form.get('owner'), 40).replace(/\s+/g, ' ');
    await saveFollowup({ host: site.host, status, nextCall, owner });
    const changes = [
      status !== site.status && statusLine(site.status, status),
      nextCall !== site.nextCall && (nextCall ? `Next call ${dayText(nextCall)}.` : 'Next call removed.'),
      owner !== site.owner && (owner ? `Looked after by ${owner}.` : 'Nobody looks after this website now.'),
    ].filter(Boolean);
    if (changes.length) await addNote(site.host, changes.join(' '), { author: user, kind: 'log' });
    return onSite(site.host, 'followup');
  },
  async 'note-edit'({ form, site, id }) {
    const note = clean(form.get('note'), 1000);
    if (!note) throw new Refused(`note-${id}`, 'Write something, or delete the note instead.');
    await updateNote(id, site.host, note);
    return onSite(site.host, 'note');
  },
  async 'note-delete'({ site, id }) {
    await deleteNote(id, site.host);
    return onSite(site.host, 'deleted-note');
  },
  async 'contact-edit'({ form, site, id }) {
    await updateContact(id, site.host, person(form, `contact-${id}`));
    return onSite(site.host, 'contact');
  },
  async 'contact-delete'({ site, id }) {
    await deleteContact(id, site.host);
    return await stillThere(site.host) ? onSite(site.host, 'deleted-contact') : '/admin?view=websites&ok=deleted-contact';
  },
  async 'lead-edit'({ form, site, id }) {
    if (!site.leads.some((l) => l.id === id)) return null;
    await updateLead(id, person(form, `enquiry-${id}`, true));
    return onSite(site.host, 'lead');
  },
  async 'lead-delete'({ site, id }) {
    if (!site.leads.some((l) => l.id === id)) return null;
    await deleteLead(id);
    // Notes can hold the person's details, so they go with a website's last enquiry.
    if (site.leads.length === 1) await deleteNotesFor(site.host);
    return await stillThere(site.host) ? onSite(site.host, 'deleted-lead') : '/admin?view=enquiries&ok=deleted-lead';
  },
  async 'site-delete'({ site }) {
    for (const l of site.leads) await deleteLead(l.id);
    await deleteSite(site.host, site.scans.map((s) => s.id));
    return '/admin?view=websites&ok=deleted-site';
  },
};
const stillThere = async (host) => (await loadSites()).some((s) => s.host === host);

const OTHER_CHANGES = {
  // Also how a website is added by hand: it exists once it has a contact.
  async 'contact-add'({ form, user }) {
    const id = form.get('form') === 'site-new' ? 'site-new' : 'contact-new';
    const host = siteKey(clean(form.get('host'), 200));
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^[\d.]+$/.test(host)) throw new Refused(id, 'Enter a website address, such as clientwebsite.com.');
    await addContact({ host, ...person(form, id), author: user });
    return onSite(host, 'contact');
  },
  async 'request-done'({ id, user }) { await finishRequest(id, user); return '/admin?view=requests&ok=answered'; },
  async 'request-open'({ id }) { await finishRequest(id, null); return '/admin?view=requests&ok=reopened'; },
  async 'request-delete'({ id }) { await deleteRequest(id); return '/admin?view=requests&ok=deleted-request'; },
};

// Only for owners. Owners themselves come from ADMIN_EMAILS and cannot be changed here.
const TEAM_CHANGES = { 'team-approve': ['approved', 'approved'], 'team-remove': ['refused', 'removed'] };
async function changeTeam(kind, form, user) {
  const email = clean(form.get('email'), 200).toLowerCase();
  if (!await accessOf(email)) return null;
  const [status, ok] = TEAM_CHANGES[kind];
  await decideAccess(email, status, user);
  return `/admin?view=team&ok=${ok}`;
}

async function change(form, { name: user, owner }) {
  const kind = String(form.get('kind'));
  const id = Number(form.get('id'));
  const host = siteKey(clean(form.get('host'), 200));
  const [sites, requests, team] = await Promise.all([loadSites(), listRequests(), owner ? listTeam() : []]);
  const ctx = { user, owner, counts: menuCounts(sites, requests, team) };
  const site = sites.find((s) => s.host === host);
  const gone = () => html(messagePage('That is not here any more', 'Someone may have deleted it. Nothing was changed.', ctx), 404);

  if (Object.hasOwn(TEAM_CHANGES, kind)) {
    if (!owner) return html(ownersOnly(ctx), 403);
    const next = await changeTeam(kind, form, user);
    return next ? go(next) : gone();
  }
  const task = Object.hasOwn(SITE_CHANGES, kind) ? SITE_CHANGES[kind] : Object.hasOwn(OTHER_CHANGES, kind) ? OTHER_CHANGES[kind] : null;
  if (!task) return html(messagePage('We did not understand that', 'Please go back and try again. Nothing was changed.', ctx), 400);
  if (Object.hasOwn(SITE_CHANGES, kind) && !site) return gone();
  if (/-(edit|delete|done|open)$/.test(kind) && kind !== 'site-delete' && !(Number.isSafeInteger(id) && id > 0)) return gone();
  if (kind.endsWith('-delete') && form.get('sure') !== '1') return html(confirmPage(form, site ? `/admin?site=${encodeURIComponent(site.host)}` : '/admin?view=requests', ctx));
  try {
    const next = await task({ form, user, site, id });
    sendAfter();
    return next ? go(next) : gone();
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    const bad = { form: error.form, message: error.message, values: Object.fromEntries([...form].map(([k, v]) => [k, String(v)])) };
    if (site && error.form !== 'site-new') return showSite(sites, site.host, { ...ctx, bad }, 422);
    return html(addPage({ ctx: { ...ctx, bad: { ...bad, form: 'site-new' } } }), 422);
  }
}

// ---------- Requests ----------

function failed(error, user) {
  console.error('Admin:', error);
  return html(messagePage('Something went wrong on our side', 'Please try again in a minute. If it keeps happening, tell the person who looks after this app.', { user }), 500);
}

export async function GET(request) {
  let me;
  try {
    me = await currentUser(request);
    if (me) return await show(request, me);
  } catch (error) { return failed(error, me?.name || ''); }
  const query = new URL(request.url).searchParams;
  const next = safeNext(query.get('next') || `/admin${new URL(request.url).search}`);
  return html(loginPage({ next }), googleOn() ? 200 : 503);
}

export async function POST(request) {
  let me;
  try { me = await currentUser(request); } catch (error) { return failed(error, ''); }
  const user = me?.name;
  // The browser sends the sign-in by itself, so refuse forms that come from other websites.
  if (!sameOrigin(request)) return html(user ? messagePage('We could not accept that', 'The form did not come from this website. Open the admin again and retry.', { user }) : loginPage({ error: 'That form came from another website. Please sign in here.' }), 403);
  if (Number(request.headers.get('content-length')) > 50_000) return html(messagePage('That is too long', 'Please shorten the text and try again.', { user: user || '' }), 413);
  try {
    const form = await request.formData().catch(() => new FormData());
    if (form.get('kind') === 'logout') return go('/admin', { 'Set-Cookie': signOutCookie(request) });
    if (!user) {
      const host = siteKey(clean(form.get('host'), 200));
      return html(loginPage({ next: host ? `/admin?site=${encodeURIComponent(host)}` : '/admin', error: 'You were signed out, so your last change was not saved. Please sign in and do it again.' }), 403);
    }
    return await change(form, me);
  } catch (error) { return failed(error, user || ''); }
}
