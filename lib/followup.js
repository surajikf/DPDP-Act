// What happens after a visitor becomes a lead. Every step is queued and retried on its
// own, so a slow or failing email never delays the visitor's report or the sheet.
import { enrich } from './leads.js';
import { alertEmail, recheckEmail, replyTo, reportEmail, reviewEmail } from './mail.js';
import { queueMail } from './sheet.js';

const DAY = 86_400_000;

async function attempt(label, task) {
  try { await task(); } catch (error) { console.error(`Follow-up: ${label} failed:`, error.message); }
}

// The report form was sent: email the visitor their summary, alert sales if the lead is hot,
// and, if they agreed to updates, invite them to check again in 30 days.
export async function afterReport(lead) {
  await attempt('report email', async () => {
    await queueMail({ to: lead.email, replyTo: replyTo(), ...reportEmail(lead) }, { leadId: lead.id });
  });
  await attempt('hot alert', async () => {
    const l = enrich(lead);
    if (l.priority.startsWith('Hot')) {
      await queueMail(alertEmail(l, `Low score (${l.score}/100) and left a phone number`), { leadId: lead.id, hours: 72 });
    }
  });
  await attempt('recheck email', async () => {
    if (!lead.marketing) return;
    await queueMail({ to: lead.email, replyTo: replyTo(), ...recheckEmail(lead) },
      { leadId: lead.id, sendAt: new Date(Date.now() + 30 * DAY).toISOString(), hours: 7 * 24 });
  });
}

// The visitor opened the "complete report" pop-up: the strongest buying signal we get.
export async function afterWantsFull(lead) {
  await attempt('full-report alert', async () => {
    await queueMail(alertEmail(enrich({ ...lead, wants_full: 1 }), 'Asked for the complete report'), { leadId: lead.id, hours: 72 });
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
