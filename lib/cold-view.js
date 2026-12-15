// The Cold Emails pages as plain HTML. The leads come ready from lib/cold.js.
import { admin, ago, dateButtons, deleteForm, hidden, history, limitOf, linker, more, page, pick, plural, problem, scoreRing, siteLink, tel, typed } from './admin-view.js';
import { icon } from './admin-style.js';
import { COLD, COLD_OUTCOMES } from './cold.js';
import { dayText, istDay, istText } from './dates.js';
import { escapeHtml as e } from './http.js';
import { whatsappLink } from './messages.js';

const DAY = 86_400_000;
const PAGE = 50;
export const coldLink = (email, hash = '') => admin(`?lead=${encodeURIComponent(email)}${hash}`);
const coldTag = (l) => `<span class="tag ${COLD[l.status].look}">${COLD[l.status].label}</span>`;
export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const same = (a, b) => Boolean(a) && a.toLowerCase() === b.toLowerCase();

const SHOW = {
  all: ['All', () => true],
  waiting: ['Waiting for reply', (l) => l.next.rank === 100 || l.next.rank === 98],
  new: ['New', (l) => l.status === 'new'],
  contacted: ['Contacted', (l) => l.status === 'contacted'],
  meetings: ['Meetings', (l) => l.status === 'meeting' || l.status === 'met'],
  won: ['Won', (l) => l.status === 'won'],
  closed: ['Lost or not interested', (l) => l.status === 'lost' || l.status === 'no'],
  mine: ['Mine', (l, user) => same(l.owner, user)],
};
const WHEN = { any: ['Any time', 0], 7: ['Last 7 days', 7], 30: ['Last 30 days', 30], 90: ['Last 90 days', 90] };
const SORT = {
  urgent: ['Most urgent first', () => 0],
  newest: ['Newest reply first', (a, b) => b.replied.localeCompare(a.replied)],
  value: ['Highest value first', (a, b) => (b.value || 0) - (a.value || 0)],
  name: ['Company, A to Z', (a, b) => (a.company || a.name).localeCompare(b.company || b.name)],
};
const NOBODY = '-';

// The list as chosen on the page, also used for the CSV.
export function chosenLeads(leads, query, user) {
  const now = {
    show: pick(SHOW, query.get('show'), 'all'), when: pick(WHEN, query.get('when'), 'any'), sort: pick(SORT, query.get('sort'), 'urgent'),
    service: query.get('service') || '', campaign: query.get('campaign') || '', owner: query.get('owner') || '', q: (query.get('q') || '').trim().toLowerCase().slice(0, 100),
  };
  const since = WHEN[now.when][1] ? new Date(Date.now() - WHEN[now.when][1] * DAY).toISOString() : '';
  const searched = leads.filter((l) => (!now.service || l.service === now.service) && (!now.campaign || l.campaign === now.campaign) && l.replied >= since
    && (!now.owner || (now.owner === NOBODY ? !l.owner : same(l.owner, now.owner)))
    && (!now.q || `${l.name} ${l.company} ${l.email} ${l.phone} ${l.host} ${l.reply_text}`.toLowerCase().includes(now.q)));
  return { now, searched, list: searched.filter((l) => SHOW[now.show][1](l, user)).sort(SORT[now.sort][1]) };
}

const select = (name, label, options, value) => `<div><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">${options.map(([id, text]) => `<option value="${e(id)}"${id === value ? ' selected' : ''}>${e(text)}</option>`).join('')}</select></div>`;
const listed = (leads, key) => [...new Set(leads.map((l) => l[key]).filter(Boolean))].sort();
const urgent = (l) => l.next.rank >= 90;
const why = (l) => `<span class="${urgent(l) ? 'late' : 'small'}">${e(l.next.why)}</span>${l.next_call && l.next.rank && l.next.rank < 98 ? ` <span class="small">${e(dayText(l.next_call))}</span>` : ''}`;

