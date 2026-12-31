// People who planned a cold email campaign on the public page and sent the form. They are kept apart from the
// DPDP enquiries: their calls and notes are saved under 'cold:plan:<id>', which no DPDP list or result reads.
import { deleteLead, deleteNotesFor, forgetFollowup, listFollowups, listVisits, planLeads } from './db.js';
import { istDay } from './dates.js';
import { STATUSES } from './pipeline.js';

export const planKey = (id) => `cold:plan:${id}`;
const step = (rank, why) => ({ rank, why });
// What to do next. 60 and more waits for us, 20 is planned, 0 is finished.
function nextOf(p, today) {
  if (p.status === 'won' || p.status === 'lost') return step(0, STATUSES[p.status]);
  if (p.nextCall && p.nextCall <= today) return step(100, p.nextCall === today ? 'Call due today' : 'Call overdue');
  if (p.nextCall) return step(20, 'Call planned');
  if (p.status !== 'new') return step(65, `${STATUSES[p.status]}, but no next call planned`);
  if (p.hurry) return step(95, 'Needs it soon');
  return p.phone ? step(75, 'Wants a cold email campaign') : step(60, 'Wants a cold email campaign, left no phone number');
}
export async function loadPlans() {
  const [leads, followups] = await Promise.all([planLeads(), listFollowups()]);
  const kept = new Map(followups.map((f) => [f.host, f]));
  const today = istDay(Date.now());
  return leads.map((l) => {
    const id = Number(l.id);
    const f = kept.get(planKey(id));
    const p = { id, token: l.token, name: l.name, email: l.email, phone: l.phone || '', marketing: Number(l.marketing) === 1, created: l.created, hurry: Number(l.wants_full) === 1,
      ...JSON.parse(l.result).campaign, status: f && Object.hasOwn(STATUSES, f.status) ? f.status : 'new', nextCall: f?.next_call || '', owner: f?.owner || '' };
    return { ...p, next: nextOf(p, today) };
  });
}
export const plansWaiting = (plans) => plans.filter((p) => p.next.rank >= 60).length;
// Every website that was audited on the cold email page, with or without a form: one entry each, newest first.
export async function loadAudited(plans) {
  const sites = new Map();
  const site = (host) => {
    if (!sites.has(host)) sites.set(host, { host, visits: [], plans: [] });
    return sites.get(host);
  };
  for (const v of await listVisits('cold')) site(v.host).visits.push(v);
  for (const p of plans) site(p.host).plans.push(p); // newest first
  return [...sites.values()].map((s) => {
    const last = [s.visits[0]?.created, s.plans[0]?.created].filter(Boolean).sort().at(-1);
    return { ...s, last, name: s.visits.find((v) => v.name)?.name || s.plans[0]?.company || '' };
  }).sort((a, b) => b.last.localeCompare(a.last));
}
export async function deletePlan(id) {
  await deleteLead(id);
  await Promise.all([deleteNotesFor(planKey(id)), forgetFollowup(planKey(id))]);
}
