// The Settings page, for owners. One tab for each part of the app, in the same order as the menu.
// What is saved, and what applies when nothing is, is in lib/settings.js.
import { admin, ago, askButton, hidden, nextBox, page, plural, problem, typed } from './admin-view.js';
import { icon } from './admin-style.js';
import { owners } from './admin-auth.js';
import { istText } from './dates.js';
import { escapeHtml as e } from './http.js';
import { exampleEmail, WORDS } from './mail.js';
import { exampleSummary, LETTERS, ownWords, placesOf, summaryWords } from './summary-email.js';
import { alertsTo, answersTo, isOn, scriptOn, senderOf, wordsOf } from './settings.js';

export const PARTS = { dpdp: 'DPDP Tool Enquiries', plans: 'Cold Email Enquiries', cold: 'Instantly Cold Emails' };
const ADDRESS = { dpdp: '?view=settings', plans: '?view=settings&amp;of=plans', cold: '?view=settings&amp;of=emails' };
const link = (part, edit = '') => admin(`${ADDRESS[part]}${edit && `&amp;edit=${edit}`}`);
const changed = (s) => (s?.updated ? `Changed ${e(istText(s.updated))} by ${e(s.by)}` : '');
const back = (part) => `<p class="back"><a href="${link(part)}">← Back to Settings</a></p>`;
const HOW = { gmail: 'Sent with Gmail', smtp: 'Sent with your own email service' };

// Where the emails of a part come from, in words.
function senderText(all, part) {
  const own = all[`send:${part}`];
  const sender = senderOf(all, part);
  const shared = part !== 'dpdp' && (!own || own.method === 'same');
  if (!sender) return { title: 'Not set up', text: own?.secret ? 'The saved password can no longer be used. Please type it again.' : 'No emails go out until you choose an account.' };
  const title = sender.method === 'script' ? 'Our Google account' : sender.address;
  return { title, text: shared ? `The same address as ${PARTS.dpdp}.` : sender.method === 'script' ? 'Connected when this app was set up. Nothing to do here.' : [HOW[sender.method], changed(own)].filter(Boolean).join(' · ') };
}
const testButton = (part, email, id = '') => `<form method="post" action="${admin()}">${hidden({ kind: 'settings-test', of: part, id })}${askButton('test', 'Send me a test', { title: 'Send a test email?', yes: 'Yes, send it', will: [`It goes only to you, at ${email}.`] }, 'light')}</form>`;

// One switch for each email. Switching off asks first, and says what stops.
const switchButton = (id, on) => `<form method="post" action="${admin()}">${hidden({ kind: 'settings-switch', id, on: on ? '0' : '1' })}${on
  ? askButton('switch', 'On', { title: `Stop “${WORDS[id].name}”?`, yes: 'Yes, stop it', will: [WORDS[id].off, 'You can switch it on again at any time.'] }, 'toggle')
  : '<button class="toggle">Off</button>'}</form>`.replace('<button ', `<button role="switch" aria-checked="${on}" aria-label="${e(WORDS[id].name)}" `);

// One box for each address. The buttons to add and remove people come from public/admin.js;
// without it there is always one more empty box, and an emptied box removes the person.
export const MOST_ALERTS = 20;
const listOf = (text) => String(text || '').split(/[\s,;]+/).filter(Boolean);
const oneBox = (name) => (address, i) => `<div class="one"><input name="${name}" type="email" multiple value="${e(address)}" maxlength="500" autocomplete="off" aria-label="Email address ${i + 1}" placeholder="name@yourcompany.com"><button type="button" class="bin" data-remove hidden aria-label="Remove ${e(address || 'this address')}">${icon('bin')}</button></div>`;

