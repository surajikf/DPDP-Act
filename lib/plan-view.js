// The Cold email enquiries pages as plain HTML. The enquiries come ready from lib/plans.js.
import { admin, afterCallForm, ago, askButton, callLink, chatCard, dayWords, deleteForm, firstName, hidden, history, letterFields, limitOf, linker, mailState, more, nextBox, page, pick, plural, problem, resultCard, searchTools, tel, typed } from './admin-view.js';
import { icon } from './admin-style.js';
import { withBase } from './base.js';
import { dayText, istText } from './dates.js';
import { whyAsked } from './blocked.js';
import { escapeHtml as e } from './http.js';
import { whatsappLink } from './messages.js';
import { number } from './outreach/campaign.js';
import { COMPANIES } from './outreach/companies.js';
import { PLAN } from './outreach/plan.js';
import { roleName, sectorName } from './outreach/sectors.js';
import { afterCall, OUTCOMES, STATUSES } from './pipeline.js';

const PAGE = 50;
export const planLink = (id, rest = '') => admin(`?plan=${id}${rest}`);
const LOOK = { new: '', called: '', interested: 'won', won: 'won', lost: '' };
const tag = (p) => `<span class="tag ${LOOK[p.status] || ''}">${STATUSES[p.status]}</span>`;
const pdfButton = (p, look = '') => `<a class="btn${look}" href="${withBase(`/api/outreach/pdf/${encodeURIComponent(p.token)}`)}" target="_blank" rel="noopener">Open the proposal PDF</a>`;

const results = (p) => Object.entries(OUTCOMES).map(([id, o]) => {
  const { status, nextCall } = afterCall(id, p.status);
  return [askButton(id, o.label, { title: `Save “${o.label}” for ${p.name}?`, day: nextCall, note: true, will: [
    status === p.status ? `${p.name} stays “${STATUSES[status]}”.` : `${p.name} is marked as “${STATUSES[status]}”.`,
    nextCall ? 'The next call is planned for {day}.' : 'Any planned call is removed, and they leave the to-do list.'] }, 'light'), nextCall ? `Call again ${dayWords(nextCall)}` : 'Finished'];
});

const SHOW = {
  calls: ['To call', (p) => p.next.rank >= 60],
  planned: ['Call planned', (p) => p.next.rank === 20],
  won: ['Became clients', (p) => p.status === 'won'],
  lost: ['Not interested', (p) => p.status === 'lost'],
  every: ['Everyone', () => true],
};
const byNeed = (a, b) => b.next.rank - a.next.rank || (a.next.rank === 100 || a.next.rank === 20 ? a.nextCall.localeCompare(b.nextCall) : b.created.localeCompare(a.created));
// The list as chosen on the page, also used for the CSV.
export function chosenPlans(plans, query) {
  const q = (query.get('q') || '').trim().toLowerCase().slice(0, 100);
  const now = { show: q && query.get('find') ? 'every' : pick(SHOW, query.get('show'), q || !plans.some(SHOW.calls[1]) ? 'every' : 'calls'), q };
  const searched = plans.filter((p) => !q || `${p.name} ${p.email} ${p.phone} ${p.company} ${p.host}`.toLowerCase().includes(q));
  return { now, searched, list: searched.filter(SHOW[now.show][1]).sort(now.show === 'every' ? (a, b) => b.created.localeCompare(a.created) : byNeed) };
}

const RING = 2 * Math.PI * 20;
const ring = (p) => `<svg class="ring" viewBox="0 0 46 46" role="img" aria-label="${number(p.emails)} emails a month"><circle class="rail" cx="23" cy="23" r="20"/><circle cx="23" cy="23" r="20" stroke="#17008a" stroke-linecap="round" stroke-dasharray="${((RING * p.emails) / PLAN.most).toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 23 23)"/><text x="23" y="23.500">${p.emails / 1000}k</text><text class="small-word" x="23" y="33">emails</text></svg>`;
const why = (p) => `<span${p.next.rank === 100 ? ' class="late"' : ''}>${e(p.next.why)}${p.nextCall && p.next.rank ? `: ${e(dayText(p.nextCall))}` : ''}</span>`;
const row = (p, show) => `<li class="row lead">${ring(p)}<div class="who"><a class="name" href="${planLink(p.id)}">${e(p.name)}</a><div class="small">${e(p.company)}</div><div class="muted small">${e(p.host)}</div></div>
  <div class="words"><div class="head-line">${p.status === 'new' ? '' : tag(p)}<span class="small">${p.next.rank ? why(p) : ''}</span></div><p>${number(p.emails)} emails a month · ${e(p.country)}</p><div class="muted small">Sent the form ${e(ago(p.created))}${p.owner ? ` · Looked after by ${e(p.owner)}` : ''}</div></div>
  <div class="go">${p.next.rank >= 60 ? callLink(p, { opens: `after-${p.id}` }) : `<a class="btn light" href="${planLink(p.id)}" aria-label="Open ${e(p.name)}">Open</a>`}</div>${p.next.rank >= 60 ? afterCallForm(`after-${p.id}`, p, { kind: 'plan-call', plan: p.id, back: show }, results(p).map(([b]) => b).join('')) : ''}</li>`;

