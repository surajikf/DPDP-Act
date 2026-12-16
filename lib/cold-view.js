// The Cold Emails pages as plain HTML. The leads come ready from lib/cold.js.
import { admin, ago, askButton, dateButtons, deleteForm, hidden, history, limitOf, linker, more, page, pick, plural, problem, scoreRing, siteLink, tel, typed } from './admin-view.js';
import { icon } from './admin-style.js';
import { afterContact, COLD, COLD_OUTCOMES, coldMark, WANTS, withoutSignature } from './cold.js';
import { dayText, istDay, istText } from './dates.js';
import { escapeHtml as e } from './http.js';
import { whatsappLink } from './messages.js';

// What each result does to a person who replied. The same rules save it (lib/cold.js).
const resultButtons = (l) => Object.entries(COLD_OUTCOMES).map(([id, o]) => {
  const { status, nextCall } = afterContact(id, l.status);
  return askButton(id, o.label, { title: `Save “${o.label}”?`, day: nextCall, needsDate: o.date, will: [
    status === l.status ? `${l.name} stays ${COLD[status].label}.` : `${l.name} is marked as ${COLD[status].label}.`,
    o.date ? 'The meeting is planned for {day}.' : nextCall ? 'The next call is planned for {day}.' : 'Any planned call is removed, and they leave the to-do list.',
    COLD[status].remote !== COLD[l.status].remote && 'The status in Instantly changes too.',
    'You can change this later on this page.'] }, 'light');
}).join('');

const DAY = 86_400_000;
const PAGE = 50;
export const coldLink = (email, hash = '') => admin(`?lead=${encodeURIComponent(email)}${hash}`);
const coldTag = (l) => `<span class="tag ${COLD[l.status].look}">${COLD[l.status].label}</span>`;
export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const meeting = (l) => l.status === 'meeting' || l.status === 'met';
const same = (a, b) => Boolean(a) && a.toLowerCase() === b.toLowerCase();

// The two tabs with work to do, and the other lists.
const SHOW = {
  answer: ['Answer these people', (l) => l.next.rank >= 98],
  follow: ['Follow up', (l) => l.next.rank >= 60 && l.next.rank < 98],
  waiting: ['Waiting for them', (l) => l.next.rank > 0 && l.next.rank < 60 && !meeting(l)],
  meetings: ['Meetings', (l) => meeting(l)],
  won: ['Won', (l) => l.status === 'won'],
  closed: ['Not going ahead', (l) => l.status === 'lost' || l.status === 'no'],
  mine: ['Mine', (l, user) => same(l.owner, user)],
  every: ['Everyone', () => true],
};
const TABS = {
  answer: '',
  follow: 'We answered them. Call those that are due, and plan a next call for the others.',
};
// The parts of Follow up, in the order to work through them.
const STEPS = [
  ['Calls and meetings due', (l) => l.next.rank >= 90],
  ['No next call planned', (l) => l.next.rank < 90],
];
const WHEN = { any: ['Any time', 0], 7: ['Last 7 days', 7], 30: ['Last 30 days', 30], 90: ['Last 90 days', 90] };
const SORT = {
  urgent: ['Most urgent first', () => 0],
  waited: ['Longest waiting first', (a, b) => b.next.rank - a.next.rank || a.replied.localeCompare(b.replied)],
  newest: ['Newest reply first', (a, b) => b.replied.localeCompare(a.replied)],
  value: ['Highest value first', (a, b) => (b.value || 0) - (a.value || 0)],
  name: ['Company, A to Z', (a, b) => (a.company || a.name).localeCompare(b.company || b.name)],
};
// Follow up and Meetings start with what is due. Every other list starts with the newest reply.
const dueFirst = (show) => show === 'follow' || show === 'meetings';
const NOBODY = '-';
const first = (l) => (l.name === l.email ? 'this person' : l.name.split(' ')[0]);

