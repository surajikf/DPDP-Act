// The admin pages as plain HTML. Data comes in ready from lib/pipeline.js and lib/db.js.
// Every form works without JavaScript; public/admin.js only makes them quicker to use.
// ctx is what every page needs: { counts, user, owner, ok, bad }.
// owner is true for people who may approve others and delete things. ok names the message to show after
// a change. bad holds a form that was refused: { form, message, values }.
import { companies, googleOn, owners } from './admin-auth.js';
import { CSS, icon, logoWhite } from './admin-style.js';
import { CHECK_PATH, withBase } from './base.js';
import { gradeOf, topGaps } from './checks.js';
import { dayText, istDay, istText, monthText } from './dates.js';
import { escapeHtml as e } from './http.js';
import { emailLink, messagesFor, whatsappLink } from './messages.js';
import { aboutThem, headingOf, plainDetail, TAG } from './plain.js';
import { COLOUR, pitchOf } from './report.js';
import { callList, dayFromNow, OUTCOMES, STATUSES, toResearch } from './pipeline.js';

const DAY = 86_400_000;
const PAGE = 50;
export const admin = (query = '') => withBase(`/admin${query}`);
export const siteLink = (host, hash = '') => admin(`?site=${encodeURIComponent(host)}${hash}`);
const reportLink = (token, type) => withBase(`/api/report/${encodeURIComponent(token)}${type ? `?type=${type}` : ''}`);
export const tel = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

// Numbers beside the menu: only things that wait for someone to act.
export const menuCounts = (sites, requests, team, cold) => ({
  today: callList(sites).length, cold,
  requests: requests.filter((r) => !r.done_at).length,
  team: team.filter((p) => p.status === 'waiting').length,
});
// The menu: each parent as [id, name, pages], and its pages as [id, label, address]. Every id
// needs an icon in lib/admin-style.js, and every page a view in app/admin/route.js.
// public/admin-menu.js opens, closes and folds the menu.
const MENU = [
  ['dpdp', 'DPDP', [['today', 'Follow-ups', ''], ['websites', 'Websites', '?view=websites'], ['requests', 'Data requests', '?view=requests']]],
  ['outreach', 'Cold Emails', [['cold', 'Leads', '?view=cold'], ['outcomes', 'Results', '?view=outcomes']]],
];
// A closed parent still shows the page you are on, and how much is waiting inside.
const MENU_CSS = `@media(min-width:761px){${MENU.map(([id]) => `[data-menu=full][data-shut~=${id}] .g-${id} .item:not(:has([aria-current])){display:none}[data-menu=full][data-shut~=${id}] .g-${id} .parent .n{display:block}[data-menu=full][data-shut~=${id}] .g-${id} .arrow{transform:rotate(-45deg)}`).join('')}}`;
// What each number means, shown when you point at it.
const WAITING = { today: (n) => `${plural(n, 'website')} to follow up`, requests: (n) => `${plural(n, 'request')} to answer`, cold: (n) => `${plural(n, 'lead')} to reply to or call`, team: (n) => `${n === 1 ? '1 person asks' : `${n} people ask`} to join` };
// A quick action beside a page, as [label, address].
const QUICK = { websites: ['Add a website', '?view=add'] };
const TEAM = ['team', 'Team', '?view=team']; // for the whole admin, so it has no parent

// What to say after each change.
const DONE = {
  call: 'Call saved.', note: 'Note saved.', followup: 'Follow-up saved.', contact: 'Contact saved.', lead: 'Form details saved.',
  'deleted-note': 'Note deleted.', 'deleted-contact': 'Contact deleted.', 'deleted-lead': 'Form details deleted.', 'deleted-site': 'Website and everything about it deleted.',
  'deleted-request': 'Data request deleted.', answered: 'Marked as answered.', reopened: 'Opened again.', synced: 'Up to date with Instantly.', 'deleted-cold': 'Lead deleted.', later: 'Saved here. Instantly will be updated as soon as it answers.',
  approved: 'Approved. They can sign in now.', removed: 'They cannot open the admin now.',
};

