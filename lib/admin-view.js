// The admin pages as plain HTML. Data comes in ready from lib/pipeline.js and lib/db.js.
// Every form works without JavaScript; public/admin.js only makes them quicker to use.
// ctx is what every page needs: { counts, user, owner, ok, bad }.
// owner is true for people who may approve others and delete things. ok names the message to show after
// a change. bad holds a form that was refused: { form, message, values }.
import { companies, googleOn, owners } from './admin-auth.js';
import { CSS, FONT_FILE, icon, logoWhite } from './admin-style.js';
import { CHECK_PATH, withBase } from './base.js';
import { gradeOf, topGaps } from './checks.js';
import { dayText, istDay, istText, monthText } from './dates.js';
import { escapeHtml as e } from './http.js';
import { emailLink, openingLine, whatsappLink, whatsappText } from './messages.js';
import { aboutThem, headingOf, plainDetail } from './plain.js';
import { FRONT_DESK } from './phone.js';
import { pitchOf } from './report-notes.js';
import { isRunning, speedOn, WHY, worked } from './speed.js';
import { draftFor } from './summary-email.js';
import { mainTools } from './tech.js';
import { afterCall, byUrgency, CALL_NOW, callList, OUTCOMES, stageOf, STATUSES } from './pipeline.js';

const DAY = 86_400_000;
const PAGE = 50;
// Red is low, yellow is medium, green is good.
const COLOUR = { A: '#3c9a1f', B: '#3c9a1f', C: '#e0a100', D: '#e0a100', F: '#d93025' };
export const admin = (query = '') => withBase(`/admin${query}`);
export const siteLink = (host, hash = '') => admin(`?site=${encodeURIComponent(host)}${hash}`);
const reportLink = (token, kind = '') => withBase(`/api/report/${encodeURIComponent(token)}${kind && `?type=${kind}`}`);
export const tel = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

// Numbers beside the menu: only things that wait for someone to act.
export const menuCounts = (sites, requests, team, cold) => ({
  websites: callList(sites).length, cold,
  requests: requests.filter((r) => !r.done_at).length,
  team: team.filter((p) => p.status === 'waiting').length,
});
// The menu: one section for each place people come from, and the rest at the bottom. Each page is
// [id, label, address].
// Every id needs an icon in lib/admin-style.js, and every page a view in app/admin/route.js.
// public/admin-menu.js folds the menu to icons. On a phone the first page of each section is
// in the bar at the bottom, and the menu holds the rest.
// Each section: its name, its icon and its pages.
const SECTIONS = [
  ['DPDP Tool Enquiries', 'requests', [['websites', 'Websites', ''], ['results', 'Results', '?view=outcomes'], ['requests', 'Data requests', '?view=requests']]],
  ['Instantly Cold Emails', 'mail', [['cold', 'Email replies', '?view=cold'], ['outcomes', 'Results', '?view=outcomes&amp;of=emails']]],
];
const BAR = [['websites', 'DPDP Enquiries', ''], ['cold', 'Cold Emails', '?view=cold']];
const FOR_OWNERS = [['team', 'Team', '?view=team'], ['settings', 'Settings', '?view=settings']];
// What each number means, for people who hear the page instead of seeing it.
const WAITING = { websites: 'to call', requests: 'to answer', cold: 'waiting', team: 'to approve' };

// What to say after each change.
const DONE = {
  call: 'Saved.', note: 'Note saved.', followup: 'Follow-up saved.', contact: 'Contact saved.', added: 'Added, and the check is done. The reports are ready.', 'added-only': 'Added to your list. Our check could not open this website, so there is no score yet.', lead: 'Form details saved.',
  'deleted-note': 'Note deleted.', 'deleted-contact': 'Contact deleted.', 'deleted-lead': 'Form details deleted.', 'deleted-site': 'Deleted for good, with everything about it.', restored: 'It is back, with its full history.',
  'deleted-request': 'Data request deleted.', answered: 'Marked as answered.', reopened: 'Opened again.', synced: 'Up to date with Instantly.', 'deleted-cold': 'Lead deleted.', later: 'Saved here. Instantly will be updated as soon as it answers.',
  'summary-sent': 'The email with the summary report is sent.', 'summary-twice': 'This email was already sent from here, so we did not send it a second time. The History below shows when.', speed: 'The speed test is done.',
  settings: 'Settings saved.', started: 'This email is on again.', stopped: 'This email is off. Nobody gets it until you switch it on again.', original: 'The original words are back.', tested: 'Test email sent. Look in your inbox, and in Spam if it is not there.',
  approved: 'Approved. They can sign in now.', removed: 'They cannot open the admin now.',
};

const head = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${e(title)} · DPDP admin</title><link rel="preload" href="${FONT_FILE}" as="font" type="font/woff2" crossorigin><style>${CSS}</style><script src="${withBase('/admin-menu.js')}"></script><script src="${withBase('/admin.js')}" defer></script></head>`;

export function page(title, tab, ctx, body) {
  const { counts = {}, user = '', owner, ok } = ctx;
  const number = (id) => (counts[id] ? `<span class="n">${counts[id]}<span class="unit"> ${WAITING[id]}</span></span>` : '');
  const item = ([id, label, query]) => `<a href="${admin(query)}"${id === tab ? ' aria-current="page"' : ''}>${icon(id)}<span class="label">${label}</span>${number(id)}</a>`;
  const part = ([name, look, pages], i) => `<div role="group" aria-labelledby="part-${i}"><p class="part" id="part-${i}">${icon(look)}${name}</p>${pages.map(item).join('')}</div>`;
  const inside = (counts.requests || 0) + ((owner && counts.team) || 0);
  // At the top right on phones and tablets.
  const open = `<button type="button" class="open${tab && !BAR.some(([id]) => id === tab) ? ' here' : ''}" popovertarget="menu">${icon('menu')}<span class="label">Menu</span>${inside ? `<span class="n">${inside}<span class="unit"> more to do</span></span>` : ''}</button>`;
  const done = ctx.saved || (Object.hasOwn(DONE, ok || '') ? DONE[ok] : '');
  return `${head(title)}<body><a class="skip" href="#main">Skip to the page</a>
  <header class="side"><div class="top"><a class="brand" href="${admin()}">${logoWhite()}</a><button type="button" class="fold" aria-label="Close the menu" hidden>${icon('fold')}</button>${open}</div><div class="drawer" id="menu" popover><div class="drawer-top"><b>Menu</b><button type="button" popovertarget="menu" popovertargetaction="hide" aria-label="Close the menu">${icon('close')}</button></div><nav aria-label="Admin">${SECTIONS.map(part).join('')}</nav>
    <div class="end">${owner ? FOR_OWNERS.map(item).join('') : ''}<a href="${CHECK_PATH}" target="_blank" rel="noopener">${icon('out')}<span class="label">Open the checker</span></a>
    <form method="post" action="${admin()}"><input type="hidden" name="kind" value="logout"><button title="Signed in as ${e(user)}">${icon('signout')}<span class="label">Sign out${user ? `<small>${e(user)}</small>` : ''}</span></button></form></div></div></header><div class="bar" role="navigation" aria-label="Daily work">${BAR.map(item).join('')}</div>
  <main id="main" tabindex="-1">${done ? `<div class="saved" role="status">${done}</div>` : ''}${body}</main></body></html>`;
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
    : '<p class="alert" role="alert">Sign-in is not ready yet. Please tell the person who looks after this app.</p>'}</main>
    <footer><a href="${CHECK_PATH}">Back to the website checker</a><a href="${withBase('/privacy')}">Privacy Policy</a><a href="${withBase('/ai-cold-emails-ppt')}" target="_blank" rel="noopener">AI Cold Email Campaigns PPT</a></footer></div></body></html>`;

