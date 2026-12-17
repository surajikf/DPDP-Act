// The Email replies pages as plain HTML. The leads come ready from lib/cold.js.
import { admin, afterCallForm, ago, askButton, callLink, dayWords, deleteForm, firstName, hidden, history, limitOf, linker, more, nextBox, page, pick, pickOne, plural, problem, resultCard, searchTools, siteLink, tel, typed } from './admin-view.js';
import { icon } from './admin-style.js';
import { afterContact, COLD, COLD_OUTCOMES, coldMark, WANTS, withoutSignature } from './cold.js';
import { dayText, istDay, istText } from './dates.js';
import { escapeHtml as e } from './http.js';
import { whatsappLink } from './messages.js';

const DAY = 86_400_000;
const PAGE = 50;
export const coldLink = (email, rest = '') => admin(`?lead=${encodeURIComponent(email)}${rest}`);
const coldTag = (l) => `<span class="tag ${COLD[l.status].look}">${COLD[l.status].label}</span>`;
export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const meeting = (l) => l.status === 'meeting' || l.status === 'met';
const same = (a, b) => Boolean(a) && a.toLowerCase() === b.toLowerCase();

// What each result does to a person who replied. The same rules save it (lib/cold.js).
const results = (l) => Object.entries(COLD_OUTCOMES).map(([id, o]) => {
  const { status, nextCall } = afterContact(id, l.status);
  const button = askButton(id, o.label, { title: `Save “${o.label}” for ${l.name}?`, day: nextCall, needsDate: o.date, note: true, will: [
    status === l.status ? `${l.name} stays “${COLD[status].label}”.` : `${l.name} is marked as “${COLD[status].label}”.`,
    o.date ? 'The meeting is planned for {day}.' : nextCall ? 'The next call is planned for {day}.' : 'Any planned call is removed, and they leave the to-do list.',
    COLD[status].remote !== COLD[l.status].remote && 'The status in Instantly changes too.'] }, 'light');
  return { id, label: o.label, button, follows: o.date ? 'You choose the day' : nextCall ? `Call again ${dayWords(nextCall)}` : 'Finished' };
});
const listResults = (l) => results(l).map((r) => r.button).join('');