const head = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${e(title)} · DPDP admin</title><style>${CSS}${MENU_CSS}</style><script src="${withBase('/admin-menu.js')}"></script><script src="${withBase('/admin.js')}" defer></script></head>`;

export function page(title, tab, ctx, body) {
  const { counts = {}, user = '', owner, ok } = ctx;
  const number = (id) => (counts[id] ? `<span class="n" title="${WAITING[id](counts[id])}">${counts[id]}</span>` : '');
  const item = ([id, label, query]) => `<div class="item"><a href="${admin(query)}"${id === tab ? ' aria-current="page"' : ''}>${icon(id)}<span class="label">${label}</span>${number(id)}</a>${
    QUICK[id] ? `<a class="plus" href="${admin(QUICK[id][1])}" title="${QUICK[id][0]}" aria-label="${QUICK[id][0]}">${icon('plus')}</a>` : ''}</div>`;
  const group = ([gid, name, items]) => {
    const waiting = items.reduce((sum, [id]) => sum + (counts[id] || 0), 0);
    return `<div class="group g-${gid}"><button type="button" class="parent" data-group="${gid}" aria-expanded="true">${icon(gid)}<span class="label">${name}</span>${waiting ? `<span class="n" title="${waiting} waiting inside">${waiting}</span>` : ''}<i class="arrow" aria-hidden="true"></i></button><div class="kids">${items.map(item).join('')}</div></div>`;
  };
  return `${head(title)}<body><a class="skip" href="#main">Skip to the page</a>
  <header class="side"><div class="top"><a class="brand" href="${admin()}">${logoWhite()}<span>IKF admin</span></a><button type="button" class="fold" aria-label="Close the menu" hidden>${icon('fold')}</button></div><nav aria-label="Admin">${MENU.map(group).join('')}${owner ? `<div class="alone">${item(TEAM)}</div>` : ''}</nav>
    <div class="foot"><p class="who">Signed in as ${e(user)}</p><a class="out" href="${CHECK_PATH}" target="_blank" rel="noopener">${icon('out')}<span class="label">Open the checker</span></a>
    <form method="post" action="${admin()}"><input type="hidden" name="kind" value="logout"><button>${icon('signout')}<span class="label">Sign out</span></button></form></div></header>
  <main id="main" tabindex="-1">${Object.hasOwn(DONE, ok || '') ? `<p class="saved" role="status">${DONE[ok]}</p>` : ''}${body}</main></body></html>`;
}

const GOOGLE_LOGO = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24s.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>';

// The score ring from the reports, complete and ticked.
const RING = '<svg class="seal" viewBox="0 0 300 300" aria-hidden="true"><circle cx="150" cy="150" r="148"/><circle class="score" cx="150" cy="150" r="116"/><path d="M104 153l32 32 62-68"/></svg>';

export const loginPage = ({ next = '/admin', error = '', note = '' } = {}) => `${head(note ? 'Waiting for approval' : 'Sign in')}<body class="login">
  <header class="intro"><div class="logo">${logoWhite()}</div>${RING}
    <div class="pitch"><p class="big">DPDP Compliance Checker</p><p>Every website check, enquiry and client call in one place.</p></div></header>
  <div class="entry"><main><h1>${note ? 'Waiting for approval' : 'Sign in'}</h1>
    ${note ? `<p class="saved" role="status">${e(note)}</p>` : '<p class="muted">For the IKF team. Use your Google account.</p>'}
    ${error ? `<p class="alert" role="alert">${e(error)}</p>` : ''}
    ${googleOn() ? `<a class="google" href="${withBase(`/api/auth/google?next=${encodeURIComponent(next)}`)}">${GOOGLE_LOGO}<span>${note ? 'Sign in again with Google' : 'Sign in with Google'}</span></a>
    ${note ? '' : '<p class="new"><b>New here?</b> Sign in once. Your request goes to the owner, who approves it.</p>'}
    <p class="hint">You stay signed in for 12 hours. On a shared computer, sign out when you finish.</p>`
    : '<p class="alert" role="alert">Sign-in is not set up yet. Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and ADMIN_EMAILS to the settings and restart the app.</p>'}</main>
    <footer><a href="${CHECK_PATH}">Back to the website checker</a><a href="${withBase('/privacy')}">Privacy Policy</a></footer></div></body></html>`;

export const messagePage = (title, text, ctx = {}) => page(title, '', ctx, `<h1>${e(title)}</h1><p>${e(text)}</p><p style="margin-top:18px"><a class="btn" href="${admin()}">Go to Follow-ups</a></p>`);

// ---------- Small parts ----------

// "20 minutes ago" while it is fresh, then the date.
export function ago(iso, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (Number.isNaN(minutes)) return '';
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${plural(minutes, 'minute')} ago`;
  if (minutes < 24 * 60) return `${plural(Math.floor(minutes / 60), 'hour')} ago`;
  return istText(iso);
}
const CIRCLE = 2 * Math.PI * 20;
export const scoreRing = (score, big = false) => `<svg class="ring${big ? ' big' : ''}" viewBox="0 0 46 46" role="img" aria-label="${score == null ? 'No score' : `Score ${e(score)} out of 100`}"><circle class="rail" cx="23" cy="23" r="20"/>${score == null
  ? '<text class="none" x="23" y="26.500">None</text>'
  : `<circle cx="23" cy="23" r="20" stroke="${COLOUR[gradeOf(score)]}" stroke-linecap="round" stroke-dasharray="${((CIRCLE * score) / 100).toFixed(1)} ${CIRCLE.toFixed(1)}" transform="rotate(-90 23 23)"/><text x="23" y="27.800">${e(score)}</text>`}</svg>`;
const statusTag = (s) => `<span class="tag ${e(s.status)}">${e(STATUSES[s.status])}</span>`;

// Call, or an email with the message that fits already filled in.
const contactMain = (p, message) => (p.phone ? `<a class="btn" href="${e(tel(p.phone))}">${icon('phone')}Call ${e(p.phone)}</a>` : `<a class="btn" href="${e(emailLink(p.email, message))}">${icon('mail')}Email ${e(p.name)}</a>`);
const chatButton = (p, message, look = '') => { const link = whatsappLink(p.phone, message.text); return link ? `<a class="btn light${look}" href="${e(link)}" target="_blank" rel="noopener noreferrer">${icon('chat')}WhatsApp</a>` : ''; };
const emailButton = (p, message, look = '') => (p.email ? `<a class="btn light${look}" href="${e(emailLink(p.email, message))}">${icon('mail')}Email</a>` : '');
const contactAll = (p, message) => `${contactMain(p, message)}${chatButton(p, message)}${p.phone ? emailButton(p, message) : ''}`;
function messageList(person, messages) {
  return `<h2 id="messages">Ready-made messages</h2><p class="muted small">For ${e(person.name)}. The text opens filled in, so you can read and change it before you send it.</p>
    <div class="panel">${messages.map((m, i) => `<div class="gap"><details class="msg"${i ? '' : ' open'}><summary>${e(m.label)}${i ? '' : ' <span class="muted small">fits best now</span>'}</summary><p class="text">${e(m.text)}</p>
      <div class="actions">${chatButton(person, m, ' mini')}${emailButton(person, m, ' mini')}<button type="button" class="light mini" data-copy-text="${e(m.text)}" hidden>Copy</button></div></details></div>`).join('')}</div>`;
}
const latestToken = (s) => s.scans[0]?.id || s.leads.find((l) => l.kind !== 'review')?.token || '';
export const more = (shown, total, link) => (total > shown ? `<p><a class="btn light" href="${link}">Show more</a> <span class="muted small">Showing ${shown} of ${total}</span></p>` : '');
export const limitOf = (query) => Math.min(1000, Math.max(PAGE, Number(query.get('n')) || PAGE));
export const linker = (view, now) => (changes) => admin(`?${e(new URLSearchParams(Object.entries({ view, ...now, ...changes }).filter(([, v]) => v && v !== 'all' && v !== 'newest')).toString())}`);
const matches = (s, q) => !q || s.host.includes(q) || [...s.leads, ...s.contacts].some((l) => `${l.name} ${l.email} ${l.phone}`.toLowerCase().includes(q));
const mailState = (m) => (m.status === 'sent' ? `Sent ${istText(m.sent_at)}`
  : m.status === 'dropped' ? `Not sent${m.error ? `: ${m.error}` : ''}`
    : m.error ? `Trying again: ${m.error}`
      : m.send_at && m.send_at > new Date().toISOString() ? `Will be sent ${istText(m.send_at)}` : 'Waiting to be sent');

