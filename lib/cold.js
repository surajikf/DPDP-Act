// Positive replies to our cold emails. Instantly knows who replied and what was written; the
// sales work (owner, next call, deal value, notes) is kept here. The status is in both places.
import crypto from 'node:crypto';
import { BRAND } from './brand.js';
import { istDay } from './dates.js';
import { claimColdAlert, coldIndex, coldState, hit, insertCold, saveColdState, siteKey, updateCold } from './db.js';
import { accounts, campaigns, emailsWith, instantlyOn, leadsByEmail, positiveLeads, repliesSince, setInterest } from './instantly.js';
import { dayFromNow } from './pipeline.js';
import { queueEmail, willSend } from './send.js';

const MINUTE = 60_000;
const DAY = 86_400_000;

// remote is the number Instantly uses for the same thing.
export const COLD = {
  new: { label: 'New', remote: 1, look: 'new' },
  contacted: { label: 'Contacted', remote: 1, look: 'called' },
  meeting: { label: 'Meeting booked', remote: 2, look: 'interested' },
  met: { label: 'Meeting done', remote: 3, look: 'interested' },
  won: { label: 'Became a client', remote: 4, look: 'won' },
  lost: { label: 'Did not go ahead', remote: -3, look: 'lost' },
  no: { label: 'Not interested', remote: -1, look: 'lost' },
};
const CLOSED = new Set(['won', 'lost', 'no']);

// What can happen when someone contacts a lead. days is when to call next, unless a date is picked.
export const COLD_OUTCOMES = {
  noanswer: { label: 'No answer', status: 'contacted', days: 1 },
  callback: { label: 'Call back later', status: 'contacted', days: 3 },
  meeting: { label: 'Meeting booked', status: 'meeting', date: true },
  met: { label: 'Meeting done', status: 'met', days: 2 },
  won: { label: 'Became a client', status: 'won' },
  no: { label: 'Not interested', status: 'no' },
};
export function afterContact(outcome, status, day = '') {
  const o = COLD_OUTCOMES[outcome];
  return {
    // "No answer" must not undo a meeting.
    status: o.status === 'contacted' && (status === 'meeting' || status === 'met') ? status : o.status,
    nextCall: o.date ? day : o.days ? day || dayFromNow(o.days) : '',
  };
}

// The status after Instantly's number changed. Anything we do not know leaves it as it is.
export function statusFrom(remote, now = 'new') {
  if (remote === 1) return now === 'new' || now === 'contacted' ? now : 'contacted';
  return { 2: 'meeting', 3: 'met', 4: 'won', '-1': 'no', '-2': 'no', '-3': 'lost', '-4': 'contacted' }[remote] || now;
}

// The days a meeting and a sale happened, for the results. A status that is corrected takes its day back.
export function milestones(l, status, at = new Date().toISOString()) {
  const open = status === 'new' || status === 'contacted';
  const met = status === 'meeting' || status === 'met';
  return { meeting_at: open ? '' : l.meeting_at || (met ? at : ''), won_at: status === 'won' ? l.won_at || at : '' };
}

// Someone we have already answered is no longer new.
const answered = (status, l) => (status === 'new' && l.contacted > l.replied ? 'contacted' : status);

// Instantly's own times also move when we forward an email to a colleague, or when a colleague
// writes. Once the emails were read, the times found in them are used instead.
export function facts(l) {
  if (!l.wrote_at) return l;
  return { ...l, replied: l.replied > l.thread_at ? l.replied : l.wrote_at, contacted: l.our_at || '' };
}

