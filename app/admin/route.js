import crypto from 'node:crypto';
import { deleteAudited, archiveSite, claimMail, contactMail, hit, unarchiveSite, accessOf, addContact, addNote, decideAccess, deleteContact, deleteLead, deleteNote, deleteNotesFor, deleteRequest, coldState, deleteSite, finishRequest, getLead, getScan, getCold, listRequests, listTeam, mailDropped, mailFailed, mailFailing, mailsForContact, mailsForLead, mailSent, notesFor, purgeOld, removeCold, saveFollowup, siteKey, storageWarning, updateCold, updateContact, updateLead, updateNote } from '../../lib/db.js';
import { later, sendAfter } from '../../lib/after.js';
import { mailOn, sendEmailNow, sendMailNow, tryMailbox } from '../../lib/send.js';
import { exampleEmail, hostOf, testEmail, WORDS } from '../../lib/mail.js';
import { answersTo, forgetSetting, GMAIL, isOn, keepSetting, lock, scriptOn, senderOf, settings, unlock, wordsOf } from '../../lib/settings.js';
import { emailPage, MOST_ALERTS, PARTS, senderPage, settingsPage, summaryPage } from '../../lib/settings-view.js';
import { exampleSummary, leftover, auditedDrafts, letterHtml, LETTERS, placesOf, planDrafts } from '../../lib/summary-email.js';
import { audit, busy } from '../../lib/audit.js';
import { homeUrl } from '../../lib/netguard.js';
import { reasonOf } from '../../lib/errors.js';
import { runSpeed, speedFor, speedOn, WHY } from '../../lib/speed.js';
import { shotsFor } from '../../lib/shots.js';
import { BASE_PATH } from '../../lib/base.js';
import { BRAND } from '../../lib/brand.js';
import { clean, escapeHtml as e, isEmail } from '../../lib/http.js';
import { currentUser, googleOn, safeNext, sameOrigin, signOutCookie } from '../../lib/admin-auth.js';
import { dayText, istDay, istStamp } from '../../lib/dates.js';
import { afterCall, callLine, callList, loadSites, monthlyResults, OUTCOMES, STATUSES, statusLine } from '../../lib/pipeline.js';
import { addPage, ago, chosenWebsites, confirmPage, loginPage, menuCounts, messagePage, personKey, requestsPage, sitePage, teamPage, websiteResultsPage, websitesPage } from '../../lib/admin-view.js';
import { coldLink, chosenLeads, leadPage, leadsPage, rupees } from '../../lib/cold-view.js';
import { afterContact, milestones, COLD, COLD_OUTCOMES, coldMark, coldNext, coldWaiting, conversation, facts, loadCold, pushStatus, syncCold, syncDue, wantOf } from '../../lib/cold.js';
import { coldResults } from '../../lib/cold-results.js';
import { outcomesPage } from '../../lib/cold-results-view.js';
import { deletePlan, loadAudited, loadPlans, planKey, plansWaiting } from '../../lib/plans.js';
import { auditedLines, auditedPage, auditedSitePage, chosenAudited, chosenPlans, examplesFor, planPage, plansPage } from '../../lib/plan-view.js';
import { FRONT_DESK, PHONE_HELP, validPhone } from '../../lib/phone.js';
import { instantlyOn } from '../../lib/instantly.js';
import { withBase } from '../../lib/base.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // adding a website checks it (up to 170 seconds), then tests its speed (up to 90)

// Nothing from other websites may run here, and these pages may not be put inside others.
// Pictures are allowed because the copies of sent emails show the IKF logo.
const CSP = "default-src 'none'; script-src 'self'; font-src 'self'; style-src 'unsafe-inline'; img-src 'self' data: https:; frame-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const html = (body, status = 200, headers = {}) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, ...headers } });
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
// One line for each person, and one line for a website where nobody left their details.
const personLines = (sites) => sites.flatMap((s) => {
  const people = [...s.leads.map((l) => ({ s, p: l, l })), ...s.contacts.map((c) => ({ s, p: c }))];
  return people.length ? people : [{ s }];
});
const WEBSITE_COLUMNS = [
  ['Website', ({ s }) => s.host], ['Score', ({ s }) => s.score], ['Times checked', ({ s }) => s.scans.length], ['Times our check could not open it', ({ s }) => s.tries.length], ['Last activity', ({ s }) => istStamp(s.last)],
  ['Form', ({ l }) => (l ? 'Filled' : 'Not filled')], ['Form date', ({ l }) => (l ? istStamp(l.created) : '')],
  ['Name', ({ p }) => p?.name], ['Phone', ({ p }) => p?.phone], ['Email', ({ p }) => p?.email], ['Added by', ({ p, l }) => (p && !l ? p.author || 'Team' : '')],
  ['Agreed to updates and offers', ({ l }) => (l ? (l.marketing ? 'Yes' : 'No') : '')],
  ['Status', ({ s }) => (s.archived ? 'Deleted' : STATUSES[s.status])], ['Next call', ({ s }) => s.nextCall], ['Looked after by', ({ s }) => s.owner], ['What to do', ({ s }) => s.next.why],
];

const LEAD_COLUMNS = [
  ['Name', (l) => l.name], ['Company', (l) => l.company], ['Role', (l) => l.role], ['Email', (l) => l.email], ['Phone', (l) => l.phone], ['Website', (l) => l.host],
  ['Service', (l) => l.service], ['Campaign', (l) => l.campaign], ['Last reply', (l) => istStamp(l.replied)], ['What they wrote', (l) => l.reply_text],
  ['Status', (l) => COLD[l.status].label], ['Next call or meeting', (l) => l.next_call], ['Looked after by', (l) => l.owner], ['Deal value', (l) => l.value || ''], ['What to do', (l) => l.next.why],
];

const PLAN_COLUMNS = [
  ['Name', (p) => p.name], ['Company', (p) => p.company], ['Website', (p) => p.host], ['Email', (p) => p.email], ['Phone', (p) => p.phone], ['Form date', (p) => istStamp(p.created)],
  ['Country', (p) => p.country], ['Emails a month', (p) => p.emails], ['What they sell', (p) => p.offer], ['Who to write to', (p) => p.roles.join(', ')], ['Companies they chose', (p) => p.people.map((x) => x.company.name).join(', ')],
  ['Agreed to updates and offers', (p) => (p.marketing ? 'Yes' : 'No')], ['Status', (p) => STATUSES[p.status]], ['Next call', (p) => p.nextCall], ['Looked after by', (p) => p.owner], ['What to do', (p) => p.next.why],
];

