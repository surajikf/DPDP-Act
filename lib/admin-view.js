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
import { emailLink, messagesFor, openingLine, whatsappLink } from './messages.js';
import { aboutThem, headingOf, plainDetail, TAG } from './plain.js';
import { pitchOf } from './report-notes.js';
import { afterCall, byUrgency, CALL_NOW, callList, dayFromNow, OUTCOMES, stageOf, STATUSES } from './pipeline.js';

const DAY = 86_400_000;
const PAGE = 50;
const COLOUR = { A: '#16a34a', B: '#65a30d', C: '#d99a06', D: '#ea6a0c', F: '#dc2626' };
export const admin = (query = '') => withBase(`/admin${query}`);
export const siteLink = (host, hash = '') => admin(`?site=${encodeURIComponent(host)}${hash}`);
const reportLink = (token) => withBase(`/api/report/${encodeURIComponent(token)}`);
export const tel = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

// Numbers beside the menu: only things that wait for someone to act.
export const menuCounts = (sites, requests, team, cold) => ({
  websites: callList(sites).length, cold,
  requests: requests.filter((r) => !r.done_at).length,
  team: team.filter((p) => p.status === 'waiting').length,
});
// The menu: each group as [name, who is in it, pages], and its pages as [id, label, address].
// Every id needs an icon in lib/admin-style.js, and every page a view in app/admin/route.js.
// public/admin-menu.js folds the menu to icons.
const MENU = [
  ['DPDP', 'People who checked their website', [['websites', 'Websites', ''], ['requests', 'Data requests', '?view=requests']]],
  ['Cold Emails', 'People who replied to our emails', [['cold', 'Email replies', '?view=cold'], ['outcomes', 'Results', '?view=outcomes']]],
];
// What each number means. It stands right after the number.
const WAITING = { websites: 'to call', requests: 'to answer', cold: 'waiting', team: 'to approve' };
const TEAM = ['team', 'Team', '?view=team']; // for the whole admin, so it is in no group
// On a phone only the daily work stays at the bottom. Everything else is in the side menu.
const DAILY = ['websites', 'cold'];

// What to say after each change.
const DONE = {
  call: 'Call saved.', note: 'Note saved.', followup: 'Follow-up saved.', contact: 'Contact saved.', lead: 'Form details saved.',
  'deleted-note': 'Note deleted.', 'deleted-contact': 'Contact deleted.', 'deleted-lead': 'Form details deleted.', 'deleted-site': 'Website and everything about it deleted.',
  'deleted-request': 'Data request deleted.', answered: 'Marked as answered.', reopened: 'Opened again.', synced: 'Up to date with Instantly.', 'deleted-cold': 'Lead deleted.', later: 'Saved here. Instantly will be updated as soon as it answers.',
  approved: 'Approved. They can sign in now.', removed: 'They cannot open the admin now.',
};

const head = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${e(title)} · DPDP admin</title><style>${CSS}</style><script src="${withBase('/admin-menu.js')}"></script><script src="${withBase('/admin.js')}" defer></script></head>`;

export function page(title, tab, ctx, body) {
  const { counts = {}, user = '', owner, ok } = ctx;
  const number = (id) => (counts[id] ? `<span class="n">${counts[id]}<span class="unit"> ${WAITING[id]}</span></span>` : '');
  const item = ([id, label, query]) => `<a href="${admin(query)}"${id === tab ? ' aria-current="page"' : ''}>${icon(id)}<span class="label">${label}</span>${number(id)}</a>`;
  const group = ([name, who, items]) => `<div class="group"><p class="parent"><b>${name}</b>${who}</p>${items.map(item).join('')}</div>`;
  const pages = [...MENU.flatMap(([, , items]) => items), TEAM];
  const inside = pages.reduce((sum, [id]) => sum + (DAILY.includes(id) ? 0 : counts[id] || 0), 0);
  const bar = `<div class="bar" role="navigation" aria-label="Daily work">${pages.filter(([id]) => DAILY.includes(id)).map(item).join('')}</div>`;
  // At the top right on phones and tablets.
  const open = `<button type="button" class="open${pages.some(([id]) => id === tab && !DAILY.includes(id)) ? ' here' : ''}" popovertarget="menu">${icon('menu')}<span class="label">Menu</span>${inside ? `<span class="n">${inside}<span class="unit"> more to do</span></span>` : ''}</button>`;
  return `${head(title)}<body><a class="skip" href="#main">Skip to the page</a>
  <header class="side"><div class="top"><a class="brand" href="${admin()}">${logoWhite()}<span>IKF admin</span></a><button type="button" class="fold" aria-label="Close the menu" hidden>${icon('fold')}</button>${open}</div><div class="drawer" id="menu" popover><div class="drawer-top"><b>Menu</b><button type="button" popovertarget="menu" popovertargetaction="hide" aria-label="Close the menu">${icon('close')}</button></div><nav aria-label="Admin">${MENU.map(group).join('')}${owner ? `<div class="alone">${item(TEAM)}</div>` : ''}</nav>
    <div class="foot"><p class="who">Signed in as ${e(user)}</p><a class="out" href="${CHECK_PATH}" target="_blank" rel="noopener">${icon('out')}<span class="label">Open the checker</span></a>
    <form method="post" action="${admin()}"><input type="hidden" name="kind" value="logout"><button>${icon('signout')}<span class="label">Sign out</span></button></form></div></div></header>${bar}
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