// What to do next. rank orders the list; 90 and above needs someone now.
export function coldNext(row, now = Date.now()) {
  const l = facts(row);
  const step = (rank, why) => ({ rank, why });
  const today = istDay(now);
  const handled = [l.contacted, l.touched].filter(Boolean).sort().at(-1) || '';
  if (CLOSED.has(l.status)) return l.replied > l.updated && l.replied > handled ? step(98, `Wrote again after you marked them “${COLD[l.status].label}”`) : step(0, COLD[l.status].label);
  if (l.replied > handled) return step(100, l.passed_at > l.replied ? 'Passed to a colleague, but we see no answer to them' : 'Waiting for our reply');
  if (l.next_call && l.next_call < today) return step(95, l.status === 'meeting' ? 'Meeting date has passed. How did it go?' : 'Call overdue');
  if (l.next_call === today) return step(94, l.status === 'meeting' ? 'Meeting today' : 'Call due today');
  if (l.next_call) return step(20, l.status === 'meeting' ? 'Meeting planned' : 'Call planned');
  if (l.status === 'meeting') return step(70, 'Add the meeting date');
  if (handled && now - Date.parse(handled) < 2 * DAY) return step(30, 'We replied. Give them a little time');
  return step(65, 'We replied, but no next call is planned');
}