// The list as chosen on the page, also used for the CSV.
export function chosenLeads(leads, query, user) {
  const now = {
    // Find looks through everyone, whichever tab is open.
    show: query.get('find') && query.get('q') ? 'every' : pick(SHOW, query.get('show'), query.get('q') ? 'every' : leads.some(SHOW.answer[1]) || !leads.some(SHOW.follow[1]) ? 'answer' : 'follow'), when: pick(WHEN, query.get('when'), 'any'), sort: pick(SORT, query.get('sort'), 'urgent'),
    want: pick(WANTS, query.get('want'), ''), service: query.get('service') || '', campaign: query.get('campaign') || '', owner: query.get('owner') || '', q: (query.get('q') || '').trim().toLowerCase().slice(0, 100),
  };
  const since = WHEN[now.when][1] ? new Date(Date.now() - WHEN[now.when][1] * DAY).toISOString() : '';
  const searched = leads.filter((l) => (!now.service || l.service === now.service) && (!now.campaign || l.campaign === now.campaign) && l.replied >= since
    && (!now.owner || (now.owner === NOBODY ? !l.owner : same(l.owner, now.owner)))
    && (!now.q || `${l.name} ${l.company} ${l.email} ${l.phone} ${l.host} ${l.reply_text}`.toLowerCase().includes(now.q)));
  const tabbed = searched.filter((l) => SHOW[now.show][1](l, user));
  return { now, searched, tabbed, list: tabbed.filter((l) => !now.want || l.want === now.want).sort(SORT[now.sort === 'urgent' && !dueFirst(now.show) ? 'newest' : now.sort][1]) };
}

// The list is shown again as soon as something is chosen (public/admin.js). A choice that hides people stands out.
const select = (name, label, options, value, usual = '') => `<select name="${name}" aria-label="${label}"${value === usual ? '' : ' class="on"'}>${options.map(([id, text]) => `<option value="${e(id)}"${id === value ? ' selected' : ''}>${e(text)}</option>`).join('')}</select>`;
const listed = (leads, key) => [...new Set(leads.map((l) => l[key]).filter(Boolean))].sort();
// A ring that fills up to show part of a whole.
export function dial(part, whole, label) {
  const size = 2 * Math.PI * 42;
  return `<svg class="dial" viewBox="0 0 100 100" role="img" aria-label="${part} of ${whole} ${e(label)}"><circle class="rail" cx="50" cy="50" r="42"/>${part ? `<circle class="arc" cx="50" cy="50" r="42" style="--full:${size.toFixed(1)}" stroke-dasharray="${((size * part) / whole).toFixed(1)} ${size.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}<text x="50" y="57">${Math.floor((part / whole) * 100)}%</text></svg>`;
}

const passed = (l) => l.next.rank === 100 && l.passed_at > l.replied;
const when = (l) => (l.next_call && l.next.rank < 98 && l.next.rank > 0 ? ` ${e(dayText(l.next_call))}` : '');
const callButton = (l, look, main) => (l.phone ? `<a class="btn${main ? '' : ' light'}${look}" href="${e(tel(l.phone))}" aria-label="Call ${e(l.name)}">Call</a>` : '');
// Their words without the signature, which only gets in the way in a list.
function quote(l, n) {
  const said = withoutSignature(l.reply_text);
  return said ? `<p class="quote">“${e(said.length > n ? `${said.slice(0, n).trim()}…` : said)}”</p>` : '';
}

const wantTag = (l) => (l.want === 'other' ? '' : `<span class="tag want">${WANTS[l.want][0]}</span>`);
// When their last email came in, in Indian time.
const repliedAt = (l) => (l.replied ? `<span class="muted small">Last reply: <time datetime="${e(l.replied)}">${e(istText(l.replied))}</time></span>` : '');
// How long they have waited, in calendar days, in red once it is too long.
function waited(l) {
  const days = Math.round((Date.parse(istDay(Date.now())) - Date.parse(istDay(Date.parse(l.replied)))) / DAY);
  return days > 0 ? `<span class="small${days > 2 ? ' late' : ''}">Waiting ${plural(days, 'day')}</span>` : '<span class="small">New today</span>';
}
// They asked for a call and left a number, so calling is the answer.
const callFirst = (l) => l.want === 'call' && Boolean(l.phone);
const doneForm = (l, look = '') => (l.next.rank >= 98 ? `<form method="post" action="${admin()}" class="done${look}">${hidden({ kind: 'cold-answered', email: l.email })}<button class="link quiet" aria-label="${e(l.name)} is already answered">Already answered</button></form>` : '');