export function leadsPage({ leads, state, on, query, ctx }) {
  const { now, searched, list } = chosenLeads(leads, query, ctx.user);
  const limit = limitOf(query);
  const kept = Object.fromEntries(Object.entries(now).filter(([k, v]) => v && v !== 'any' && v !== 'urgent' && !(k === 'show' && v === 'all')));
  const link = linker('cold', kept);
  const filtered = now.service || now.campaign || now.owner || now.q || now.when !== 'any';
  const refresh = on ? `<form method="post" action="${admin()}">${hidden({ kind: 'cold-sync' })}<button class="light">Check for new replies</button></form>` : '';
  return page('Leads', 'cold', ctx, `${on ? '' : '<p class="alert">Instantly is not connected, so new leads cannot arrive. Add INSTANTLY_API_KEY to the settings and restart the app.</p>'}${state.error ? `<p class="alert">${e(state.error)}. ${state.synced ? `These leads were last updated ${e(ago(state.synced))}.` : 'No leads have been copied yet.'}</p>` : ''}
    <div class="head"><div style="margin-right:auto"><h1>Leads</h1><p class="muted">People who replied with interest to our cold emails. Whoever has waited longest for our reply is first.</p>${state.synced ? `<p class="muted small">Updated from Instantly ${e(ago(state.synced))}</p>` : ''}</div>
      <div class="actions">${refresh}${list.length ? `<a class="btn light" href="${link({ format: 'csv' })}">Download CSV</a>` : ''}</div></div>
    <form class="row filters" role="search" action="${admin()}" method="get">${hidden({ view: 'cold', show: now.show === 'all' ? '' : now.show })}
      <div class="grow"><label for="q">Search by name, company, phone or what they wrote</label><input id="q" type="search" name="q" value="${e(now.q)}" maxlength="100"></div>
      ${select('service', 'Service', [['', 'All services'], ...listed(leads, 'service').map((s) => [s, s])], now.service)}
      ${select('campaign', 'Campaign', [['', 'All campaigns'], ...listed(leads, 'campaign').map((s) => [s, s])], now.campaign)}
      ${select('owner', 'Looked after by', [['', 'Everyone'], [NOBODY, 'Nobody yet'], ...listed(leads, 'owner').map((s) => [s, s])], now.owner)}
      ${select('when', 'Replied', Object.entries(WHEN).sort(([, a], [, b]) => a[1] - b[1]).map(([id, [text]]) => [id, text]), now.when)}
      ${select('sort', 'Sort', Object.entries(SORT).map(([id, [text]]) => [id, text]), now.sort)}
      <div class="actions"><button>Show</button>${filtered ? `<a class="btn light" href="${admin('?view=cold')}">Clear</a>` : ''}</div></form>
    <div class="chips">${Object.entries(SHOW).map(([id, [label, test]]) => `<a href="${linker('cold', { ...kept, show: '' })({ show: id })}"${id === now.show ? ' aria-current="true"' : ''}>${label} ${searched.filter((l) => test(l, ctx.user)).length}</a>`).join('')}</div>
    ${list.length ? `<ul class="list panel">${list.slice(0, limit).map((l) => `<li class="lead">
      <div><a class="name" href="${coldLink(l.email)}">${e(l.name)}</a><div>${e(l.company)}</div><div class="muted small">${e(l.service)}</div></div>
      <div class="words">${l.reply_text ? `<p>${e(l.reply_text.slice(0, 220))}</p>` : ''}<span class="muted small">${l.replied ? `Replied ${e(ago(l.replied))}` : 'Marked as interested in Instantly'}</span></div>
      <div>${coldTag(l)}${l.owner ? ` <span class="muted small">${e(l.owner)}</span>` : ''}${l.next.rank ? `<div>${why(l)}</div>` : ''}${l.value ? `<div class="small"><b>${rupees(l.value)}</b></div>` : ''}</div>
      <div class="actions">${l.phone ? `<a class="btn light mini" href="${e(tel(l.phone))}" aria-label="Call ${e(l.name)}">Call</a>` : ''}<a class="btn light mini" href="${coldLink(l.email)}" aria-label="Open ${e(l.name)}">Open</a></div></li>`).join('')}</ul>
      ${more(Math.min(limit, list.length), list.length, link({ n: limit + PAGE }))}`
    : `<div class="panel empty">${leads.length ? `No lead matches this. <a href="${admin('?view=cold')}">Show all leads</a>` : 'No positive replies yet. They appear here by themselves.'}</div>`}`);
}

// ---------- One lead ----------

function mailRow(m, l) {
  const files = m.files?.length ? `<p class="small">Attached: ${m.files.map(e).join(', ')}. Open them in Instantly.</p>` : '';
  return `<li class="${m.theirs ? 'theirs' : 'ours'}"><div class="from"><b>${m.theirs ? e(l.name) : 'IKF'}</b> <span class="muted small">${m.theirs ? '' : `${e(m.from)} · `}${e(istText(m.at))}${m.auto ? ' · automatic reply' : ''}</span></div>
    <div class="said">${e(m.said) || '<span class="muted">No text in this email</span>'}</div>${files}${m.older ? `<details><summary class="small">Earlier emails quoted below</summary><div class="said muted">${e(m.older)}</div></details>` : ''}</li>`;
}