export const messagePage = (title, text, ctx = {}) => page(title, '', ctx, `<h1>${e(title)}</h1><p>${e(text)}</p><p style="margin-top:18px"><a class="btn" href="${admin()}">Go to Websites</a></p>`);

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
// Short in the list, where the number stands beside it.
const contactMain = (p, message, short = false, tone = '') => {
  const [link, look, word, who] = p.phone ? [tel(p.phone), 'phone', 'Call', p.phone] : [emailLink(p.email, message), 'mail', 'Email', p.name];
  return `<a class="btn${tone}${short ? ' mini' : ''}" href="${e(link)}"${short ? ` aria-label="${word} ${e(p.name)}"` : ''}>${icon(look)}${word}${short ? '' : ` ${e(who)}`}</a>`;
};
const chatButton = (p, message, look = '') => { const link = whatsappLink(p.phone, message.text); return link ? `<a class="btn light${look}" href="${e(link)}" target="_blank" rel="noopener noreferrer">${icon('chat')}WhatsApp</a>` : ''; };
const emailButton = (p, message, look = '') => (p.email ? `<a class="btn light${look}" href="${e(emailLink(p.email, message))}">${icon('mail')}Email</a>` : '');
const contactAll = (p, message) => `${contactMain(p, message)}${chatButton(p, message)}${p.phone ? emailButton(p, message) : ''}`;
function messageList(person, messages) {
  return `<details class="panel drop" id="messages"${person.phone ? '' : ' open'}><summary>${person.phone ? 'Rather write than call? ' : ''}Ready-made messages</summary><p class="muted small">For ${e(person.name)}. The text opens filled in, so you can read and change it before you send it.</p>
    <div>${messages.map((m, i) => `<div class="gap"><details class="msg"${i ? '' : ' open'}><summary>${e(m.label)}${i ? '' : ' <span class="muted small">fits best now</span>'}</summary><p class="text">${e(m.text)}</p>
      <div class="actions">${chatButton(person, m, ' mini')}${emailButton(person, m, ' mini')}<button type="button" class="light mini" data-copy-text="${e(m.text)}" hidden>Copy</button></div></details></div>`).join('')}</div></details>`;
}
const latestToken = (s) => s.scans[0]?.id || s.leads.find((l) => l.kind !== 'review')?.token || '';
export const more = (shown, total, link) => (total > shown ? `<p><a class="btn light" href="${link}">Show more</a> <span class="muted small">Showing ${shown} of ${total}</span></p>` : '');
export const limitOf = (query) => Math.min(1000, Math.max(PAGE, Number(query.get('n')) || PAGE));
export const linker = (view, now) => (changes) => admin(`?${e(new URLSearchParams(Object.entries({ view, ...now, ...changes }).filter(([k, v]) => v && (k === 'q' || !['all', 'newest', 'urgent'].includes(v)))).toString())}`);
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

// A result button that first says, in a small box, what will happen (public/admin.js). Each line of
// will is one thing that happens. {day} becomes the date chosen in the form, or else the day we pick.
export const askButton = (id, label, { title, will, day = '', needsDate = false, note = '', yes = '' }, look = '') => `<button name="outcome" value="${id}"${look ? ` class="${look}"` : ''} data-ask="${e(will.filter(Boolean).join('\n'))}" data-ask-title="${e(title)}" data-ask-day="${e(day && dayText(day))}"${needsDate ? ' data-ask-date' : ''}${yes ? ` data-ask-yes="${e(yes)}"` : ''}>${e(label)}${note ? `<small>${e(note)}</small>` : ''}</button>`;

// ---------- Websites and calls ----------