export const hidden = (fields) => Object.entries(fields).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `<input type="hidden" name="${e(k)}" value="${e(v)}">`).join('');
// Asks before deleting: in a small box on the page, or on its own page without JavaScript.
// Only owners can delete, so nobody else sees the button (app/admin/route.js checks it too).
export const deleteForm = (owner, fields, { title, text, label, yes = 'Delete' }) => (!owner ? '' : `<form method="post" action="${admin()}" data-title="${e(title)}" data-confirm="${e(text)}" data-yes="${e(yes)}">${hidden(fields)}<input type="hidden" name="sure" value="">${
  ['title', 'text', 'yes'].map((k) => `<input type="hidden" name="ask_${k}" value="${e({ title, text, yes }[k])}">`).join('')}<button class="link">${e(label)}</button></form>`);
export const confirmPage = (form, back, ctx) => page('Are you sure?', '', ctx, `<section class="panel pad confirm"><h1>${e(form.get('ask_title') || 'Are you sure?')}</h1><p>${e(form.get('ask_text') || 'This cannot be undone.')}</p>
  <form method="post" action="${admin()}">${hidden({ kind: form.get('kind'), id: form.get('id') ?? undefined, host: form.get('host') ?? undefined, email: form.get('email') ?? undefined, sure: '1' })}<div class="actions"><a class="btn light" href="${e(withBase(back))}">Keep it</a><button class="danger">${e(form.get('ask_yes') || 'Delete')}</button></div></form></section>`);

// Keeps what was typed when a form is refused, and says why next to it.
export const typed = (bad, id) => (bad?.form === id ? bad.values : null);
export const problem = (bad, id) => (bad?.form === id ? `<p class="alert" role="alert" style="margin:0 0 12px">${e(bad.message)}</p>` : '');
const personFields = (id, p, role = true) => `<div class="two">
  <div><label for="${id}-name">Name</label><input id="${id}-name" name="name" value="${e(p.name)}" maxlength="100" autocomplete="off" required></div>
  ${role ? `<div><label for="${id}-role">Role (optional)</label><input id="${id}-role" name="role" value="${e(p.role)}" maxlength="60" autocomplete="off" placeholder="Marketing head"></div>` : ''}
  <div><label for="${id}-phone">Phone${role ? '' : ' (optional)'}</label><input id="${id}-phone" name="phone" type="tel" value="${e(p.phone)}" maxlength="20" autocomplete="off"></div>
  <div><label for="${id}-email">Email</label><input id="${id}-email" name="email" type="email" value="${e(p.email)}" maxlength="200" autocomplete="off"${role ? '' : ' required'}></div></div>`;
export const dateButtons = (field) => `<div class="quick">${[['Tomorrow', 1], ['In 3 days', 3], ['In a week', 7]].map(([label, days]) => `<button type="button" class="light" data-for="${field}" data-day="${dayFromNow(days)}">${label}</button>`).join('')}</div>`;

// ---------- Follow-ups ----------

function callRow(s, user, first = false) {
  const p = s.person;
  const late = s.next.rank === 100;
  const lead = s.leads[0];
  return `<${first ? 'section class="hero" aria-label="Start here"' : 'li class="call"'}>${scoreRing(s.score, first)}<div>
    ${first ? '<div class="kicker">Start here</div>' : ''}<a class="name" href="${siteLink(s.host)}">${e(s.host)}</a>${p ? ` <span class="muted">${e(p.name)}</span>` : ''}
    <div class="why">${late ? `<span class="late">${e(s.next.why)}</span> ${e(dayText(s.nextCall))}` : e(s.next.why)}</div>
    <div class="muted small">${lead ? `Enquired ${e(ago(lead.created))}` : s.scans.length ? `Checked ${e(ago(s.scans[0].created))}` : `Added ${e(ago(s.last))}`}${s.owner ? ` · ${e(s.owner)}` : ''}</div></div>
    <div class="actions">${p ? contactMain(p, messagesFor({ site: s, person: p, user })[0]) : ''}<a class="btn light" href="${siteLink(s.host)}">Open</a></div>
    ${first ? `<form class="after" method="post" action="${admin()}">${hidden({ kind: 'call', host: s.host, back: 'today' })}<span>How did it go?</span>${Object.entries(OUTCOMES).map(([id, o]) => `<button name="outcome" value="${id}">${o.label}</button>`).join('')}</form>` : ''}</${first ? 'section' : 'li'}>`;
}

