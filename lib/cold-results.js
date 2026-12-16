// What our cold emails brought in, for a chosen period. Emails and replies are counted by
// Instantly; interest, meetings and sales come from the leads here. Each is counted on the
// day it happened, so a sale this month can come from an email sent earlier.
import { coldWaiting, serviceOf } from './cold.js';
import { dayText, istDay, monthText } from './dates.js';
import { campaignNumbers, dailyNumbers, instantlyOn } from './instantly.js';

const DAY = 86_400_000;
const startOf = (month) => new Date(`${month}-01T00:00:00+05:30`).toISOString();
export function periodOf(id, now = Date.now()) {
  const [y, m] = istDay(now).split('-').map(Number);
  const month = (back) => new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 7);
  const end = new Date(now).toISOString();
  const first = istDay(now - 89 * DAY);
  const all = {
    month: { label: 'This month', name: monthText(month(0)), from: startOf(month(0)), to: end },
    last: { label: 'Last month', name: monthText(month(1)), from: startOf(month(1)), to: startOf(month(0)) },
    quarter: { label: 'Last 90 days', name: 'Last 90 days', from: new Date(`${first}T00:00:00+05:30`).toISOString(), to: end },
    year: { label: 'Last 12 months', name: 'Last 12 months', from: startOf(month(11)), to: end },
  };
  const chosen = Object.hasOwn(all, id || '') ? id : 'month';
  const { from, to } = all[chosen];
  return { id: chosen, ...all[chosen], firstDay: istDay(from), lastDay: istDay(Date.parse(to) - 1), options: Object.entries(all).map(([key, p]) => [key, p.label]) };
}

export const repliedOn = (l) => l.first_reply || l.positive || l.replied || l.created;
const empty = () => ({ sent: 0, replied: 0, interested: 0, meetings: 0, won: 0, value: 0, unpriced: 0, open: 0, waiting: 0 });

export function countResults(leads, campaigns, { from, to }) {
  const inside = (at) => Boolean(at) && at >= from && at < to;
  const total = empty();
  const groups = { service: new Map(), campaign: new Map(), person: new Map() };
  const row = (group, name) => { if (!groups[group].has(name)) groups[group].set(name, empty()); return groups[group].get(name); };
  for (const c of campaigns || []) {
    const name = c.campaign_name || 'Unnamed campaign';
    for (const r of [total, row('service', serviceOf(name)), row('campaign', name)]) {
      r.sent += Number(c.emails_sent_count) || 0;
      r.replied += Number(c.reply_count_unique) || 0;
    }
  }
  for (const l of leads) {
    const waits = l.next.rank >= 98;
    const open = !['won', 'lost', 'no'].includes(l.status);
    const won = l.status === 'won' && inside(l.won_at);
    const event = inside(repliedOn(l)) || inside(l.meeting_at) || won;
    const places = [total, row('person', l.owner || '')];
    if (event) places.push(row('service', l.service), row('campaign', l.campaign || 'Unknown campaign'));
    for (const r of places) {
      if (inside(repliedOn(l))) r.interested += 1;
      if (inside(l.meeting_at)) r.meetings += 1;
      if (won) { r.won += 1; r.value += Number(l.value) || 0; if (!l.value) r.unpriced += 1; }
      if (open) r.open += Number(l.value) || 0;
      if (waits) r.waiting += 1;
    }
  }
  // How fast we answered the people who first wrote in this period.
  const asked = leads.filter((l) => inside(l.first_reply));
  const hours = asked.filter((l) => l.answered_at).map((l) => Math.max(0, Date.parse(l.answered_at) - Date.parse(l.first_reply)) / 3_600_000).sort((a, b) => a - b);
  const mid = hours.length >> 1;
  const speed = { answered: hours.length, unanswered: asked.length - hours.length, day: hours.filter((h) => h <= 24).length, hours: hours.length ? (hours.length % 2 ? hours[mid] : (hours[mid - 1] + hours[mid]) / 2) : null };
  const sorted = (group) => [...groups[group]].map(([name, r]) => ({ name, ...r })).filter((r) => Object.values(r).some((v) => typeof v === 'number' && v))
    .sort((a, b) => b.value - a.value || b.won - a.won || b.meetings - a.meetings || b.interested - a.interested || b.sent - a.sent);
  return { total, speed, service: sorted('service'), campaign: sorted('campaign'), person: sorted('person') };
}

// The period in steps: days for a month, weeks for 90 days, months for a year.
export function trendOf(leads, daily, period) {
  const days = [];
  for (let t = Date.parse(`${period.firstDay}T12:00:00Z`); t <= Date.parse(`${period.lastDay}T12:00:00Z`); t += DAY) days.push(new Date(t).toISOString().slice(0, 10));
  const steps = new Map();
  const of = new Map();
  days.forEach((day, i) => {
    const week = Math.floor((days.length - 1 - i) / 7);
    const key = period.id === 'year' ? day.slice(0, 7) : period.id === 'quarter' ? `w${week}` : day;
    if (!steps.has(key)) steps.set(key, { label: period.id === 'year' ? monthText(key) : period.id === 'quarter' ? `Week from ${dayText(day)}` : dayText(day), sent: 0, replied: 0, interested: 0 });
    of.set(day, steps.get(key));
  });
  for (const d of daily) {
    const s = of.get(String(d.date).slice(0, 10));
    if (s) { s.sent += Number(d.sent) || 0; s.replied += Number(d.unique_replies) || 0; }
  }
  for (const l of leads) { const at = repliedOn(l); const s = at && of.get(istDay(at)); if (s) s.interested += 1; }
  return [...steps.values()];
}

export async function coldResults(leads, id) {
  const period = periodOf(id);
  let campaigns = null;
  let daily = null;
  if (instantlyOn()) {
    try { [campaigns, daily] = await Promise.all([campaignNumbers(period.firstDay, period.lastDay), dailyNumbers(period.firstDay, period.lastDay)]); } catch (error) { console.error('Campaign numbers:', error.message); }
  }
  const known = Array.isArray(campaigns) && Array.isArray(daily);
  const counted = countResults(leads, known ? campaigns : [], period);
  const trend = trendOf(leads, known ? daily : [], period);
  if (known) {
    // The daily numbers include campaigns that were removed from Instantly since, so they are the full total.
    const sum = (key) => trend.reduce((n, d) => n + d[key], 0);
    const gone = { ...empty(), name: 'Campaigns no longer in Instantly', sent: sum('sent') - counted.total.sent, replied: Math.max(0, sum('replied') - counted.total.replied) };
    if (gone.sent > 0) { counted.campaign.push(gone); counted.total.sent += gone.sent; counted.total.replied += gone.replied; }
  }
  return { period, known, trend, ...counted, unread: leads.filter((l) => l.replied && !l.wrote_at).length, late: leads.filter((l) => l.next.rank >= 98).sort((a, b) => a.replied.localeCompare(b.replied)), due: coldWaiting(leads) };
}