// Puts an ignored website back in the lists.
const bringBack = (s, look) => `<form method="post" action="${admin()}">${hidden({ kind: 'followup', host: s.host, status: 'new', owner: s.owner })}${askButton('back', 'Bring back', { title: `Bring back ${s.host}?`, will: ['Its status becomes New.', `It moves to “${s.person ? 'Call now' : 'No contact yet'}”.`, 'You can ignore it again later.'], yes: 'Yes, bring back' }, look)}</form>`;

// What each result does to a website. The same rules save it (lib/pipeline.js).
const callButtons = (s, look, notes = false) => Object.entries(OUTCOMES).map(([id, o]) => {
  const { status, nextCall } = afterCall(id, s.status);
  return askButton(id, o.label, { title: `Save “${o.label}”?`, day: nextCall, note: notes && (nextCall ? `Call again ${dayText(nextCall)}` : 'Moves to Finished'), will: [
    status === s.status ? `${s.host} stays ${STATUSES[status]}.` : `${s.host} is marked as ${STATUSES[status]}.`,
    nextCall ? 'It comes back to your call list on {day}.' : 'It leaves the call list, and any planned call is removed.',
    id === 'won' && 'It is counted under clients won this month.',
    'You can change this later on the page of this website.'] }, look);
}).join('');

const isCall = (s) => s.next.rank >= CALL_NOW;
const whyCall = (s) => (s.next.rank === 100 ? `<span class="late">${e(s.next.why)}</span> ${e(dayText(s.nextCall))}` : e(s.next.why));

// The tabs. The first one is the whole list. Each of the others is one step of the work, and a
// website is in exactly one of them (stageOf in lib/pipeline.js).
const TABS = {
  all: ['All websites', 'Every website checked with our tool, newest first. If they filled in the form, their contact details are shown.'],
  calls: ['Call now', 'They are waiting for your call or email. The most urgent is first.'],
  planned: ['Call later', 'You have set a date. They move to “Call now” on that day.'],
  find: ['No contact yet', 'They checked their website but left no details. Find a phone number or email, then add it.'],
  closed: ['Finished', 'Became a client, or not interested.'],
  hidden: ['Left out', 'Our own website is left out by itself. Websites you ignored can be brought back.'],
};
// A second, separate choice that works inside every step.
const WHO = {
  all: ['Form: any', () => true],
  filled: ['Form filled', (s) => s.leads.length > 0],
  unfilled: ['Form not filled', (s) => !s.leads.length],
  mine: ['Looked after by me', (s, user) => Boolean(s.owner) && s.owner.toLowerCase() === user.toLowerCase()],
};
const SORTS = {
  recent: ['Newest first', () => 0], // the order they come in
  step: ['Most urgent first', byUrgency],
  low: ['Lowest score first', (a, b) => (a.score ?? 101) - (b.score ?? 101)],
  name: ['Name, A to Z', (a, b) => a.host.localeCompare(b.host)],
};
export const pick = (options, value, fallback) => (Object.hasOwn(options, value || '') ? value : fallback);

// The list as chosen on the page, also used for the CSV.
export function chosenWebsites(sites, query, user) {
  // "Find" looks through everyone, whatever was chosen before. Older links say show=filled.
  const find = query.get('find') && query.get('q');
  const show = find ? 'all' : pick(TABS, query.get('show'), 'all');
  const who = find ? 'all' : pick(WHO, query.get('who') || query.get('show'), 'all');
  const usual = show === 'all' || show === 'hidden' ? 'recent' : 'step';
  const sort = find ? 'recent' : pick(SORTS, query.get('sort'), usual);
  const q = (query.get('q') || '').trim().toLowerCase().slice(0, 100);
  const searched = sites.filter((s) => matches(s, q) && WHO[who][1](s, user));
  return { show, who, sort, usual, q, searched, list: searched.filter((s) => (show === 'all' ? stageOf(s) !== 'hidden' : stageOf(s) === show)).sort(SORTS[sort][1]) };
}