const saved = (p) => `<span><b>Saved.</b> ${e(p.name)}: ${e(STATUSES[p.status])}${p.nextCall ? `. Call again ${e(dayWords(p.nextCall))}` : ''}.</span>`;

export function plansPage({ plans, query, ctx }) {
  const { now, searched, list } = chosenPlans(plans, query);
  const limit = limitOf(query);
  const shown = list.slice(0, limit);
  const link = linker('plans', now);
  const did = ctx.ok === 'call' && plans.find((p) => String(p.id) === query.get('did'));
  const tabs = Object.keys(SHOW).filter((id) => ['calls', 'every', now.show].includes(id) || searched.some(SHOW[id][1]));
  const empty = !plans.length ? 'No enquiries yet. They appear here when someone sends the form on the cold email page.' : now.show === 'calls' && !now.q ? 'Nobody to call right now. Well done.' : `Nobody here. <a href="${admin('?view=plans&amp;show=every')}">Look in everyone</a>`;
  return page('Cold email enquiries', 'plans', { ...ctx, saved: did ? `${saved(did)}<a href="${planLink(did.id)}">Open or correct it</a>` : '' }, `<div class="head"><h1>Cold email enquiries</h1>${plans.length ? searchTools({ fields: hidden({ view: 'plans', show: now.show }), q: now.q, label: 'Find someone by name, company or phone', hint: 'Name, company or phone', count: 0, picks: '', csv: link({ format: 'csv' }) }) : ''}</div>
    <nav class="tabs" aria-label="Cold email enquiries">${tabs.map((id) => `<a href="${link({ show: id })}"${id === now.show ? ' aria-current="true"' : ''}>${SHOW[id][0]} <b>${searched.filter(SHOW[id][1]).length}</b></a>`).join('')}</nav>
    ${now.q ? `<p class="about">Results for “${e(now.q)}”. <a href="${admin('?view=plans')}">Clear the search</a></p>` : ''}
    ${shown.length ? `<ul class="list panel">${shown.map((p) => row(p, now.show)).join('')}</ul>` : `<div class="panel empty">${empty}</div>`}
    ${more(shown.length, list.length, link({ n: limit + PAGE }))}
    <p class="tail small muted"><a href="${withBase('/cold-email')}" target="_blank" rel="noopener">Open the cold email page</a></p>`);
}

// ---------- One enquiry ----------