// The one to start with, large and with everything needed to act.
const startHere = (l) => `<section class="hero first" aria-label="Start here"><div><div class="kicker">Start here</div><a class="name" href="${coldLink(l.email)}">${e(l.name)}</a> <span class="muted">${e(l.company)}</span>
    ${quote(l, 260)}<div class="why">${wantTag(l)} <span class="late">${e(l.next.why)}${when(l)}</span> <span class="muted small">about ${e(aboutWhat(l))}</span><div>${repliedAt(l)}</div></div></div>
  <div class="actions">${(callFirst(l) ? (some) => some.reverse() : (some) => some)([`<a class="btn${callFirst(l) ? ' light' : ''}" href="${coldLink(l.email)}">${l.next.rank >= 98 ? 'Read and answer' : 'Open'}</a>`, l.phone ? `<a class="btn${callFirst(l) ? '' : ' light'}" href="${e(tel(l.phone))}">${icon('phone')}Call ${e(l.phone)}</a>` : '']).join('')}${doneForm(l)}</div></section>`;
const aboutWhat = (l) => (l.service === 'Other' ? 'our services' : l.service);

// In the to-do list the heading already says what to do, so a row only adds what differs.
const leadRow = (l, todo) => `<li class="lead"><div><a class="name" href="${coldLink(l.email)}">${e(l.name)}</a><div>${e(l.company)}</div><div class="muted small">${e(l.service)}</div></div>
  <div class="words">${quote(l, 170)}${repliedAt(l)}</div>
  <div>${todo ? '' : `${coldTag(l)} `}${l.next.rank ? wantTag(l) : ''}${l.next.rank >= 98 ? `<div>${waited(l)}</div>` : ''}${l.next.rank && (!todo || when(l) || l.next.rank === 70 || passed(l)) ? `<div class="small${l.next.rank >= 90 && l.next.rank < 98 ? ' late' : ''}">${todo && passed(l) ? 'Passed to a colleague' : e(l.next.why)}${when(l)}</div>` : ''}${l.owner ? `<div class="muted small">Looked after by ${e(l.owner)}</div>` : ''}${l.value ? `<div class="small"><b>${rupees(l.value)}</b></div>` : ''}</div>
  <div class="actions"><a class="btn mini${todo && !callFirst(l) ? '' : ' light'}" href="${coldLink(l.email)}" aria-label="${l.next.rank >= 98 ? 'Answer' : 'Open'} ${e(l.name)}">${l.next.rank >= 98 ? 'Answer' : 'Open'}</a>${callButton(l, ' mini', todo && callFirst(l))}${doneForm(l)}</div></li>`;

// After "Already answered": a wrong tap is easily put right.
const undo = (l) => `<form method="post" action="${admin()}" class="saved undo">${hidden({ kind: 'cold-unanswered', email: l.email })}<span role="status">${e(l.name)} is saved as answered. We remind you${l.next_call ? ` on ${e(dayText(l.next_call))}` : ' later'}.</span><button class="link quiet">Undo</button></form>`;