export function settingsPage({ part, all, cold, ctx }) {
  const tabs = `<nav class="tabs" aria-label="Settings">${Object.entries(PARTS).map(([id, name]) => `<a href="${link(id)}"${id === part ? ' aria-current="true"' : ''}>${name}</a>`).join('')}</nav>`;
  const sender = senderText(all, part);
  const ready = Boolean(senderOf(all, part));
  const emails = Object.entries(WORDS).filter(([id, w]) => w.part === part && (!/code$/.test(id) || process.env.VERIFY_EMAIL === 'on')).map(([id, w]) => `<li class="row plain"><div><a class="name" href="${link(part, id)}">${e(w.name)}</a>
      <p class="small">To: ${w.to === 'Owner' ? `owner (${e(owners()[0] || '')})` : w.to.toLowerCase()}. ${e(w.when)}.</p>${all[`mail:${id}`] ? `<p class="small muted">${changed(all[`mail:${id}`])}</p>` : ''}</div>
      <div class="go">${switchButton(id, isOn(all, id))}<a class="btn light" href="${link(part, id)}" aria-label="Edit ${e(w.name)}">Edit</a></div></li>`).join('');
  const letters = (chat) => (Object.entries(LETTERS).filter(([, w]) => (w.part || 'dpdp') === part && Boolean(w.chat) === chat).map(([id, w]) => `<li class="row plain"><div><a class="name" href="${link(part, id)}">${e(w.name)}</a>
      <p class="small">To: ${w.who}${chat ? '. Only when someone presses Send WhatsApp on their page.' : w.part ? `. The team opens it in Gmail from their page.${id === 'plan' ? ' It has the link to their proposal.' : ''}` : '. The team opens it in Gmail from their page and attaches the summary PDF.'}</p>${ownWords(all, id) ? `<p class="small muted">${changed(all[w.key])}</p>` : ''}</div>
      <div class="go"><a class="btn light" href="${link(part, id)}" aria-label="Edit ${e(w.name)}">Edit</a></div></li>`).join(''));
  const chats = letters(true);
  const saved = typed(ctx.bad, 'people') || all[`people:${part}`] || {};
  const to = listOf(saved.alertTo);
  const answers = listOf(ctx.bad?.form === 'people' ? saved.replyTo : answersTo(all));
  // The boxes of one list. Without JavaScript there is one more empty box.
  const boxes = (name, list, more) => `<div class="ones">${(list.length ? list : ['']).map(oneBox(name)).join('')}${list.length ? `<noscript>${oneBox(name)('', list.length)}</noscript>` : ''}</div><button type="button" class="light" data-add hidden>${more}</button>`;
  // Who gets the alerts while nobody is typed in.
  const nobody = part !== 'dpdp' ? (alertsTo(all, 'dpdp') ? `Nobody is added yet, so these emails go to the same people as ${PARTS.dpdp}: ${alertsTo(all, 'dpdp')}.` : `Nobody is added yet, so these emails go to the same people as ${PARTS.dpdp}.`)
    : senderOf(all, part)?.method === 'script' ? 'Nobody is added yet, so these emails go to the address chosen when this app was set up.' : 'Nobody is added yet, so these emails go to the address we send from.';
  const people = `<form method="post" action="${admin()}" class="panel pad stack narrow">${hidden({ kind: 'settings-people', of: part })}${problem(ctx.bad, 'people')}
      <fieldset class="people" data-people="${MOST_ALERTS}" aria-describedby="alerts-hint"><legend><b>${part === 'cold' ? 'New replies go to' : 'New enquiries go to'}</b></legend><p class="hint" id="alerts-hint">${part === 'cold' ? 'We email these people when someone answers a cold email with interest, so they can reply quickly.' : 'We email these people when someone fills in the form, so they can call quickly.'}</p>
      ${boxes('alertTo', to, '+ Add another person')}${to.length ? '' : `<p class="hint" id="alerts-now">${e(nobody)}</p>`}</fieldset>
      ${part === 'dpdp' ? `<fieldset class="people" data-people="${MOST_ALERTS}" aria-describedby="answers-hint"><legend><b>Replies from visitors go to</b></legend><p class="hint" id="answers-hint">When a visitor presses Reply on one of our emails, it arrives at all of these addresses. Choose inboxes that someone reads every day.</p>${boxes('replyTo', answers, '+ Add another address')}</fieldset>` : ''}<button>Save</button></form>`;
  const instantly = part !== 'cold' ? '' : `<h2 style="margin-top:0">Instantly</h2><div class="panel pad between"><div><b>${!cold.on ? 'Not connected' : cold.state.error ? 'Connected, but the last check failed' : 'Connected'}</b>
      <p class="small">${cold.on ? `${cold.state.synced ? `Last checked ${e(ago(cold.state.synced))}. ` : ''}${cold.state.error ? `${e(cold.state.error)}. ` : ''}${cold.state.inboxes?.length ? `Cold emails go out from ${plural(cold.state.inboxes.length, 'inbox', 'inboxes')}. ` : ''}` : 'The person who looks after this app has to add the Instantly key. '}</p>
      <p class="small muted">The cold emails themselves, and the inboxes they come from, are changed in Instantly.</p></div><a class="btn light" href="https://app.instantly.ai/app/campaigns" target="_blank" rel="noopener noreferrer">Open Instantly</a></div>`;
  return page('Settings', 'settings', ctx, `<div class="head"><h1>Settings</h1></div>${tabs}
    ${ready ? '' : nextBox({ title: 'Emails are off', text: 'Choose the account they go out from.', actions: `<a class="btn" href="${link(part, 'sender')}">Set it up</a>` })}${instantly}
    <h2${part === 'cold' ? '' : ' style="margin-top:0"'}>Email templates</h2><ul class="list panel">${letters(false)}${emails}</ul>${chats && `
    <h2>WhatsApp templates</h2><ul class="list panel">${chats}</ul>`}
    <h2>The address we send from</h2><p class="muted about">${part === 'cold' ? 'Our team sees this address on the alerts. Cold emails go out from your Instantly inboxes.' : part === 'plans' ? 'People see this address on the proposal email this app sends by itself. The email on their page goes out from your own Gmail.' : 'People see this address on the emails this app sends by itself. The summary report goes out from your own Gmail.'}</p><div class="panel pad between"><div><b>${e(sender.title)}</b><p class="small">${sender.text}</p></div><div class="actions">${ready ? testButton(part, ctx.email) : ''}<a class="btn light" href="${link(part, 'sender')}">Change</a></div></div>
    <h2>${part === 'cold' ? 'Where alerts reach our team' : 'Where emails reach our team'}</h2>${people}`);
}