const AUDITED_COLUMNS = [
  ['Website', (x) => x.host], ['Company', (x) => x.name], ['Audited', (x) => istStamp(x.at)], ['Form', (x) => (x.plans.length ? 'Filled' : 'Not filled')], ['Name', (x) => x.plans[0]?.name], ['How far they got', (x) => x.stage],
  ['Field', (x) => x.field], ['What they sell', (x) => x.offer], ['City', (x) => x.city], ['Companies they chose', (x) => x.chosen], ['Who to write to', (x) => x.roles],
];

// ---------- Pages ----------

// Only shown when something does not work. The team cannot repair it, so it says who to tell.
async function alerts(owner) {
  const failing = await mailFailing();
  const list = [];
  const warning = storageWarning();
  if (warning) { console.error(warning); list.push('New work may not be kept, because the app has no safe place to store it. Please tell the person who looks after this app.'); }
  if (!await mailOn()) list.push(`Emails are off, so the sales team gets no email about new forms. ${owner ? 'You can set them up in Settings.' : 'Please tell the owner of this admin.'}`);
  else if (failing) list.push(`${failing} email${failing === 1 ? '' : 's'} could not be sent yet. We keep trying. If this message stays, tell the person who looks after this app.`);
  return list.map((text) => `<p class="alert">${e(text)}</p>`).join('');
}
// Other work that waits, as quiet lines under the list.
function otherWork(requests, ctx) {
  const open = requests.filter((r) => !r.done_at).length;
  return (open ? `<p class="small"><a href="${withBase('/admin?view=requests')}">${open === 1 ? '1 person is' : `${open} people are`} waiting for an answer about their personal data</a></p>` : '')
    + (ctx.owner && ctx.counts.team ? `<p class="small"><a href="${withBase('/admin?view=team')}">${ctx.counts.team === 1 ? '1 person is' : `${ctx.counts.team} people are`} asking to use this admin</a></p>` : '');
}

// The newest full result: the last check, or the copy kept with an enquiry. The PDF links open the same one.
async function resultOf(site) {
  if (site.scans[0]) return getScan(site.scans[0].id);
  const lead = site.leads.find((l) => l.kind !== 'review');
  return lead ? JSON.parse((await getLead(lead.id)).result) : null;
}
const speedOf = (site, result) => speedFor(siteKey(result?.finalUrl || site.host));
const isSummary = (m) => m.id.startsWith('summary-');

async function showSite(sites, host, ctx, status = 200) {
  const site = sites.find((s) => s.host === siteKey(host));
  if (!site) return html(messagePage('That website is not here', 'It may have been deleted, or the address has a typing mistake.', ctx), 404);
  const p = site.person;
  const added = p && !site.leads.includes(p);
  const [result, notes, all, toContact, ...mails] = await Promise.all([
    resultOf(site), notesFor(site.host), settings(), added ? mailsForContact(p.id) : [], ...site.leads.map((l) => mailsForLead(l.id)),
  ]);
  const summary = {
    all, draftId: crypto.randomUUID(), speed: await speedOf(site, result),
    mails: added ? toContact : mails.flat().filter((m) => isSummary(m) && Number(m.lead_id) === p?.id),
  };
  const owners = [...new Set([ctx.user, ...sites.map((s) => s.owner)].filter(Boolean))].sort();
  const next = callList(sites).find((s) => s !== site);
  return html(sitePage({ site, result, notes, mails: mails.flat(), owners, next, summary, ctx }), status);
}

// Notes about a lead are kept under this name, apart from the notes about websites.
const noteKey = (email) => `cold:${email}`;
async function showLeads(cold, query, ctx) {
  let state = await coldState();
  if (instantlyOn() && !state.synced && !state.error) {
    state = await syncCold(); // the very first time there is nothing to show yet
    cold = await loadCold();
    ctx.counts.cold = coldWaiting(cold);
  } else if (await syncDue(state)) later(syncCold);
  return html(leadsPage({ leads: cold, state, on: instantlyOn(), query, ctx }));
}
// An open Email replies page asks this every minute. Asking also copies from Instantly when it is time.
async function freshLeads(cold) {
  const state = await coldState();
  if (await syncDue(state)) later(syncCold);
  return Response.json({ mark: coldMark(cold), checked: state.synced ? ago(state.synced) : '' }, { headers: { 'Cache-Control': 'no-store' } });
}
async function showLead(email, { sites, cold, ctx }, status = 200) {
  const kept = await getCold(email);
  if (!kept) return html(messagePage('That lead is not here', 'It may have been deleted, or the address has a typing mistake.', ctx), 404);
  const [talk, notes] = await Promise.all([conversation(kept), notesFor(noteKey(email))]);
  const lead = { ...facts(talk.lead), status: COLD[talk.lead.status] ? talk.lead.status : 'new', next: coldNext(talk.lead), want: wantOf(talk.lead.reply_text) };
  const owners = [...new Set([ctx.user, ...cold.map((l) => l.owner), ...sites.map((s) => s.owner)].filter(Boolean))].sort();
  return html(leadPage({ lead, talk, notes, site: sites.find((s) => s.host === lead.host), owners, next: cold.find((l) => l.email !== email && l.next.rank >= 90), ctx }), status);
}

async function showSettings(part, edit, ctx, status = 200) {
  const all = await settings({ fresh: true });
  if (Object.hasOwn(WORDS, edit || '')) return html(emailPage({ id: edit, all, ctx }), status);
  if (Object.hasOwn(LETTERS, edit || '')) return html(summaryPage({ id: edit, all, ctx }), status);
  if (edit === 'sender') return html(senderPage({ part, all, ctx }), status);
  return html(settingsPage({ part, all, cold: part === 'cold' ? { on: instantlyOn(), state: await coldState() } : null, ctx }), status);
}