export function todayPage({ sites, notices, ctx }) {
  const calls = callList(sites);
  const research = toResearch(sites);
  const today = istDay(Date.now());
  const planned = sites.filter((s) => s.nextCall > today && s.next.rank === 20).sort((a, b) => a.nextCall.localeCompare(b.nextCall));
  return page('Follow-ups', 'today', ctx, `${notices}
    <h1>${calls.length ? `${plural(calls.length, 'website')} to follow up` : 'Nobody is waiting for a call'}</h1>
    <p class="muted">${calls.length ? 'The most urgent is first. After a call, tap how it went and the next call is planned for you.' : 'New enquiries and planned calls will appear here.'}</p>
    ${calls.length ? `${callRow(calls[0], ctx.user, true)}${calls.length > 1 ? `<ol class="list panel">${calls.slice(1, 25).map((s) => callRow(s, ctx.user)).join('')}</ol>` : ''}${calls.length > 25 ? `<p class="muted small">And ${calls.length - 25} more. Close or plan some of these to see the rest.</p>` : ''}` : ''}
    ${planned.length ? `<h2>Planned calls</h2><ul class="list panel">${planned.slice(0, 10).map((s) => `<li class="call">${scoreRing(s.score)}<div><a class="name" href="${siteLink(s.host)}">${e(s.host)}</a><div>${e(dayText(s.nextCall))}${s.owner ? ` <span class="muted">${e(s.owner)}</span>` : ''}</div></div>${statusTag(s)}</li>`).join('')}</ul>${planned.length > 10 ? `<p class="muted small">And ${planned.length - 10} later.</p>` : ''}` : ''}
    ${research.length ? `<h2>Worth finding a contact</h2><p class="muted small">These websites were checked, but nobody filled in the form. Find someone, add them, and the website joins your call list.</p>
      <ul class="list panel">${research.slice(0, 8).map((s) => `<li class="call">${scoreRing(s.score)}<div><a class="name" href="${siteLink(s.host)}">${e(s.host)}</a><div>${e(s.next.why)}</div><div class="muted small">Last checked ${e(ago(s.last))}</div></div>
        <div class="actions"><a class="btn light" href="https://${e(s.host)}" target="_blank" rel="noopener noreferrer">Visit</a><a class="btn light" href="${siteLink(s.host, '#contact-new')}">Add contact</a></div></li>`).join('')}</ul>
      ${research.length > 8 ? `<p><a href="${admin('?view=websites&show=unfilled')}">See all websites where the form is not filled</a></p>` : ''}` : ''}
    <h2>Invite someone to check their website</h2>
    <form class="row panel pad" action="${CHECK_PATH}" method="get" target="_blank"><div class="grow"><label for="prospect">Their website</label><input id="prospect" name="site" placeholder="clientwebsite.com" required maxlength="200" autocapitalize="none" spellcheck="false"></div>
      <button type="button" data-copy-from="prospect" data-copy="${CHECK_PATH}?site=" hidden>Copy link</button><button class="light">Open link</button>
    <p class="muted small" style="flex-basis:100%">The link opens the checker with their website filled in. Send it by email or WhatsApp.</p></form>`);
}

// ---------- Websites ----------

const FILTERS = {
  all: ['All', (s) => !s.ours && s.status !== 'ignore'],
  filled: ['Form filled', (s) => !s.ours && s.status !== 'ignore' && s.leads.length > 0],
  unfilled: ['Form not filled', (s) => !s.ours && s.status !== 'ignore' && !s.leads.length],
  active: ['In progress', (s) => s.status === 'called' || s.status === 'interested'],
  closed: ['Won or lost', (s) => s.status === 'won' || s.status === 'lost'],
  mine: ['Mine', (s, user) => Boolean(s.owner) && s.owner.toLowerCase() === user.toLowerCase()],
  hidden: ['Ignored', (s) => s.ours || s.status === 'ignore'],
};
const SORTS = {
  newest: ['Newest first', () => 0],
  low: ['Lowest score first', (a, b) => (a.score ?? 101) - (b.score ?? 101)],
  call: ['Next call first', (a, b) => (a.nextCall || '9').localeCompare(b.nextCall || '9')],
  name: ['Name, A to Z', (a, b) => a.host.localeCompare(b.host)],
};
export const pick = (options, value, fallback) => (Object.hasOwn(options, value || '') ? value : fallback);

// The list as chosen on the page, also used for the CSV.
export function chosenWebsites(sites, query, user) {
  const show = pick(FILTERS, query.get('show'), 'all');
  const sort = pick(SORTS, query.get('sort'), 'newest');
  const q = (query.get('q') || '').trim().toLowerCase().slice(0, 100);
  const searched = sites.filter((s) => matches(s, q));
  return { show, sort, q, searched, list: searched.filter((s) => FILTERS[show][1](s, user)).sort(SORTS[sort][1]) };
}

// Who to call and whether the form was filled: the one thing that tells two websites apart here.
function contactCell(s) {
  const p = s.person;
  const others = s.leads.length + s.contacts.length - 1;
  const form = s.leads.length ? `<span class="form yes">Form filled</span> <span class="muted small">${e(ago(s.leads[0].created))}</span>` : '<span class="form">Form not filled</span>';
  if (!p) return form;
  return `${form}<div><b>${e(p.name)}</b>${s.leads.includes(p) ? '' : ` <span class="muted small">added by ${e(p.author || 'the team')}</span>`}</div><div class="small">${[p.phone && `<a href="${e(tel(p.phone))}">${e(p.phone)}</a>`, p.email && `<a href="mailto:${e(p.email)}">${e(p.email)}</a>`].filter(Boolean).join('<br>')}</div>${others > 0 ? `<a class="small" href="${siteLink(s.host, '#people')}">and ${others} more</a>` : ''}`;
}
// What the team has done or planned. Empty until someone starts, so only real news shows.
function progressCell(s) {
  if (s.ours) return '<span class="muted small">Our own website</span>';
  if (s.status === 'new' && !s.nextCall) return '';
  return `${s.status === 'new' ? '' : statusTag(s)}${s.owner ? ` <span class="muted small">${e(s.owner)}</span>` : ''}${s.nextCall && s.next.rank ? `<div class="small">Next call ${e(dayText(s.nextCall))}</div>` : ''}`;
}

const RESULT_COLUMNS = [['checks', 'Checks'], ['enquiries', 'Forms filled'], ['calls', 'Calls'], ['won', 'Clients won']];