// ---------- The words of one email ----------

export function emailPage({ id, all, ctx }) {
  const w = WORDS[id];
  const now = wordsOf(all, id);
  const own = all[`mail:${id}`];
  const bad = typed(ctx.bad, 'mail');
  const v = bad || now;
  const on = bad ? bad.on === '1' : isOn(all, id);
  const chips = Object.entries(w.words).map(([key, what]) => `<li><button type="button" class="light" data-word="{${key}}" hidden>{${key}}</button><noscript><b>{${key}}</b></noscript> <span class="small">${e(what)}</span></li>`).join('');
  const sample = exampleEmail(id, { ...w, subject: v.subject, title: v.title, body: v.body });
  return page(w.name, 'settings', ctx, `${back(w.part)}<div class="head"><h1>${e(w.name)}</h1></div><p class="muted lede">To: ${w.to.toLowerCase()}. ${e(w.when)}.</p>
    <div class="cols even"><div class="gapped"><form method="post" action="${admin()}" class="panel pad stack" data-preview>${hidden({ kind: 'settings-mail', id })}${problem(ctx.bad, 'mail')}
      <label class="switch"><input type="checkbox" name="on" value="1"${on ? ' checked' : ''}> <span>Send this email<br><small class="muted">When it is off: ${e(w.off.replace(/^\w/, (c) => c.toLowerCase()))}</small></span></label>
      <div><label for="subject">Subject</label><input id="subject" name="subject" value="${e(v.subject)}" maxlength="200" required></div>
      <div><label for="title">Heading in the email</label><input id="title" name="title" value="${e(v.title)}" maxlength="200" required></div>
      <div><label for="body">Message</label><textarea id="body" name="body" rows="11" maxlength="3000" required>${e(v.body)}</textarea><p class="hint">An empty line starts a new paragraph. Put *stars* around words to make them bold.</p></div>
      ${chips ? `<div><b class="small">The app fills these in for each person</b><ul class="chips">${chips}</ul></div>` : ''}
      <p class="small muted">The app also adds ${e(w.rest)}.</p>
      <button>Save</button></form>
      <div class="actions">${senderOf(all, w.part) ? testButton(w.part, ctx.email, id) : ''}${own?.subject ? `<form method="post" action="${admin()}">${hidden({ kind: 'settings-original', id })}${askButton('original', 'Use our original words', { title: 'Go back to the original words?', yes: 'Yes, go back', will: ['Your own words for this email are removed.', 'It stays switched on or off as it is now.'] }, 'light')}</form>` : ''}</div>
      ${own ? `<p class="small muted">${changed(own)}</p>` : ''}</div>
    <section class="panel pad"><h2>How it looks</h2><p class="small muted">With a made-up person.</p><p><span class="small muted">Subject</span><br><b data-subject>${e(sample.subject)}</b></p><iframe sandbox title="How the email looks" srcdoc="${e(sample.html)}"></iframe></section></div>`);
}

// ---------- The email or WhatsApp message with the summary report ----------