export function leadsPage({ leads, state, on, query, ctx }) {
  const done = leads.find((l) => l.email === query.get('done') && l.next.rank < 98);
  const { now, searched, tabbed, list } = chosenLeads(leads, query, ctx.user);
  const limit = limitOf(query);
  const kept = Object.fromEntries(Object.entries(now).filter(([k, v]) => v && v !== 'any' && v !== 'urgent'));
  const link = linker('cold', kept);
  const extra = now.service || now.campaign || now.owner || now.when !== 'any' || now.sort !== 'urgent';
  const todo = Object.hasOwn(TABS, now.show);
  const top = todo && !extra && !now.q ? list[0] : null;
  const shown = list.slice(0, limit).filter((l) => l !== top);
  const answer = leads.filter(SHOW.answer[1]).length;
  const due = leads.filter((l) => l.next.rank >= 90 && l.next.rank < 98).length;
  const lede = [answer && due && `Also ${plural(due, 'call or meeting', 'calls or meetings')} due.`, 'These people showed interest in our emails.'].filter(Boolean).join(' ');
  const narrowed = now.q || now.service || now.campaign || now.owner || now.when !== 'any';
  const owners = listed(leads, 'owner');
  // Only choices that make a difference here. Most lists start with the newest anyway.
  const sorts = Object.entries(SORT).filter(([id]) => id === now.sort || !((id === 'newest' && !dueFirst(now.show)) || (id === 'value' && !leads.some((l) => l.value))))
    .map(([id, [text]]) => [id, id === 'urgent' && !dueFirst(now.show) ? 'Newest first' : text]);
  const picks = [
    select('service', 'Service', [['', 'All services'], ...listed(leads, 'service').map((s) => [s, s])], now.service),
    select('when', 'When they wrote', Object.entries(WHEN).sort(([, a], [, b]) => a[1] - b[1]).map(([id, [text]]) => [id, text]), now.when, 'any'),
    owners.length || now.owner ? select('owner', 'Looked after by', [['', 'Anyone’s leads'], [NOBODY, 'Nobody’s yet'], ...owners.map((s) => [s, s])], now.owner) : '',
    select('sort', 'Order', sorts, now.sort, 'urgent'),
  ].join('');
  const size = (id) => searched.filter((l) => SHOW[id][1](l, ctx.user)).length;
  const tab = (id) => `<a href="${link({ show: id, want: '' })}"${id === now.show ? ' aria-current="true"' : ''}>${SHOW[id][0]} <b>${size(id)}</b></a>`;
  const steps = now.show === 'follow' && now.sort === 'urgent' ? STEPS.map(([name, test]) => [name, shown.filter(test)]).filter(([, some]) => some.length) : [];
  // Only worth choosing from when the list is long and they want different things.
  const wants = Object.keys(WANTS).map((id) => [id, tabbed.filter((l) => l.want === id).length]).filter(([id, n]) => n || id === now.want);
  const wantChips = todo && (now.want || (tabbed.length > 5 && wants.length > 1)) ? `<div class="chips wants" role="group" aria-label="What they want">${[['', tabbed.length], ...wants].map(([id, n]) => `<a href="${link({ want: id })}"${id === now.want ? ' aria-current="true"' : ''}>${id ? (id === 'other' ? 'Only said yes' : WANTS[id][0]) : 'All'} <b>${n}</b></a>`).join('')}</div>` : '';
  const rows = (some) => `<ul class="list panel">${some.map((l) => leadRow(l, todo)).join('')}</ul>`;
  return page('Email replies', 'cold', ctx, `${done ? undo(done) : ''}${on ? '' : '<p class="alert">Instantly is not connected, so new leads cannot arrive. Add INSTANTLY_API_KEY to the settings and restart the app.</p>'}${state.error ? `<p class="alert">${e(state.error)}. ${state.synced ? `These leads were last updated ${e(ago(state.synced))}.` : 'No leads have been copied yet.'}</p>` : ''}
    <div class="head"><div style="margin-right:auto"><h1>${answer ? `${plural(answer, 'person is', 'people are')} waiting for our answer` : due ? `${plural(due, 'call or meeting', 'calls or meetings')} due` : 'Nobody is waiting for an answer'}</h1>
      <p class="muted">${lede}</p></div>${leads.length ? `<div class="answered">${dial(leads.length - answer, leads.length, 'people answered')}<p class="small"><b>${leads.length - answer} of ${leads.length}</b><br>answered</p></div>` : ''}</div>
    <form class="filters" role="search" action="${admin()}" method="get" data-auto>${hidden({ view: 'cold', show: now.show, want: now.want, campaign: now.campaign })}
      <div class="find"><input id="q" type="search" name="q" aria-label="Find someone by name, company or phone" placeholder="Name, company or phone" value="${e(now.q)}" maxlength="100"><button class="light" name="find" value="1">Find</button></div>
      <div class="picks">${picks}</div><noscript><button class="light">Show</button></noscript></form>
    ${narrowed ? `<p class="small narrowed"><b>${plural(list.length, 'person', 'people')}</b> in this list${now.q ? ` for “${e(now.q)}”` : ''}${now.campaign ? ` from ${e(now.campaign)}` : ''}. <a href="${admin(`?view=cold${todo ? `&amp;show=${now.show}` : ''}`)}">Clear the search and filters</a></p>` : ''}
    <div class="lists"><nav class="tabs" aria-label="What to do">${Object.keys(TABS).map(tab).join('')}</nav>
      <div class="chips">${Object.keys(SHOW).filter((id) => !Object.hasOwn(TABS, id) && (id === 'every' || id === now.show || size(id))).map(tab).join('')}</div></div>
    ${TABS[now.show] ? `<p class="muted small">${TABS[now.show]}</p>` : ''}
    ${wantChips}
    ${top ? startHere(top) : ''}
    ${shown.length ? (steps.length > 1 ? steps.map(([name, some]) => `<section class="step"><h2>${name}</h2>${rows(some)}</section>`).join('') : rows(shown))
    : top ? '' : `<div class="panel empty">${!leads.length ? 'No positive replies yet. They appear here by themselves.' : todo && !extra && !now.q ? (now.show === 'answer' ? 'Nobody is waiting for an answer. Well done.' : 'Nobody to follow up right now. Well done.') : `Nobody here. <a href="${link({ show: 'every' })}">Look in everyone</a> or <a href="${admin('?view=cold')}">start again</a>`}</div>`}
    ${more(Math.min(limit, list.length), list.length, link({ n: limit + PAGE }))}
    <div class="tail"${on ? ` data-fresh="${coldMark(leads)}" data-from="${admin('?view=cold&format=fresh')}"` : ''}>${state.synced ? `<span class="muted small">${state.told ? 'The sales team gets an email when someone new replies. ' : 'New replies come in by themselves while this page is open. '}Last checked <span data-checked>${e(ago(state.synced))}</span>.</span>` : ''}${on ? `<form method="post" action="${admin()}">${hidden({ kind: 'cold-sync' })}<button class="link quiet">Check again now</button></form>` : ''}${list.length ? `<a class="small" href="${link({ format: 'csv' })}">Download this list for Excel</a>` : ''}</div>`);
}

