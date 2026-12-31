// The sales view of everything the checker has collected: one entry per website, joining its
// checks, enquiries, contacts, emails and follow-up, with the next thing to do and why.
import { BRAND } from './brand.js';
import { countable, isArchived, leadIndex, listContacts, listFollowups, listVisits, salesMails, scanIndex, siteKey, statusBefore } from './db.js';
import { istDay } from './dates.js';
import { enrich } from './leads.js';

export const STATUSES = { new: 'New', called: 'Called', interested: 'Interested', won: 'Became a client', lost: 'Not interested', ignore: 'Ignored' };
const CLOSED = new Set(['won', 'lost', 'ignore']);
const DAY = 86_400_000;

// What can happen on a call. days is when to call next, unless the person picks a date.
export const OUTCOMES = {
  noanswer: { label: 'No answer', status: 'called', days: 1 },
  callback: { label: 'Call back later', status: 'called', days: 3 },
  interested: { label: 'Interested', status: 'interested', days: 3 },
  won: { label: 'Became a client', status: 'won' },
  lost: { label: 'Not interested', status: 'lost' },
};
// A day from now in India, moved to Monday when it falls on a Sunday.
export function dayFromNow(days, now = Date.now()) {
  const day = istDay(now + days * DAY);
  return new Date(`${day}T12:00:00Z`).getUTCDay() === 0 ? istDay(now + (days + 1) * DAY) : day;
}
export function afterCall(outcome, status, pickedDay = '') {
  const o = OUTCOMES[outcome];
  return {
    // "No answer" must not turn an interested client back into just called.
    status: o.status === 'called' && status === 'interested' ? 'interested' : o.status,
    nextCall: o.days ? pickedDay || dayFromNow(o.days) : '',
  };
}

// What to do next about one website. rank orders the call list.
export const CALL_NOW = 60;
export const isPlanned = (s) => s.next.rank === 20;
export function nextStep(site, today = istDay(Date.now())) {
  const step = (rank, why, action) => ({ rank, why, action });
  if (site.archived) return step(0, 'Deleted', '');
  // Our own website is only a test, until someone leaves their details with it.
  if (site.ours && !site.person) return step(0, 'Our own website', '');
  const lead = site.leads[0];
  const how = site.person?.phone ? 'Call them' : 'Email them';
  if (site.status === 'ignore') return step(0, STATUSES.ignore, '');
  // Someone wrote again after the team's last update: never leave that hidden under Won or Lost.
  if (lead && site.status !== 'new' && lead.created > site.updated) return step(92, `Filled in the form again after you marked them “${STATUSES[site.status]}”`, how);
  if (CLOSED.has(site.status)) return step(0, STATUSES[site.status], '');
  if (site.nextCall && site.nextCall <= today) {
    return step(100, site.nextCall === today ? 'Call due today' : 'Call overdue', 'Call as planned');
  }
  if (site.status !== 'new') {
    return site.nextCall ? step(20, 'Call planned', 'Wait for the planned call')
      : step(65, `${STATUSES[site.status]}, but no next call planned`, 'Set a next call date');
  }
  if (site.nextCall) return step(20, 'Call planned', 'Wait for the planned call');
  if (lead) {
    if (site.leads.some((l) => Number(l.wants_full))) return step(95, 'Asked for the complete report', how);
    if (lead.kind === 'review') return step(90, 'Our check could not open their site, and they asked for a review', how);
    if (lead.phone && lead.score < 55) return step(85, 'Low score and left a phone number', how);
    return lead.phone ? step(75, 'Left a phone number', how) : step(60, 'Left an email address, no phone', how);
  }
  if (site.person) return step(62, 'Contact added, not called yet', how);
  if (site.days >= 2) return step(40, `Checked on ${site.days} different days`, 'Find the right contact');
  if (site.score !== null && site.score < 55) return step(30, 'Low score, no contact details', 'Find the right contact');
  return step(10, 'No contact details', '');
}