const proposalLink = (plan, ctx) => `${BRAND.publicUrl || `${ctx.origin}${BASE_PATH}`}/api/outreach/pdf/${encodeURIComponent(plan.token)}`;
async function showAudited(host, { plans, ctx }) {
  const site = (await loadAudited(plans)).find((s) => s.host === siteKey(host));
  if (!site) return html(messagePage('That website is not here', 'It may have been deleted, or the address has a typing mistake.', ctx), 404);
  const all = await settings({ fresh: true });
  const [plan] = site.plans;
  const drafts = plan ? planDrafts({ plan, link: proposalLink(plan, ctx), user: ctx.user, all }) : auditedDrafts({ host: site.host, name: site.name, companies: examplesFor(site), user: ctx.user, all });
  return html(auditedSitePage({ site, drafts, ctx }));
}
async function showPlan(id, { plans, ctx }, status = 200) {
  const plan = plans.find((p) => String(p.id) === String(id));
  if (!plan) return html(messagePage('That enquiry is not here', 'It may have been deleted.', ctx), 404);
  const [notes, mails, all] = await Promise.all([notesFor(planKey(plan.id)), mailsForLead(plan.id), settings({ fresh: true })]);
  return html(planPage({ plan, notes, mails, drafts: planDrafts({ plan, link: proposalLink(plan, ctx), user: ctx.user, all }), next: plans.find((p) => p !== plan && p.next.rank >= 60), ctx }), status);
}

const ownersOnly = (ctx) => messagePage('Only the owner can do that', 'Ask the owner to approve people, change settings or delete things. Nothing was changed.', ctx);

async function show(request, { name: user, owner, email }) {
  await purgeOld();
  const query = new URL(request.url).searchParams;
  const view = query.get('view');
  const [sites, requests, team, cold, plans] = await Promise.all([loadSites(), listRequests(), owner ? listTeam() : [], loadCold(), loadPlans()]);
  const ctx = { origin: new URL(request.url).origin, user, owner, email, counts: menuCounts(sites, requests, team, coldWaiting(cold), plansWaiting(plans)), ok: query.get('ok'), part: query.get('edit'), tab: query.get('tab') };
  if (view === 'cold' && query.get('format') === 'fresh') return freshLeads(cold);
  if (view === 'plans') return query.get('format') === 'csv' ? csvFile('cold-email-enquiries', PLAN_COLUMNS, chosenPlans(plans, query).list) : html(plansPage({ plans, query, ctx }));
  if (view === 'audited') {
    const audited = await loadAudited(plans);
    if (query.get('format') === 'csv') return csvFile('campaign-websites', AUDITED_COLUMNS, auditedLines(chosenAudited(audited, query).list));
    return html(auditedPage({ audited, query, ctx }));
  }
  if (query.get('audited')) return showAudited(query.get('audited'), { plans, ctx });
  if (query.get('plan')) return showPlan(query.get('plan'), { plans, ctx });
  if (view === 'cold') return query.get('format') === 'csv' ? csvFile('leads', LEAD_COLUMNS, chosenLeads(cold, query, user).list) : showLeads(cold, query, ctx);
  // A saved link with a period is one to the cold emails.
  if (view === 'outcomes' && query.get('of') !== 'emails' && !query.get('period')) return html(websiteResultsPage({ months: await monthlyResults(), ctx }));
  if (view === 'outcomes') return html(outcomesPage({ results: await coldResults(cold, query.get('period')), ctx }));
  if (query.get('lead')) return showLead(clean(query.get('lead'), 200).toLowerCase(), { sites, cold, ctx });
  if (query.get('format') === 'csv') return csvFile('websites', WEBSITE_COLUMNS, personLines(chosenWebsites(sites, query, user).list));
  if (view === 'requests') return html(requestsPage({ requests, sites, cold, plans, ctx }));
  if (view === 'team') return owner ? html(teamPage({ team, ctx })) : html(ownersOnly(ctx), 403);
  if (view === 'settings') return owner ? showSettings(query.get('of') === 'emails' ? 'cold' : partOf(query.get('of')), query.get('edit'), ctx) : html(ownersOnly(ctx), 403);
  if (query.get('site')) return showSite(sites, query.get('site'), ctx);
  // These were pages of their own before. Saved links to them still work.
  if (view === 'results') return go('/admin?view=outcomes');
  if (view === 'enquiries') return go('/admin?who=filled');
  if (view === 'add') return html(addPage({ ctx }));
  return html(websitesPage({ sites, query, alerts: await alerts(owner), waiting: otherWork(requests, ctx), ctx }));
}

// ---------- Changes ----------

// A form the team must correct. Shown again with what they typed.
class Refused extends Error {
  constructor(form, message, seen = null) { super(message); this.form = form; this.seen = seen; }
}