// next is who to call after this one.
// drafts are the email and the WhatsApp message, filled in for this person.
export function planPage({ plan: p, notes, mails, drafts, next, ctx }) {
  const { bad } = ctx;
  const id = { plan: p.id };
  const editing = bad?.form === 'plan-person' || (!bad && ctx.part === 'person');
  if (editing) {
    const who = typed(bad, 'plan-person') || p;
    return page(`Correct their details: ${p.name}`, 'plans', ctx, `<p class="back"><a href="${planLink(p.id)}">← Back to ${e(p.name)}</a></p><div class="head"><h1>Correct their details</h1></div>
      <form method="post" action="${admin()}" class="panel pad stack narrow">${hidden({ kind: 'plan-person', ...id })}${problem(bad, 'plan-person')}
        <div><label for="p-name">Name</label><input id="p-name" name="name" value="${e(who.name)}" maxlength="100" required autocomplete="off"></div>
        <div><label for="p-email">Email</label><input id="p-email" name="email" type="email" value="${e(who.email)}" maxlength="200" required autocomplete="off"></div>
        <div><label for="p-phone">Phone (optional)</label><input id="p-phone" name="phone" type="tel" value="${e(who.phone)}" maxlength="20" autocomplete="off"></div><button>Save details</button></form>`);
  }
  const { rank } = p.next;
  const now = rank >= 60;
  const first = firstName(p.name);
  const chat = p.phone ? whatsappLink(p.phone, drafts.chat) : '';
  const main = now ? '' : ' light';
  const actions = `${p.phone ? `<a class="btn${main}" href="${e(tel(p.phone))}" aria-label="Call ${e(p.name)}">${icon('phone')}Call</a>` : ''}<a class="btn${p.phone ? ' light' : main}" href="#email">${icon('mail')}Email</a>${chat ? `<a class="btn light" href="${e(chat)}" target="_blank" rel="noopener noreferrer">${icon('chat')}WhatsApp</a>` : ''}`;
  const title = now ? `1. ${p.phone ? 'Call' : 'Email'} ${e(first)}` : rank ? `${p.phone ? 'Call' : 'Email'} ${e(first)} again ${e(dayWords(p.nextCall))}` : p.status === 'won' ? 'They became a client' : 'They are not interested';
  const text = `${now ? `${why(p)}.` : rank ? 'Nothing to do until then.' : 'Nothing more to do.'}<br>${[p.phone, p.email].filter(Boolean).map(e).join(' · ')}`;
  const links = `<div class="links"><a href="https://${e(p.host)}" target="_blank" rel="noopener noreferrer">Visit website</a><details class="menu choices"><summary>More</summary><div><a href="${planLink(p.id, '&amp;edit=person')}">Correct their details</a>${deleteForm(ctx.owner, { kind: 'plan-delete', ...id }, { title: `Delete ${p.name}?`, text: 'Their details, proposal, emails and notes are removed for good and cannot be brought back.', label: 'Delete this enquiry', look: 'red' })}</div></details></div>`;
  const facts = [['Country', p.country], ['Emails a month', number(p.emails)], ['What they sell', p.offer.charAt(0).toUpperCase() + p.offer.slice(1)], ['Who to write to', p.roles.join(', ')], ['Companies they chose', (p.chosen?.length ? p.chosen : [...new Set(p.people.map((x) => x.company.name))]).join(', ')],
    ['Updates and offers', p.marketing ? 'Agreed' : 'Did not agree. Talk only about this campaign.']];
  const past = [...notes.map((n) => ({ at: n.created, log: n.kind === 'log', who: n.author, note: n })), ...mails.map((m) => ({ at: m.sent_at || m.created, text: `Email “${m.subject}” to ${m.recipient || 'our team'}. ${mailState(m).replace(/\.+$/, '')}.` })),
    { at: p.created, text: 'Sent the form on the cold email page.' }];
  const done = ctx.ok === 'call' ? `${saved(p)}${next ? `<a href="${planLink(next.id)}">Next: ${e(next.name)} →</a>` : '<span>Nobody else is waiting.</span>'}` : '';
  return page(p.name, 'plans', { ...ctx, saved: done }, `<p class="back"><a href="${admin('?view=plans')}">← Back to the list</a></p>
    <div class="head"><div class="person-head"><div><h1>${e(p.name)}</h1><p class="muted">${tag(p)} ${[p.company, `Sent the form ${ago(p.created)}`, p.owner && `Looked after by ${p.owner}`].filter(Boolean).map(e).join(' · ')}</p></div></div>${links}</div>
    ${nextBox({ look: now ? ' main-job' : ' calm main-job', title, text, actions })}
    <div class="gapped">${resultCard({ id: 'plan-call', title: now ? '<span class="wide">2. </span>How did it go?' : 'Did something change?', pin: now, fields: { kind: 'plan-call', ...id }, values: typed(bad, 'plan-call') || {}, bad, results: results(p), dayHint: 'For the next call. Leave it empty to use the day under the button.', noteLabel: 'What did they say?' })}
    <div class="cols"><div class="gapped"><section class="panel pad"><div class="summary-top"><h2>Their campaign</h2><div class="actions">${pdfButton(p)}</div></div><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl></section>
      <section class="panel pad" id="email"><h2>Email their proposal</h2><form class="stack" data-letter>${letterFields(drafts.email, { ctx, words: 'plan' })}</form></section>
      ${chatCard({ phone: p.phone, text: drafts.chat, words: 'whatsapp-plan', ctx })}</div>
      ${history(past, ctx, 'plan-note', id)}</div></div>`);
}