// Who to call and whether the form was filled: the one thing that tells two websites apart here.
function contactCell(s) {
  const p = s.person;
  const others = s.leads.length + s.contacts.length - 1;
  const form = s.leads.length ? `<span class="form yes">Form filled</span> <span class="muted small">${e(ago(s.leads[0].created))}</span>` : '<span class="form">Form not filled</span>';
  if (!p) return form;
  return `${form}<div><b>${e(p.name)}</b>${s.leads.includes(p) ? '' : ` <span class="muted small">added by ${e(p.author || 'the team')}</span>`}</div><div class="small">${[p.phone && `<a href="${e(tel(p.phone))}">${e(p.phone)}</a>`, p.email && `<a href="mailto:${e(p.email)}">${e(p.email)}</a>`].filter(Boolean).join('<br>')}</div>${others > 0 ? `<a class="small" href="${siteLink(s.host, '#people')}">and ${others} more</a>` : ''}`;
}
// Why to call now, or what the team has done or planned. Empty when there is no news.
function progressCell(s) {
  if (s.ours) return '<span class="muted small">Our own website, left out by itself</span>';
  if (isCall(s)) return `${s.next.rank === 100 && s.status !== 'new' ? statusTag(s) : ''}<div class="small">${whyCall(s)}${s.owner ? `<br><span class="muted">${e(s.owner)}</span>` : ''}</div>`;
  if (s.status === 'new' && !s.nextCall) return s.next.rank === 40 ? `<div class="small">${e(s.next.why)}</div>` : '';
  return `${s.status === 'new' ? '' : statusTag(s)}${s.owner ? ` <span class="muted small">${e(s.owner)}</span>` : ''}${s.nextCall && s.next.rank ? `<div class="small">Next call ${e(dayText(s.nextCall))}</div>` : ''}`;
}

const RESULT_COLUMNS = [['checks', 'Checks', 'check'], ['enquiries', 'Forms filled', 'form filled', 'forms filled'], ['calls', 'Calls', 'call'], ['won', 'Clients won', 'client won', 'clients won']];