// This month in four numbers, with the last 12 months folded away. months comes newest
// first, from lib/pipeline.js.
function statsHtml(months) {
  const [now, before] = months;
  const total = (key) => months.reduce((n, m) => n + m[key], 0);
  return `<section class="stats panel" aria-label="Results for ${e(monthText(now.month))}"><ul>${RESULT_COLUMNS.map(([key, label]) => `<li><b>${now[key]}</b><span>${label}</span><span class="muted small">${before[key]} in ${e(monthText(before.month).split(' ')[0])}</span></li>`).join('')}</ul>
    <details><summary>${e(monthText(now.month))} so far. See the last 12 months</summary>
      <div class="scroll" tabindex="0" role="region" aria-label="Results month by month"><table class="months"><thead><tr><th scope="col">Month</th>${RESULT_COLUMNS.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${months.map((m) => `<tr><th scope="row">${e(monthText(m.month))}</th>${RESULT_COLUMNS.map(([key]) => `<td${m[key] ? '' : ' class="muted"'}>${m[key]}</td>`).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">All 12 months</th>${RESULT_COLUMNS.map(([key]) => `<td>${total(key)}</td>`).join('')}</tr></tfoot></table></div>
      <p class="muted small">A website checked twice counts as two checks. Calls are the ones your team saved. Our own, ignored and deleted websites are left out.</p></details></section>`;
}

export function websitesPage({ sites, months, query, ctx }) {
  const { show, sort, q, searched, list } = chosenWebsites(sites, query, ctx.user);
  const limit = limitOf(query);
  const link = linker('websites', { show, sort, q });
  const change = (s) => (s.change ? ` <span class="small" style="color:${s.change > 0 ? '#11602f' : '#b42318'}">${s.change > 0 ? 'up' : 'down'} ${Math.abs(s.change)}</span>` : '');
  return page('Websites', 'websites', ctx, `<div class="head"><div style="margin-right:auto"><h1>Websites</h1><p class="muted">Every website that was checked, newest first. If the person filled in the form, their contact details are here too.</p></div>
      <div class="actions"><a class="btn" href="${admin('?view=add')}">Add a website</a>${list.length ? `<a class="btn light" href="${link({ format: 'csv' })}">Download CSV</a>` : ''}</div></div>
    ${q ? '' : statsHtml(months)}
    <form class="row" role="search" style="margin-top:14px" action="${admin()}" method="get">${hidden({ view: 'websites', show: show === 'all' ? '' : show })}
      <div class="grow"><label for="q">Search by website, name, email or phone</label><input id="q" type="search" name="q" value="${e(q)}" maxlength="100"></div>
      <div><label for="sort">Sort</label><select id="sort" name="sort">${Object.entries(SORTS).map(([id, [label]]) => `<option value="${id}"${id === sort ? ' selected' : ''}>${label}</option>`).join('')}</select></div><button>Search</button></form>
    <div class="chips">${Object.entries(FILTERS).map(([id, [label, test]]) => `<a href="${link({ show: id })}"${id === show ? ' aria-current="true"' : ''}>${label} ${searched.filter((s) => test(s, ctx.user)).length}</a>`).join('')}</div>
    ${list.length ? `<ul class="list panel">${list.slice(0, limit).map((s) => `<li class="site">${scoreRing(s.score)}
      <div><a class="name" href="${siteLink(s.host)}">${e(s.host)}</a>${change(s)}<div class="muted small">${s.scans.length ? `Checked ${s.scans.length === 1 ? 'once,' : `${s.scans.length} times, last`} ${e(ago(s.scans[0].created))}` : s.leads.length ? 'Our check could not open it' : 'Added by the team, not checked yet'}</div></div>
      <div>${contactCell(s)}</div><div>${progressCell(s)}</div>
      <div class="actions"><a class="btn light mini" href="${siteLink(s.host)}">Open</a>${latestToken(s) ? `<a class="btn light mini" target="_blank" rel="noopener" href="${reportLink(latestToken(s), 'sales')}" aria-label="Sales PDF for ${e(s.host)}">Sales PDF</a>` : ''}</div></li>`).join('')}</ul>
      ${more(Math.min(limit, list.length), list.length, link({ n: limit + PAGE }))}`
    : `<div class="panel empty">${q ? `Nothing matches “${e(q)}”. <a href="${admin('?view=websites')}">Clear the search</a>` : 'No websites here yet.'}</div>`}`);
}

export function addPage({ ctx }) {
  const p = typed(ctx.bad, 'site-new') || {};
  return page('Add a website', 'websites', ctx, `<h1>Add a website</h1><p class="muted">For someone you found yourself. They join the call list straight away.</p>
    <form method="post" action="${admin()}" class="panel pad stack" style="max-width:620px;margin-top:16px">${hidden({ kind: 'contact-add', form: 'site-new' })}${problem(ctx.bad, 'site-new')}
      <div><label for="new-host">Website</label><input id="new-host" name="host" value="${e(p.host)}" placeholder="clientwebsite.com" maxlength="200" required autocapitalize="none" spellcheck="false" autocomplete="off"></div>
      ${personFields('new', p)}<p class="hint">Add a phone number, an email, or both.</p>
      <div class="actions"><button>Add website</button><a class="btn light" href="${admin('?view=websites')}">Cancel</a></div></form>`);
}

// ---------- One website ----------

function trend(scans) {
  const points = scans.slice(0, 20).reverse();
  if (points.length < 2) return '';
  const x = (i) => 6 + (i * 288) / (points.length - 1);
  const y = (score) => 62 - (score * 54) / 100;
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ');
  return `<h2>Score over time</h2><div class="panel pad"><svg class="trend" viewBox="0 0 300 70" preserveAspectRatio="none" role="img" aria-label="Score over the last ${points.length} checks, from ${e(points[0].score)} to ${e(points.at(-1).score)}">
    <polygon fill="#f0edfb" points="6,62 ${line} 294,62"/><polyline fill="none" stroke="#17008a" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${line}"/></svg>
    <div class="hist"><span class="small">First ${e(points[0].score)}</span><span class="small">Latest <b>${e(points.at(-1).score)}</b></span></div></div>`;
}

// The sandbox stops anything inside an email from running here or opening on this page.
const mailBlock = (m) => `<details><summary><b>${e(m.subject)}</b><br><span class="muted small">To ${m.recipient ? e(m.recipient) : 'the sales team'} · ${e(mailState(m))}</span></summary>
  <iframe sandbox loading="lazy" title="${e(m.subject)}" srcdoc="${e(m.html)}"></iframe></details>`;

// Calls, notes, checks, enquiries and emails in one list, newest first.
function timeline({ site: s, notes, mails, ctx }) {
  return history([
    ...notes.map((n) => ({ at: n.created, log: n.kind === 'log', who: n.author, note: n })),
    ...s.scans.map((x) => ({ at: x.created, log: true, text: `Website checked: score ${x.score}` })),
    ...s.leads.map((l) => ({ at: l.created, log: true, text: l.kind === 'review' ? `${l.name} asked for a manual review` : `${l.name} filled in the form` })),
    ...mails.filter((m) => m.status === 'sent').map((m) => ({ at: m.sent_at, log: true, text: `Email sent to ${m.recipient || 'the sales team'}: ${m.subject}` })),
  ], ctx, 'note', { host: s.host });
}
// Notes and events, newest first. kind and fields say how a note is changed: note-edit or note-delete.
export function history(list, { bad, owner }, kind, fields) {
  const items = list.sort((a, b) => b.at.localeCompare(a.at));
  if (!items.length) return '';
  const row = (x) => {
    const id = x.note && `note-${x.note.id}`;
    const ids = x.note && { id: x.note.id, ...fields };
    const edit = !x.note || (x.log && !owner) ? '' : `<div class="actions" style="align-items:flex-start">${x.log ? '' : `<details class="edit"${typed(bad, id) ? ' open' : ''}><summary>Edit</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: `${kind}-edit`, ...ids })}${problem(bad, id)}<div><label for="${id}-body">Note</label><textarea id="${id}-body" name="note" rows="3" maxlength="1000" required>${e(typed(bad, id)?.note ?? x.note.body)}</textarea></div><button>Save note</button></form></details>`}
      ${deleteForm(owner, { kind: `${kind}-delete`, ...ids }, { title: 'Delete this note?', text: 'It is removed for everyone and cannot be brought back.', label: 'Delete' })}</div>`;
    return `<li${x.log ? ' class="log"' : ''}${id ? ` id="${id}"` : ''}><div class="body">${e(x.note ? x.note.body : x.text)}</div><span class="muted small">${e(istText(x.at))}${x.who ? ` · ${e(x.who)}` : ''}</span>${edit}</li>`;
  };
  return `<h2>History</h2><div class="panel"><ul class="time">${items.slice(0, 12).map(row).join('')}</ul>${items.length > 12 ? `<details style="padding:11px 20px"><summary>Show ${items.length - 12} older</summary><ul class="time" style="padding:6px 0">${items.slice(12, 200).map(row).join('')}</ul></details>` : ''}</div>`;
}

export function sitePage({ site: s, result, notes, mails, owners, ctx }) {
  const { user, bad } = ctx;
  const gaps = topGaps(result?.findings || [], 5);
  const token = latestToken(s);
  const messages = s.person ? messagesFor({ site: s, person: s.person, gap: gaps[0], user }) : [];
  const today = istDay(Date.now());
  const call = typed(bad, 'call') || {};
  const plan = typed(bad, 'followup') || { status: s.status, next_call: s.nextCall, owner: s.owner };

  const contactRow = (c) => {
    const id = `contact-${c.id}`;
    return `<div class="person" id="${id}"><h3>${e(c.name)}</h3><p class="muted small">${c.role ? `${e(c.role)} · ` : ''}Added${c.author ? ` by ${e(c.author)}` : ''} ${e(ago(c.created))}</p>
      <p>${[c.phone && `<a href="${e(tel(c.phone))}">${e(c.phone)}</a>`, c.email && `<a href="mailto:${e(c.email)}">${e(c.email)}</a>`].filter(Boolean).join(' · ')}</p>
      <details class="edit"${typed(bad, id) ? ' open' : ''}><summary>${ctx.owner ? 'Edit or delete' : 'Edit'}</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'contact-edit', id: c.id, host: s.host })}${problem(bad, id)}${personFields(id, typed(bad, id) || c)}<button>Save contact</button></form>
      ${deleteForm(ctx.owner, { kind: 'contact-delete', id: c.id, host: s.host }, { title: `Delete ${c.name}?`, text: 'This contact is removed for everyone and cannot be brought back.', label: 'Delete this contact' })}</details></div>`;
  };
  const enquiry = (l) => {
    const about = mails.filter((m) => Number(m.lead_id) === l.id);
    const sales = about.filter((m) => !m.recipient);
    const id = `enquiry-${l.id}`;
    const last = s.leads.length === 1;
    return `<section class="panel pad" id="${id}" style="margin-bottom:12px"><h3>${e(l.name)}</h3>
      <p class="muted small">${e(istText(l.created))} · ${e(l.priority)}${l.score == null ? '' : ` · score ${e(l.score)}`}</p>
      <p>${l.phone ? `<a href="${e(tel(l.phone))}">${e(l.phone)}</a> · ` : ''}<a href="mailto:${e(l.email)}">${e(l.email)}</a></p>
      <p class="small">${l.marketing ? 'Agreed to updates and offers.' : 'Did not agree to updates and offers. Talk only about this report.'}</p>
      <h3 style="margin-top:14px">Emails to the sales team</h3>${sales.map(mailBlock).join('') || '<p class="muted small">None recorded.</p>'}
      <h3 style="margin-top:14px">Emails to ${e(l.name)}</h3>${about.filter((m) => m.recipient).map(mailBlock).join('') || '<p class="muted small">None recorded.</p>'}
      <details class="edit"${typed(bad, id) ? ' open' : ''}><summary>${ctx.owner ? 'Correct or delete' : 'Correct'}</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'lead-edit', id: l.id, host: s.host })}${problem(bad, id)}${personFields(id, typed(bad, id) || l, false)}<button>Save details</button></form>
      ${deleteForm(ctx.owner, { kind: 'lead-delete', id: l.id, host: s.host }, { title: `Delete the form details of ${l.name}?`, text: `Their details and emails are removed for good.${last ? ' The notes about this website are removed too, because they can mention this person.' : ''}`, label: 'Delete these form details' })}</details></section>`;
  };

  return page(s.host, 'websites', ctx, `<div class="head">${scoreRing(s.score, true)}<div><h1>${e(s.host)}</h1><p>${statusTag(s)} <a href="https://${e(s.host)}" target="_blank" rel="noopener noreferrer">Visit website</a></p>
      <p class="muted small">${s.scans.length ? `Checked ${s.scans.length === 1 ? 'once,' : `${s.scans.length} times, last`} ${e(ago(s.scans[0].created))}` : s.leads.length ? 'Our check could not open this website' : 'Not checked yet'}${s.owner ? ` · Looked after by ${e(s.owner)}` : ''}</p></div></div>
    <div class="next"><div><b>${e(s.next.why)}${s.nextCall && s.next.rank ? `: ${e(dayText(s.nextCall))}` : ''}</b>${s.next.action ? `<br><span class="small">${e(s.next.action)}</span>` : ''}</div>
      <span class="actions">${s.person ? contactAll(s.person, messages[0]) : ''}<a class="btn light jump" href="#call">Save call result</a></span></div>
    ${token ? `<p class="actions" style="margin:-14px 0 28px"><a class="btn light mini" target="_blank" rel="noopener" href="${reportLink(token, 'sales')}">Sales PDF</a><a class="btn light mini" target="_blank" rel="noopener" href="${reportLink(token, 'technical')}">Technical PDF</a><a class="btn light mini" target="_blank" rel="noopener" href="${reportLink(token)}">Client PDF</a></p>`
    : `<p class="actions" style="margin:-14px 0 28px"><a class="btn light mini" target="_blank" rel="noopener" href="${CHECK_PATH}?site=${encodeURIComponent(s.host)}">Check this website</a></p>`}
    <div class="cols"><div>
      ${result?.findings ? `<h2>What to talk about</h2>${gaps.length ? `<div class="panel">${gaps.map((g) => `<div class="gap"><h3><span class="tag ${e(g.status)}">${TAG[g.status]}</span>${e(headingOf(g))}</h3><p>${e(aboutThem(plainDetail(g)))}</p><p class="ask"><b>Ask:</b> “${e(pitchOf(g)[1])}”</p></div>`).join('')}</div>${result.counts ? `<p class="muted small">${result.counts.fail} to fix and ${result.counts.review} to check in all. The PDFs have the full list.</p>` : ''}` : '<div class="panel empty">No problems found in the latest check.</div>'}` : ''}
      ${messages.length ? messageList(s.person, messages) : ''}
      <h2>Contacts you added</h2><div class="panel">${s.contacts.map(contactRow).join('')}<div class="person"><details class="edit" id="contact-new" style="padding:0"${typed(bad, 'contact-new') || !s.person ? ' open' : ''}><summary>Add a contact</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'contact-add', host: s.host, form: 'contact-new' })}${problem(bad, 'contact-new')}${personFields('contact-new', typed(bad, 'contact-new') || {})}<p class="hint">Add a phone number, an email, or both.</p><button>Add contact</button></form></details></div></div>
      <h2 id="people">Form details</h2>${s.leads.map(enquiry).join('') || '<div class="panel empty">Form not filled. Nobody from this website has left their details.</div>'}
    </div><aside>
      <h2>How did the call go?</h2><form method="post" action="${admin()}" class="panel pad stack" id="call">${hidden({ kind: 'call', host: s.host })}${problem(bad, 'call')}
        <div><label for="note">Note (optional)</label><textarea id="note" name="note" rows="3" maxlength="1000">${e(call.note)}</textarea></div>
        <div><label for="call-next">Call again on (optional)</label><input id="call-next" type="date" name="next_call" min="${today}" value="${e(call.next_call)}">${dateButtons('call-next')}<p class="hint">Left empty, we pick tomorrow for “No answer” and 3 days for the others.</p></div>
        <fieldset><legend>Tap the result to save</legend><div class="outcomes">${Object.entries(OUTCOMES).map(([id, o]) => `<button name="outcome" value="${id}" class="light">${o.label}</button>`).join('')}</div></fieldset>
        <button name="outcome" value="note" class="link quiet">No call, just save the note</button></form>
      <details class="panel" style="margin-top:12px;padding:14px 20px"${typed(bad, 'followup') ? ' open' : ''}><summary>Change status, date or person</summary><form method="post" action="${admin()}" class="stack" style="padding-top:12px">${hidden({ kind: 'followup', host: s.host })}${problem(bad, 'followup')}
        <div><label for="status">Status</label><select id="status" name="status">${Object.entries(STATUSES).map(([id, label]) => `<option value="${id}"${id === plan.status ? ' selected' : ''}>${label}</option>`).join('')}</select></div>
        <div><label for="next">Next call</label><input id="next" type="date" name="next_call" min="${s.nextCall && s.nextCall < today ? s.nextCall : today}" value="${e(plan.next_call)}"></div>
        <div><label for="owner">Looked after by</label><input id="owner" name="owner" value="${e(plan.owner)}" maxlength="40" list="owners" autocomplete="off"><datalist id="owners">${owners.map((o) => `<option value="${e(o)}">`).join('')}</datalist></div><button>Save changes</button></form></details>
      ${timeline({ site: s, notes, mails, ctx })}${trend(s.scans)}
      <div style="margin-top:24px">${deleteForm(ctx.owner, { kind: 'site-delete', host: s.host }, { title: `Delete ${s.host}?`, text: `This removes the website with its ${plural(s.scans.length, 'check')}, ${plural(s.leads.length, 'filled form')}, contacts, emails and notes. It cannot be brought back. To only hide it, change the status to Ignored.`, label: 'Delete this website', yes: 'Delete everything' })}</div>
    </aside></div>`);
}

// ---------- Data requests ----------

const REQUESTS = { access: 'See their details', correct: 'Correct their details', erase: 'Delete their details', withdraw: 'Take back their consent', nominate: 'Name someone to act for them', grievance: 'Complaint' };

export function requestsPage({ requests, sites, cold, ctx }) {
  const open = requests.filter((r) => !r.done_at).sort((a, b) => a.created.localeCompare(b.created));
  const done = requests.filter((r) => r.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at));
  const row = (r) => {
    const age = Math.floor((Date.now() - Date.parse(r.created)) / DAY);
    const email = r.email.toLowerCase();
    const held = sites.filter((s) => [...s.leads, ...s.contacts].some((p) => (p.email || '').toLowerCase() === email));
    const places = [...held.map((s) => `<a href="${siteLink(s.host)}">${e(s.host)}</a>`), ...cold.filter((l) => l.email === email).map(() => `<a href="${admin(`?lead=${encodeURIComponent(email)}`)}">Cold Emails</a>`)];
    return `<li><div><b>${e(REQUESTS[r.type] || r.type)}</b> from <a href="mailto:${e(r.email)}?subject=${encodeURIComponent('Your data request to IKF')}">${e(r.email)}</a>${r.message ? `<p style="overflow-wrap:anywhere;white-space:pre-line">${e(r.message)}</p>` : ''}
      <p class="small">${places.length ? `We hold their details under ${places.join(', ')}.` : 'This email address is not in our form details, contacts or cold email leads.'}</p>
      <p class="small ${!r.done_at && age >= 60 ? 'late' : 'muted'}">${r.done_at ? `Answered ${e(istText(r.done_at))}${r.done_by ? ` by ${e(r.done_by)}` : ''}. Asked ${e(istText(r.created))}.` : `Asked ${e(istText(r.created))}. Answer by ${e(dayText(istDay(Date.parse(r.created) + 90 * DAY)))}${age > 90 ? ', this is overdue' : ''}.`}</p>
      <div class="actions" style="align-items:center;margin-top:8px"><form method="post" action="${admin()}">${hidden({ kind: r.done_at ? 'request-open' : 'request-done', id: r.id })}<button class="${r.done_at ? 'link quiet' : 'light'}">${r.done_at ? 'Open again' : 'Mark as answered'}</button></form>
      ${deleteForm(ctx.owner, { kind: 'request-delete', id: r.id }, { title: 'Delete this request?', text: r.done_at ? 'The record that you answered it is removed for good.' : 'You have not marked it as answered yet. It is removed for good, and you must still answer the person.', label: 'Delete' })}</div></div></li>`;
  };
  return page('Data requests', 'requests', ctx, `<h1>Data requests</h1><p class="muted">People asking to see, correct or delete their details. The law asks us to answer within 90 days. These are not sales leads.</p>
    ${open.length ? `<ul class="list panel" style="margin-top:14px">${open.map(row).join('')}</ul>` : '<div class="panel empty" style="margin-top:14px">Nothing to answer.</div>'}
    ${done.length ? `<h2>Answered</h2><ul class="list panel">${done.map(row).join('')}</ul>` : ''}`);
}

// ---------- Team (owners only) ----------

export function teamPage({ team, ctx }) {
  const button = (kind, email, label, look) => `<form method="post" action="${admin()}">${hidden({ kind, email })}<button class="${look}" aria-label="${e(`${label} ${email}`)}">${label}</button></form>`;
  const row = (p) => `<li><div><b>${e(p.name)}</b><p class="small" style="overflow-wrap:anywhere">${e(p.email)}</p>
    <p class="small muted">${p.status === 'waiting' ? `Asked ${e(istText(p.created))}` : `${p.status === 'approved' ? 'Approved' : 'Refused or removed'} ${e(istText(p.decided_at))} by ${e(p.decided_by)}`}</p>
    <div class="actions" style="align-items:center;margin-top:8px">${p.status === 'approved' ? '' : button('team-approve', p.email, 'Approve', p.status === 'waiting' ? '' : 'light')}${
      p.status === 'refused' ? '' : button('team-remove', p.email, p.status === 'waiting' ? 'Refuse' : 'Remove access', 'link')}</div></div></li>`;
  const rows = (status) => team.filter((p) => p.status === status).map(row).join('');
  const fixed = [...owners().map((x) => [x, 'Owner. Can approve and remove people.']), ...companies().map((x) => [`Everyone at ${x.slice(1)}`, 'Let in without asking.'])]
    .map(([who, what]) => `<li><div><b style="overflow-wrap:anywhere">${e(who)}</b><p class="small muted">${what} Set in ADMIN_EMAILS.</p></div></li>`).join('');
  return page('Team', 'team', ctx, `<h1>Team</h1><p class="muted">To join, a person opens this admin and signs in with Google. Their request then waits here for you.</p>
    <h2>Waiting for you</h2>${rows('waiting') ? `<ul class="list panel">${rows('waiting')}</ul>` : '<div class="panel empty">Nobody is waiting.</div>'}
    <h2>Can open the admin</h2><ul class="list panel">${fixed}${rows('approved')}</ul>
    ${rows('refused') ? `<h2>No access</h2><ul class="list panel">${rows('refused')}</ul>` : ''}`);
}
