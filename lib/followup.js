// What happens after a visitor becomes a lead. Every step is queued and retried on its
// own, so a slow or failing email never delays the visitor's report.
import { enrich } from './leads.js';
import { alertEmail, recheckEmail, replyTo, reportEmail, reviewEmail } from './mail.js';
import { queueMail } from './send.js';

const DAY = 86_400_000;

async function attempt(label, task) {
  try { await task(); } catch (error) { console.error(`Follow-up: ${label} failed:`, error.message); }
}

// The report form was sent: email the visitor their summary, tell sales (the visitor
// was promised a call), and, if they agreed to updates, invite them to check again in 30 days.
export async function afterReport(lead) {
  await attempt('report email', async () => {
    await queueMail({ to: lead.email, replyTo: replyTo(), ...reportEmail(lead) }, { leadId: lead.id });
  });
  await attempt('sales alert', async () => {
    const l = enrich(lead);
    const why = l.priority.startsWith('Hot') ? `Low score (${l.score}/100) and left a phone number` : 'Sent the enquiry form';
    await queueMail(alertEmail(l, why), { leadId: lead.id, hours: 72 });
  });
  await attempt('recheck email', async () => {
    if (!lead.marketing) return;
    await queueMail({ to: lead.email, replyTo: replyTo(), ...recheckEmail(lead) },
      { leadId: lead.id, sendAt: new Date(Date.now() + 30 * DAY).toISOString(), hours: 7 * 24 });
  });
}

// The visitor pressed "I need this soon": the strongest buying signal we get.
export async function afterWantsFull(lead) {
  await attempt('full-report alert', async () => {
    await queueMail(alertEmail(enrich({ ...lead, wants_full: 1 }), 'Asked for the complete report, and needs it soon'), { leadId: lead.id, hours: 72 });
  });
}

// The automatic check failed and the visitor asked for a manual review.
export async function afterReview(lead) {
  await attempt('review email', async () => {
    await queueMail({ to: lead.email, replyTo: replyTo(), ...reviewEmail(lead) }, { leadId: lead.id });
  });
  await attempt('review alert', async () => {
    await queueMail(alertEmail(enrich(lead), `Automatic check failed (${lead.reason}). Wants a manual review.`), { leadId: lead.id, hours: 72 });
  });
}
