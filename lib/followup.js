// What happens after a visitor becomes a lead. Every step is queued and retried on its
// own, so a slow or failing email never delays the visitor's report.
import { hit } from './db.js';
import { enrich } from './leads.js';
import { queueEmail } from './send.js';

const DAY = 86_400_000;

async function attempt(label, task) {
  try { await task(); } catch (error) { console.error(`Follow-up: ${label} failed:`, error.message); }
}

// The report form was sent: tell sales (the visitor was promised a call), confirm it to the visitor, and, if they agreed to updates, invite them to check again in 30 days.
export async function afterReport(lead) {
  await attempt('sales alert', async () => {
    const l = enrich(lead);
    const why = l.priority.startsWith('Hot') ? `Low score (${l.score}/100) and left a phone number` : 'Sent the enquiry form';
    await queueEmail('alert', { lead: l, why }, { leadId: lead.id, hours: 7 * 24 });
  });
  await attempt('confirmation email', async () => {
    // Anyone can type someone else's address, so one address gets only a few of these in a day.
    if (!await hit(`received:${lead.email.toLowerCase()}`, 3, DAY)) return;
    await queueEmail('received', lead, { to: lead.email, leadId: lead.id });
  });
  await attempt('recheck email', async () => {
    if (!lead.marketing) return;
    await queueEmail('recheck', lead,
      { to: lead.email, leadId: lead.id, sendAt: new Date(Date.now() + 30 * DAY).toISOString(), hours: 7 * 24 });
  });
}

// The visitor pressed "I need this soon": the strongest buying signal we get.
export async function afterWantsFull(lead) {
  await attempt('full-report alert', async () => {
    await queueEmail('alert', { lead: enrich({ ...lead, wants_full: 1 }), why: 'Asked for the complete report, and needs it soon', urgent: true }, { leadId: lead.id, hours: 7 * 24 });
  });
}

// The automatic check failed and the visitor asked for a manual review.
export async function afterReview(lead) {
  await attempt('review email', async () => {
    await queueEmail('review', lead, { to: lead.email, leadId: lead.id });
  });
  await attempt('review alert', async () => {
    await queueEmail('alert', { lead: enrich(lead), why: `Automatic check failed (${lead.reason}). Wants a manual review.` }, { leadId: lead.id, hours: 7 * 24 });
  });
}