// What they ask for, read from their own words. The first that fits counts, so the clearest come first.
// Each has its name, the words that say so, and a tip for the answer.
const SIGN_OFF = /\n\s*(?:(?:thanks|thank you|thanking you|many thanks)?[ ,&]*(?:and )?(?:(?:best|kind|warm|with|yours)\s+)*(?:regards|sincerely|faithfully)\b(?! to\b)|(?:many )?thanks[ ,.!]*(?=\n|$)|sent from my\b)[\s\S]*$/i;
export const withoutSignature = (text) => String(text || '').replace(SIGN_OFF, '').trim() || String(text || '');
// Someone who says no must never look like someone who asked for a call, so these come first.
const NOT = "(?:do not|don'?t|donot|never|please not|kindly not|not to)";
const CALL = '(?:call|ring|phone|telephone)(?:ing|s)?';
const WRITE = "(?:e-?mail|mail|write|whats ?app|message|text)";
const TIME = '(?:before|after|until|till|today|tomorrow|now|right|during|between|in the|this week|on (?:sun|mon|tue|wed|thu|fri|sat))';
const NO_CALL = `${NOT} (?:ever )?${CALL}\\b(?![^.!?\\n]{0,25}\\b${TIME}\\b)|\\bstop ${CALL}\\b|\\bno (?:more )?(?:phone )?calls?\\b(?! (?:from|yet|back|received))|\\bcall mat\\b|\\bmat call\\b`;
const any = (...parts) => new RegExp(parts.map((p) => `(?:${p})`).join('|'), 'i');
export const WANTS = {
  stop: ['Asked us to stop', any(
    '\\bunsubscribe\\b', '\\bopt(?:ed)? ?-?out\\b',
    '\\b(?:remove|delete) (?:me|us|my|our)\\b[^.,!?\\n]{0,40}\\b(?:lists?|database|records?|mails?|emails?|id|number|details|data)\\b', '\\b(?:please|pls|plz|kindly) remove (?:me|us)\\b', '\\bremove (?:me|us)\\s*(?:[.,!\\n]|$)', '\\btake (?:me|us) off\\b',
    `\\bstop (?:e-?mailing|mailing|contacting|messaging|spamming|sending|disturbing|writing)\\b|\\bstop (?:these|this|your|such|the|all) (?:e-?mails?|mails?|messages?|spam)\\b`,
    `\\b${NOT} (?:ever )?(?:contact|e-?mail|mail|write|message|disturb|bother|spam|approach)(?: to)?(?: (?:me|us))?(?: (?:again|any ?more|further|in future))?\\s*(?:[.,!\\n]|$|and\\b|or\\b)(?![^]{0,40}\\b(?:please|just|instead|only|but)?,? ?(?:call|phone|ring) (?:me|us|on)\\b)`,
    `\\b${NOT} send (?:me |us )?(?:any ?more|any|more|such|these|further|e-?mails?|mails?)\\b`,
    `(?:${NO_CALL})(?![^]{0,60}(?:[,.;\\n-]|\\b(?:but|just|only|instead|please)\\b)[^]{0,20}(?<!${NOT} )\\b(?:${WRITE}|send|share)\\b)`,
  ), 'Do not call or write again. Choose “Not interested” for them.'],
  write: ['Wants email, not a call', any(NO_CALL, `\\b${WRITE}s? only\\b`, `\\bonly (?:by |on |over |through )?${WRITE}\\b`), 'Answer by email. Do not call them.'],
  no: ['Not interested', any(
    "(?<!\\bif )(?<!\\bif (?:you|we|they)(?:'re| are) )\\b(?:not|never|no longer|isn'?t|aren'?t) (?:really |at all |currently |presently |at present )?interested\\b(?! in (?:a |the )?(?:call|meeting)\\b)(?![^]{0,120}\\b(?:but|however|instead)\\b)", '\\bno interest\\b', '^\\W*(?:hi|hello|dear)?[^\\n]{0,30}\\n*\\W*no,? (?:thanks?|thank you)\\b',
    "\\b(?:do not|don'?t|no|not) (?:have (?:any |a )?)?(?:need|require|requirements?)\\b(?: (?:any|this|it|these|such|your|for (?:this|it|now|your)|at (?:this|the|present)|now|as of now|currently|services?)\\b| *(?:[.,!\\n]|$))(?![^]{0,120}\\b(?:but|however|instead)\\b)", '\\bnahi+n? chahiye\\b',
  ), 'Thank them, and choose “Not interested” for them.'],
  call: ['Wants a call', /\b(?:call|ring|phone) (?:me|us|on|back|tomorrow|today|after|at|early)\b|\b(?:please|pls|plz|kindly|can you|yes),? call\b|\b(?:schedule|have|arrange|set ?up|book) (?:a |the )?call\b/i, 'Call at the time they gave, or now.'],
  number: ['Wants our phone number', /\b(?:your|ur) (?:contact|phone|mobile|whats ?app)\b|\bcontact (?:no|number|details)\b/i, 'Send your number, and offer to call them today.'],
  price: ['Wants a price', /\b(?:costs?|costing|pric(?:e|es|ing)|charges|quotations?|quote|budget|rates|proposals?|commercials?)\b/i, 'Ask what they need, then share a price.'],
  colleague: ['Sent us to a colleague', /\b(?:not the right person|looping|take this forward|point of contact|(?:will|shall) (?:connect|contact|get in touch) with you|copied (?:both )?my)\b/i, 'Thank them, and write to the right person.'],
  meet: ['Wants to meet or talk', /\b(?:meeting|meet|demo|v\.?c|video call|visit (?:our|us)|discuss|connect (?:sometime|on)|let'?s (?:connect|talk)|suitable time)\b/i, 'Offer two times to meet or talk.'],
  work: ['Wants to see our work', /\b(?:case stud(?:y|ies)|examples?|portfolio|profile|past work|(?:some of )?the work you)\b/i, 'Send two projects like theirs.'],
  details: ['Wants details by email', /\b(?:details?|ideas?|suggestions?|elaborate|proposing|share|send|e-?mail|pitch)\b/i, 'Send short details, and offer a call.'],
  other: ['Interested', /^/, 'Thank them, and offer a short call.'],
};
const NO = new Set(['stop', 'write', 'no']);
// "I cannot call today": what they rule out is not what they ask for. Every letter keeps its place, so
// that the page can mark the words it found.
const blank = (m) => ' '.repeat(m.length);
const RULED_OUT = /\b(?<!why )(?:do not|don'?t|donot|can ?not|can'?t|could ?n[o']t|no need to|need not|never)(?! (?:hesitate|forget|mind))\b[^.,;!?\n]*?(?=$|[.,;!?\n]|\b(?:but|so|please|instead|and|or)\b)/gi;
export function wantIn(id, text) {
  const said = withoutSignature(text).slice(0, 600).replace(/\S+@\S+|https?:\S+|www\.\S+/g, blank).replace(/’/g, "'");
  return WANTS[id][1].exec(NO.has(id) ? said : said.replace(RULED_OUT, blank));
}
export const wantOf = (text) => Object.keys(WANTS).find((id) => wantIn(id, text));
// False when they asked for no call, or said no.
export const mayCall = (l) => !NO.has(l.want);

// Which of our services the email was about.
export function serviceOf(campaign = '', said = '') {
  for (const text of [/accept-all|all services/i.test(campaign) ? '' : campaign, said, campaign]) {
    if (/dpdp/i.test(text)) return 'DPDP';
    if (/digital|marketing|seo|ppc/i.test(text)) return 'Digital Marketing';
    if (/web/i.test(text)) return 'Website';
    if (/\bai\b/i.test(text)) return 'AI';
  }
  return 'Other';
}

// ---------- Reading emails ----------

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '-', hellip: '…' };
const symbol = (code) => { try { return String.fromCodePoint(code); } catch { return ''; } };
// Emails are only ever shown as text: their pictures would tell Instantly that the lead
// opened the email again, and nothing inside an email should run or load here.
export function plainText(body) {
  const text = body?.text?.trim() ? body.text.slice(0, 40_000) : String(body?.html || '').slice(0, 40_000)
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, '').replace(/\r?\n/g, ' ')
    .replace(/<br\b[^<>]*>|<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n').replace(/<[^<>]*>/g, '')
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (all, dec, hex, name) => (dec ? symbol(Number(dec)) : hex ? symbol(parseInt(hex, 16)) : ENTITIES[name.toLowerCase()] ?? all));
  return text.replace(/\r/g, '').replace(/[ \t ​]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
// What the person wrote, without the older emails below it.
const OLDER = [/^On [^\n]{6,200}(?:\n[^\n]{0,120})?wrote:/m, /^-{2,} ?Original Message/im, /^From: [^\n]+\n(?:[^\n]*\n){0,2}(?:Sent|Date|To): /m, /^_{10,}$/m, /^>/m];
export function splitQuote(text) {
  const at = Math.min(...OLDER.map((r) => text.search(r)).filter((i) => i > 0), text.length);
  return { said: text.slice(0, at).trim(), older: text.slice(at).trim() };
}
// A phone number from someone's signature. Indian mobiles first, then numbers with a country code.
export function phoneIn(text) {
  const ours = String(BRAND.contactPhone || '').replace(/\D/g, '').slice(-10);
  const found = [...(text.match(/(?<![\d])(?:\+?91[ -]{0,2}|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)/g) || []), ...(text.match(/\+\d[\d ()-]{8,16}\d(?!\d)/g) || [])];
  return found.map((n) => (n.includes('(') ? n : n.replace(')', '')).replace(/\s+/g, ' ').trim()).find((n) => !ours || !n.replace(/\D/g, '').endsWith(ours)) || '';
}

// Who is who in a conversation. Ours are IKF's own address and the mailboxes our cold emails go out from.
const domainOf = (address) => String(address || '').toLowerCase().split('@').at(-1).replace(/[>\s].*$/, '');
const IKF = new Set([domainOf(BRAND.contactEmail), new URL(BRAND.website).hostname.replace(/^www\./, '')]);
const colleague = (m) => Number(m.ue_type) === 2 && IKF.has(domainOf(m.from_address_email));
function rolesIn(emails) {
  const ours = new Set([...IKF, ...emails.flatMap((m) => [domainOf(m.eaccount), Number(m.ue_type) === 2 ? '' : domainOf(m.from_address_email)])]);
  return (m) => {
    const type = Number(m.ue_type);
    const to = [m.to_address_email_list, m.cc_address_email_list].flat().filter(Boolean).join(',').split(',').filter((a) => a.includes('@')).map(domainOf);
    const theirs = type === 2 && !colleague(m);
    const inside = !theirs && type !== 1 && to.length > 0 && to.every((d) => ours.has(d));
    // A planned campaign email is not an answer to what they wrote.
    return { theirs, inside, answer: !theirs && !inside && type !== 1 };
  };
}

// ---------- Copying from Instantly ----------

const cutoff = () => { const d = new Date(); d.setMonth(d.getMonth() - BRAND.leadRetentionMonths); return d.toISOString(); };
const lower = (x) => String(x || '').trim().toLowerCase();
const newer = (a, b) => (a.timestamp_last_interest_change || a.timestamp_created || '').localeCompare(b.timestamp_last_interest_change || b.timestamp_created || '');
const short = (x, n) => String(x ?? '').trim().slice(0, n);

// What we keep from Instantly's record of a person.
function fromInstantly(l, names) {
  const campaign = names[l.campaign] || '';
  const p = l.payload || {};
  return {
    remote: Number(l.lt_interest_status ?? 0), replied: l.timestamp_last_reply || '', contacted: l.timestamp_last_contact || '', positive: l.timestamp_last_interest_change || '',
    campaign_id: l.campaign || '', campaign: short(campaign, 120), service: serviceOf(campaign, String(p.Service || p.Campaign || p.Intent || '')), mailbox: short(l.last_contacted_from, 200),
  };
}
function person(l) {
  const p = l.payload || {};
  const website = l.website || p.website || '';
  return {
    name: short([l.first_name, l.last_name].filter(Boolean).join(' ') || l.email, 100), company: short(l.company_name || p.companyName, 160), role: short(l.job_title || p.jobTitle || p.title || p.Title, 100),
    phone: short(l.phone, 20), phone_from: '', host: siteKey(website || l.company_domain), research: short(p.Research || p.fact, 1500),
  };
}

// Instantly also sends and receives made-up emails to warm up our inboxes. Those people are in no
// campaign. Only someone from a campaign, writing to one of our own inboxes, is a real reply.
// Inboxes are remembered, so that closing one does not hide its old conversations.
async function ourInboxes(before = []) {
  try {
    return [...new Set([...before, ...(await accounts()).map((a) => lower(a.email))])].filter(Boolean).sort();
  } catch (error) {
    console.error('Reading our inboxes:', error.message);
    return before;
  }
}
const inOurs = (inboxes, address) => !inboxes?.length || !address || inboxes.includes(lower(address));
const realLead = (inboxes, l) => Boolean(l.campaign) && !inboxes.includes(lower(l.email)) && inOurs(inboxes, l.last_contacted_from);

// Copies every positive lead here and brings both statuses in line. Safe to run twice at once.
// look is someone who just wrote: their conversation is read even if Instantly's times did not move yet.
async function copyAll(look) {
  const [positive, list, rows, state] = await Promise.all([positiveLeads(), campaigns(), coldIndex(true), coldState()]);
  const inboxes = await ourInboxes(state.inboxes);
  const names = Object.fromEntries(list.map((c) => [c.id, c.name]));
  const known = new Map(rows.map((r) => [r.email, r]));
  const seen = new Set(positive.map((l) => lower(l.email)));
  // People we follow whose status in Instantly is no longer a positive one.
  const others = rows.filter((r) => !r.removed && !seen.has(r.email)).map((r) => r.email);
  const best = new Map();
  for (const l of [...positive, ...(others.length ? await leadsByEmail(others) : [])]) {
    const email = lower(l.email);
    const row = known.get(email);
    const now = best.get(email);
    // The same person can be in several campaigns: stay with the one we follow.
    if (!now || (now.campaign !== row?.campaign_id && (l.campaign === row?.campaign_id || newer(now, l) < 0))) best.set(email, l);
  }

  const oldest = cutoff();
  let added = 0;
  for (const [email, l] of best) {
    const row = known.get(email);
    const data = fromInstantly(l, names);
    if (row?.removed || (data.replied || data.positive) < oldest) continue;
    if (!row) {
      if (!realLead(inboxes, l)) continue;
      const fresh = { email, ...data, ...person(l), status: statusFrom(data.remote), updated: new Date().toISOString() };
      Object.assign(fresh, milestones(fresh, fresh.status, data.positive || undefined));
      await insertCold(fresh);
      known.set(email, { ...fresh, reply_at: '' });
      added += 1;
      continue;
    }
    if (row.push) {
      // Our change has not reached Instantly yet, so ours is the newer one.
      await pushStatus({ ...row, campaign_id: data.campaign_id });
      delete data.remote;
    } else if (Date.now() - Date.parse(row.updated) < 10 * MINUTE) {
      delete data.remote; // Instantly applies a change a little later
    } else if (data.remote !== Number(row.remote)) {
      data.status = statusFrom(data.remote, row.status);
      if (data.status !== row.status) data.updated = new Date().toISOString();
    }
    const status = answered(data.status || row.status, facts({ ...row, ...data }));
    if (status !== row.status) data.status = status;
    Object.assign(data, milestones(row, status, data.updated || row.updated || undefined));
    const changed = Object.entries(data).filter(([k, v]) => String(row[k] ?? '') !== String(v));
    if (changed.length) await updateCold(email, Object.fromEntries(changed));
    Object.assign(row, data);
  }

  // Their latest words, for everyone who wrote since we last looked.
  const missing = [...known.values()].filter((r) => !r.removed && r.replied && r.replied > (r.reply_at || ''));
  if (missing.length) {
    const since = new Date(Date.parse(missing.map((r) => r.replied).sort()[0]) - DAY).toISOString();
    const latest = new Map();
    for (const m of await repliesSince(since)) {
      if (colleague(m) || Number(m.is_auto_reply) || !inOurs(inboxes, m.eaccount)) continue;
      const email = lower(m.lead);
      if (!latest.has(email) || m.timestamp_email > latest.get(email).timestamp_email) latest.set(email, m);
    }
    for (const r of missing) {
      const m = latest.get(r.email);
      if (!m) {
        // Not in the list: the lead's own page still finds it, so do not search for it for ever.
        if (Date.now() - Date.parse(r.replied) > DAY) await updateCold(r.email, { reply_at: r.replied });
        continue;
      }
      const { said } = splitQuote(plainText(m.body));
      const phone = r.phone ? '' : phoneIn(said);
      // reply_at repeats Instantly's own time, so the same reply is not looked up again.
      await updateCold(r.email, { reply_text: said.slice(0, 600), reply_at: r.replied, ...(phone && { phone, phone_from: 'email' }) });
    }
  }
  // Who wrote last and when we answered: a few conversations at a time, because Instantly limits how often we may ask.
  const unread = [...known.values()].filter((r) => !r.removed && (r.email === look || (r.replied && (!r.wrote_at || r.thread_at < r.contacted || r.thread_at < r.replied))))
    .sort((a, b) => Number(b.email === look) - Number(a.email === look) || b.replied.localeCompare(a.replied)).slice(0, 10);
  for (const r of unread) if ((await conversation(r, r.email === look, inboxes)).old) break;
  return { ...state, inboxes, synced: new Date().toISOString(), error: '', added };
}

// One email to the sales team for each new reply that still waits for us. It looks at what was
// saved, so a reply found by the page or the daily job is announced too, and never twice.
async function alertSales(from) {
  if (!await willSend('reply')) return;
  const since = [from, new Date(Date.now() - 2 * DAY).toISOString()].sort().at(-1);
  for (const l of await coldIndex()) {
    // Someone can also be marked as interested some time after they wrote.
    if (!l.wrote_at || (l.wrote_at <= since && l.created <= since) || l.wrote_at <= (l.alerted || '') || coldNext(l).rank < 98) continue;
    if (['stop', 'no'].includes(wantOf(l.reply_text))) continue; // "Call them today" would be wrong advice
    if (await claimColdAlert(l.email, l.wrote_at)) await queueEmail('reply', mayCall({ want: wantOf(l.reply_text) }) ? l : { ...l, phone: '' }, { hours: 7 * 24 });
  }
}

export async function syncCold(look = '') {
  if (!instantlyOn()) return null;
  let state;
  try {
    state = await copyAll(look);
    // Replies from before the alerts existed are not announced.
    if (state.alerts) await alertSales(state.alerts);
    else state.alerts = state.synced;
    if (look) state.told = state.synced;
  } catch (error) {
    console.error('Copying leads:', error.message);
    state = { ...await coldState(), error: error.message.startsWith('Instantly:') ? error.message : 'Instantly did not answer' };
  }
  await saveColdState(state);
  return state;
}
// Keeps the copy fresh without making anyone wait: at most once every 2 minutes.
export const syncDue = async (state) => instantlyOn() && Date.now() - Date.parse(state.synced || 0) > 2 * MINUTE && hit('cold-sync', 1, 2 * MINUTE);

// Instantly sends this with each notice, so that nobody else can. It is made from the key, so
// there is no extra setting. After a new key, run scripts/instantly-alerts.mjs again.
export const noticeToken = () => crypto.createHmac('sha256', (process.env.INSTANTLY_API_KEY || '').trim()).update('instantly-notices').digest('hex');

// Sends our status to Instantly. If that fails it is sent again with the next copy.
export async function pushStatus(l) {
  const remote = COLD[l.status].remote;
  try {
    await setInterest(l.email, remote, l.campaign_id);
    await updateCold(l.email, { push: 0, remote, ...(l.push && { updated: new Date().toISOString() }) });
    return true;
  } catch (error) {
    console.error('Sending a status:', error.message);
    await updateCold(l.email, { push: 1 });
    return false;
  }
}

// The whole conversation, oldest first. Asked again only when it may have changed.
export async function conversation(l, again = false, inboxes = null) {
  const kept = l.thread ? JSON.parse(l.thread) : null;
  if (!instantlyOn() || (!again && kept && l.wrote_at && l.thread_at > l.replied && Date.now() - Date.parse(l.thread_at) < 2 * MINUTE)) return { mails: kept || [], old: false, lead: l };
  try {
    const ours = inboxes || (await coldState()).inboxes;
    const found = (await emailsWith(l.email)).filter((m) => Number(m.ue_type) !== 4 && inOurs(ours, m.eaccount));
    const role = rolesIn(found);
    const mails = found.map((m) => ({
      id: m.id, at: m.timestamp_email, ...role(m), auto: Boolean(Number(m.is_auto_reply)), from: short(m.from_address_email, 200), subject: short(m.subject, 300), ...splitQuote(plainText(m.body).slice(0, 12_000)),
      files: (m.attachment_json?.files || []).map((f) => short(f.filename, 120)).filter(Boolean),
    })).sort((a, b) => a.at.localeCompare(b.at));
    const written = mails.filter((m) => m.theirs && !m.auto);
    const asked = written[0]?.at || '';
    const answers = asked ? mails.filter((m) => m.answer && m.at > asked) : [];
    // A call may have come before the first email. An email to a colleague was never an answer.
    const before = mails.some((m) => !m.answer && m.at === l.answered_at) ? '' : l.answered_at;
    const words = written.at(-1)?.said;
    const changes = {
      thread: JSON.stringify(mails), thread_at: new Date().toISOString(), first_reply: asked, answered_at: [before, answers[0]?.at].filter(Boolean).sort()[0] || '',
      wrote_at: written.at(-1)?.at || l.replied || '', our_at: asked ? answers.at(-1)?.at || '' : l.contacted || '', passed_at: mails.filter((m) => m.inside).at(-1)?.at || '',
      ...(words && { reply_text: words.slice(0, 600) }),
      // A number we found in an email is looked up again, one that came from elsewhere stays.
      ...((!l.phone || l.phone_from === 'email') && { phone: written.map((m) => phoneIn(m.said)).filter(Boolean).at(-1) || '', phone_from: 'email' }),
    };
    if (!l.touched && (l.status === 'new' || l.status === 'contacted')) changes.status = changes.our_at > changes.wrote_at ? 'contacted' : 'new';
    await updateCold(l.email, changes);
    return { mails, old: false, lead: { ...l, ...changes } };
  } catch (error) {
    console.error('Reading a conversation:', error.message);
    return { mails: kept || [], old: true, lead: l };
  }
}

// Everyone we follow, the most urgent first, with the newest reply on top.
export async function loadCold() {
  const rows = (await coldIndex()).map((l) => ({ ...facts(l), status: COLD[l.status] ? l.status : 'new', next: coldNext(l), want: wantOf(l.reply_text) }));
  // Within one part of the to-do list only the date counts.
  const part = ({ next: { rank } }) => (rank >= 98 ? 98 : rank >= 60 && rank < 90 ? 60 : rank);
  return rows.sort((a, b) => part(b) - part(a) || b.replied.localeCompare(a.replied));
}
// Changes whenever the list would look different, so that an open page knows when to show it again.
export const coldMark = (leads) => crypto.createHash('sha256').update(JSON.stringify(leads.map((l) => [l.email, l.replied, l.status, l.owner, l.next_call, l.reply_text, l.next.why]))).digest('hex').slice(0, 16);
export const coldWaiting = (leads) => leads.filter((l) => l.next.rank >= 90).length;