// The tabs, in the order of the work.
const SHOW = {
  answer: ['Answer', (l) => l.next.rank >= 98, 'They wrote to us and wait for an answer.'],
  follow: ['Follow up', (l) => l.next.rank >= 60 && l.next.rank < 98, 'We answered them. Call those that are due, and plan a next call for the others.'],
  waiting: ['Waiting for them', (l) => l.next.rank > 0 && l.next.rank < 60 && !meeting(l), 'Nothing to do now. They move to “Follow up” when it is time to call.'],
  meetings: ['Meetings', (l) => meeting(l), ''],
  won: ['Became clients', (l) => l.status === 'won', ''],
  closed: ['Not going ahead', (l) => l.status === 'lost' || l.status === 'no', ''],
  mine: ['Looked after by me', (l, user) => same(l.owner, user), ''],
  every: ['Everyone', () => true, ''],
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
const first = (l) => (l.name === l.email ? 'this person' : firstName(l.name));

// The list as chosen on the page, also used for the CSV.
export function chosenLeads(leads, query, user) {
  const now = {
    // Searching looks through everyone, whichever tab is open.
    show: query.get('find') && query.get('q') ? 'every' : pick(SHOW, query.get('show'), query.get('q') ? 'every' : leads.some(SHOW.answer[1]) || !leads.some(SHOW.follow[1]) ? 'answer' : 'follow'), when: pick(WHEN, query.get('when'), 'any'), sort: pick(SORT, query.get('sort'), 'urgent'),
    want: pick(WANTS, query.get('want'), ''), service: query.get('service') || '', campaign: query.get('campaign') || '', owner: query.get('owner') || '', q: (query.get('q') || '').trim().toLowerCase().slice(0, 100),
  };
  const since = WHEN[now.when][1] ? new Date(Date.now() - WHEN[now.when][1] * DAY).toISOString() : '';
  const searched = leads.filter((l) => (!now.service || l.service === now.service) && (!now.campaign || l.campaign === now.campaign) && l.replied >= since && (!now.want || l.want === now.want)
    && (!now.owner || (now.owner === NOBODY ? !l.owner : same(l.owner, now.owner)))
    && (!now.q || `${l.name} ${l.company} ${l.email} ${l.phone} ${l.host} ${l.reply_text}`.toLowerCase().includes(now.q)));
  return { now, searched, list: searched.filter((l) => SHOW[now.show][1](l, user)).sort(SORT[now.sort === 'urgent' && !dueFirst(now.show) ? 'newest' : now.sort][1]) };
}

const listed = (leads, key) => [...new Set(leads.map((l) => l[key]).filter(Boolean))].sort();
// A ring that fills up to show part of a whole.
export function dial(part, whole, label) {
  const size = 2 * Math.PI * 42;
  return `<svg class="dial" viewBox="0 0 100 100" role="img" aria-label="${part} of ${whole} ${e(label)}"><circle class="rail" cx="50" cy="50" r="42"/>${part ? `<circle class="arc" cx="50" cy="50" r="42" style="--full:${size.toFixed(1)}" stroke-dasharray="${((size * part) / whole).toFixed(1)} ${size.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}<text x="50" y="57">${Math.floor((part / whole) * 100)}%</text></svg>`;
}

const passed = (l) => l.next.rank === 100 && l.passed_at > l.replied;
// Their words without the signature, which only gets in the way in a list.
// The words that say what they want are marked, and a long email starts at that sentence.
function quote(l, n) {
  const said = withoutSignature(l.reply_text);
  if (!said) return '';
  const found = l.want === 'other' || l.next.rank < 98 ? null : WANTS[l.want][1].exec(said);
  const at = found ? found.index : 0;
  const end = found ? at + found[0].length : 0;
  let from = 0;
  if (end > 100) {
    const before = said.slice(0, at);
    const sentence = Math.max(...[...before.matchAll(/[.!?]\s+|\n+/g)].map((m) => m.index + m[0].length), 0);
    from = at - sentence <= 80 ? sentence : before.indexOf(' ', at - 60) + 1 || at;
  }
  const to = Math.max(from + n, end);
  const text = found ? `${e(said.slice(from, at).trimStart())}<mark>${e(found[0])}</mark>${e(said.slice(end, to).trimEnd())}` : e(said.slice(0, to).trimEnd());
  return `“${from ? '…' : ''}${text}${said.length > to ? '…' : ''}”`;
}
// When their last email came in, in Indian time.
const repliedAt = (l) => (l.replied ? `Last reply: <time datetime="${e(l.replied)}">${e(istText(l.replied))}</time>` : '');
// How long they have waited, in calendar days, in red once it is too long.
const daysWaiting = (l) => Math.max(0, Math.round((Date.parse(istDay(Date.now())) - Date.parse(istDay(Date.parse(l.replied)))) / DAY));
function waited(l) {
  const days = daysWaiting(l);
  return days > 0 ? `<span${days > 2 ? ' class="late"' : ''}>Waiting ${plural(days, 'day')}</span>` : '<span>New today</span>';
}
// What to do and when. Red when a day has passed.
function whyLead(l) {
  const { rank, why } = l.next;
  if (rank >= 98) return `${waited(l)}${passed(l) ? '. Passed to a colleague' : rank === 98 ? `. ${e(why)}` : ''}`;
  const text = `${e(why)}${l.next_call && rank ? `${/[?]$/.test(why) ? '' : ':'} ${e(dayText(l.next_call))}` : ''}`;
  return rank === 95 ? `<span class="late">${text}</span>` : text;
}
// The ring in front of everyone. Waiting for us: it fills up day by day and is full and red from the
// third day. Everyone else: the day of the next call or meeting.
function timeRing(l) {
  const draw = (label, colour, part, big, small = '') => `<svg class="ring" viewBox="0 0 46 46" role="img" aria-label="${e(label)}"><circle class="rail" cx="23" cy="23" r="20"/>${part ? `<circle cx="23" cy="23" r="20" stroke="${colour}" stroke-linecap="round" stroke-dasharray="${(RING * part).toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 23 23)"/>` : ''}${
    small ? `<text x="23" y="23.500">${big}</text><text class="small-word" x="23" y="33">${small}</text>` : `<text class="none" x="23" y="26.500">${big}</text>`}</svg>`;
  if (l.next.rank >= 98) {
    const days = daysWaiting(l);
    if (!days) return draw('New today', '#17008a', 0.08, 'Today');
    return draw(`Waiting ${plural(days, 'day')}`, days > 2 ? '#d93025' : '#e0a100', Math.min(days, 3) / 3, days, days === 1 ? 'day' : 'days');
  }
  if (l.status === 'won') return draw('Became a client', '#3c9a1f', 1, 'Client');
  if (!l.next.rank) return draw('Finished', '', 0, '–');
  if (!l.next_call) return draw('No day planned', '', 0, 'No day');
  const [, month, day] = l.next_call.split('-').map(Number);
  const due = l.next.rank >= 90;
  return draw(`${l.status === 'meeting' ? 'Meeting' : 'Call'} on ${dayText(l.next_call)}`, l.next.rank === 95 ? '#d93025' : '#17008a', due ? 1 : 0, day, MONTHS[month - 1]);
}
const RING = 2 * Math.PI * 20;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// How to answer, in one line. Nobody can call without a number.
const tipOf = (l) => (l.want === 'call' && !l.phone ? 'Ask for their number, and offer two times to call.' : WANTS[l.want][2]);
// They asked for a call and left a number, so calling is the answer. Everyone to follow up is called too.
const toCall = (l) => Boolean(l.phone) && (l.next.rank >= 98 ? l.want === 'call' : l.next.rank >= 60);
const doneForm = (l) => (l.next.rank >= 98 ? `<form method="post" action="${admin()}">${hidden({ kind: 'cold-answered', email: l.email })}<button class="link quiet" aria-label="${e(l.name)} is already answered">Already answered</button></form>` : '');

// One button for each person: call, or read and answer.
const mainButton = (l, opens, label) => (toCall(l) ? callLink(l, { opens, label: label && `Call ${label}` }) : l.next.rank >= 98 ? `<a class="btn" href="${coldLink(l.email)}" aria-label="Answer ${e(l.name)}">${label ? 'Read and answer' : 'Answer'}</a>` : `<a class="btn light" href="${coldLink(l.email)}" aria-label="Open ${e(l.name)}">Open</a>`);
const afterForm = (l, id, back) => (toCall(l) ? afterCallForm(id, { ...l, name: l.name === l.email ? 'this person' : l.name }, { kind: 'cold-call', email: l.email, back }, listResults(l)) : '');
// What they want and how to answer. For someone we have answered: where it stands and what is next.
const headOf = (l) => (l.next.rank >= 98 ? `<b>${WANTS[l.want][0]}</b> <span class="muted small">${tipOf(l)}</span>` : `${coldTag(l)}${l.next.rank ? ` <span class="small">${whyLead(l)}</span>` : ''}`);
const restOf = (l) => [repliedAt(l), passed(l) && 'Passed to a colleague', l.next.rank === 98 && e(l.next.why), l.owner && `Looked after by ${e(l.owner)}`, l.value && `<b>${rupees(l.value)}</b>`].filter(Boolean).join(' · ');
const leadRow = (l, show) => `<li class="row lead">${timeRing(l)}<div class="who"><a class="name" href="${coldLink(l.email)}">${e(l.name)}</a><div class="small">${e(l.company)}</div><div class="muted small">${e(l.service === 'Other' ? '' : l.service)}</div></div>
  <div class="words"><div class="head-line">${headOf(l)}</div><p>${quote(l, 190)}</p><div class="muted small">${restOf(l)}</div></div>
  <div class="go">${mainButton(l, `after-${l.email}`)}${doneForm(l)}</div>${afterForm(l, `after-${l.email}`, show)}</li>`;

// The box above the list: the one person to start with. leads are already in order.
function startWith(leads, show) {
  const [l] = leads.filter((x) => x.next.rank >= 60);
  if (!l) return nextBox({ look: ' calm', title: 'Nobody is waiting for an answer. Well done.', text: 'New replies appear here by themselves.' });
  const answers = leads.filter(SHOW.answer[1]).length - (l.next.rank >= 98 ? 1 : 0);
  const due = leads.filter((x) => x !== l && x.next.rank >= 90 && x.next.rank < 98).length;
  const rest = [answers && `${plural(answers, 'more person', 'more people')} to answer`, due && `${plural(due, 'call or meeting', 'calls or meetings')} due`].filter(Boolean).join(', ');
  const label = l.name === l.email ? 'now' : first(l);
  return nextBox({ title: `${toCall(l) ? 'Call' : l.next.rank >= 98 ? 'Answer' : 'Follow up with'} ${e(l.name)} first`,
    text: `${quote(l, 140)}${quote(l, 140) ? '<br>' : ''}${whyLead(l)}.${rest ? ` After that: ${rest}.` : ''}`,
    actions: `${mainButton(l, 'after-first', label)}${doneForm(l)}`, after: afterForm(l, 'after-first', show) });
}

// What was saved, for the green line on top.
const savedLine = (l) => `<span><b>Saved.</b> ${e(l.name)}: ${e(COLD[l.status].label)}${l.next_call ? `. ${l.status === 'meeting' ? 'Meeting' : 'Call again'} ${e(dayWords(l.next_call))}` : ''}.</span>`;
// After "Already answered": a wrong tap is easily put right.
const undo = (l) => `<form method="post" action="${admin()}" class="saved">${hidden({ kind: 'cold-unanswered', email: l.email })}<span role="status"><b>Saved.</b> ${e(l.name)} is answered. We remind you${l.next_call ? ` on ${e(dayText(l.next_call))}` : ' later'}.</span><button class="link quiet">Undo</button></form>`;

export function leadsPage({ leads, state, on, query, ctx }) {
  const answered = leads.find((l) => l.email === query.get('done') && l.next.rank < 98);
  const did = ctx.ok === 'call' && leads.find((l) => l.email === query.get('did'));
  const { now, searched, list } = chosenLeads(leads, query, ctx.user);
  const limit = limitOf(query);
  const link = linker('cold', Object.fromEntries(Object.entries(now).filter(([k, v]) => v && v !== 'any' && v !== 'urgent')));
  const shown = list.slice(0, limit);
  const waiting = leads.filter(SHOW.answer[1]).length;
  const narrowed = now.q || now.service || now.campaign || now.owner || now.want || now.when !== 'any';
  const owners = listed(leads, 'owner');
  const wants = Object.keys(WANTS).filter((id) => id === now.want || leads.some((l) => l.want === id));
  // Only choices that make a difference here. Most lists start with the newest anyway.
  const sorts = Object.entries(SORT).filter(([id]) => id === now.sort || !((id === 'newest' && !dueFirst(now.show)) || (id === 'value' && !leads.some((l) => l.value))))
    .map(([id, [text]]) => [id, id === 'urgent' && !dueFirst(now.show) ? 'Newest first' : text]);
  const picks = [
    pickOne('want', 'What they want', [['', 'Anything'], ...wants.map((id) => [id, id === 'other' ? 'Only said yes' : WANTS[id][0]])], now.want),
    pickOne('service', 'Service', [['', 'All services'], ...listed(leads, 'service').map((s) => [s, s])], now.service),
    pickOne('when', 'When they wrote', Object.entries(WHEN).sort(([, a], [, b]) => a[1] - b[1]).map(([id, [text]]) => [id, text]), now.when, 'any'),
    owners.length || now.owner ? pickOne('owner', 'Looked after by', [['', 'Anyone'], [NOBODY, 'Nobody yet'], ...owners.map((s) => [s, s])], now.owner) : '',
    pickOne('sort', 'Order', sorts, now.sort, 'urgent'),
  ].join('');
  const size = (id) => searched.filter((l) => SHOW[id][1](l, ctx.user)).length;
  const tabs = Object.keys(SHOW).filter((id) => ['answer', 'follow', 'every', now.show].includes(id) || (id !== 'mine' && size(id)));
  const steps = now.show === 'follow' && now.sort === 'urgent' ? STEPS.map(([name, test]) => [name, shown.filter(test)]).filter(([, some]) => some.length) : [];
  const rows = (some) => `<ul class="list panel">${some.map((l) => leadRow(l, now.show)).join('')}</ul>`;
  const empty = !leads.length ? 'No replies yet. They appear here by themselves.'
    : !narrowed && now.show === 'answer' ? 'Nobody is waiting for an answer. Well done.' : !narrowed && now.show === 'follow' ? 'Nobody to follow up right now. Well done.'
      : `Nobody here. <a href="${link({ show: 'every' })}">Look in everyone</a> or <a href="${admin('?view=cold')}">start again</a>`;
  return page('Email replies', 'cold', { ...ctx, saved: did ? `${savedLine(did)}<a href="${coldLink(did.email)}">Open or correct it</a>` : '' }, `${answered ? undo(answered) : ''}${on ? '' : '<p class="alert">New replies cannot arrive, because the connection to Instantly is off. Please tell the person who looks after this app.</p>'}${state.error ? `<p class="alert">${e(state.error)}. ${state.synced ? `This list was last updated ${e(ago(state.synced))}.` : 'Nothing has been copied yet.'}</p>` : ''}
    <div class="head"><h1>Email replies</h1>${searchTools({ fields: hidden({ view: 'cold', show: now.show, campaign: now.campaign }), q: now.q, label: 'Find someone by name, company or phone', hint: 'Name, company or phone',
      count: [now.want, now.service, now.campaign, now.owner, now.when !== 'any', now.sort !== 'urgent'].filter(Boolean).length, picks, csv: list.length ? link({ format: 'csv' }) : '' })}</div>
    ${now.q || !leads.length ? '' : startWith(leads, now.show)}
    <nav class="tabs" aria-label="Email replies">${tabs.map((id) => `<a href="${link({ show: id })}"${id === now.show ? ' aria-current="true"' : ''}>${SHOW[id][0]} <b>${size(id)}</b></a>`).join('')}</nav>
    ${SHOW[now.show][2] ? `<p class="muted about">${SHOW[now.show][2]}</p>` : ''}
    ${narrowed ? `<p class="about"><b>${plural(list.length, 'person', 'people')}</b> in this list${now.q ? ` for “${e(now.q)}”` : ''}${now.campaign ? ` from ${e(now.campaign)}` : ''}. <a href="${admin('?view=cold')}">Clear the search and filter</a></p>` : ''}
    ${shown.length ? (steps.length > 1 ? steps.map(([name, some]) => `<h2>${name}</h2>${rows(some)}`).join('') : rows(shown)) : `<div class="panel empty">${empty}</div>`}
    ${more(shown.length, list.length, link({ n: limit + PAGE }))}
    <div class="tail small muted"${on ? ` data-fresh="${coldMark(leads)}" data-from="${admin('?view=cold&format=fresh')}"` : ''}>${leads.length ? `<span>${leads.length - waiting} of ${leads.length} answered.</span>` : ''}${state.synced ? `<span>${state.told ? 'The sales team gets an email when someone new replies. ' : 'New replies come in by themselves while this page is open. '}Last checked <span data-checked>${e(ago(state.synced))}</span>.</span>` : ''}${on ? `<form method="post" action="${admin()}">${hidden({ kind: 'cold-sync' })}<button class="link quiet">Check again now</button></form>` : ''}</div>`);
}

// ---------- One person ----------

function mailRow(m, l) {
  const files = m.files?.length ? `<p class="small">Attached: ${m.files.map(e).join(', ')}. Open them in Instantly.</p>` : '';
  return `<li class="${m.theirs ? 'theirs' : 'ours'}"><div class="from"><b>${m.theirs ? e(l.name) : 'IKF'}</b> <span class="muted small">${m.theirs ? '' : `${e(m.from)} · `}${e(istText(m.at))}${m.auto ? ' · automatic reply' : ''}${m.inside ? ' · only to a colleague' : ''}</span></div>
    <div class="said">${e(m.said) || '<span class="muted">No text in this email</span>'}</div>${files}${m.older ? `<details><summary class="small">Earlier emails quoted below</summary><div class="said muted">${e(m.older)}</div></details>` : ''}</li>`;
}

// The other pages of one person, opened from "More". Each does one thing.
const PARTS = { status: 'Change status, owner or value', person: 'Correct their details' };
const PART_OF = { 'cold-edit': 'status', 'cold-person': 'person' };
function partForm(part, l, owners, bad) {
  const id = { email: l.email };
  const today = istDay(Date.now());
  if (part === 'status') {
    const plan = typed(bad, 'cold-edit') || { status: l.status, next_call: l.next_call, owner: l.owner, value: l.value || '' };
    return `<form method="post" action="${admin()}" class="panel pad stack narrow">${hidden({ kind: 'cold-edit', ...id })}${problem(bad, 'cold-edit')}
        <div><label for="status">Status</label><select id="status" name="status">${Object.entries(COLD).map(([k, s]) => `<option value="${k}"${k === plan.status ? ' selected' : ''}>${s.label}</option>`).join('')}</select><p class="hint">Instantly is updated too.</p></div>
        <div><label for="owner">Looked after by</label><input id="owner" name="owner" value="${e(plan.owner)}" maxlength="40" list="owners" autocomplete="off"><datalist id="owners">${owners.map((o) => `<option value="${e(o)}">`).join('')}</datalist></div>
        <div><label for="value">Deal value in ₹ (optional)</label><input id="value" name="value" inputmode="numeric" value="${e(plan.value)}" maxlength="16" autocomplete="off" placeholder="150000"></div>
        <div><label for="next">Next call or meeting</label><input id="next" type="date" name="next_call" min="${l.next_call && l.next_call < today ? l.next_call : today}" value="${e(plan.next_call)}"><p class="hint">Leave it empty when nothing is planned.</p></div><button>Save changes</button></form>`;
  }
  const who = typed(bad, 'cold-person') || l;
  return `<form method="post" action="${admin()}" class="panel pad stack narrow">${hidden({ kind: 'cold-person', ...id })}${problem(bad, 'cold-person')}
        <div><label for="p-name">Name</label><input id="p-name" name="name" value="${e(who.name)}" maxlength="100" required autocomplete="off"></div>
        <div><label for="p-phone">Phone</label><input id="p-phone" name="phone" type="tel" value="${e(who.phone)}" maxlength="20" autocomplete="off">${l.phone_from === 'email' && l.phone ? '<p class="hint">Taken from their email. Please check it.</p>' : ''}</div>
        <div><label for="p-role">Role (optional)</label><input id="p-role" name="role" value="${e(who.role)}" maxlength="100" autocomplete="off"></div>
        <div><label for="p-company">Company (optional)</label><input id="p-company" name="company" value="${e(who.company)}" maxlength="160" autocomplete="off"></div><button>Save details</button></form>`;
}

// next is who to contact after this one.
export function leadPage({ lead: l, talk, notes, site, owners, next, ctx }) {
  const { bad } = ctx;
  const id = { email: l.email };
  const { rank } = l.next;
  const part = bad ? PART_OF[bad.form] || '' : pick(PARTS, ctx.part, '');
  if (part) return page(`${PARTS[part]}: ${l.name}`, 'cold', ctx, `<p class="back"><a href="${coldLink(l.email)}">← Back to ${e(l.name)}</a></p><div class="head"><h1>${PARTS[part]}</h1></div>${partForm(part, l, owners, bad)}`);

  const last = [...talk.mails].reverse().find((m) => m.subject);
  const subject = last ? `Re: ${last.subject.replace(/^(re|fwd?):\s*/i, '')}` : 'IKF';
  const write = `mailto:${encodeURIComponent(l.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}`;
  const chat = l.phone ? whatsappLink(l.phone, `Hi ${first(l)}, this is ${ctx.user} from IKF. Thank you for replying to our email.`) : '';
  const about = [['Company', l.company], ['Role', l.role], ['Service', l.service], ['Campaign', l.campaign], ['We wrote from', l.mailbox], ['Their email', l.email]].filter(([, v]) => v);
  // What they wrote last is what matters now. Everything before it is folded away.
  const cut = talk.mails.findLastIndex((m) => m.theirs && !m.auto);

  const now = rank >= 60;
  // Someone who wrote is answered by email, unless they asked for a call.
  const call = Boolean(l.phone) && (rank < 98 || l.want === 'call');
  const callButton = l.phone ? `<a class="btn${call && now ? '' : ' light'}" href="${e(tel(l.phone))}" aria-label="Call ${e(l.name)}">${icon('phone')}Call</a>` : '';
  const mailButton = `<a class="btn${call || !now ? ' light' : ''}" href="${e(write)}">${icon('mail')}Email</a>`;
  const actions = `${call ? callButton + mailButton : mailButton + callButton}${chat ? `<a class="btn light" href="${e(chat)}" target="_blank" rel="noopener noreferrer">${icon('chat')}WhatsApp</a>` : ''}`;
  const reach = [l.phone, l.email].filter(Boolean).map(e).join(' · ');
  const title = rank >= 98 && !call ? `1. Answer ${e(first(l))}` : now ? `1. ${l.phone ? 'Call' : 'Email'} ${e(first(l))}` : rank ? `${e(l.next.why)}${l.next_call ? `: ${e(dayWords(l.next_call))}` : ''}` : e(COLD[l.status].label);
  const text = [passed(l) ? 'It was passed to a colleague, but we see no answer to them.' : rank >= 98 ? `They wrote ${e(ago(l.replied))}. ${tipOf(l)}` : now ? `${whyLead(l)}.` : rank ? 'Nothing to do now.' : 'Nothing more to do. If they write again, they come back to “Answer”.', `<br>${reach}`].join(' ');

  const links = `<div class="links">${l.host ? `<a href="https://${e(l.host)}" target="_blank" rel="noopener noreferrer">Visit website</a>` : ''}${site ? `<a href="${siteLink(site.host)}">Their website check</a>` : ''}
      <details class="menu choices"><summary>More</summary><div>${Object.entries(PARTS).map(([k, label]) => `<a href="${coldLink(l.email, `&amp;edit=${k}`)}">${label}</a>`).join('')}${deleteForm(ctx.owner, { kind: 'cold-delete', ...id }, { title: `Delete ${l.name}?`, text: 'Their details, emails and notes are removed from this admin, and they will not come back here. Their record in Instantly stays, so delete it there too if they asked for that.', label: 'Delete this person', look: 'red' })}</div></details></div>`;
  const card = resultCard({ id: 'cold-call', title: now ? '<span class="wide">2. </span>How did it go?' : 'Did something change?', pin: now, fields: { kind: 'cold-call', ...id }, values: typed(bad, 'cold-call') || {}, bad, results: results(l).map((r) => [r.button, r.follows, r.word]),
    dayHint: 'Needed for “Meeting booked”. For the others, leave it empty to use the day under the button.', noteLabel: 'What did they say?' });
  const saved = ctx.ok === 'call' ? `${savedLine(l)}${next ? `<a href="${coldLink(next.email)}">Next: ${e(next.name)} →</a>` : '<span>Nobody else is waiting.</span>'}` : '';
  return page(l.name, 'cold', { ...ctx, saved }, `<p class="back"><a href="${admin('?view=cold')}">← Back to the list</a></p>
    <div class="head"><div class="person-head"><div><h1>${e(l.name)}</h1><p class="muted">${coldTag(l)} ${[[l.role, l.company].filter(Boolean).join(', '), l.owner && `Looked after by ${l.owner}`, l.value && rupees(l.value)].filter(Boolean).map(e).join(' · ')}</p></div></div>${links}</div>
    ${nextBox({ look: now ? ' main-job' : ' calm main-job', title, text, actions })}
    ${l.push ? '<p class="notice">The new status is saved here, but Instantly did not accept it yet. We keep trying.</p>' : ''}
    <div class="gapped">${card}<div class="cols"><section class="panel pad"><h2>What they wrote</h2>${talk.old ? `<p class="alert">We could not get the newest emails just now.${talk.mails.length ? ' This is the last copy we have.' : ' Please try again in a minute.'}</p>` : ''}
      ${talk.mails.length ? `${cut > 0 ? `<details class="earlier"><summary>Show ${plural(cut, 'earlier email')}</summary><ol class="talk" style="margin-top:12px">${talk.mails.slice(0, cut).map((m) => mailRow(m, l)).join('')}</ol></details>` : ''}<ol class="talk">${talk.mails.slice(Math.max(cut, 0)).map((m) => mailRow(m, l)).join('')}</ol>` : talk.old ? '' : '<p class="muted">No emails found for this person.</p>'}</section>
    <div class="gapped"><section class="panel pad"><h2>About them</h2><dl class="facts">${about.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>${l.research ? `<h3 style="margin-top:16px">What we found before writing</h3><p>${e(l.research)}</p>` : ''}</section>
      ${history(notes.map((n) => ({ at: n.created, log: n.kind === 'log', who: n.author, note: n })), ctx, 'cold-note', id)}</div></div></div>`);
}