// ---------- One lead ----------

// What to do on the lead's page, in one line.
const advice = (l) => (l.next.rank >= 98 ? `They wrote ${e(ago(l.replied))}. ${passed(l) ? 'It was passed to a colleague, but we see no answer to them. If someone already spoke to them, tap what happened. If not, call or email them now.' : 'Read it below, call or email them, then tap what happened.'}`
  : l.next.rank >= 60 ? 'Call or email them, then tap what happened.'
    : l.next.rank ? 'Nothing to do now. If something changes, tap what happened.' : 'This lead is finished. If they come back, tap what happened.');

function mailRow(m, l) {
  const files = m.files?.length ? `<p class="small">Attached: ${m.files.map(e).join(', ')}. Open them in Instantly.</p>` : '';
  return `<li class="${m.theirs ? 'theirs' : 'ours'}"><div class="from"><b>${m.theirs ? e(l.name) : 'IKF'}</b> <span class="muted small">${m.theirs ? '' : `${e(m.from)} · `}${e(istText(m.at))}${m.auto ? ' · automatic reply' : ''}${m.inside ? ' · only to a colleague' : ''}</span></div>
    <div class="said">${e(m.said) || '<span class="muted">No text in this email</span>'}</div>${files}${m.older ? `<details><summary class="small">Earlier emails quoted below</summary><div class="said muted">${e(m.older)}</div></details>` : ''}</li>`;
}