export function leadPage({ lead: l, talk, notes, site, owners, ctx }) {
  const { bad } = ctx;
  const id = { email: l.email };
  const today = istDay(Date.now());
  const call = typed(bad, 'cold-call') || {};
  const plan = typed(bad, 'cold-edit') || { status: l.status, next_call: l.next_call, owner: l.owner, value: l.value || '' };
  const who = typed(bad, 'cold-person') || l;
  const first = l.name.split(' ')[0];
  const last = [...talk.mails].reverse().find((m) => m.subject);
  const subject = last ? `Re: ${last.subject.replace(/^(re|fwd?):\s*/i, '')}` : 'IKF';
  const chat = l.phone ? whatsappLink(l.phone, `Hi ${first}, this is ${ctx.user} from IKF. Thank you for replying to our email.`) : '';
  const about = [['Company', l.company], ['Role', l.role], ['Service', l.service], ['Campaign', l.campaign], ['We wrote from', l.mailbox], ['Their email', l.email]].filter(([, v]) => v);
  // The last few emails are what matters now. The first ones we sent are folded away.
  const cut = talk.mails.length > 5 ? Math.max(0, Math.min(talk.mails.findIndex((m) => m.theirs), talk.mails.length - 3)) : 0;
  return page(l.name, 'cold', ctx, `<p class="small" style="margin:0 0 14px"><a href="${admin('?view=cold')}">All leads</a></p>
    <div class="head"><div><h1>${e(l.name)}</h1><p>${coldTag(l)} ${e([l.role, l.company].filter(Boolean).join(', '))}</p>
      <p class="muted small">${l.host ? `<a href="https://${e(l.host)}" target="_blank" rel="noopener noreferrer">${e(l.host)}</a> · ` : ''}${l.owner ? `Looked after by ${e(l.owner)}` : 'Nobody looks after this lead yet'}${l.value ? ` · ${rupees(l.value)}` : ''}</p></div></div>
    <div class="next"><div><b>${e(l.next.why)}${l.next_call && l.next.rank && l.next.rank < 98 ? `: ${e(dayText(l.next_call))}` : ''}</b>${l.next.rank >= 98 ? `<br><span class="small">They wrote ${e(ago(l.replied))}</span>` : ''}</div>
      <span class="actions">${l.phone ? `<a class="btn" href="${e(tel(l.phone))}">${icon('phone')}Call ${e(l.phone)}</a>` : ''}${chat ? `<a class="btn light" href="${e(chat)}" target="_blank" rel="noopener noreferrer">${icon('chat')}WhatsApp</a>` : ''}<a class="btn${l.phone ? ' light' : ''}" href="mailto:${e(encodeURIComponent(l.email).replace('%40', '@'))}?subject=${encodeURIComponent(subject)}">${icon('mail')}Email</a><a class="btn light jump" href="#cold-call">Save result</a></span></div>
    ${l.push ? '<p class="alert">The new status is saved here, but Instantly did not accept it yet. We keep trying.</p>' : ''}
    <div class="cols"><div>
      <h2>Conversation</h2>${talk.old ? `<p class="alert">We could not get the newest emails from Instantly just now.${talk.mails.length ? ' This is the last copy we have.' : ' Please try again in a minute.'}</p>` : ''}
      ${talk.mails.length ? `<div class="panel">${cut > 0 ? `<details class="earlier"><summary>Show ${plural(cut, 'earlier email')}</summary><ol class="talk">${talk.mails.slice(0, cut).map((m) => mailRow(m, l)).join('')}</ol></details>` : ''}<ol class="talk">${talk.mails.slice(Math.max(cut, 0)).map((m) => mailRow(m, l)).join('')}</ol></div>` : talk.old ? '' : '<div class="panel empty">No emails found for this person.</div>'}
      <h2>About them</h2><div class="panel pad"><dl class="facts">${about.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>${l.research ? `<h3 style="margin-top:16px">What we found before writing</h3><p>${e(l.research)}</p>` : ''}</div>
      ${site ? `<h2>Their website check</h2><div class="panel pad head">${scoreRing(site.score)}<p>${site.scans.length ? `${e(site.host)} was checked ${e(ago(site.scans[0].created))}.` : `${e(site.host)} is in the Websites list.`} <a href="${siteLink(site.host)}">Open it</a></p></div>` : ''}
    </div><aside>
      <h2>How did it go?</h2><form method="post" action="${admin()}" class="panel pad stack" id="cold-call">${hidden({ kind: 'cold-call', ...id })}${problem(bad, 'cold-call')}
        <div><label for="note">Note (optional)</label><textarea id="note" name="note" rows="3" maxlength="1000">${e(call.note)}</textarea></div>
        <div><label for="call-next">Next call or meeting date</label><input id="call-next" type="date" name="next_call" min="${today}" value="${e(call.next_call)}">${dateButtons('call-next')}<p class="hint">Needed for “Meeting booked”. Left empty for the others, we pick a day for you.</p></div>
        <fieldset><legend>Tap the result to save</legend><div class="outcomes">${Object.entries(COLD_OUTCOMES).map(([k, o]) => `<button name="outcome" value="${k}" class="light">${o.label}</button>`).join('')}</div></fieldset>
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