// someone: false when the whole person may be left out, as for a new website.
function person(form, id, { emailNeeded = false, someone = true } = {}) {
  const p = { name: clean(form.get('name'), 100), role: clean(form.get('role'), 60), email: clean(form.get('email'), 200), phone: clean(form.get('phone'), 20) };
  if (someone && !p.name) throw new Refused(id, 'Enter a name.');
  if ((p.email || emailNeeded) && !isEmail(p.email)) throw new Refused(id, 'Enter a valid email address.');
  if (p.phone && !validPhone(p.phone)) throw new Refused(id, PHONE_HELP);
  if (someone && !p.email && !p.phone) throw new Refused(id, 'Enter a phone number or an email address.');
  return p;
}
function webHost(typed, id) {
  const host = siteKey(clean(typed, 200));
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^[\d.]+$/.test(host)) throw new Refused(id, 'Enter a website address, such as clientwebsite.com.');
  return host;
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
    const back = String(form.get('back') || '');
    return back ? `/admin?show=${encodeURIComponent(back)}&ok=call&done=${encodeURIComponent(site.host)}` : onSite(site.host, 'call');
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
  // Sends the summary email with the PDF. No button uses it now: the team sends the email from Gmail.
  async 'summary-send'({ form, user, site }) {
    const to = clean(form.get('to'), 200);
    // 'new': there was no contact when the page was opened. A second tap finds the one the first tap saved.
    const isNew = form.get('person') === 'new';
    let p = [...site.leads, ...site.contacts].find((x) => (isNew ? (x.email || '').toLowerCase() === to.toLowerCase() : personKey(site, x) === form.get('person')));
    if ((!p && !isNew) || site.archived) return null;
    const no = (why) => { throw new Refused('summary', why); };
    const subject = clean(form.get('subject'), 200).replace(/\s+/g, ' ');
    const body = clean(form.get('body'), 4000).replace(/\r\n?/g, '\n');
    const draft = String(form.get('draft') || '');
    if (!isEmail(to)) no('Enter one valid email address.');
    if (!subject || !body) no('Fill in the subject and the message.');
    if (leftover(`${subject} ${body}`)) no(`Replace ${leftover(`${subject} ${body}`)} with the right words first.`);
    if (!/^[0-9a-f-]{36}$/.test(draft)) no('Please check the email and press Send again.');
    if (!await mailOn()) no('Emails are off, so nothing was sent.');
    const result = await resultOf(site);
    if (!Array.isArray(result?.findings)) no('There is no report for this website yet, so nothing was sent.');
    if (!await hit('summary-send', 60, 3_600_000)) no('That is a lot of emails. Please wait an hour. Nothing was sent.');
    if (!p) {
      // Two taps at the same moment must not save two contacts and send two emails.
      const once = `summary-new-${draft}`;
      if (!await claimMail({ id: once, leadId: null, to, subject, html: '' })) return onSite(site.host, 'summary-twice');
      await mailSent(once);
      const { lastInsertRowid } = await addContact({ host: site.host, name: FRONT_DESK, role: '', email: to, phone: '', author: user });
      p = { id: Number(lastInsertRowid) };
    }
    const isLead = site.leads.includes(p);
    const mailId = isLead ? `summary-${draft}` : `${contactMail(p.id)}${draft}`;
    const html = letterHtml(body);
    // A second tap, or a page that was sent before and opened again with the Back button.
    if (!await claimMail({ id: mailId, leadId: isLead ? p.id : null, to, subject, html })) return onSite(site.host, 'summary-twice');
    try {
      const { reportPdf } = await import('../../lib/report.js');
      const content = await reportPdf(result, { kind: 'summary', speed: await speedOf(site, result), shots: await shotsFor(result) })
        .catch((error) => { console.error('Summary PDF:', error.message); throw new Error('The PDF could not be made, so nothing was sent. Please try again in a minute.'); });
      const name = `dpdp-summary-${hostOf(result.finalUrl).replace(/[^a-z0-9.-]/gi, '')}.pdf`;
      await sendMailNow({ to, subject, html, text: body, mailId, from: BRAND.legalName, replyTo: answersTo(await settings()), attachment: { name, type: 'application/pdf', content: Buffer.from(content) } });
    } catch (error) {
      console.error('Summary email:', error.message);
      await mailFailed(mailId, error.message);
      await mailDropped(mailId);
      if (error.unsure) no('We could not confirm that the email went out. Look in the Sent folder of the sending account before you try again.');
      no(/^(We|Google|The) /.test(error.message) ? error.message : 'The email could not be sent. Please try again in a minute.');
    }
    // It is on its way: a problem with the record must not look like a failed email.
    try {
      await mailSent(mailId);
      if (!isLead) await addNote(site.host, 'Summary report sent by email.', { author: user, kind: 'log' });
    } catch (error) { console.error('Email record failed:', error.message); }
    return onSite(site.host, 'summary-sent');
  },
  async 'speed-test'({ site }) {
    const no = (why) => { throw new Refused('speed', why); };
    if (!speedOn()) no('Speed tests are not set up yet.');
    if (!await hit('speed-test', 60, 3_600_000)) no('That is a lot of speed tests. Please wait an hour.');
    const result = await resultOf(site);
    const speed = await runSpeed(result?.finalUrl || `https://${site.host}`, { force: true });
    if (!speed) no('This website is being tested right now. Open this page again in a minute.');
    if (speed.failed) no(`${WHY[speed.failed] || WHY.other} You can try again later.`);
    return onSite(site.host, 'speed&tab=details');
  },
  async 'note-edit'({ form, site, id }) {
    const note = clean(form.get('note'), 1000);
    if (!note) throw new Refused(`note-${id}`, 'Write something in the note.');
    await updateNote(id, site.host, note);
    return onSite(site.host, 'note&tab=details');
  },
  async 'note-delete'({ site, id }) {
    await deleteNote(id, site.host);
    return onSite(site.host, 'deleted-note&tab=details');
  },
  async 'contact-edit'({ form, site, id }) {
    await updateContact(id, site.host, person(form, `contact-${id}`));
    return onSite(site.host, 'contact');
  },
  async 'contact-delete'({ site, id }) {
    await deleteContact(id, site.host);
    return await stillThere(site.host) ? onSite(site.host, 'deleted-contact') : '/admin?ok=deleted-contact';
  },
  async 'lead-edit'({ form, site, id }) {
    if (!site.leads.some((l) => l.id === id)) return null;
    await updateLead(id, person(form, `enquiry-${id}`, { emailNeeded: true }));
    return onSite(site.host, 'lead');
  },
  async 'lead-delete'({ site, id }) {
    if (!site.leads.some((l) => l.id === id)) return null;
    await deleteLead(id);
    // Notes can hold the person's details, so they go with a website's last enquiry.
    if (site.leads.length === 1) await deleteNotesFor(site.host);
    return await stillThere(site.host) ? onSite(site.host, 'deleted-lead') : '/admin?ok=deleted-lead';
  },
  // Moves it to the Archive. Nothing is lost, and it comes back by itself when someone checks it again.
  async 'site-delete'({ form, site, user }) {
    if (!site.archived) await archiveSite({ host: site.host, status: site.status, nextCall: site.nextCall, owner: site.owner, leadIds: site.leads.map((l) => l.id), by: user });
    const back = String(form.get('back') || '');
    return `/admin?${back && back !== 'all' ? `show=${encodeURIComponent(back)}&` : ''}ok=archived&done=${encodeURIComponent(site.host)}`;
  },
  async 'site-restore'({ site, user }) {
    await unarchiveSite(site.host, 'brought back by the team', { by: user, keepDay: true });
    return onSite(site.host, 'restored');
  },
  // For good, and only from the Archive.
  async 'archive-delete'({ site }) {
    if (!site.archived) return null;
    for (const l of site.leads) await deleteLead(l.id);
    await deleteSite(site.host, site.scans.map((s) => s.id));
    return '/admin?show=hidden&ok=deleted-site';
  },
};
const stillThere = async (host) => (await loadSites()).some((s) => s.host === host);