export function summaryPage({ id, all, ctx }) {
  const w = LETTERS[id];
  const v = typed(ctx.bad, 'mail') || summaryWords(all, id);
  const own = ownWords(all, id);
  const look = exampleSummary(id, v);
  const lede = w.chat ? 'These words are filled in on their page every time. The team can still change one message there before sending it.' : 'These words are filled in on their page every time. The team can still change one email there before sending it.';
  const fields = (kind) => hidden({ kind, id });
  const chips = Object.entries(placesOf(id)).map(([key, what]) => `<li><button type="button" class="light" data-word="{${key}}" hidden>{${key}}</button><noscript><b>{${key}}</b></noscript> <span class="small">${e(what)}</span></li>`).join('');
  return page(w.name, 'settings', ctx, `${back(w.part || 'dpdp')}<div class="head"><h1>${e(w.name)}</h1></div><p class="muted lede">To: ${w.who}. ${lede}</p>
    <div class="cols even"><div class="gapped"><form method="post" action="${admin()}" class="panel pad stack" data-preview>${fields('settings-summary')}${problem(ctx.bad, 'mail')}
      ${w.chat ? '' : `<div><label for="subject">Subject</label><input id="subject" name="subject" value="${e(v.subject)}" maxlength="200" required></div>`}
      <div><label for="body">Message</label><textarea id="body" name="body" rows="18" maxlength="3000" required>${e(v.body)}</textarea><p class="hint">An empty line starts a new paragraph.${w.chat ? ' Put *stars* around words to make them bold.' : ''}</p></div>
      <div><b class="small">The app fills these in for each person</b><ul class="chips">${chips}</ul></div><button>Save</button></form>
      <div class="actions">${own ? `<form method="post" action="${admin()}">${fields('settings-summary-original')}${askButton('original', 'Use our original words', { title: 'Go back to the original words?', yes: 'Yes, go back', will: ['Your own words are removed.'] }, 'light')}</form>` : ''}</div>
      ${own ? `<p class="small muted">${changed(all[w.key])}</p>` : ''}</div>
    <section class="panel pad"><h2>How it looks</h2><p class="small muted">With a made-up person.</p>${w.chat ? '' : `<p><span class="small muted">Subject</span><br><b data-subject>${e(look.subject)}</b></p>`}<iframe sandbox title="How the ${w.chat ? 'message' : 'email'} looks" srcdoc="${e(look.html)}"></iframe></section></div>`);
}

// ---------- The account emails go out from ----------

export function senderPage({ part, all, ctx }) {
  const own = all[`send:${part}`] || {};
  const bad = typed(ctx.bad, 'sender');
  const v = bad || own;
  const ways = [
    part !== 'dpdp' && ['same', `Same as ${PARTS.dpdp}`, 'Nothing more to fill in.'],
    scriptOn() && ['script', 'Our Google account', 'Already connected when this app was set up. Nothing more to fill in.'],
    ['gmail', 'Gmail or Google Workspace', 'You need an app password from Google.'],
    ['smtp', 'Another email service (SMTP)', 'You need the server name, the port and a password.'],
  ].filter(Boolean);
  const chosen = ways.some(([id]) => id === v.method) ? v.method : ways[0][0];
  const method = ways.map(([id, name, text]) => `<label class="way"><input type="radio" name="method" value="${id}"${id === chosen ? ' checked' : ''}><span><b>${name}</b><br><span class="small muted">${text}</span></span></label>`).join('');
  return page('The address we send from', 'settings', ctx, `${back(part)}<div class="head"><h1>The address we send from</h1></div><p class="muted lede">For ${PARTS[part]}.${part === 'cold' ? ' This is only for the alerts this app sends to the team. Cold emails go out from your Instantly inboxes.' : ''}</p>
    <form method="post" action="${admin()}" class="panel pad stack narrow sender">${hidden({ kind: 'settings-sender', of: part })}${problem(ctx.bad, 'sender')}
      <fieldset><legend>Which account sends the emails?</legend><div class="ways">${method}</div></fieldset>
      <div class="stack box">
        <div class="two"><div><label for="address">Email address</label><input id="address" name="address" type="email" value="${e(v.address)}" maxlength="200" autocomplete="off" placeholder="sales@yourcompany.com"></div>
        <div><label for="from">Name people see</label><input id="from" name="name" value="${e(v.name ?? 'IKF')}" maxlength="60" autocomplete="off"></div></div>
        <div class="two smtp"><div><label for="server">Server</label><input id="server" name="server" value="${e(bad ? v.server : own.method === 'smtp' ? own.host : '')}" maxlength="200" autocomplete="off" placeholder="smtp.yourcompany.com"></div>
        <div><label for="port">Port</label><select id="port" name="port">${[465, 587].map((p) => `<option${String(p) === String(v.port || 587) ? ' selected' : ''}>${p}</option>`).join('')}</select></div>
        <div><label for="user">User name</label><input id="user" name="user" value="${e(own.user === own.address && !bad ? '' : v.user)}" maxlength="200" autocomplete="off"><p class="hint">Leave it empty when it is the email address.</p></div></div>
        <div><label for="password"><span class="gmail">App password</span><span class="smtp">Password</span></label><input id="password" name="password" type="password" maxlength="200" autocomplete="new-password"${own.secret ? ' placeholder="Saved. Leave empty to keep it"' : ''}>
        <p class="hint gmail">Not your normal Google password. Make one at <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">Google app passwords</a>. 2-Step Verification must be on.</p><p class="hint">It is saved locked and never shown again.</p></div></div>
      <button data-busy="Checking…">Check and save</button><p class="hint">We sign in to the account first. Nothing is saved if that does not work.</p></form>`);
}