export async function loadSites() {
  const [scans, leads, contacts, followups, mails, tries] = await Promise.all([scanIndex(), leadIndex(), listContacts(), listFollowups(), salesMails(), listVisits('dpdp')]);
  const ours = siteKey(BRAND.website);
  const sites = new Map();
  const site = (host) => {
    if (!sites.has(host)) sites.set(host, { host, ours: host === ours, scans: [], tries: [], leads: [], contacts: [], status: 'new', nextCall: '', owner: '', updated: '', score: null });
    return sites.get(host);
  };
  // The lists come newest first.
  for (const s of scans) {
    const host = s.host || siteKey(s.url);
    if (host) site(host).scans.push({ id: s.id, score: Number(s.score), created: s.created });
  }
  // Checks that could not open the website. Nobody has to leave their details for it to be in the list.
  for (const t of tries) site(t.host).tries.push(t);
  const lastMail = new Map(mails.map((m) => [Number(m.lead_id), m]));
  for (const l of leads) {
    const host = siteKey(l.url);
    if (host) site(host).leads.push({ ...enrich(l), id: Number(l.id), salesMail: lastMail.get(Number(l.id)) || null });
  }
  for (const c of contacts) site(c.host).contacts.push({ ...c, id: Number(c.id) });
  for (const f of followups) {
    const s = sites.get(f.host);
    const status = statusBefore(f.status);
    if (s) Object.assign(s, { archived: isArchived(f.status), status: STATUSES[status] ? status : 'new', nextCall: f.next_call || '', owner: f.owner || '', updated: f.updated || '' });
  }
  for (const s of sites.values()) {
    s.score = s.scans[0]?.score ?? null;
    s.change = s.scans.length > 1 ? s.scans[0].score - s.scans[1].score : 0;
    s.days = new Set(s.scans.map((x) => istDay(x.created))).size;
    s.last = [s.scans[0]?.created, s.tries[0]?.created, s.leads[0]?.created, s.contacts[0]?.created].filter(Boolean).sort().at(-1) || '';
    // Who to call: whoever is newest, from the form or added by the team.
    s.person = [s.leads[0], s.contacts[0]].filter(Boolean).sort((a, b) => b.created.localeCompare(a.created))[0] || null;
    s.next = nextStep(s);
  }
  return [...sites.values()].sort((a, b) => b.last.localeCompare(a.last));
}

// The one step a website is in. Every website is in exactly one, so the numbers on the page add up.
export function stageOf(s) {
  if (s.archived || s.status === 'ignore') return 'hidden';
  if (s.next.rank >= CALL_NOW) return 'calls';
  if (isPlanned(s)) return 'planned';
  return CLOSED.has(s.status) ? 'closed' : 'find';
}
const ORDER = ['calls', 'planned', 'find', 'closed', 'hidden'];
// Step by step. Calls to make: most urgent on top, and the newest first within the same reason,
// because a quick call back matters most. Overdue calls go oldest first. Planned calls go by date,
// and the others newest first.
export function byUrgency(a, b) {
  const rank = (s) => (s.next.rank >= CALL_NOW ? s.next.rank : 0);
  return ORDER.indexOf(stageOf(a)) - ORDER.indexOf(stageOf(b)) || rank(b) - rank(a) || (rank(a) === 100 || isPlanned(a) ? a.nextCall.localeCompare(b.nextCall) : b.last.localeCompare(a.last));
}
export const callList = (sites) => sites.filter((s) => s.next.rank >= CALL_NOW).sort(byUrgency);

// How calls and changes of status are written in a website's history. The results below are
// counted from these lines.
export const callLine = (outcome) => `Call: ${OUTCOMES[outcome].label}.`;
export const statusLine = (from, to) => `Status: ${STATUSES[from]} to ${STATUSES[to]}.`;
const isCall = (body) => body.startsWith('Call: ');
// Lines written before December 2026 say Won.
const isWon = (body) => body.startsWith(callLine('won')) || (body.startsWith('Status: ') && [STATUSES.won, 'Won'].some((name) => body.includes(` to ${name}.`)));

// Checks, enquiries, calls and clients won in each of the last 12 months, newest first.
// Records older than that are deleted, so there is nothing further back to count.
export async function monthlyResults(now = Date.now()) {
  const [year, month] = istDay(now).split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, i) => ({ month: new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7), checks: 0, enquiries: 0, calls: 0, won: 0 }));
  const byMonth = new Map(months.map((m) => [m.month, m]));
  const [scans, leads, lines, followups] = await countable(new Date(`${months.at(-1).month}-01T00:00:00+05:30`).toISOString());
  const skip = new Set([siteKey(BRAND.website), ...followups.filter((f) => f.status === 'ignore' || isArchived(f.status)).map((f) => f.host)]);
  const add = (key, host, created) => {
    const m = created && byMonth.get(istDay(created).slice(0, 7));
    if (m && host && !skip.has(host)) m[key] += 1;
  };
  for (const s of scans) add('checks', s.host || siteKey(s.url), s.created);
  for (const l of leads) add('enquiries', siteKey(l.url), l.created);
  const wonOn = new Map();
  for (const line of lines) {
    if (isCall(line.body)) add('calls', line.host, line.created);
    if (isWon(line.body)) wonOn.set(line.host, line.created);
  }
  // Only websites that are still Won, so a wrong tap that was corrected does not count.
  for (const f of followups) if (f.status === 'won' && !f.host.startsWith('cold:')) add('won', f.host, wonOn.get(f.host) || f.updated);
  return months;
}