const OTHER_CHANGES = {
  // A website added by hand. Only its address is needed. It gets the same check as on the public page.
  async 'site-add'({ form, user }) {
    const typed = clean(form.get('host'), 200);
    webHost(typed, 'site-new');
    const p = person(form, 'site-new', { someone: false });
    const reachable = Boolean(p.phone || p.email);
    if (busy()) throw new Refused('site-new', 'Two other websites are being checked right now. Please try again in a minute.');
    if (!await hit('team-check', 60, 3_600_000)) throw new Refused('site-new', 'That is a lot of checks. Please wait an hour.');
    let result;
    let failed;
    try { ({ result } = await audit(typed)); } catch (error) {
      if (!error?.visitor) console.error('Check from the admin:', error);
      // A wrong address is corrected first. A website that only blocks our check is still a person to call.
      if (!reachable || (error?.visitor && (!error.review || error.kind === 'notfound'))) {
        const seen = error?.visitor && error.review ? { kind: error.kind, status: error.status, guard: error.guard, host: homeUrl(typed).hostname } : null;
        throw new Refused('site-new', error?.visitor ? error.message : 'Our checker hit a problem. Nothing was saved. Please try again in a minute.', seen);
      }
      failed = reasonOf(error);
    }
    // The address it really opens at, which can differ from what was typed.
    const host = siteKey(result?.finalUrl || typed);
    if (reachable) await addContact({ host, ...p, name: p.name || FRONT_DESK, author: user });
    else if (p.name || p.role) await addNote(host, `Contact: ${[p.name, p.role].filter(Boolean).join(', ')}. No phone number or email yet.`, { author: user });
    await unarchiveSite(host, 'it was added again', { by: user, keepDay: true });
    if (failed) await addNote(host, `Our check could not be done: ${failed}.`, { author: user, kind: 'log' });
    else {
      const test = runSpeed(result.finalUrl).catch((error) => console.error('Speed test:', error.message));
      later(() => test);
      later(() => shotsFor(result));
    }
    return onSite(host, failed ? 'added-only' : 'added');
  },
  async 'contact-add'({ form, user }) {
    const id = 'contact-new';
    const host = webHost(form.get('host'), id);
    await addContact({ host, ...person(form, id), author: user });
    await unarchiveSite(host, 'a contact was added', { by: user, keepDay: true });
    return onSite(host, 'contact');
  },
  async 'request-done'({ id, user }) { await finishRequest(id, user); return '/admin?view=requests&ok=answered'; },
  async 'request-open'({ id }) { await finishRequest(id, null); return '/admin?view=requests&ok=reopened'; },
  async 'request-delete'({ id }) { await deleteRequest(id); return '/admin?view=requests&ok=deleted-request'; },
};

// Changes to a cold email lead. Each gets the lead and returns the address to show next.
const onLead = (email, ok) => `/admin?lead=${encodeURIComponent(email)}&ok=${ok}`;
// Saves the work on a lead and tells Instantly when the status is a different one there.
async function saveLeadWork(l, changes) {
  const status = changes.status ?? l.status;
  const moved = COLD[status].remote !== COLD[l.status].remote;
  await updateCold(l.email, { ...changes, ...milestones(l, status), ...(status !== l.status && { updated: new Date().toISOString() }), ...(moved && { push: 1 }) });
  return !moved || pushStatus({ ...l, status });
}
const LEAD_CHANGES = {
  async 'cold-call'({ form, user, lead: l }) {
    const note = clean(form.get('note'), 1000);
    const outcome = String(form.get('outcome'));
    if (outcome === 'note') {
      if (!note) throw new Refused('cold-call', 'Write a note first.');
      await addNote(noteKey(l.email), note, { author: user });
      return onLead(l.email, 'note');
    }
    if (!Object.hasOwn(COLD_OUTCOMES, outcome)) throw new Refused('cold-call', 'Choose how it went.');
    const day = callDay(form, 'cold-call');
    if (COLD_OUTCOMES[outcome].date && !day) throw new Refused('cold-call', 'Choose the meeting date first.');
    const after = afterContact(outcome, l.status, day);
    const told = await saveLeadWork(l, { status: after.status, next_call: after.nextCall, owner: l.owner || user, touched: new Date().toISOString(), answered_at: l.answered_at || new Date().toISOString() });
    if (note) await addNote(noteKey(l.email), note, { author: user });
    await addNote(noteKey(l.email), `Result: ${COLD_OUTCOMES[outcome].label}.${after.nextCall ? ` ${outcome === 'meeting' ? 'Meeting' : 'Next call'} ${dayText(after.nextCall)}.` : ''}`, { author: user, kind: 'log' });
    const back = String(form.get('back') || '');
    return back && told ? `/admin?view=cold&show=${encodeURIComponent(back)}&ok=call&did=${encodeURIComponent(l.email)}` : onLead(l.email, told ? 'call' : 'later');
  },
  // One tap in the list, for someone who was answered from another phone or mailbox.
  async 'cold-answered'({ user, lead: l }) {
    const now = new Date().toISOString();
    const open = l.status === 'new' || l.status === 'contacted';
    const told = await saveLeadWork(l, { status: l.status === 'new' ? 'contacted' : l.status, ...(open && { next_call: afterContact('callback', l.status).nextCall }), owner: l.owner || user, touched: now, answered_at: l.answered_at || now });
    await addNote(noteKey(l.email), 'Marked as already answered.', { author: user, kind: 'log' });
    return `/admin?view=cold&show=answer&done=${encodeURIComponent(l.email)}${told ? '' : '&ok=later'}`;
  },
  async 'cold-unanswered'({ user, lead: l }) {
    const first = l.touched && l.answered_at === l.touched; // the tap was the first thing we did for them
    await saveLeadWork(l, { touched: '', next_call: '', ...(first && { answered_at: '', ...(l.status === 'contacted' && { status: 'new' }), ...(l.owner === user && { owner: '' }) }) });
    await addNote(noteKey(l.email), 'Not answered yet: the tap was undone.', { author: user, kind: 'log' });
    return '/admin?view=cold&show=answer';
  },
  async 'cold-edit'({ form, user, lead: l }) {
    const status = String(form.get('status'));
    if (!Object.hasOwn(COLD, status)) throw new Refused('cold-edit', 'Choose a status.');
    const day = callDay(form, 'cold-edit', l.next_call);
    const owner = clean(form.get('owner'), 40).replace(/\s+/g, ' ');
    const typedValue = clean(form.get('value'), 16).replace(/[₹,\s]/g, '');
    if (typedValue && !(/^\d{1,10}$/.test(typedValue) && Number(typedValue) <= 2_000_000_000)) throw new Refused('cold-edit', 'Enter the value in numbers only, such as 150000.');
    const value = Number(typedValue) || null;
    // Choosing another status means someone dealt with this lead.
    const now = new Date().toISOString();
    const told = await saveLeadWork(l, { status, next_call: day, owner, value, ...(status !== l.status && status !== 'new' && { touched: now, answered_at: l.answered_at || now }) });
    const changes = [
      status !== l.status && `Status: ${COLD[l.status].label} to ${COLD[status].label}.`,
      day !== l.next_call && (day ? `Next call or meeting ${dayText(day)}.` : 'Next call removed.'),
      owner !== l.owner && (owner ? `Looked after by ${owner}.` : 'Nobody looks after this lead now.'),
      value !== (l.value || null) && (value ? `Deal value ${rupees(value)}.` : 'Deal value removed.'),
    ].filter(Boolean);
    if (changes.length) await addNote(noteKey(l.email), changes.join(' '), { author: user, kind: 'log' });
    return onLead(l.email, told ? 'followup' : 'later');
  },
  async 'cold-person'({ form, lead: l }) {
    const p = { name: clean(form.get('name'), 100), phone: clean(form.get('phone'), 20), role: clean(form.get('role'), 100), company: clean(form.get('company'), 160) };
    if (!p.name) throw new Refused('cold-person', 'Enter a name.');
    if (p.phone && !validPhone(p.phone)) throw new Refused('cold-person', PHONE_HELP);
    await updateCold(l.email, { ...p, phone_from: 'team' });
    return onLead(l.email, 'contact');
  },
  async 'cold-note-edit'({ form, lead: l, id }) {
    const note = clean(form.get('note'), 1000);
    if (!note) throw new Refused(`note-${id}`, 'Write something in the note.');
    await updateNote(id, noteKey(l.email), note);
    return onLead(l.email, 'note');
  },
  async 'cold-note-delete'({ lead: l, id }) { await deleteNote(id, noteKey(l.email)); return onLead(l.email, 'deleted-note'); },
  async 'cold-delete'({ lead: l }) { await removeCold(l.email); return '/admin?view=cold&ok=deleted-cold'; },
};