// ---------- Every website that was audited, with or without a form ----------

const auditedLink = (host) => admin(`?audited=${encodeURIComponent(host)}`);
const namesOf = (ids = []) => ids.map((id) => COMPANIES.find((c) => c.domain === id)?.name).filter(Boolean);
const companyNames = (ids) => namesOf(ids).join(', ');
// Three companies to name in the email: those the visitor chose, then those we suggested.
export const examplesFor = ({ visits: [v] }) => (!v || v.blocked ? [] : [...new Set(namesOf([...(v.picked || []), ...(v.companies || [])]))].slice(0, 3));
// Why it could not be read. The words for visitors speak to the owner of the website, so they are turned to the team here.
function reason({ blocked }, host) {
  if (blocked.kind === 'ours') return { title: `Our audit of ${host} did not finish`, why: 'Something went wrong on our side, so this says nothing about the website.' };
  if (blocked.kind === 'unclear') return { title: `${host} does not say clearly what it sells`, why: 'We opened and read the website, but its words did not tell us the field.' };
  const { title, why } = whyAsked(blocked, host);
  return { title, why: why.replace('Your address', 'The address').replace(/ Please check the (spelling|address), or continue below\./, '') };
}
const capital = (text = '') => text.charAt(0).toUpperCase() + text.slice(1);
// How far one visitor got before they left.
function stageOfVisit(v) {
  if (v.blocked) return 'Could not be read';
  if (v.found) return `Saw ${plural(v.found, 'person', 'people')} to write to`;
  return v.picked ? 'Chose companies, but saw no people' : `Saw ${plural(v.companies?.length || 0, 'company', 'companies')} to write to`;
}
const stageOfSite = (s) => (s.plans.length ? 'Sent the form' : stageOfVisit(s.visits[0]));

const FORM = {
  every: ['All websites', () => true],
  unfilled: ['Form not filled', (s) => !s.plans.length],
  filled: ['Form filled', (s) => s.plans.length > 0],
};
export function chosenAudited(audited, query) {
  const q = (query.get('q') || '').trim().toLowerCase().slice(0, 100);
  const now = { show: q && query.get('find') ? 'every' : pick(FORM, query.get('show'), 'every'), q };
  const searched = audited.filter((s) => !q || `${s.host} ${s.name} ${s.plans.map((p) => `${p.name} ${p.email} ${p.phone}`).join(' ')}`.toLowerCase().includes(q));
  return { now, searched, list: searched.filter(FORM[now.show][1]) };
}
// For the CSV: one line for each audit, and one for an enquiry from before audits were kept.
export const auditedLines = (list) => list.flatMap((s) => (s.visits.length ? s.visits : [null]).map((v) => ({
  host: s.host, name: s.name, plans: s.plans, at: v?.created || s.last, stage: v ? stageOfVisit(v) : 'Sent the form', field: v ? sectorName(v.sector) : '', offer: v ? v.offer : s.plans[0].offer, city: v?.city,
  chosen: companyNames(v?.picked), roles: (v?.roles || []).map(roleName).filter(Boolean).join(', '),
})));

export function auditedPage({ audited, query, ctx }) {
  const { now, searched, list } = chosenAudited(audited, query);
  const limit = limitOf(query);
  const shown = list.slice(0, limit);
  const link = linker('audited', now);
  const line = (s) => {
    const [v] = s.visits;
    const [p] = s.plans;
    return `<li class="row audited"><div class="host"><a class="name" href="${auditedLink(s.host)}">${e(s.host)}</a><div class="muted small">Audited ${e(ago(s.last))}${s.visits.length > 1 ? ` · ${s.visits.length} times` : ''}</div></div>
      <div class="who">${p ? `<b>${e(p.name)}</b><div class="muted small">${e(p.phone || p.email)}</div>` : '<span class="muted small">Form not filled</span>'}</div>
      <div class="why small">${e(stageOfSite(s))}<div class="muted">${e(v?.blocked ? reason(v, s.host).title : v ? sectorName(v.sector) : capital(p.offer))}</div></div>
      <div class="go"><a class="btn light" href="${auditedLink(s.host)}" aria-label="Open ${e(s.host)}">Open</a></div></li>`;
  };
  const start = admin('?view=audited');
  return page('Audited websites', 'audited', ctx, `<div class="head"><h1>Audited websites</h1>${audited.length ? searchTools({ fields: hidden({ view: 'audited', show: now.show }), q: now.q, label: 'Find a website, company or person', hint: 'Website, company or name', count: 0, picks: '', csv: link({ format: 'csv' }) }) : ''}</div>
    <nav class="tabs" aria-label="Audited websites">${Object.keys(FORM).map((id) => `<a href="${link({ show: id })}"${id === now.show ? ' aria-current="true"' : ''}>${FORM[id][0]} <b>${searched.filter(FORM[id][1]).length}</b></a>`).join('')}</nav>
    ${now.q ? `<p class="about">Results for “${e(now.q)}”. <a href="${start}">Clear the search</a></p>` : ''}
    ${shown.length ? `<ul class="list panel">${shown.map(line).join('')}</ul>` : `<div class="panel empty">${audited.length ? `Nothing here. <a href="${start}">Show all websites</a>` : 'No websites yet. Every website that someone audits on the cold email page appears here, also when they do not fill in the form.'}</div>`}
    ${more(shown.length, list.length, link({ n: limit + PAGE }))}`);
}