export const messagePage = (title, text, ctx = {}) => page(title, '', ctx, `<section class="panel pad narrow"><h1>${e(title)}</h1><p>${e(text)}</p><p style="margin:18px 0 0"><a class="btn" href="${admin()}">Go to Websites</a></p></section>`);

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
// A planned day: today, tomorrow, or Sat, 19 Dec.
export const dayWords = (day) => ({ [istDay(Date.now())]: 'today', [istDay(Date.now() + DAY)]: 'tomorrow' }[day] || dayText(day));
// How to name someone in a short sentence. "Dr Rao" stays whole.
export function firstName(name) {
  if (name === FRONT_DESK) return 'the front desk';
  if (name.includes('@')) return 'this person';
  const [word] = name.split(' ');
  return /^(mr|mrs|ms|miss|dr|shri|smt|prof|adv|ca)\.?$/i.test(word) || word.length < 2 ? name : word;
}
const CIRCLE = 2 * Math.PI * 20;
export const scoreRing = (score, big = false) => `<svg class="ring${big ? ' big' : ''}" viewBox="0 0 46 46" role="img" aria-label="${score == null ? 'No score' : `Score ${e(score)} out of 100`}"><circle class="rail" cx="23" cy="23" r="20"/>${score == null
  ? '<text class="none" x="23" y="26.500">None</text>'
  : `<circle cx="23" cy="23" r="20" stroke="${COLOUR[gradeOf(score)]}" stroke-linecap="round" stroke-dasharray="${((CIRCLE * score) / 100).toFixed(1)} ${CIRCLE.toFixed(1)}" transform="rotate(-90 23 23)"/><text x="23" y="27.800">${e(score)}</text>`}</svg>`;
// Call, or an email with the message that fits already filled in. opens is the id of the result
// buttons that appear once it is pressed (public/admin.js).
export const callLink = ({ name, phone, email }, { href = '', label = '', look = '', opens = '' } = {}) => `<a class="btn${look}" href="${e(phone ? tel(phone) : href || `mailto:${email}`)}" aria-label="${phone ? 'Call' : 'Email'} ${e(name)}"${opens ? ` data-called="${e(opens)}"` : ''}>${icon(phone ? 'phone' : 'mail')}${e(label) || (phone ? 'Call' : 'Email')}</a>`;
const chatButton = (p, text, look = '') => { const link = whatsappLink(p.phone, text); return link ? `<a class="btn light${look}" href="${e(link)}" target="_blank" rel="noopener noreferrer">${icon('chat')}WhatsApp</a>` : ''; };
// The one box on top of a page that says what to do next. Yellow, or calm when nothing waits.
export const nextBox = ({ title, text = '', actions = '', after = '', look = '' }) => `<div class="next${look}"><div><b class="big">${title}</b>${text ? `<br><span class="small">${text}</span>` : ''}</div>${actions ? `<span class="actions">${actions}</span>` : ''}${after}</div>`;
// The result buttons under someone in a list. They appear after Call is pressed.
export const afterCallForm = (id, { name, phone }, fields, buttons) => `<form class="after" id="${e(id)}" method="post" action="${admin()}" hidden>${hidden(fields)}<p>${phone ? `How did the call with ${e(firstName(name))} go?` : `What happened with ${e(firstName(name))}?`}</p><div class="outcomes">${buttons}</div></form>`;
// Search and the Filter menu beside the title. count is how many filters are on.
export const searchTools = ({ fields, q, label, hint, count, picks, csv, extra = '' }) => `<form class="tools" role="search" action="${admin()}" method="get" data-auto>${fields}
      <div class="find"><input id="q" type="search" name="q" aria-label="${label}" placeholder="${hint}" value="${e(q)}" maxlength="100"><button name="find" value="1" aria-label="Search">${icon('search')}</button></div>
      <details class="menu"><summary class="btn light${count ? ' on' : ''}">Filter${count ? ` (${count} on)` : ''}</summary><div class="stack picks">${picks}<noscript><button class="light">Show</button></noscript>${csv ? `<p><a href="${csv}">Download this list (CSV for Excel)</a></p>` : ''}</div></details>${extra}</form>`;
export const pickOne = (name, label, options, value, usual = '') => `<div><label for="pick-${name}">${label}</label><select id="pick-${name}" name="${name}"${value === usual ? '' : ' class="on"'}>${options.map(([id, text]) => `<option value="${e(id)}"${id === value ? ' selected' : ''}>${e(text)}</option>`).join('')}</select></div>`;
const plus = (label, body, open) => `<details class="plus"${open ? ' open' : ''}><summary>${label}</summary>${body}</details>`;
// "How did it go?" on the page of one website or one person. Each result is [button, what follows].
// The box that opens asks for another day and a note; without JavaScript both are fields here. pin keeps it in reach at the bottom of a phone while they are on a call.
export function resultCard({ id, title, pin, fields, values, bad, results, dayHint, noteLabel }) {
  const refused = bad?.form === id;
  const dateTrouble = refused && /date/.test(bad.message);
  return `<section class="panel pad${pin ? ' pin' : ''}" id="${id}"><form method="post" action="${admin()}">${hidden(fields)}${problem(bad, id)}<h2>${title}</h2>
      <div class="told">${results.map(([button, follows]) => `<span>${button}<small>${e(follows)}</small></span>`).join('')}</div>
      <div class="pluses">${plus('Only write a note', `<label for="note">${noteLabel}</label><textarea id="note" name="note" rows="3" maxlength="1000">${e(values.note)}</textarea><button name="outcome" value="note" class="light mini">Save note</button>`, values.note || (refused && !dateTrouble))}
      <noscript>${plus('Choose another day', `<label for="call-next">Day</label><input id="call-next" type="date" name="next_call" min="${istDay(Date.now())}" value="${e(values.next_call)}"><p class="hint">${dayHint}</p>`, values.next_call || dateTrouble)}</noscript></div></form></section>`;
}
// A note on a page where there is no call to save.
const noteForm = (fields, bad, text) => `<form method="post" action="${admin()}" class="stack" style="margin-bottom:18px">${hidden(fields)}${problem(bad, 'call')}<div><label for="note">Write a note for the team</label><textarea id="note" name="note" rows="2" maxlength="1000">${e(text)}</textarea></div><button name="outcome" value="note" class="light">Save note</button></form>`;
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
export const deleteForm = (owner, fields, { title, text, label, yes = 'Delete', look = 'link', image = '' }) => (!owner ? '' : `<form method="post" action="${admin()}" data-title="${e(title)}" data-confirm="${e(text)}" data-yes="${e(yes)}">${hidden(fields)}<input type="hidden" name="sure" value="">${
  ['title', 'text', 'yes'].map((k) => `<input type="hidden" name="ask_${k}" value="${e({ title, text, yes }[k])}">`).join('')}${image ? `<button class="${look}" aria-label="${e(label)}" title="Delete">${icon(image)}</button>` : `<button class="${look}">${e(label)}</button>`}</form>`);
export const confirmPage = (form, back, ctx) => page('Are you sure?', '', ctx, `<section class="panel pad confirm narrow"><h1>${e(form.get('ask_title') || 'Are you sure?')}</h1><p>${e(form.get('ask_text') || 'This cannot be undone.')}</p>
  <form method="post" action="${admin()}">${hidden({ kind: form.get('kind'), id: form.get('id') ?? undefined, host: form.get('host') ?? undefined, email: form.get('email') ?? undefined, sure: '1' })}<div class="actions"><a class="btn light" href="${e(withBase(back))}">Keep it</a><button class="danger">${e(form.get('ask_yes') || 'Delete')}</button></div></form></section>`);

// Keeps what was typed when a form is refused, and says why next to it.
export const typed = (bad, id) => (bad?.form === id ? bad.values : null);
export const problem = (bad, id) => (bad?.form === id ? `<p class="alert" role="alert">${e(bad.message)}</p>` : '');
// free: nothing here has to be filled in.
const personFields = (id, p, role = true, free = false) => `<div class="two">
  <div><label for="${id}-name">Name${free ? ' (optional)' : ''}</label><input id="${id}-name" name="name" value="${e(p.name)}" maxlength="100" autocomplete="off"${free ? '' : ' required'}></div>
  ${role ? `<div><label for="${id}-role">Role (optional)</label><input id="${id}-role" name="role" value="${e(p.role)}" maxlength="60" autocomplete="off" placeholder="Marketing head"></div>` : ''}
  <div><label for="${id}-phone">Phone${role && !free ? '' : ' (optional)'}</label><input id="${id}-phone" name="phone" type="tel" value="${e(p.phone)}" maxlength="20" autocomplete="off"></div>
  <div><label for="${id}-email">Email${free ? ' (optional)' : ''}</label><input id="${id}-email" name="email" type="email" value="${e(p.email)}" maxlength="200" autocomplete="off"${role ? '' : ' required'}></div></div>`;