// Changes to someone who planned a campaign on the cold email page.
const onPlan = (id, ok) => `/admin?plan=${id}&ok=${ok}`;
const PLAN_CHANGES = {
  async 'plan-call'({ form, user, plan: p }) {
    const note = clean(form.get('note'), 1000);
    const outcome = String(form.get('outcome'));
    if (outcome === 'note') {
      if (!note) throw new Refused('plan-call', 'Write a note first.');
      await addNote(planKey(p.id), note, { author: user });
      return onPlan(p.id, 'note');
    }
    if (!Object.hasOwn(OUTCOMES, outcome)) throw new Refused('plan-call', 'Choose how the call went.');
    const after = afterCall(outcome, p.status, callDay(form, 'plan-call'));
    await saveFollowup({ host: planKey(p.id), ...after, owner: p.owner || user });
    if (note) await addNote(planKey(p.id), note, { author: user });
    await addNote(planKey(p.id), `${callLine(outcome)}${after.nextCall ? ` Next call ${dayText(after.nextCall)}.` : ''}`, { author: user, kind: 'log' });
    const back = String(form.get('back') || '');
    return back ? `/admin?view=plans&show=${encodeURIComponent(back)}&ok=call&did=${p.id}` : onPlan(p.id, 'call');
  },
  async 'plan-person'({ form, plan: p }) {
    await updateLead(p.id, person(form, 'plan-person', { emailNeeded: true }));
    return onPlan(p.id, 'contact');
  },
  async 'plan-note-edit'({ form, plan: p, id }) {
    const note = clean(form.get('note'), 1000);
    if (!note) throw new Refused(`note-${id}`, 'Write something in the note.');
    await updateNote(id, planKey(p.id), note);
    return onPlan(p.id, 'note');
  },
  async 'plan-note-delete'({ plan: p, id }) { await deleteNote(id, planKey(p.id)); return onPlan(p.id, 'deleted-note'); },
  async 'plan-delete'({ plan: p }) { await deletePlan(p.id); return '/admin?view=plans&ok=deleted-plan'; },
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

// The Settings page, also only for owners. part is 'dpdp', 'plans' or 'cold'.
const OF = { plans: '&of=plans', cold: '&of=emails' };
const partOf = (of) => ({ plans: 'plans', cold: 'cold' }[of] || 'dpdp');
const onSettings = (part, ok, edit = '') => `/admin?view=settings${OF[part] || ''}${edit && `&edit=${edit}`}&ok=${ok}`;
const mailWords = (form) => ({ subject: clean(form.get('subject'), 200).replace(/\s+/g, ' '), title: clean(form.get('title'), 200).replace(/\s+/g, ' '), body: clean(form.get('body'), 3000).replace(/\r\n?/g, '\n') });
const SETTINGS_CHANGES = {
  async 'settings-mail'({ form, user, id }) {
    const words = mailWords(form);
    if (!words.subject || !words.title || !words.body) throw new Refused('mail', 'Fill in the subject, the heading and the message.');
    const wrong = [...`${words.subject} ${words.title} ${words.body}`.matchAll(/\{([^{}]*)\}/g)].find(([, key]) => !Object.hasOwn(WORDS[id].words, key));
    if (wrong) throw new Refused('mail', `We do not know ${wrong[0]} in this email. ${Object.keys(WORDS[id].words).length ? `You can use ${Object.keys(WORDS[id].words).map((k) => `{${k}}`).join(', ')}.` : 'Nothing can be filled in here.'}`);
    const same = ['subject', 'title', 'body'].every((k) => words[k] === WORDS[id][k]);
    await keepSetting(`mail:${id}`, { on: form.get('on') === '1', ...(!same && words) }, user);
    return onSettings(WORDS[id].part, 'settings', id);
  },
  // The On and Off switch in the list. The words stay as they are.
  async 'settings-switch'({ form, user, id, all }) {
    const on = form.get('on') === '1';
    const { subject, title, body } = all[`mail:${id}`] || {};
    await keepSetting(`mail:${id}`, { on, ...(subject && { subject, title, body }) }, user);
    return onSettings(WORDS[id].part, on ? 'started' : 'stopped');
  },
  async 'settings-original'({ user, id, all }) {
    if (isOn(all, id)) await forgetSetting(`mail:${id}`);
    else await keepSetting(`mail:${id}`, { on: false }, user);
    return onSettings(WORDS[id].part, 'original', id);
  },
  async 'settings-people'({ form, user, part }) {
    // One box for each person. A box may also hold several, with commas between them.
    const listed = (name) => { const list = [...new Set(form.getAll(name).join(',').toLowerCase().split(/[\s,;]+/).filter(Boolean))]; form.set(name, list.join(', ')); return list; };
    const alertTo = listed('alertTo'); // all of them are shown again when something is wrong
    const answers = listed('replyTo');
    if (alertTo.length > MOST_ALERTS || answers.length > MOST_ALERTS) throw new Refused('people', `You can add up to ${MOST_ALERTS} addresses in each list.`);
    const wrong = [...alertTo, ...answers].find((a) => !isEmail(a));
    if (wrong) throw new Refused('people', `${wrong} is not a valid email address.`);
    // Empty replies: the address in lib/brand.js, as before.
    await keepSetting(`people:${part}`, { alertTo: alertTo.join(', '), ...(part === 'dpdp' && { replyTo: answers.join(', ') }) }, user);
    return onSettings(part, 'settings');
  },
  async 'settings-sender'({ form, user, part, all }) {
    const method = String(form.get('method'));
    if ((method === 'same' && part !== 'dpdp') || (method === 'script' && scriptOn())) {
      await keepSetting(`send:${part}`, { method }, user);
      return onSettings(part, 'settings');
    }
    if (method !== 'gmail' && method !== 'smtp') throw new Refused('sender', 'Choose how we send.');
    const address = clean(form.get('address'), 200).toLowerCase();
    if (!isEmail(address)) throw new Refused('sender', 'Enter a valid email address.');
    const s = { method, address, name: clean(form.get('name'), 60).replace(/\s+/g, ' ') || 'IKF', ...(method === 'gmail' ? { ...GMAIL, user: address } : { host: clean(form.get('server'), 200).toLowerCase(), port: Number(form.get('port')), user: clean(form.get('user'), 200) || address }) };
    const test = (process.env.ALLOW_PRIVATE_HOSTS || '').split(',').includes(`${s.host}:${s.port}`); // our own tests
    if (!test && (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s.host) || /\.(local|localhost|internal)$/.test(s.host))) throw new Refused('sender', 'Enter the server name, such as smtp.yourcompany.com.');
    if (!test && s.port !== 465 && s.port !== 587) throw new Refused('sender', 'Choose port 465 or 587.');
    const typedPassword = String(form.get('password') ?? '').trim().slice(0, 200);
    const old = all[`send:${part}`];
    // A saved password is only used again for the same account on the same server.
    const kept = old?.secret && old.host === s.host && old.user === s.user ? unlock(old.secret) : '';
    const password = (method === 'gmail' ? typedPassword.replace(/\s/g, '') : typedPassword) || kept;
    if (!password) throw new Refused('sender', method === 'gmail' ? 'Enter the app password.' : 'Enter the password.');
    const why = await tryMailbox({ ...s, password });
    if (why) throw new Refused('sender', `${why} Nothing was changed.`);
    await keepSetting(`send:${part}`, { ...s, secret: lock(password) }, user);
    return onSettings(part, 'settings');
  },
  async 'settings-test'({ part, id, email, all }) {
    if (!senderOf(all, part)) throw new Refused('people', 'Choose the account emails go out from first.');
    if (!await hit('settings-test', 20, 3_600_000)) throw new Refused(id ? 'mail' : 'people', 'That is a lot of tests. Please wait an hour.');
    try {
      if (id) await sendMailNow({ to: email, part, ...exampleEmail(id, wordsOf(all, id)) });
      else await sendMailNow({ to: email, part, ...testEmail(PARTS[part]) });
    } catch (error) {
      console.error('Test email:', error.message);
      throw new Refused(id ? 'mail' : 'people', `The test email could not be sent. ${/^(Google|We|The email) /.test(error.message) ? error.message : 'Please try again in a minute.'}`);
    }
    return onSettings(part, 'tested', id);
  },
};
// The two emails with the summary report. Only words that differ from ours are kept.
async function changeSummary(kind, form, ctx, id) {
  const { key, chat, part = 'dpdp', subject: ourSubject = '', body: ourBody } = LETTERS[id];
  const { subject, body } = mailWords(form); // a WhatsApp message has no subject
  if (kind === 'settings-preview') return Response.json(exampleSummary(id, { subject, body }), { headers: { 'Cache-Control': 'no-store' } });
  const original = async (ok) => { await forgetSetting(key); return go(onSettings(part, ok, id)); };
  if (kind === 'settings-summary-original') return original('original');
  if (kind !== 'settings-summary') return null;
  const places = placesOf(id);
  const wrong = [...`${subject} ${body}`.matchAll(/\{([^{}]*)\}/g)].find(([, word]) => !Object.hasOwn(places, word));
  const why = !body || (!chat && !subject) ? (chat ? 'Fill in the message.' : 'Fill in the subject and the message.') : wrong ? `We do not know ${wrong[0]} in this ${chat ? 'message' : 'email'}. You can use ${Object.keys(places).map((k) => `{${k}}`).join(', ')}.` : '';
  if (why) return showSettings(part, id, { ...ctx, bad: refusal(new Refused('mail', why), form) }, 422);
  if (subject === ourSubject && body === ourBody) return original('settings');
  await keepSetting(key, chat ? { body } : { subject, body }, ctx.user);
  return go(onSettings(part, 'settings', id));
}
async function changeSettings(kind, form, ctx) {
  const id = String(form.get('id') || '');
  if (Object.hasOwn(LETTERS, id)) return changeSummary(kind, form, ctx, id);
  const needsId = /-(mail|original|preview|switch)$/.test(kind);
  if ((needsId || id) && !Object.hasOwn(WORDS, id)) return null;
  const part = id ? WORDS[id].part : partOf(form.get('of'));
  if (kind === 'settings-preview') {
    const { subject, html: body } = exampleEmail(id, { ...WORDS[id], ...mailWords(form) });
    return Response.json({ subject, html: body }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (!Object.hasOwn(SETTINGS_CHANGES, kind)) return null;
  try {
    const next = await SETTINGS_CHANGES[kind]({ form, user: ctx.user, email: ctx.email, id, part, all: await settings({ fresh: true }) });
    sendAfter(); // emails that waited for a working account
    return go(next);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    const bad = refusal(error, form);
    delete bad.values.password;
    if (kind === 'settings-test') bad.values = null;
    return showSettings(part, error.form === 'mail' ? id : error.form === 'sender' ? 'sender' : '', { ...ctx, bad }, 422);
  }
}

const refusal = (error, form) => ({ form: error.form, message: error.message, seen: error.seen, values: Object.fromEntries([...form].map(([k, v]) => [k, String(v)])) });

async function change(form, { name: user, owner, email: mine }, origin) {
  const kind = String(form.get('kind'));
  const id = Number(form.get('id'));
  const host = siteKey(clean(form.get('host'), 200));
  const [sites, requests, team, cold, plans] = await Promise.all([loadSites(), listRequests(), owner ? listTeam() : [], loadCold(), loadPlans()]);
  const ctx = { origin, user, owner, email: mine, counts: menuCounts(sites, requests, team, coldWaiting(cold), plansWaiting(plans)) };
  const site = sites.find((s) => s.host === host);
  const gone = () => html(messagePage('That is not here any more', 'Someone may have deleted it. Nothing was changed.', ctx), 404);

  if (Object.hasOwn(TEAM_CHANGES, kind)) {
    if (!owner) return html(ownersOnly(ctx), 403);
    const next = await changeTeam(kind, form, user);
    return next ? go(next) : gone();
  }
  if (kind.startsWith('settings-')) return owner ? await changeSettings(kind, form, ctx) || gone() : html(ownersOnly(ctx), 403);
  if (kind.endsWith('-delete') && !owner) return html(ownersOnly(ctx), 403);
  if (kind === 'cold-sync') {
    const state = await syncCold();
    sendAfter();
    return go(`/admin?view=cold${state && !state.error ? '&ok=synced' : ''}`);
  }
  if (Object.hasOwn(LEAD_CHANGES, kind)) {
    const email = clean(form.get('email'), 200).toLowerCase();
    const lead = await getCold(email);
    if (!lead || (kind.startsWith('cold-note-') && !(Number.isSafeInteger(id) && id > 0))) return gone();
    if (kind.endsWith('-delete') && form.get('sure') !== '1') return html(confirmPage(form, `/admin?lead=${encodeURIComponent(email)}`, ctx));
    try { return go(await LEAD_CHANGES[kind]({ form, user, lead, id })); } catch (error) {
      if (!(error instanceof Refused)) throw error;
      return showLead(email, { sites, cold, ctx: { ...ctx, bad: refusal(error, form) } }, 422);
    }
  }
  if (kind === 'audited-delete') {
    if (!(await loadAudited(plans)).some((s) => s.host === host && s.visits.length)) return gone();
    if (form.get('sure') !== '1') return html(confirmPage(form, `/admin?audited=${encodeURIComponent(host)}`, ctx));
    await deleteAudited(host);
    return go('/admin?view=audited&ok=deleted-audited');
  }
  if (Object.hasOwn(PLAN_CHANGES, kind)) {
    const plan = plans.find((p) => String(p.id) === form.get('plan'));
    if (!plan || (kind.startsWith('plan-note-') && !(Number.isSafeInteger(id) && id > 0))) return gone();
    if (kind.endsWith('-delete') && form.get('sure') !== '1') return html(confirmPage(form, `/admin?plan=${plan.id}`, ctx));
    try { return go(await PLAN_CHANGES[kind]({ form, user, plan, id })); } catch (error) {
      if (!(error instanceof Refused)) throw error;
      return showPlan(plan.id, { plans, ctx: { ...ctx, bad: refusal(error, form) } }, 422);
    }
  }
  const task = Object.hasOwn(SITE_CHANGES, kind) ? SITE_CHANGES[kind] : Object.hasOwn(OTHER_CHANGES, kind) ? OTHER_CHANGES[kind] : null;
  if (!task) return html(messagePage('We did not understand that', 'Please go back and try again. Nothing was changed.', ctx), 400);
  if (Object.hasOwn(SITE_CHANGES, kind) && !site) return gone();
  if (/-(edit|delete|done|open)$/.test(kind) && !['site-delete', 'archive-delete'].includes(kind) && !(Number.isSafeInteger(id) && id > 0)) return gone();
  if (kind.endsWith('-delete') && form.get('sure') !== '1') return html(confirmPage(form, site ? `/admin?site=${encodeURIComponent(site.host)}` : '/admin?view=requests', ctx));
  try {
    const next = await task({ form, user, site, id });
    sendAfter();
    return next ? go(next) : gone();
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    const bad = refusal(error, form);
    if (site && error.form !== 'site-new') return showSite(sites, site.host, { ...ctx, bad }, 422);
    // The address comes back as it was checked: the website, without the page that was pasted with it.
    try { const url = homeUrl(bad.values.host); bad.values.host = url.protocol === 'http:' ? url.origin : url.host; } catch { /* not an address: shown as typed */ }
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
    if (me) {
      sendAfter(); // emails that failed earlier go out as soon as the team looks in
      return await show(request, me);
    }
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
    return await change(form, me, new URL(request.url).origin);
  } catch (error) { return failed(error, user || ''); }
}