// drafts are the email and the WhatsApp message. Without a form, nobody is filled in as the receiver.
export function auditedSitePage({ site: s, drafts, ctx }) {
  const [v] = s.visits;
  const [p] = s.plans;
  const facts = !v || v.blocked ? [] : [['Field', sectorName(v.sector)], ['What they sell', capital(v.offer)], ['City', v.city], ['Who buys from them', (v.buyers || []).map(sectorName).filter(Boolean).join(', ')],
    ['Companies they chose', companyNames(v.picked)], ['Who to write to', (v.roles || []).map(roleName).filter(Boolean).join(', ')], ['People we found', v.found ? String(v.found) : ''], ['Companies we suggested', companyNames(v.companies)]].filter(([, x]) => x);
  const no = v?.blocked && reason(v, s.host);
  const past = [...s.visits.map((x) => ({ at: x.created, log: true, text: `Website audited. ${stageOfVisit(x)}.${x.told ? ' The visitor chose the field.' : ''}` })), ...s.plans.map((x) => ({ at: x.created, log: true, text: `${x.name} sent the form` }))];
  const remove = s.visits.length ? deleteForm(ctx.owner, { kind: 'audited-delete', host: s.host }, { title: `Delete ${s.host}?`, text: `This removes ${plural(s.visits.length, 'audit')} of this website for good.${p ? ' The enquiry stays.' : ''}`, label: 'Delete this website', look: 'red' }) : '';
  return page(s.host, 'audited', ctx, `<p class="back"><a href="${admin('?view=audited')}">← Back to the list</a></p>
    <div class="head"><div class="person-head"><div><h1>${e(s.host)}</h1><p class="muted">${[s.name, p ? 'Form filled' : 'Form not filled', `Audited ${ago(s.last)}`].filter(Boolean).map(e).join(' · ')}</p></div></div><div class="links"><a href="https://${e(s.host)}" target="_blank" rel="noopener noreferrer">Visit website</a>${remove ? `<details class="menu choices"><summary>More</summary><div>${remove}</div></details>` : ''}</div></div>
    ${p ? nextBox({ look: ' calm', title: `${e(p.name)} sent the form`, text: [p.phone, p.email].filter(Boolean).map(e).join(' · '), actions: `<a class="btn" href="${planLink(p.id)}">Open the enquiry</a>` }) : ''}
    ${no ? nextBox({ look: ' calm', title: e(no.title), text: e(no.why) }) : ''}
    <div class="cols"><div class="gapped"><section class="panel pad" id="email"><h2>${p ? 'Email their proposal' : 'Write an email'}</h2><form class="stack" data-letter>${letterFields(drafts.email, { ctx, words: p ? 'plan' : drafts.letter })}</form></section>
      ${chatCard({ phone: p?.phone || '', text: drafts.chat, words: p ? 'whatsapp-plan' : drafts.letter && 'whatsapp-audited', ctx })}</div>
      <div class="gapped">${facts.length ? `<section class="panel pad"><h2>What the audit showed</h2><dl class="facts">${facts.map(([k, x]) => `<div${x.length > 120 ? ' style="grid-column:1/-1"' : ''}><dt>${k}</dt><dd>${e(x)}</dd></div>`).join('')}</dl></section>` : ''}${history(past, ctx, '', {})}</div></div>`);
}