export function leadPage({ lead: l, talk, notes, site, owners, ctx }) {
  const { bad } = ctx;
  const id = { email: l.email };
  const today = istDay(Date.now());
  const call = typed(bad, 'cold-call') || {};
  const plan = typed(bad, 'cold-edit') || { status: l.status, next_call: l.next_call, owner: l.owner, value: l.value || '' };
  const who = typed(bad, 'cold-person') || l;
  const last = [...talk.mails].reverse().find((m) => m.subject);
  const subject = last ? `Re: ${last.subject.replace(/^(re|fwd?):\s*/i, '')}` : 'IKF';
  const chat = l.phone ? whatsappLink(l.phone, `Hi ${first(l)}, this is ${ctx.user} from IKF. Thank you for replying to our email.`) : '';
  const about = [['Company', l.company], ['Role', l.role], ['Service', l.service], ['Campaign', l.campaign], ['We wrote from', l.mailbox], ['Their email', l.email]].filter(([, v]) => v);
  // What they wrote last is what matters now. Everything before it is folded away.
  const cut = talk.mails.findLastIndex((m) => m.theirs && !m.auto);
  return page(l.name, 'cold', ctx, `<p class="small" style="margin:0 0 14px"><a href="${admin('?view=cold')}">All email replies</a></p>
    <div class="head"><div><h1>${e(l.name)}</h1><p>${coldTag(l)} ${e([l.role, l.company].filter(Boolean).join(', '))}</p>
      <p class="muted small">${l.host ? `<a href="https://${e(l.host)}" target="_blank" rel="noopener noreferrer">${e(l.host)}</a> · ` : ''}${l.owner ? `Looked after by ${e(l.owner)}` : 'Nobody looks after this lead yet'}${l.value ? ` · ${rupees(l.value)}` : ''}</p></div></div>
    <div class="next"><div><b>${l.next.rank === 100 ? `${e(first(l))} is waiting for our answer` : e(l.next.why)}${l.next_call && l.next.rank && l.next.rank < 98 ? `: ${e(dayText(l.next_call))}` : ''}</b><br><span class="small">${advice(l)}</span></div>
      <span class="actions">${l.phone ? `<a class="btn" href="${e(tel(l.phone))}">${icon('phone')}Call ${e(l.phone)}</a>` : ''}${chat ? `<a class="btn light" href="${e(chat)}" target="_blank" rel="noopener noreferrer">${icon('chat')}WhatsApp</a>` : ''}<a class="btn${l.phone ? ' light' : ''}" href="mailto:${e(encodeURIComponent(l.email).replace('%40', '@'))}?subject=${encodeURIComponent(subject)}">${icon('mail')}Email</a><a class="btn light jump" href="#cold-call">Save result</a></span></div>
    ${l.push ? '<p class="alert">The new status is saved here, but Instantly did not accept it yet. We keep trying.</p>' : ''}
    <div class="cols"><div>
      <h2>What they wrote</h2>${talk.old ? `<p class="alert">We could not get the newest emails from Instantly just now.${talk.mails.length ? ' This is the last copy we have.' : ' Please try again in a minute.'}</p>` : ''}
      ${talk.mails.length ? `<div class="panel">${cut > 0 ? `<details class="earlier"><summary>Show ${plural(cut, 'earlier email')}</summary><ol class="talk">${talk.mails.slice(0, cut).map((m) => mailRow(m, l)).join('')}</ol></details>` : ''}<ol class="talk">${talk.mails.slice(Math.max(cut, 0)).map((m) => mailRow(m, l)).join('')}</ol></div>` : talk.old ? '' : '<div class="panel empty">No emails found for this person.</div>'}
      <h2>About them</h2><div class="panel pad"><dl class="facts">${about.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>${l.research ? `<h3 style="margin-top:16px">What we found before writing</h3><p>${e(l.research)}</p>` : ''}</div>
      ${site ? `<h2>Their website check</h2><div class="panel pad head">${scoreRing(site.score)}<p>${site.scans.length ? `${e(site.host)} was checked ${e(ago(site.scans[0].created))}.` : `${e(site.host)} is in the Websites list.`} <a href="${siteLink(site.host)}">Open it</a></p></div>` : ''}
    </div><aside>
      <h2>What happened?</h2><form method="post" action="${admin()}" class="panel pad stack" id="cold-call">${hidden({ kind: 'cold-call', ...id })}${problem(bad, 'cold-call')}
        <div><label for="note">Note (optional)</label><textarea id="note" name="note" rows="3" maxlength="1000">${e(call.note)}</textarea></div>
        <div><label for="call-next">Next call or meeting date</label><input id="call-next" type="date" name="next_call" min="${today}" value="${e(call.next_call)}">${dateButtons('call-next')}<p class="hint">Needed for “Meeting booked”. Left empty for the others, we pick a day for you.</p></div>
        <fieldset><legend>Tap the result to save</legend><div class="outcomes">${resultButtons(l)}</div></fieldset>
        <button name="outcome" value="note" class="link quiet">Just save the note</button></form>
      <details class="panel fold-in"${typed(bad, 'cold-edit') ? ' open' : ''}><summary>Change status, person or value</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'cold-edit', ...id })}${problem(bad, 'cold-edit')}
        <div><label for="status">Status</label><select id="status" name="status">${Object.entries(COLD).map(([k, s]) => `<option value="${k}"${k === plan.status ? ' selected' : ''}>${s.label}</option>`).join('')}</select><p class="hint">Instantly is updated too.</p></div>
        <div><label for="owner">Looked after by</label><input id="owner" name="owner" value="${e(plan.owner)}" maxlength="40" list="owners" autocomplete="off"><datalist id="owners">${owners.map((o) => `<option value="${e(o)}">`).join('')}</datalist></div>
        <div><label for="value">Deal value in ₹ (optional)</label><input id="value" name="value" inputmode="numeric" value="${e(plan.value)}" maxlength="16" autocomplete="off" placeholder="150000"></div>
        <div><label for="next">Next call or meeting</label><input id="next" type="date" name="next_call" min="${l.next_call && l.next_call < today ? l.next_call : today}" value="${e(plan.next_call)}"></div><button>Save changes</button></form></details>
      <details class="panel fold-in"${typed(bad, 'cold-person') ? ' open' : ''}><summary>${l.phone ? 'Correct their details' : 'Add a phone number'}</summary><form method="post" action="${admin()}" class="stack">${hidden({ kind: 'cold-person', ...id })}${problem(bad, 'cold-person')}
        <div><label for="p-name">Name</label><input id="p-name" name="name" value="${e(who.name)}" maxlength="100" required autocomplete="off"></div>
        <div><label for="p-phone">Phone</label><input id="p-phone" name="phone" type="tel" value="${e(who.phone)}" maxlength="20" autocomplete="off">${l.phone_from === 'email' ? '<p class="hint">Taken from their email. Please check it.</p>' : ''}</div>
        <div><label for="p-role">Role (optional)</label><input id="p-role" name="role" value="${e(who.role)}" maxlength="100" autocomplete="off"></div>
        <div><label for="p-company">Company (optional)</label><input id="p-company" name="company" value="${e(who.company)}" maxlength="160" autocomplete="off"></div><button>Save details</button></form></details>
      ${history(notes.map((n) => ({ at: n.created, log: n.kind === 'log', who: n.author, note: n })), ctx, 'cold-note', id)}
      <div style="margin-top:24px">${deleteForm(ctx.owner, { kind: 'cold-delete', ...id }, { title: `Delete ${l.name}?`, text: 'Their details, emails and notes are removed from this admin, and they will not come back here. Their record in Instantly stays, so delete it there too if they asked for that.', label: 'Delete this lead' })}</div>
    </aside></div>`);
}