// This month in one line, with the last 12 months folded away. months comes newest first,
// from lib/pipeline.js.
function statsHtml(months) {
  const [now] = months;
  const total = (key) => months.reduce((n, m) => n + m[key], 0);
  return `<details class="stats panel"><summary><b>Results in ${e(monthText(now.month))}</b>${RESULT_COLUMNS.map(([key, , one, many]) => `<span><b>${now[key]}</b> ${plural(now[key], one, many).replace(/^\d+ /, '')}</span>`).join('')}</summary>
      <div class="scroll" tabindex="0" role="region" aria-label="Results month by month"><table class="months"><thead><tr><th scope="col">Month</th>${RESULT_COLUMNS.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${months.map((m) => `<tr><th scope="row">${e(monthText(m.month))}</th>${RESULT_COLUMNS.map(([key]) => `<td${m[key] ? '' : ' class="muted"'}>${m[key]}</td>`).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">All 12 months</th>${RESULT_COLUMNS.map(([key]) => `<td>${total(key)}</td>`).join('')}</tr></tfoot></table></div>
      <p class="muted small">A website checked twice counts as two checks. Calls are the ones your team saved. Our own, ignored and deleted websites are left out.</p></details>`;
}

// Every website in one list, with a tab for each step of the work.
export function websitesPage({ sites, months, query, notices = '', ctx }) {
  const { show, who, sort, usual, q, searched, list } = chosenWebsites(sites, query, ctx.user);
  const limit = limitOf(query);
  const link = linker('', { show, who, sort, q });
  const size = (id) => searched.filter((s) => stageOf(s) === id).length;
  const shown = list.slice(0, limit);
  const change = (s) => (s.change ? ` <span class="small" style="white-space:nowrap;color:${s.change > 0 ? '#11602f' : '#b42318'}">${s.change > 0 ? 'up' : 'down'} ${Math.abs(s.change)}</span>` : '');
  const act = (s) => (s.status === 'ignore' && !s.ours ? bringBack(s, 'mini') : s.person && ['calls', 'planned'].includes(stageOf(s)) ? contactMain(s.person, messagesFor({ site: s, person: s.person, user: ctx.user })[0], true, isCall(s) ? '' : ' light')
    : !s.person && stageOf(s) !== 'hidden' ? `<a class="btn light mini" href="${siteLink(s.host, '#contact-new')}">Add contact</a>` : '');
  const rows = (some) => (some.length ? `<ul class="list panel">${some.map((s) => `<li class="site">${scoreRing(s.score)}
      <div><a class="name" href="${siteLink(s.host)}">${e(s.host)}</a>${change(s)}<div class="muted small">${s.scans.length ? `Checked ${s.scans.length === 1 ? 'once,' : `${s.scans.length} times, last`} ${e(ago(s.scans[0].created))}` : s.leads.length ? 'Our check could not open it' : 'Added by the team, not checked yet'}</div></div>
      <div>${contactCell(s)}</div><div>${progressCell(s)}</div>
      <div class="actions">${act(s)}<a class="btn light mini" href="${siteLink(s.host)}">Open</a>${latestToken(s) ? `<a class="btn light mini" target="_blank" rel="noopener" href="${reportLink(latestToken(s))}" aria-label="Report PDF for ${e(s.host)}">Report PDF</a>` : ''}</div>${show === 'calls' ? `<form class="after" method="post" action="${admin()}">${hidden({ kind: 'call', host: s.host, back: 'list' })}<span class="muted small">How did it go?</span>${callButtons(s, 'light mini')}</form>` : ''}</li>`).join('')}</ul>` : '');
  const select = (name, label, options, value, plain) => `<select name="${name}" aria-label="${label}"${value === plain ? '' : ' class="on"'}>${Object.entries(options).map(([id, [text]]) => `<option value="${id}"${id === value ? ' selected' : ''}>${text}</option>`).join('')}</select>`;
  // "Ours and ignored" is a quiet link under the list, because nobody works on it.
  const tabs = Object.keys(TABS).filter((id) => ['all', 'calls', show].includes(id) || (id !== 'hidden' && size(id)));
  const tab = (id) => `<a href="${link({ show: id, sort: '' })}"${id === show ? ' aria-current="true"' : ''}>${TABS[id][0]} <b>${id === 'all' ? searched.filter((s) => stageOf(s) !== 'hidden').length : size(id)}</b></a>`;
  const start = admin();
  return page('Websites', 'websites', ctx, `${notices}<div class="head"><div style="margin-right:auto"><h1>Websites</h1></div>
      <div class="actions"><a class="btn light" href="${admin('?view=add')}">Add or invite</a>${list.length ? `<a class="btn light" href="${link({ format: 'csv' })}">Download CSV</a>` : ''}</div></div>
    <form class="filters" role="search" action="${start}" method="get" data-auto>${hidden({ show: show === 'all' ? '' : show })}
      <div class="find"><input id="q" type="search" name="q" aria-label="Find a website, name, email or phone" placeholder="Website, name, email or phone" value="${e(q)}" maxlength="100"><button class="light" name="find" value="1">Find</button></div>
      <div class="picks">${select('who', 'Form', WHO, who, 'all')}${select('sort', 'Order', SORTS, sort, usual)}</div><noscript><button class="light">Show</button></noscript></form>
    <div class="lists"><nav class="tabs many" aria-label="Websites">${tabs.map(tab).join('')}</nav></div>
    <p class="muted small">${TABS[show][1]}</p>
    ${q || who !== 'all' ? `<p class="small narrowed"><b>${plural(list.length, 'website')}</b> in this list${q ? ` for “${e(q)}”` : ''}. <a href="${start}">Clear the search and filters</a></p>` : ''}
    ${list.length ? rows(shown) : `<div class="panel empty">${q ? `Nothing matches “${e(q)}”.` : who !== 'all' ? 'Nothing here.' : show === 'calls' ? 'Nobody to call right now. Well done.' : 'No websites here yet.'}${show !== 'all' || who !== 'all' ? ` <a href="${start}">Show all websites</a>` : ''}</div>`}
    ${more(shown.length, list.length, link({ n: limit + PAGE }))}
    ${show !== 'hidden' && size('hidden') ? `<p class="small" style="margin-top:16px"><a href="${link({ show: 'hidden' })}">Left out ${size('hidden')}</a> <span class="muted">(our own website, and the ones you ignored)</span></p>` : ''}
    ${q ? '' : statsHtml(months)}`);
}

export function addPage({ ctx }) {
  const p = typed(ctx.bad, 'site-new') || {};
  return page('Add or invite', 'websites', ctx, `<h1>Add a website</h1><p class="muted">For someone you found yourself. They join the call list straight away.</p>
    <form method="post" action="${admin()}" class="panel pad stack" style="max-width:620px;margin-top:16px">${hidden({ kind: 'contact-add', form: 'site-new' })}${problem(ctx.bad, 'site-new')}
      <div><label for="new-host">Website</label><input id="new-host" name="host" value="${e(p.host)}" placeholder="clientwebsite.com" maxlength="200" required autocapitalize="none" spellcheck="false" autocomplete="off"></div>
      ${personFields('new', p)}<p class="hint">Add a phone number, an email, or both.</p>
      <div class="actions"><button>Add website</button><a class="btn light" href="${admin()}">Cancel</a></div></form>
    <h2>Or invite them to check it themselves</h2>
    <form class="row panel pad" style="max-width:620px" action="${CHECK_PATH}" method="get" target="_blank"><div class="grow"><label for="prospect">Their website</label><input id="prospect" name="site" placeholder="clientwebsite.com" required maxlength="200" autocapitalize="none" spellcheck="false"></div>
      <button type="button" data-copy-from="prospect" data-copy="${CHECK_PATH}?site=" hidden>Copy link</button><button class="light">Open link</button>
    <p class="muted small" style="flex-basis:100%">The link opens the checker with their website filled in. Send it by email or WhatsApp.</p></form>`);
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

  const callFirst = (p) => (p === s.person && s.leads.length + s.contacts.length > 1 ? ' <span class="tag want">Newest, call first</span>' : '');
  const contactRow = (c) => {
    const id = `contact-${c.id}`;
    return `<div class="person" id="${id}"><h3>${e(c.name)}${callFirst(c)}</h3><p class="muted small">${c.role ? `${e(c.role)} · ` : ''}Added${c.author ? ` by ${e(c.author)}` : ''} ${e(ago(c.created))}</p>
      <p>${[c.phone && `<a href="${e(tel(c.phone))}">${e(c.phone)}</a>`, c.email && `<a href="mailto:${e(c.email)}">${e(c.email)}</a>`].filter(Boolean).join(' · ')}</p>
      <details class="edit"${typed(bad, id) ? ' open' : ''}><summary>${ctx.owner ? 'Edit or delete' : 'Edit'}</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'contact-edit', id: c.id, host: s.host })}${problem(bad, id)}${personFields(id, typed(bad, id) || c)}<button>Save contact</button></form>
      ${deleteForm(ctx.owner, { kind: 'contact-delete', id: c.id, host: s.host }, { title: `Delete ${c.name}?`, text: 'This contact is removed for everyone and cannot be brought back.', label: 'Delete this contact' })}</details></div>`;
  };
  const enquiry = (l) => {
    const about = mails.filter((m) => Number(m.lead_id) === l.id);
    const sales = about.filter((m) => !m.recipient);
    const id = `enquiry-${l.id}`;
    const last = s.leads.length === 1;
    return `<div class="person" id="${id}"><h3>${e(l.name)}${callFirst(l)}</h3>
      <p class="muted small"><span class="form yes">Form filled</span> ${e(istText(l.created))}${l.score == null ? '' : ` · score ${e(l.score)}`}</p>
      <p>${l.phone ? `<a href="${e(tel(l.phone))}">${e(l.phone)}</a> · ` : ''}<a href="mailto:${e(l.email)}">${e(l.email)}</a></p>
      <p class="small">${l.marketing ? 'Agreed to updates and offers.' : 'Did not agree to updates and offers. Talk only about this report.'}</p>
      <details class="edit"${typed(bad, id) ? ' open' : ''}><summary>${ctx.owner ? 'Emails, correct or delete' : 'Emails and corrections'}</summary>
      <h3 style="margin-top:8px">Emails to the sales team</h3>${sales.map(mailBlock).join('') || '<p class="muted small">None recorded.</p>'}
      <h3 style="margin-top:14px">Emails to ${e(l.name)}</h3>${about.filter((m) => m.recipient).map(mailBlock).join('') || '<p class="muted small">None recorded.</p>'}
      <h3 style="margin-top:14px">Correct their details</h3><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'lead-edit', id: l.id, host: s.host })}${problem(bad, id)}${personFields(id, typed(bad, id) || l, false)}<button>Save details</button></form>
      ${deleteForm(ctx.owner, { kind: 'lead-delete', id: l.id, host: s.host }, { title: `Delete the form details of ${l.name}?`, text: `Their details and emails are removed for good.${last ? ' The notes about this website are removed too, because they can mention this person.' : ''}`, label: 'Delete these form details' })}</details></div>`;
  };

  const stage = stageOf(s);
  const people = [...s.leads, ...s.contacts].sort((a, b) => b.created.localeCompare(a.created)).map((p) => (s.leads.includes(p) ? enquiry(p) : contactRow(p)));
  const finished = stage === 'closed' || stage === 'hidden';
  // What to do now, and what happens after that. The yellow number below is the same step.
  const [title, then, current] = {
    calls: s.person ? [`${s.next.why}${s.nextCall ? `: ${dayText(s.nextCall)}` : ''}`, `${s.person.phone ? 'Call' : 'Email'} ${s.person.name}. Then save what happened in step 3.`, 2]
      : [s.next.why, 'Choose the day for the next call in step 3. It then moves to “Call later”.', 3],
    planned: [`Next call: ${s.nextCall && dayText(s.nextCall)}`, 'Nothing to do until then. On that day it moves to “Call now”. You can also call earlier.', 0],
    find: ['Next step: find someone to call', 'They checked their website but did not fill in the form. When you save a phone number or email, this website moves to “Call now”.', 0],
    closed: [s.status === 'won' ? 'They became a client' : 'They are not interested', 'Nothing more to do. If they fill in the form again, this website comes back to “Call now”.', 0],
    hidden: s.ours ? ['This is our own website', 'Nothing to do. It is left out of the lists and the results.', 0] : ['You ignored this website', 'It is left out of the lists and the results. You can bring it back at any time.', 0],
  }[stage];
  const step = (n, name, text) => `<h2 class="num${n === current ? ' now' : ''}"><i>${n}</i>${name}</h2><p class="muted small">${text}</p>`;
  const addOpen = typed(bad, 'contact-new');
  const addForm = `<form method="post" action="${admin()}" class="stack">${hidden({ kind: 'contact-add', host: s.host, form: 'contact-new' })}${problem(bad, 'contact-new')}${personFields('contact-new', addOpen || {})}<p class="hint">Add a phone number, an email, or both.</p><button${s.person ? ' class="light"' : ''}>${stage === 'find' ? 'Save and start calling' : 'Add contact'}</button></form>`;
  const gapRow = (g) => `<div class="gap"><h3><span class="tag ${e(g.status)}">${TAG[g.status]}</span>${e(headingOf(g))}</h3><p>${e(aboutThem(plainDetail(g)))}</p><p class="ask"><b>Ask:</b> “${e(pitchOf(g)[1])}”</p></div>`;
  const callForm = `<form method="post" action="${admin()}" class="stack">${hidden({ kind: 'call', host: s.host })}${problem(bad, 'call')}
        <div><label for="note">What did they say? (optional)</label><textarea id="note" name="note" rows="3" maxlength="1000">${e(call.note)}</textarea></div>
        <div><label for="call-next">Call again on (optional)</label><input id="call-next" type="date" name="next_call" min="${today}" value="${e(call.next_call)}">${dateButtons('call-next')}<p class="hint">Leave it empty to use the day written on the button below.</p></div>
        <fieldset><legend>How did it go? Tap one to save</legend><div class="outcomes told">${callButtons(s, 'light', true)}</div></fieldset>
        <button name="outcome" value="note" class="link quiet">No call, just save the note</button></form>`;
  // The parts of the page. A fold opens by itself when something in it was refused or just saved.
  const fold = (id, name, body, open) => `<details class="panel drop" id="${id}"${open ? ' open' : ''}><summary>${name}</summary>${body}</details>`;
  const who = `<div class="panel">${people.slice(0, 3).join('')}${people.length > 3 ? `<details class="person"${bad ? ' open' : ''}><summary>Show ${people.length - 3} more</summary>${people.slice(3).join('')}</details>` : ''}
        ${s.person ? `<div class="person"><details class="edit" id="contact-new" style="padding:0"${addOpen ? ' open' : ''}><summary>Add another contact</summary>${addForm}</details></div>`
    : `<div class="person" id="contact-new"><p class="actions" style="margin:0 0 12px"><a class="btn light mini" href="https://${e(s.host)}" target="_blank" rel="noopener noreferrer">Look on their website</a><a class="btn light mini" href="https://www.google.com/search?q=${encodeURIComponent(`${s.host} contact phone email`)}" target="_blank" rel="noopener noreferrer">Search on Google</a></p>${addForm}</div>`}</div>`;
  const opening = `<p class="ask opening"><b>Start with:</b> “${e(openingLine({ site: s, person: s.person, user }))}”</p>`;
  const points = gaps.length ? `${gaps.slice(0, 3).map(gapRow).join('')}${gaps.length > 3 ? `<details class="gap"><summary>Show ${gaps.length - 3} more to talk about</summary>${gaps.slice(3).map(gapRow).join('')}</details>` : ''}` : `<p class="gap muted">${result?.findings ? 'No problems found in the latest check.' : 'There is no check result yet.'}</p>`;
  const writing = messages.length ? messageList(s.person, messages) : '';
  const past = fold('history', `History <span class="count">${notes.length + s.scans.length + s.leads.length + mails.filter((m) => m.status === 'sent').length}</span>`,
    `${timeline({ site: s, notes, mails, ctx }).replace('<h2>History</h2>', '')}${trend(s.scans)}`, ctx.ok === 'note' || ctx.ok === 'deleted-note' || bad?.form?.startsWith('note-'));
  const rest = fold('more', `More: correct the status${ctx.owner ? ' or delete' : ''}`, `<form method="post" action="${admin()}" class="stack">${hidden({ kind: 'followup', host: s.host })}${problem(bad, 'followup')}
        <div><label for="status">Status</label><select id="status" name="status">${Object.entries(STATUSES).map(([id, label]) => `<option value="${id}"${id === plan.status ? ' selected' : ''}>${label}</option>`).join('')}</select></div>
        <div><label for="next">Next call</label><input id="next" type="date" name="next_call" min="${s.nextCall && s.nextCall < today ? s.nextCall : today}" value="${e(plan.next_call)}"></div>
        <div><label for="owner">Looked after by</label><input id="owner" name="owner" value="${e(plan.owner)}" maxlength="40" list="owners" autocomplete="off"><datalist id="owners">${owners.map((o) => `<option value="${e(o)}">`).join('')}</datalist></div><button>Save changes</button></form>
      <div style="margin-top:18px">${deleteForm(ctx.owner, { kind: 'site-delete', host: s.host }, { title: `Delete ${s.host}?`, text: `This removes the website with its ${plural(s.scans.length, 'check')}, ${plural(s.leads.length, 'filled form')}, contacts, emails and notes. It cannot be brought back. To only hide it, change the status to Ignored.`, label: 'Delete this website', yes: 'Delete everything' })}</div>`, typed(bad, 'followup'));
  // With someone to call: three steps. Otherwise one thing to do, and the rest behind one line each.
  const body = stage === 'calls' || stage === 'planned' ? `<div class="cols"><div>
      <section id="people">${step(1, 'Who to call', s.person ? 'People from this website. Keep their details correct here.' : '<span class="form">Form not filled</span> Look on their website or on Google, then write the details here.')}${who}</section>
      <section>${step(2, s.person && !s.person.phone ? 'Write to them' : 'Call them, and what to say', s.person && !s.person.phone ? 'They left only an email address. Send a ready-made message, or use these points.' : 'Start like this. Then talk about the problems we found, with a question for each.')}
        ${s.person && !s.person.phone ? `${writing}<div class="panel" style="margin-top:12px">${points}</div>` : `<div class="panel">${opening}${points}</div>${writing}`}</section>
    </div><aside>
      <section id="call">${step(3, 'Save what happened', 'So everyone knows, and nobody calls twice.')}<div class="panel pad">${callForm}</div></section>
      ${past}${rest}</aside></div>`
    : `<div class="one"><section id="people"><h2>${stage === 'find' ? 'Find someone to call' : 'People from this website'}</h2>${s.person ? '' : '<p class="muted small"><span class="form">Form not filled</span> Look on their website or on Google, then write the details here.</p>'}${who}</section>
      ${s.ours ? '' : `${fold('say', 'See what to say on the call', `${opening}${points}`)}${fold('call', stage === 'find' ? 'Already spoke to them? Save it here' : 'Spoke to them again? Save it here', callForm, typed(bad, 'call'))}`}${past}${rest}</div>`;
  const reason = gaps.length && !finished ? `<p class="reason"><b>Why ${s.person && !s.person.phone ? 'write to' : 'call'} them:</b> ${result.counts?.fail ? `${plural(result.counts.fail, 'problem')} to fix. The biggest: ` : ''}${e(headingOf(gaps[0]))}.</p>` : '';

  return page(s.host, 'websites', ctx, `<p class="small"><a href="${admin(stage === 'calls' ? '?show=calls' : '')}">← ${stage === 'calls' ? 'Back to Call now' : 'Back to all websites'}</a></p>
    <div class="head site-head">${scoreRing(s.score, true)}<div style="margin-right:auto"><h1>${e(s.host)}</h1><p>${statusTag(s)}${s.owner ? ` <span class="muted small">Looked after by ${e(s.owner)}</span>` : ''}</p>
      <p class="muted small">${s.scans.length ? `Checked ${s.scans.length === 1 ? 'once,' : `${s.scans.length} times, last`} ${e(ago(s.scans[0].created))}` : s.leads.length ? 'Our check could not open it' : 'Not checked yet'}</p>${reason}</div>
      <div class="actions">${token ? `<a class="btn light" target="_blank" rel="noopener" href="${reportLink(token)}">Report PDF</a>` : `<a class="btn light" target="_blank" rel="noopener" href="${CHECK_PATH}?site=${encodeURIComponent(s.host)}">Check this website</a>`}<a class="btn light" href="https://${e(s.host)}" target="_blank" rel="noopener noreferrer">Visit website</a></div></div>
    <div class="next${finished ? ' calm' : ''}"><div><b>${e(title)}</b><br><span class="small">${e(then)}</span></div>
      <span class="actions">${s.person && !finished ? `${contactAll(s.person, messages[0])}<a class="btn light jump" href="#call">Save what happened</a>` : s.status === 'ignore' && !s.ours ? bringBack(s, '') : ''}</span></div>
    ${body}`);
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