// A result button that first says, in a small box, what will happen (public/admin.js). Each line of
// will is one thing that happens. {day} becomes the day we pick, which can be changed in that box.
export const askButton = (id, label, { title, will, day = '', needsDate = false, note = false, yes = '', busy = '' }, look = '') => `<button name="outcome" value="${id}"${look ? ` class="${look}"` : ''} data-ask="${e(will.filter(Boolean).join('\n'))}" data-ask-title="${e(title)}" data-ask-day="${e(day)}"${needsDate ? ' data-ask-date' : ''}${note ? ' data-ask-note' : ''}${yes ? ` data-ask-yes="${e(yes)}"` : ''}${busy ? ` data-busy="${e(busy)}"` : ''}>${e(label)}</button>`;

// ---------- Websites and calls ----------

// Deleting only moves a website to the Archive. Owners can delete, everyone can bring it back.
const archiveButton = (s, ctx, { back = '', ...options } = {}) => deleteForm(ctx.owner, { kind: 'site-delete', host: s.host, back }, { title: `Delete ${s.host}?`, label: 'Delete this website', yes: 'Yes, delete',
  text: `It moves to the Archive with its full history${s.leads.length ? ', and no more emails go to the people who filled in the form' : ''}. It comes back by itself when someone checks it again, and you can bring it back at any time.`, ...options });
const restoreButton = (s, look = 'light') => `<form method="post" action="${admin()}">${hidden({ kind: 'site-restore', host: s.host })}${askButton('restore', 'Bring back', { title: `Bring back ${s.host}?`, will: ['It leaves the Archive and is in the lists again.', 'Its history, status and planned call are as they were.'], yes: 'Yes, bring back' }, look)}</form>`;
const undoLine = (s) => `<span><b>Deleted.</b> ${e(s.host)} is in the Archive with its full history.</span><form method="post" action="${admin()}">${hidden({ kind: 'site-restore', host: s.host })}<button class="link">Undo</button></form><a href="${admin('?show=hidden')}">Open the Archive</a>`;

// One tap to change where a website stands: back in the lists, or out of them.
const moveButton = (s, status, label, ask, look) => `<form method="post" action="${admin()}">${hidden({ kind: 'followup', host: s.host, status, owner: s.owner })}${askButton('move', label, ask, look)}</form>`;
const bringBack = (s, look) => (s.archived ? restoreButton(s, look) : moveButton(s, 'new', s.status === 'ignore' ? 'Bring back' : 'Open again', { title: `${s.status === 'ignore' ? 'Bring back' : 'Open'} ${s.host}${s.status === 'ignore' ? '' : ' again'}?`,
  will: ['Its status becomes New.', `It moves to “${s.person ? 'Call now' : 'No contact yet'}”.`, 'Nothing is deleted.'], yes: s.status === 'ignore' ? 'Yes, bring back' : 'Yes, open again' }, look));
const ignoreButton = (s, look) => moveButton(s, 'ignore', 'Ignore this website', { title: `Ignore ${s.host}?`,
  will: ['It moves to the Archive and stays there, also when someone checks it again.', 'It is not counted in the results.', 'You can bring it back at any time.'], yes: 'Yes, ignore' }, look);

// What each result does to a website. The same rules save it (lib/pipeline.js).
const results = (s) => Object.entries(OUTCOMES).map(([id, o]) => {
  const { status, nextCall } = afterCall(id, s.status);
  return [askButton(id, o.label, { title: `Save “${o.label}”${s.person ? ` for ${s.person.name}` : ''}?`, day: nextCall, note: true, will: [
    `${s.host} ${status === s.status ? 'stays' : 'is marked as'} “${STATUSES[status]}”.`,
    nextCall ? 'It comes back to your call list on {day}.' : 'It leaves the call list, and any planned call is removed.',
    id === 'won' && 'It is counted in this month’s results.'] }, 'light'), nextCall ? `Call again ${dayWords(nextCall)}` : 'Finished'];
});
const resultButtons = (s) => results(s).map(([button]) => button).join('');

const isCall = (s) => s.next.rank >= CALL_NOW;
// Why this one, in a few words.
const whyCall = (s) => (s.next.rank !== 100 ? e(s.next.why) : `<span class="late">${s.nextCall < istDay(Date.now()) ? `Call was due ${e(dayText(s.nextCall))}` : 'Call is due today'}</span>`);

// The tabs. The first one is the whole list. Each of the others is one step of the work, and a
// website is in exactly one of them (stageOf in lib/pipeline.js).
const TABS = {
  all: ['All<span class="wide"> websites</span>', ''],
  calls: ['Call now', ''],
  planned: ['Call later', 'You have set a day for these. They move to “Call now” on that day.'],
  find: ['No contact<span class="wide"> yet</span>', 'They checked their website but left no details. Find a phone number or email for them.'],
  closed: ['Finished', 'They became a client, or are not interested.'],
  hidden: ['Archive', 'Deleted and ignored websites, with their full history. A deleted one comes back by itself when someone checks it again. An ignored one stays here.'],
};
// A second, separate choice that works inside every step.
const WHO = {
  all: ['All websites', () => true],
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

// Who to call, or that the form was not filled in.
function whoCell(s) {
  const p = s.person;
  if (!p) return `<span class="muted small">${s.leads.length ? '' : 'Form not filled'}</span>`;
  const others = s.leads.length + s.contacts.length - 1;
  return `<b>${e(p.name)}</b><div class="muted small">${e(p.phone || p.email)}${others > 0 ? ` · ${others} more` : ''}</div>`;
}
// Why to call now, or what the team has done or planned. Empty when there is no news.
function whyCell(s) {
  if (s.archived) return `<span>Deleted ${e(istText(s.updated))}</span>`;
  const owner = s.owner ? `<div>Looked after by ${e(s.owner)}</div>` : '';
  if (s.ours && !s.person) return '<span>Our own website</span>';
  if (isCall(s)) return `${s.next.rank === 100 ? whyCall(s) : `<span>${whyCall(s)}</span>`}${owner}`;
  if (s.status === 'new' && !s.nextCall) return s.next.rank === 40 ? `<span>${e(s.next.why)}</span>` : '';
  return `<span>${e([s.status !== 'new' && STATUSES[s.status], s.nextCall && s.next.rank && `Call again ${dayWords(s.nextCall)}`].filter(Boolean).join('. '))}</span>${owner}`;
}
const checked = (s) => (s.scans.length ? `Checked ${ago(s.scans[0].created)}` : s.leads.length ? 'Our check could not open it' : 'Added by the team');

// What was saved, for the green line on top.
const savedLine = (s) => `<span><b>Saved.</b> ${e(s.person?.name || s.host)}: ${e(STATUSES[s.status])}${s.nextCall ? `. Call again ${e(dayWords(s.nextCall))}` : ''}.</span>`;
const callPerson = (s, options) => callLink(s.person, { href: siteLink(s.host, '#summary'), ...options });

// The box above the list: one person to call, and how many wait after that.
function nextPerson(sites, back) {
  const [s, ...others] = callList(sites);
  if (!s) {
    const find = sites.filter((x) => stageOf(x) === 'find').length;
    return nextBox({ look: ' calm', title: 'Nobody to call right now. Well done.', text: find ? `${plural(find, 'website has', 'websites have')} no contact yet. You can look for one.` : '', actions: find ? `<a class="btn light" href="${admin('?show=find')}">See them</a>` : '' });
  }
  const text = `${whyCall(s)}. ${others.length ? `${plural(others.length, 'more person', 'more people')} to call after that.` : 'Nobody else is waiting.'}`;
  if (!s.person) return nextBox({ title: `Find a contact for ${e(s.host)}`, text, actions: `<a class="btn" href="${siteLink(s.host)}">Find contact</a>` });
  const verb = s.person.phone ? 'Call' : 'Email';
  return nextBox({ title: `${verb} ${e(s.person.name)} first`, text, actions: callPerson(s, { label: `${verb} ${s.person.name === FRONT_DESK ? 'now' : firstName(s.person.name)}`, opens: 'after-first' }),
    after: afterCallForm('after-first', s.person, { kind: 'call', host: s.host, back }, resultButtons(s)) });
}

const RESULT_COLUMNS = [['checks', 'Websites checked'], ['enquiries', 'Forms filled'], ['calls', 'Calls saved'], ['won', 'Became a client']];
// Each section of the menu has its own results, with the same look.
export function resultsPage(tab, ctx, body) {
  const title = `Results of ${SECTIONS.find(([, , pages]) => pages.some(([id]) => id === tab))[0]}`;
  return page(title, tab, ctx, `<div class="head"><h1>${title}</h1></div><div class="results">${body}</div>`);
}

// This month in four numbers, and the last 12 months below. months comes newest first, from
// lib/pipeline.js.
export function websiteResultsPage({ months, ctx }) {
  const [now] = months;
  const total = (key) => months.reduce((n, m) => n + m[key], 0);
  return resultsPage('results', ctx, `<h2 style="margin-top:0">${e(monthText(now.month))}</h2><div class="stats">${RESULT_COLUMNS.map(([key, label]) => `<div class="panel"><b>${now[key]}</b>${label}</div>`).join('')}</div>
    <h2>Month by month</h2><div class="panel scroll" tabindex="0" role="region" aria-label="Results month by month"><table class="months"><thead><tr><th scope="col">Month</th>${RESULT_COLUMNS.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${months.map((m) => `<tr><th scope="row">${e(monthText(m.month))}</th>${RESULT_COLUMNS.map(([key]) => `<td${m[key] ? '' : ' class="muted"'}>${m[key]}</td>`).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">All 12 months</th>${RESULT_COLUMNS.map(([key]) => `<td>${total(key)}</td>`).join('')}</tr></tfoot></table></div>
      <p class="muted small">A website checked twice counts as two checks. Our own, ignored and deleted websites are left out.</p>`);
}

// Every website in one list, with a tab for each step of the work.
export function websitesPage({ sites, query, alerts = '', waiting = '', ctx }) {
  const { show, who, sort, usual, q, searched, list } = chosenWebsites(sites, query, ctx.user);
  const limit = limitOf(query);
  const link = linker('', { show, who, sort, q });
  const size = (id) => searched.filter((s) => stageOf(s) === id).length;
  const shown = list.slice(0, limit);
  const id = (s) => `after-${s.host}`;
  const canCall = (s) => s.person && ['calls', 'planned'].includes(stageOf(s));
  const act = (s) => {
    if (stageOf(s) === 'hidden') return bringBack(s, 'light');
    if (canCall(s)) return callPerson(s, { look: isCall(s) ? '' : ' light', opens: id(s) });
    const find = !s.person && !s.ours && !['hidden', 'closed'].includes(stageOf(s));
    return `<a class="btn light" href="${siteLink(s.host)}" aria-label="${find ? 'Find a contact for' : 'Open'} ${e(s.host)}">${find ? '<span>Find<span class="wide"> contact</span></span>' : 'Open'}</a>`;
  };
  const row = (s) => `<li class="row site${s.person ? '' : ' none'}">${scoreRing(s.score)}
      <div class="host"><a class="name" href="${siteLink(s.host)}">${e(s.host)}</a><div class="muted small">${e(checked(s))}${s.ours && s.person ? ' · our own website' : ''}</div></div>
      <div class="who">${whoCell(s)}</div><div class="why muted small">${whyCell(s)}</div><div class="go">${act(s)}${s.archived ? '' : archiveButton(s, ctx, { back: show, label: `Delete ${s.host}`, look: 'bin', image: 'bin' })}</div>${canCall(s) ? afterCallForm(id(s), s.person, { kind: 'call', host: s.host, back: show }, resultButtons(s)) : ''}</li>`;
  const tabs = Object.keys(TABS).filter((t) => ['all', 'calls', show].includes(t) || size(t));
  const tab = (t) => `<a href="${link({ show: t, sort: '' })}"${t === show ? ' aria-current="true"' : ''}>${TABS[t][0]} <b>${t === 'all' ? searched.filter((s) => stageOf(s) !== 'hidden').length : size(t)}</b></a>`;
  const options = (all) => Object.entries(all).map(([value, [text]]) => [value, text]);
  const start = admin();
  const done = ctx.ok === 'call' && sites.find((s) => s.host === query.get('done'));
  const deleted = ctx.ok === 'archived' && sites.find((s) => s.host === query.get('done') && s.archived);
  const saved = done ? `${savedLine(done)}<a href="${siteLink(done.host)}">Open or correct it</a>` : deleted ? undoLine(deleted) : '';
  return page('Websites', 'websites', { ...ctx, saved }, `${alerts}<div class="head"><h1>Websites</h1>${searchTools({
    fields: hidden({ show: show === 'all' ? '' : show }), q, label: 'Find a website, name, email or phone', hint: 'Name, website or phone', count: (who !== 'all') + (sort !== usual), csv: list.length ? link({ format: 'csv' }) : '',
    picks: `${pickOne('who', 'Show', options(WHO), who, 'all')}${pickOne('sort', 'Order', options(SORTS), sort, usual)}`,
    extra: `<a class="btn light" href="${admin('?view=add')}"><span>Add<span class="wide"> website</span></span></a>` })}</div>
    ${q || show === 'hidden' ? '' : nextPerson(sites, show)}
    <nav class="tabs" aria-label="Websites">${tabs.map(tab).join('')}</nav>
    ${TABS[show][1] ? `<p class="muted about">${TABS[show][1]}</p>` : ''}
    ${q || who !== 'all' ? `<p class="about"><b>${plural(list.length, 'website')}</b> in this list${q ? ` for “${e(q)}”` : ''}${who !== 'all' ? `, ${WHO[who][0].toLowerCase()}` : ''}. <a href="${start}">Clear the search and filter</a></p>` : ''}
    ${list.length ? `<ul class="list panel">${shown.map(row).join('')}</ul>` : `<div class="panel empty">${q ? `Nothing matches “${e(q)}”. Check the spelling, or search with only a part of it.` : who !== 'all' ? 'Nothing here with this filter.' : show === 'calls' ? 'Nobody to call right now. Well done.' : 'No websites here yet.'}${show !== 'all' || who !== 'all' || q ? ` <a href="${start}">Show all websites</a>` : ''}</div>`}
    ${more(shown.length, list.length, link({ n: limit + PAGE }))}
    ${waiting}`);
}

export function addPage({ ctx }) {
  const p = typed(ctx.bad, 'site-new') || {};
  return page('Add a website', 'websites', ctx, `<p class="back"><a href="${admin()}">← Back to the list</a></p><div class="head"><h1>Add a website</h1></div><p class="muted lede">For a client who wants an audit, or someone you found yourself. Only the website is needed. We check it straight away, the same way as on the main page.</p>
    <div class="cols"><form method="post" action="${admin()}" class="panel pad stack">${hidden({ kind: 'site-add' })}${problem(ctx.bad, 'site-new')}
      <div><label for="new-host">Website <span class="must" aria-hidden="true">*</span></label><input id="new-host" name="host" value="${e(p.host)}" placeholder="clientwebsite.com" maxlength="200" required autocapitalize="none" spellcheck="false" autocomplete="off"></div>
      ${personFields('new', p, true, true)}<p class="hint">Without a phone number or email, it waits under “No contact yet” until you add one.</p>
      <div class="actions"><button data-busy="Checking the website…">Add to the call list</button></div><p class="hint">The check takes about a minute. Please keep this page open.</p></form>
    <section class="panel pad"><h2>Or invite them</h2><p class="muted">They check their website themselves. Send them this link by email or WhatsApp. Their website is already filled in.</p>
    <form class="stack" style="margin-top:14px" action="${CHECK_PATH}" method="get" target="_blank"><div><label for="prospect">Their website</label><input id="prospect" name="site" placeholder="clientwebsite.com" required maxlength="200" autocapitalize="none" spellcheck="false"></div>
      <div class="actions"><button type="button" class="light" data-copy-from="prospect" data-copy="${CHECK_PATH}?site=" hidden>Copy link</button><button class="light">Open link</button></div></form></section></div>`);
}

// ---------- One website ----------

function trend(scans) {
  const points = scans.slice(0, 20).reverse();
  if (points.length < 2) return '';
  const x = (i) => 6 + (i * 288) / (points.length - 1);
  const y = (score) => 62 - (score * 54) / 100;
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ');
  return `<h3 style="margin:18px 0 8px">Score over time</h3><svg class="trend" viewBox="0 0 300 70" preserveAspectRatio="none" role="img" aria-label="Score over the last ${points.length} checks, from ${e(points[0].score)} to ${e(points.at(-1).score)}">
    <polygon fill="#f0edfb" points="6,62 ${line} 294,62"/><polyline fill="none" stroke="#17008a" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${line}"/></svg>
    <div class="hist small"><span>First ${e(points[0].score)}</span><span>Latest <b>${e(points.at(-1).score)}</b></span></div>`;
}

// The sandbox stops anything inside an email from running here or opening on this page.
const mailBlock = (m) => `<details><summary><b>${e(m.subject)}</b><br><span class="muted small">To ${m.recipient ? e(m.recipient) : 'the sales team'} · ${e(mailState(m))}</span></summary>
  <iframe sandbox loading="lazy" title="${e(m.subject)}" srcdoc="${e(m.html)}"></iframe></details>`;

// Calls, notes, checks, enquiries and emails in one list, newest first.
function timeline({ site: s, notes, mails, ctx }, extra) {
  return history([
    ...notes.map((n) => ({ at: n.created, log: n.kind === 'log', who: n.author, note: n })),
    ...s.scans.map((x, i) => {
      const step = s.scans[i + 1] ? x.score - s.scans[i + 1].score : 0;
      return { at: x.created, log: true, text: `Website checked: ${x.score}${step ? `, ${step > 0 ? 'up' : 'down'} ${Math.abs(step)}` : ''}` };
    }),
    ...s.leads.map((l) => ({ at: l.created, log: true, text: l.kind === 'review' ? `${l.name} asked for a manual review` : `${l.name} filled in the form` })),
    ...mails.filter((m) => m.status === 'sent').map((m) => ({ at: m.sent_at, log: true, text: `Email sent to ${m.recipient || 'the sales team'}: ${m.subject}` })),
  ], ctx, 'note', { host: s.host }, extra);
}
// Notes and events, newest first. kind and fields say how a note is changed: note-edit or note-delete.
// extra stands between the title and the list, tail below it.
export function history(list, { bad, owner }, kind, fields, { extra = '', tail = '' } = {}) {
  const items = list.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200);
  const row = (x) => {
    const id = x.note && `note-${x.note.id}`;
    const ids = x.note && { id: x.note.id, ...fields };
    const edit = !x.note || (x.log && !owner) ? '' : `<div class="actions">${x.log ? '' : `<details class="edit"${typed(bad, id) ? ' open' : ''}><summary>Edit</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: `${kind}-edit`, ...ids })}${problem(bad, id)}<div><label for="${id}-body">Note</label><textarea id="${id}-body" name="note" rows="3" maxlength="1000" required>${e(typed(bad, id)?.note ?? x.note.body)}</textarea></div><button>Save note</button></form></details>`}
      ${deleteForm(owner, { kind: `${kind}-delete`, ...ids }, { title: 'Delete this note?', text: 'It is removed for everyone and cannot be brought back.', label: 'Delete' })}</div>`;
    return `<li${id ? ` id="${id}"` : ''}><div class="body">${e(x.note ? x.note.body : x.text)}</div><span class="muted small">${e(istText(x.at))}${x.who ? ` · ${e(x.who)}` : ''}</span>${edit}</li>`;
  };
  const first = 6;
  const older = items.slice(first);
  return `<section class="panel pad" id="history"><h2>History</h2>${extra}${items.length ? `<ul class="time">${items.slice(0, first).map(row).join('')}</ul>` : '<p class="muted">Nothing has happened yet.</p>'}${older.length ? `<details${older.some((x) => x.note && bad?.form === `note-${x.note.id}`) ? ' open' : ''}><summary>Show ${older.length} older</summary><ul class="time" style="padding-top:12px">${older.map(row).join('')}</ul></details>` : ''}${tail}</section>`;
}

// The other pages of one website, opened from "More". Each does one thing.
const PARTS = { people: 'People and their details', status: 'Correct the status' };
// A refused form is shown again on the page it came from.
function partOf(ctx, s) {
  const form = ctx.bad?.form || '';
  if (!form) return pick(PARTS, ctx.part, '');
  if (/^(contact-\d|enquiry-)/.test(form) || (form === 'contact-new' && s.person)) return 'people';
  return form === 'followup' ? 'status' : '';
}
const partLink = (s, part) => siteLink(s.host, `&amp;edit=${part}`);
const agreed = (l) => (l.marketing ? 'Agreed to updates and offers.' : 'Did not agree to updates and offers. Talk only about this report.');

function addForm(s, { bad, found }, label) {
  const any = found && (found.phones.length || found.emails.length);
  return `<form method="post" action="${admin()}" class="stack" id="contact-new">${hidden({ kind: 'contact-add', host: s.host, form: 'contact-new' })}${problem(bad, 'contact-new')}${personFields('contact-new', typed(bad, 'contact-new') || (any ? { name: FRONT_DESK, phone: found.phones[0]?.value, email: found.emails[0]?.value } : {}))}<p class="hint">Add a phone number, an email, or both.</p><button${s.person ? ' class="light"' : ''}>${label}</button></form>`;
}

function peoplePage({ site: s, mails, ctx }) {
  const { bad } = ctx;
  const newest = (p) => (p === s.person && s.leads.length + s.contacts.length > 1 ? ' <span class="tag">Call this one first</span>' : '');
  const reach = (p) => [p.phone && `<a href="${e(tel(p.phone))}">${e(p.phone)}</a>`, p.email && `<a href="mailto:${e(p.email)}">${e(p.email)}</a>`].filter(Boolean).join(' · ');
  const contactRow = (c) => {
    const id = `contact-${c.id}`;
    return `<div class="person" id="${id}"><h3>${e(c.name)}${newest(c)}</h3><p>${reach(c)}</p><p class="muted small">${c.role ? `${e(c.role)} · ` : ''}Added${c.author ? ` by ${e(c.author)}` : ''} ${e(ago(c.created))}</p>
      <div class="actions"><details class="edit"${typed(bad, id) ? ' open' : ''}><summary>Edit</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'contact-edit', id: c.id, host: s.host })}${problem(bad, id)}${personFields(id, typed(bad, id) || c)}<button>Save contact</button></form></details>
      ${deleteForm(ctx.owner, { kind: 'contact-delete', id: c.id, host: s.host }, { title: `Delete ${c.name}?`, text: 'This contact is removed for everyone and cannot be brought back.', label: 'Delete' })}</div></div>`;
  };
  const enquiry = (l) => {
    const sent = mails.filter((m) => Number(m.lead_id) === l.id);
    const id = `enquiry-${l.id}`;
    const last = s.leads.length === 1;
    return `<div class="person" id="${id}"><h3>${e(l.name)}${newest(l)}</h3><p>${reach(l)}</p>
      <p class="muted small">Filled in the form ${e(ago(l.created))}${l.score == null ? '' : `, score ${e(l.score)}`}. ${agreed(l)}</p>
      <div class="actions"><details class="edit"${typed(bad, id) ? ' open' : ''}><summary>Edit</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'lead-edit', id: l.id, host: s.host })}${problem(bad, id)}${personFields(id, typed(bad, id) || l, false)}<button>Save details</button></form></details>
      ${sent.length ? `<details class="edit"><summary>${plural(sent.length, 'email')} from us</summary>${sent.map(mailBlock).join('')}</details>` : ''}
      ${deleteForm(ctx.owner, { kind: 'lead-delete', id: l.id, host: s.host }, { title: `Delete the form details of ${l.name}?`, text: `Their details and emails are removed for good.${last ? ' The notes about this website are removed too, because they can mention this person.' : ''}`, label: 'Delete' })}</div></div>`;
  };
  const people = [...s.leads, ...s.contacts].sort((a, b) => b.created.localeCompare(a.created)).map((p) => (s.leads.includes(p) ? enquiry(p) : contactRow(p)));
  return `<div class="cols">${people.length ? `<section class="panel">${people.join('')}</section>` : '<div class="panel empty">Nobody here yet. Add the first person.</div>'}<section class="panel pad"><h2>Add ${people.length ? 'another' : 'a'} person</h2>${addForm(s, ctx, people.length ? 'Add person' : 'Save and start calling')}</section></div>`;
}

// Nobody to call yet: look on their website, or type the details.
function findBox(s, { found }) {
  if (found?.phones.length || found?.emails.length) return nextBox({ title: 'We found contact details on their website', text: 'Check them below, then save.' });
  if (found) return nextBox({ title: found.opened ? 'We found no phone number or shared email on their website' : 'Their website did not open for us', text: 'Please look yourself or search on Google, then write the details below.' });
  return nextBox({ look: ' main-job', title: 'Find someone to call', text: 'We can look on their website for a phone number and email. It can take up to a minute. Nothing is saved until you press Save.',
    actions: `<form method="post" action="${admin()}">${hidden({ kind: 'contact-find', host: s.host })}<button data-busy="Looking on their website…">Find phone and email for me</button></form>` });
}
function findCard(s, ctx) {
  const { found } = ctx;
  const any = found && (found.phones.length || found.emails.length);
  const row = (field, list) => list.map((f, i) => `<li><b>${e(f.value)}</b> <span class="muted small">from ${/contact/i.test(f.url) ? 'their contact page' : 'their website'}</span> ${list.length > 1 ? `<button type="button" class="light mini" hidden data-fill="contact-new-${field}" data-value="${e(f.value)}"${i ? '' : ' aria-pressed="true"'}>Use this</button>` : ''}</li>`).join('');
  return `<section class="panel pad" id="people"><h2>${any ? 'Check the details, then save' : found ? 'Write the details' : 'Or write the details yourself'}</h2>
    ${any ? `<div class="finder"><ul>${row('phone', found.phones)}${row('email', found.emails)}</ul></div>` : `<p class="links" style="margin:-6px 0 12px"><a href="https://${e(s.host)}" target="_blank" rel="noopener noreferrer">Look on their website</a><a href="https://www.google.com/search?q=${encodeURIComponent(`${s.host} contact phone email`)}" target="_blank" rel="noopener noreferrer">Search on Google</a></p>`}
    ${addForm(s, ctx, 'Save and start calling')}</section>`;
}

function statusPage({ site: s, owners, ctx }) {
  const today = istDay(Date.now());
  const plan = typed(ctx.bad, 'followup') || { status: s.status, next_call: s.nextCall, owner: s.owner };
  return `<form method="post" action="${admin()}" class="panel pad stack narrow">${hidden({ kind: 'followup', host: s.host })}${problem(ctx.bad, 'followup')}
        <div><label for="status">Status</label><select id="status" name="status">${Object.entries(STATUSES).map(([id, label]) => `<option value="${id}"${id === plan.status ? ' selected' : ''}>${label}</option>`).join('')}</select></div>
        <div><label for="next">Next call</label><input id="next" type="date" name="next_call" min="${s.nextCall && s.nextCall < today ? s.nextCall : today}" value="${e(plan.next_call)}"><p class="hint">Leave it empty when no call is planned.</p></div>
        <div><label for="owner">Looked after by</label><input id="owner" name="owner" value="${e(plan.owner)}" maxlength="40" list="owners" autocomplete="off"><datalist id="owners">${owners.map((o) => `<option value="${e(o)}">`).join('')}</datalist></div><button>Save changes</button></form>`;
}

// The first words, and the problems to talk about with a question for each.
function sayCard(s, { result, user }) {
  const gaps = topGaps(result?.findings || [], 5);
  const point = (g) => `<li><h3>${e(headingOf(g))}</h3><p class="muted small">${e(aboutThem(plainDetail(g)))}</p><p>Ask: “${e(pitchOf(g)[1])}”</p></li>`;
  const talk = gaps.length ? `<ol class="points">${gaps.slice(0, 3).map(point).join('')}</ol>${gaps.length > 3 ? `<details><summary>Show ${gaps.length - 3} more to talk about</summary><ol class="points" style="counter-reset:p 3;margin-top:8px">${gaps.slice(3).map(point).join('')}</ol></details>` : ''}`
    : `<p class="muted" style="margin-top:14px">${result?.findings ? 'No problems found in the latest check.' : 'There is no check result yet.'}</p>`;
  const asked = s.leads.includes(s.person) && !s.person.marketing ? `<p class="small" style="margin-top:10px">${agreed(s.person)}</p>` : '';
  if (!s.person.phone) return `<section class="panel pad say" id="say"><h2>What you can mention</h2>${asked}${talk}</section>`;
  return `<section class="panel pad say" id="say"><h2>What to say</h2><p class="ask">“${e(openingLine({ site: s, person: s.person, user }))}”</p>${asked}${gaps.length ? '<h3 style="margin:18px 0 -6px">Then talk about</h3>' : ''}${talk}</section>`;
}

// One email and one WhatsApp message about the summary report, filled in for this person. The parts
// are links and one form, so it also works without JavaScript.
function summaryCard(s, { result, all, mails, mailReady, draftId, text, ctx }) {
  const p = s.person;
  const { bad, user, owner } = ctx;
  const draft = draftFor({ person: p, host: s.host, result, user, all });
  const v = typed(bad, 'summary') || draft;
  const report = draft.withReport;
  const sent = mails.filter((m) => m.status === 'sent').at(-1);
  const link = emailLink(v.to, { subject: v.subject, text: v.body });
  const send = !report ? '' : mailReady ? askButton('send', sent ? 'Send again with PDF' : 'Send email with PDF', { title: 'Send this email?', yes: 'Yes, send it', busy: 'Sending…', will: ['It goes to {to}, with the summary PDF attached.', sent && `They already got one on ${istText(sent.sent_at)}.`] })
    : `<p class="hint">Emails are off, so this page cannot send. ${owner ? `<a href="${admin('?view=settings')}">Set them up in Settings</a>.` : 'Please tell the owner of this admin.'}</p>`;
  const chat = whatsappLink(p.phone, text);
  const email = `<section class="panel pad" id="summary"><div class="summary-top"><h2>${report ? 'Email the summary report' : 'Write an email'}</h2>${report ? `<div class="actions">${pdfLink(latestToken(s), 'summary', PDF_BUTTON)}</div>` : ''}</div>
    ${sent ? `<p class="sent">${icon('mail')}Sent on ${e(istText(sent.sent_at))}</p>` : ''}
      <form method="post" action="${admin()}" class="stack" data-letter>${hidden({ kind: 'summary-send', host: s.host, person: personKey(s, p), draft: draftId })}${problem(bad, 'summary')}
        <div><label for="sum-to">To</label><input id="sum-to" name="to" type="email" value="${e(v.to)}" maxlength="200" autocomplete="off" required${v.to ? '' : ' placeholder="No email address yet"'}></div>
        <div><label for="sum-subject">Subject</label><input id="sum-subject" name="subject" value="${e(v.subject)}" maxlength="200" autocomplete="off" required></div>
        <div><label for="sum-body">Message</label><textarea id="sum-body" name="body" rows="18" maxlength="4000" required>${e(v.body)}</textarea></div>
        <div class="actions">${send}<a class="btn light" data-mailto href="${e(link)}">Open in my email app</a></div>
        ${report ? '<p class="hint">Your email app opens with the text only. Attach the Summary PDF there by hand.</p>' : ''}</form></section>`;
  const whatsapp = `<section class="panel pad" id="whatsapp"><h2>Send a WhatsApp message</h2><p class="text">${e(text)}</p><div class="actions">${chat ? `<a class="btn" href="${e(chat)}" target="_blank" rel="noopener noreferrer">${icon('chat')}Open WhatsApp</a>` : ''}<button type="button" class="light" data-copy-text="${e(text)}" hidden>Copy</button></div>
      <p class="hint">${chat ? `Opens a chat with ${e(p.phone)}. You can change the text there before you send it.${report ? ' A PDF has to be attached by hand.' : ''}` : 'There is no phone number yet, so we cannot open a chat.'}</p></section>`;
  return { email, whatsapp };
}

// Both PDF buttons look the same and stand in the same corner of their card.
const PDF_BUTTON = ' class="btn light"';
const pdfLink = (token, kind, look = '') => `<a${look} target="_blank" rel="noopener" href="${kind === 'summary' ? reportLink(token, 'summary') : reportLink(token)}">${kind === 'summary' ? 'Summary' : 'Detailed'} PDF</a>`;

// The detailed report, then the scores and the main tools in one strip. A finished website has no
// Summarized view, so its summary PDF is here too.
function detailCards(s, { result, speed, both, ctx }) {
  const token = latestToken(s);
  const testing = isRunning(speed);
  const side = (id, name) => (speed?.[id]?.score != null ? `${name} <b>${speed[id].score}</b>` : '');
  const speeds = [side('mobile', 'Phone'), side('desktop', 'computer')].filter(Boolean).join(', ');
  const none = (text) => `<span class="muted">${text}</span>`;
  const speedText = speeds ? `${speeds} ${none(`out of 100, tested ${e(ago(speed.tested))}`)}` : testing ? 'Being tested now. Open this page again in a minute.' : !speedOn() ? none('Not set up yet. It needs a free key from Google.') : speed?.failed ? e(WHY[speed.failed] || WHY.other) : none('Not tested yet');
  const testForm = speedOn() && !testing ? `<form method="post" action="${admin()}">${hidden({ kind: 'speed-test', host: s.host })}<button class="light mini" data-busy="Testing. This takes up to a minute…">${worked(speed) ? 'Test again' : 'Test speed'}</button></form>` : '';
  const again = `<a href="${CHECK_PATH}?site=${encodeURIComponent(s.host)}" target="_blank" rel="noopener">Check this website again</a>`;
  const tools = result?.tech ? e(mainTools(result.tech, 4).join(', ')) || none('No known tools seen') : `${none('Not in this older check.')} ${again}`;
  const facts = result?.findings ? `<dl class="facts three"><div><dt>DPDP score</dt><dd><b>${e(result.score)}</b> ${none('out of 100')}</dd></div><div><dt>Speed</dt><dd>${speedText}</dd>${testForm}</div><div><dt>Built with</dt><dd>${tools}</dd></div></dl>` : '';
  if (!token && !facts) return '';
  return `<section class="panel pad" id="detailed"><div class="summary-top"><h2>Detailed report</h2>${token ? `<div class="actions">${pdfLink(token, 'detailed', PDF_BUTTON)}${both ? pdfLink(token, 'summary', PDF_BUTTON) : ''}</div>` : ''}</div><p class="muted" style="margin:0">Show it to them on a call. It has every problem, how to fix it, the technology and the speed.</p>${problem(ctx.bad, 'speed')}${facts}</section>`;
}
// Who a summary email is for: an enquiry or someone the team added.
export const personKey = (s, p) => `${s.leads.includes(p) ? 'lead' : 'contact'}-${p.id}`;

// next is who to call after this one.
// summary is what the summary card needs: { speed, all, mails, mailReady, draftId }.
export function sitePage({ site: s, result, notes, mails, owners, next, summary, ctx }) {
  const { user, bad } = ctx;
  const stage = stageOf(s);
  const p = s.person;
  const part = partOf(ctx, s);
  if (part) return page(`${PARTS[part]}: ${s.host}`, 'websites', ctx, `<p class="back"><a href="${siteLink(s.host)}">← Back to ${e(s.host)}</a></p><div class="head"><h1>${PARTS[part]}</h1></div>${part === 'people' ? peoplePage({ site: s, mails, ctx }) : statusPage({ site: s, owners, ctx })}`);

  const token = latestToken(s);
  const finished = stage === 'closed' || stage === 'hidden';
  const text = p ? whatsappText({ person: p, host: s.host, result, speed: summary.speed, user, sent: summary.mails.some((m) => m.status === 'sent') }) : '';
  const others = s.leads.length + s.contacts.length - 1;
  const remove = s.archived ? deleteForm(ctx.owner, { kind: 'archive-delete', host: s.host }, { title: `Delete ${s.host} for good?`, text: `This removes the website with its ${plural(s.scans.length, 'check')}, ${plural(s.leads.length, 'filled form')}, contacts, emails and notes. It cannot be brought back.`, label: 'Delete for good', yes: 'Delete for good', look: 'red' })
    : archiveButton(s, ctx, { look: 'red' });
  // The cards below have the same two links.
  const shown = p ? '' : detailCards(s, { result, speed: summary.speed, both: true, ctx });
  const links = `<div class="links">${token && (p || shown) ? '' : token ? pdfLink(token, 'summary') + pdfLink(token) : `<a target="_blank" rel="noopener" href="${CHECK_PATH}?site=${encodeURIComponent(s.host)}">Check this website</a>`}<a href="https://${e(s.host)}" target="_blank" rel="noopener noreferrer">Visit website</a>
      <details class="menu choices"><summary>More</summary><div><a href="${partLink(s, 'people')}">${PARTS.people}</a>${s.archived ? '' : `<a href="${partLink(s, 'status')}">Correct the status, date or owner</a>`}${stage === 'hidden' ? '' : ignoreButton(s)}${remove}</div></details></div>`;
  const about = [p ? e(s.host) : s.leads.length ? '' : 'Form not filled', stage === 'calls' && whyCall(s), stage === 'planned' && s.status !== 'new' && e(STATUSES[s.status]), !p && e(checked(s)), s.owner && `Looked after by ${e(s.owner)}`].filter(Boolean).join(' · ');
  const reach = p ? `${[p.role, p.phone, p.email].filter(Boolean).map(e).join(' · ')}${others > 0 ? ` · <a href="${partLink(s, 'people')}">${others} more</a>` : ''}` : '';
  // The page has two views, Summary and Detailed. Writing to the person belongs to Summary. A finished website has only the details.
  const views = p && !finished;
  const view = !views || ctx.tab === 'details' || /^(speed$|note-)/.test(bad?.form || '') ? 'details' : 'summary';
  const off = (id) => `data-view="${id}"${id === view ? '' : ' hidden'}`;
  const toEmail = view === 'summary' ? '#summary' : siteLink(s.host, '#summary');
  const sayLink = `<a href="${siteLink(s.host, '&amp;tab=details#say')}" data-tab="details">${p?.phone ? 'What to say' : 'What to mention'}</a>`;
  const buttons = (look) => `${callPerson(s, { look, href: toEmail })}${chatButton(p, text).replace('<a ', `<a ${off('summary')} `)}${p.phone && p.email ? `<a ${off('summary')} class="btn light" href="${toEmail}">${icon('mail')}Email</a>` : ''}`;
  const box = () => {
    if (s.archived) return nextBox({ look: ' calm', title: 'This website is in the Archive', text: `Deleted ${e(istText(s.updated))}. Its full history is below. It comes back by itself when someone checks it again or fills in the form.${reach ? `<br>${reach}` : ''}`, actions: bringBack(s, 'light') });
    if (s.ours && !s.person && s.status !== 'ignore') return nextBox({ look: ' calm', title: 'This is our own website', text: 'Nothing to do. It is not counted in the results.' });
    if (stage === 'hidden') return nextBox({ look: ' calm', title: 'You ignored this website', text: 'It is left out of the lists and the results. You can bring it back at any time.', actions: bringBack(s, 'light') });
    if (stage === 'closed') return nextBox({ look: ' calm', title: s.status === 'won' ? 'They became a client' : 'They are not interested', text: `Nothing more to do. If they fill in the form again, they come back to “Call now”.${reach ? `<br>${reach}` : ''}`, actions: bringBack(s, 'light') });
    if (!p) return findBox(s, ctx);
    if (stage === 'planned') return nextBox({ look: ' calm main-job', title: `${p.phone ? 'Call' : 'Email'} ${e(firstName(p.name))} again ${e(dayWords(s.nextCall))}`, text: `Nothing to do until then, but you can do it earlier.<br>${reach}<br>${sayLink}`, actions: buttons(' light') });
    return nextBox({ look: ' main-job', title: `1. ${p.phone ? 'Call' : 'Email'} ${e(firstName(p.name))}`, text: `${reach}<br>${sayLink}`, actions: buttons('') });
  };
  const working = stage === 'calls' || stage === 'planned';
  const now = stage === 'calls' && p;
  const card = working ? resultCard({ id: 'call', title: now ? '<span class="wide">2. </span>How did it go?' : 'How did it go?', pin: now, fields: { kind: 'call', host: s.host }, values: typed(bad, 'call') || {}, bad, results: results(s),
    dayHint: 'For the next call. Leave it empty to use the day under the button.', noteLabel: 'What did they say?' }) : '';
  const past = timeline({ site: s, notes, mails, ctx }, { extra: working ? '' : noteForm({ kind: 'call', host: s.host }, bad, typed(bad, 'call')?.note), tail: trend(s.scans) });
  const left = finished || p ? '' : findCard(s, ctx);
  const letter = views && summaryCard(s, { result, text, ...summary, ctx });
  const tab = (id, label) => `<a href="${siteLink(s.host, id === 'details' ? '&amp;tab=details' : '')}" data-tab="${id}"${id === view ? ' aria-current="true"' : ''}>${label}</a>`;
  const details = p && `${detailCards(s, { result, speed: summary.speed, both: !views, ctx })}${views ? sayCard(s, { result, user }) : ''}`;
  const body = p ? `<div class="two-sides${views ? ' switched' : ''}"><div class="todo">${box()}${card}</div>
      ${views ? `<nav class="switch-view" aria-label="Show">${tab('summary', 'Summarized')}${tab('details', 'Detailed')}</nav>` : ''}<div class="main-side">${views ? `<div class="gapped" ${off('summary')}>${letter.email}${letter.whatsapp}</div>` : ''}<div class="gapped" ${off('details')}>${details}</div></div>
      <div class="more-side"><div ${off('details')}>${past}</div></div></div>`
    : `${shown ? `<div class="result-first">${shown}</div>` : ''}${box()}<div class="gapped">${card}${left ? `<div class="cols">${left}${past}</div>` : past}</div>`;
  const saved = ctx.ok === 'call' ? `${savedLine(s)}${next ? `<a href="${siteLink(next.host)}">Next: ${e(next.person?.name || next.host)} →</a>` : '<span>Nobody else to call right now.</span>'}` : '';
  return page(s.host, 'websites', { ...ctx, saved }, `<p class="back"><a href="${admin(stage === 'calls' ? '?show=calls' : stage === 'hidden' ? '?show=hidden' : '')}">← Back to ${stage === 'hidden' ? 'the Archive' : 'the list'}</a></p>
    <div class="head"><div class="person-head">${scoreRing(s.score, true)}<div><h1>${e(p?.name || s.host)}</h1><p class="muted">${about}</p></div></div>${links}</div>
    ${body}`);
}

// ---------- Data requests ----------

const REQUESTS = { access: 'See their details', correct: 'Correct their details', erase: 'Delete their details', withdraw: 'Take back their consent', nominate: 'Name someone to act for them', grievance: 'Complaint' };

export function requestsPage({ requests, sites, cold, ctx }) {
  const open = requests.filter((r) => !r.done_at).sort((a, b) => a.created.localeCompare(b.created));
  const done = requests.filter((r) => r.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at));
  const until = (r) => dayText(istDay(Date.parse(r.created) + 90 * DAY));
  const age = (r) => Math.floor((Date.now() - Date.parse(r.created)) / DAY);
  const row = (r) => {
    const email = r.email.toLowerCase();
    const held = sites.filter((s) => [...s.leads, ...s.contacts].some((p) => (p.email || '').toLowerCase() === email));
    const places = [...held.map((s) => `<a href="${siteLink(s.host)}">${e(s.host)}</a>`), ...cold.filter((l) => l.email === email).map(() => `<a href="${admin(`?lead=${encodeURIComponent(email)}`)}">Email replies</a>`)];
    return `<li class="row plain"><div><b>${e(REQUESTS[r.type] || r.type)}</b><p><a href="mailto:${e(r.email)}?subject=${encodeURIComponent('Your data request to IKF')}">${e(r.email)}</a></p>${r.message ? `<p class="said">“${e(r.message)}”</p>` : ''}
      ${r.type === 'erase' && held.length && !r.done_at ? '<p class="small">The Archive still keeps their details. Delete the website first, then open it in the Archive and choose “Delete for good”.</p>' : ''}<p class="small">${places.length ? `We hold their details under ${places.join(', ')}.` : 'This email address is not in our form details, contacts or email replies.'}</p>
      <p class="small ${!r.done_at && age(r) >= 60 ? 'late' : 'muted'}">${r.done_at ? `Answered ${e(istText(r.done_at))}${r.done_by ? ` by ${e(r.done_by)}` : ''}. Asked ${e(istText(r.created))}.` : `Asked ${e(istText(r.created))}. Answer by ${e(until(r))}${age(r) > 90 ? ', this is late' : ''}.`}</p></div>
      <div class="go"><form method="post" action="${admin()}">${hidden({ kind: r.done_at ? 'request-open' : 'request-done', id: r.id })}<button class="${r.done_at ? 'link quiet' : 'light'}">${r.done_at ? 'Open again' : 'Mark as answered'}</button></form>
      ${deleteForm(ctx.owner, { kind: 'request-delete', id: r.id }, { title: 'Delete this request?', text: r.done_at ? 'The record that you answered it is removed for good.' : 'You have not marked it as answered yet. It is removed for good, and you must still answer the person.', label: 'Delete' })}</div></li>`;
  };
  const [first] = open;
  return page('Data requests', 'requests', ctx, `<div class="head"><h1>Data requests</h1></div><p class="muted lede">People asking to see, correct or delete their details. The law gives us 90 days to answer. These are not sales leads.</p>
    ${first ? nextBox({ title: open.length > 1 ? `Answer ${open.length} people, the oldest first` : 'Answer this person', text: `${e(first.email)}: <span${age(first) >= 60 ? ' class="late"' : ''}>answer by ${e(until(first))}.</span> Then press “Mark as answered”.`,
    actions: `<a class="btn" href="mailto:${e(first.email)}?subject=${encodeURIComponent('Your data request to IKF')}">${icon('mail')}Write to them</a>` }) : ''}
    ${open.length ? `<ul class="list panel">${open.map(row).join('')}</ul>` : '<div class="panel empty">Nothing to answer. Well done.</div>'}
    ${done.length ? `<h2>Answered</h2><ul class="list panel">${done.map(row).join('')}</ul>` : ''}`);
}

// ---------- Team (owners only) ----------

export function teamPage({ team, ctx }) {
  const button = (kind, p, label, look, ask) => `<form method="post" action="${admin()}">${hidden({ kind, email: p.email })}${askButton(kind, label, ask, look)}</form>`;
  const approve = (p) => button('team-approve', p, 'Approve', p.status === 'waiting' ? '' : 'light', { title: `Approve ${p.name}?`, yes: 'Yes, approve', will: [`${p.email} can open this admin and see every client.`, 'They cannot delete anything.', 'You can remove their access at any time.'] });
  const remove = (p) => button('team-remove', p, p.status === 'waiting' ? 'Refuse' : 'Remove access', 'link', { title: `${p.status === 'waiting' ? 'Refuse' : 'Remove'} ${p.name}?`, yes: p.status === 'waiting' ? 'Yes, refuse' : 'Yes, remove', will: [`${p.email} ${p.status === 'waiting' ? 'cannot open this admin.' : 'is signed out straight away.'}`, 'You can approve them later.'] });
  const row = (p) => `<li class="row plain"><div><b>${e(p.name)}</b><p class="small">${e(p.email)}</p>
    <p class="small muted">${p.status === 'waiting' ? `Asked ${e(istText(p.created))}` : `${p.status === 'approved' ? 'Approved' : 'Refused or removed'} ${e(istText(p.decided_at))} by ${e(p.decided_by)}`}</p></div>
    <div class="go">${p.status === 'approved' ? '' : approve(p)}${p.status === 'refused' ? '' : remove(p)}</div></li>`;
  const rows = (status) => team.filter((p) => p.status === status).map(row).join('');
  const waiting = team.filter((p) => p.status === 'waiting').length;
  const fixed = [...owners().map((x) => [x, 'Owner. Can approve and remove people, and delete things.']), ...companies().map((x) => [`Everyone at ${x.slice(1)}`, 'Can sign in without asking.'])]
    .map(([who, what]) => `<li class="row plain"><div><b>${e(who)}</b><p class="small muted">${what}</p></div></li>`).join('');
  return page('Team', 'team', ctx, `<div class="head"><h1>Team</h1></div><p class="muted lede">To join, a person opens this admin and signs in with Google. Their request then waits here for you.</p>
    ${waiting ? `${nextBox({ title: `${plural(waiting, 'person wants', 'people want')} to use this admin`, text: 'Approve only people you know.' })}<ul class="list panel">${rows('waiting')}</ul>` : ''}
    <h2${waiting ? '' : ' style="margin-top:0"'}>Can open the admin</h2><ul class="list panel">${fixed}${rows('approved')}</ul>
    ${rows('refused') ? `<h2>No access</h2><ul class="list panel">${rows('refused')}</ul>` : ''}`);
}
