// Emails the checker sends. Each builder returns { subject, html, text }.
// Kept simple and table-free so they read well in Gmail, Outlook and on phones.
import { BRAND, DISCLAIMER } from './brand.js';
import { BASE_PATH } from './base.js';
import { topGaps } from './checks.js';
import { escapeHtml as e } from './http.js';

const DEADLINE = new Date('2027-05-13T00:00:00+05:30');
const daysLeft = () => Math.max(0, Math.ceil((DEADLINE - Date.now()) / 86_400_000));
const tel = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return String(url || 'your website'); } };
const realEmail = (address) => Boolean(address) && !/@example\.(com|org|net)$/i.test(address);

// The address replies should go to. Empty means the sending Google account.
export const replyTo = () => (realEmail(BRAND.contactEmail) ? BRAND.contactEmail : '');

function button(href, label, light = false) {
  const style = light
    ? 'background:#ffffff;color:#17008a;border:2px solid #17008a'
    : 'background:#17008a;color:#ffffff;border:2px solid #17008a';
  return `<a href="${e(href)}" style="${style};display:inline-block;padding:12px 20px;border-radius:999px;font-weight:700;text-decoration:none;margin:4px 8px 4px 0">${e(label)}</a>`;
}

function layout(title, body, footer) {
  return `<!doctype html><html><body style="margin:0;background:#f4f2fb;font-family:Arial,Helvetica,sans-serif;color:#1c1640">
<div style="max-width:600px;margin:0 auto;padding:24px 16px">
  <div style="background:#17008a;color:#ffffff;padding:18px 22px;border-radius:14px 14px 0 0;font-weight:700;font-size:16px">${e(BRAND.company)} · ${e(BRAND.product)}</div>
  <div style="background:#ffffff;padding:24px 22px;border-radius:0 0 14px 14px;line-height:1.55;font-size:15px">
    <h1 style="font-size:21px;line-height:1.3;margin:0 0 14px">${e(title)}</h1>
    ${body}
  </div>
  <p style="font-size:12px;color:#6b6688;line-height:1.5;margin:16px 4px">${footer}</p>
</div></body></html>`;
}

function contactBlock() {
  const actions = [];
  actions.push(button(tel(BRAND.contactPhone), `Call ${BRAND.contactPhone}`));
  return `<p style="margin:18px 0 6px">${actions.join('')}</p><p style="margin:6px 0 0;color:#4a4566">Or simply reply to this email.</p>`;
}

const visitorFooter = () => `You received this because you asked for a DPDP report on ${e(BRAND.product)}. ${e(DISCLAIMER)}${
  BRAND.publicUrl ? ` To have your data erased, use <a href="${e(BRAND.publicUrl)}/data-request" style="color:#6b6688">this form</a>.` : ''}<br>${e(BRAND.legalName)}`;

// 1. Straight after the report form: the visitor's own summary, while it is fresh.
export function reportEmail({ name, url, result }) {
  const host = hostOf(url);
  const gaps = topGaps(result.findings || [], 3);
  const fails = result.counts?.fail ?? 0;
  const items = gaps.map((g) => `<li style="margin:0 0 10px"><b>${e(g.title)}</b><br><span style="color:#4a4566">${e(g.detail || '')}</span></li>`).join('');
  const html = layout(`Your DPDP score for ${host}: ${result.score}/100`, `
    <p>Hi ${e(name)},</p>
    <p>Thank you for checking <b>${e(host)}</b>. Here is your summary to keep.</p>
    <div style="background:#f4f2fb;border-radius:12px;padding:16px 18px;margin:16px 0">
      <span style="font-size:34px;font-weight:700;color:#17008a">${e(result.grade)}</span>
      <span style="font-size:15px;margin-left:10px"><b>${e(result.score)}/100</b> · ${e(result.risk || '')} risk · ${e(fails)} failed check${fails === 1 ? '' : 's'}</span>
    </div>
    ${items ? `<h2 style="font-size:16px;margin:18px 0 10px">Your biggest risks</h2><ol style="padding-left:20px;margin:0">${items}</ol>` : ''}
    <p style="margin-top:16px">Most DPDP duties apply from <b>13 May 2027</b>, ${daysLeft()} days from now. Fixing a website usually takes 6 to 10 weeks.</p>
    <p><b>We have received your enquiry.</b> Our DPDP team will contact you to go through your complete audit: every fix step by step, a roadmap to the deadline and an internal audit checklist. If you would like to talk sooner, call us.</p>
    ${contactBlock()}
  `, visitorFooter());
  const text = [
    `Hi ${name},`, '', `Your DPDP score for ${host}: ${result.score}/100 (grade ${result.grade}, ${result.risk || ''} risk, ${fails} failed checks).`, '',
    gaps.length ? `Your biggest risks:\n${gaps.map((g, i) => `${i + 1}. ${g.title}: ${g.detail || ''}`).join('\n')}` : '', '',
    `Most DPDP duties apply from 13 May 2027, ${daysLeft()} days from now.`, '',
    'We have received your enquiry. Our DPDP team will contact you to go through your complete audit.', '',
    `To talk sooner, call ${BRAND.contactPhone}, or reply to this email.`, '', DISCLAIMER,
  ].filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n');
  return { subject: `Your DPDP score for ${host}: ${result.score}/100 (${result.grade})`, html, text };
}

// 2. For the sales team: every enquiry, marked hot when it is.
export function alertEmail(lead, why) {
  const label = /^(Warm|Cool)/.test(lead.priority || '') ? 'New enquiry' : 'Hot lead';
  const host = hostOf(lead.url);
  const rows = [
    ['Why', why], ['Name', lead.name], ['Email', lead.email], ['Phone', lead.phone || 'not given'], ['Website', lead.url],
    ['Score', lead.score == null ? 'check failed' : `${lead.score}/100 (${lead.grade}) · ${lead.risk} risk`],
    ['Biggest gap', lead.gap || lead.reason || ''], ['Marketing consent', lead.marketing ? 'Yes' : 'No'],
  ];
  const table = rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6b6688;vertical-align:top;white-space:nowrap">${e(k)}</td><td style="padding:6px 0"><b>${e(v)}</b></td></tr>`).join('');
  const actions = [lead.phone ? button(tel(lead.phone), `Call ${lead.phone}`) : '', button(`mailto:${lead.email}`, 'Email them', Boolean(lead.phone))].join('');
  const html = layout(`${label}: ${host}`, `
    <p style="background:#fff4cc;border-radius:10px;padding:10px 14px;margin:0 0 14px">${label === 'Hot lead' ? '<b>Call within the hour.</b>' : '<b>Contact them today.</b> They have been told our team will get in touch.'} Leads contacted quickly convert far more often.</p>
    <table style="border-collapse:collapse;font-size:14px">${table}</table>
    ${lead.opener ? `<p style="margin-top:14px"><b>Suggested opening line</b><br>${e(lead.opener)}</p>` : ''}
    <p style="margin:16px 0 0">${actions}</p>
  `, `Sent by ${e(BRAND.product)}. This email contains personal data: do not forward it outside the sales team.`);
  const text = `${why}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${lead.opener ? `Opening line: ${lead.opener}\n` : ''}`;
  return { subject: `${label}: ${host} · ${lead.name}${lead.score == null ? '' : ` · ${lead.score}/100`}`, html, text };
}

// 3. When an automatic check failed and the visitor asked for a manual review.
export function reviewEmail({ name, url }) {
  const host = hostOf(url);
  const html = layout(`We will review ${host} for you`, `
    <p>Hi ${e(name)},</p>
    <p>Our automatic check could not get through to <b>${e(host)}</b>, so one of our DPDP specialists will review it by hand and get back to you with the findings.</p>
    <p>If the site was down for everyone, that matters too: visitors and regulators cannot see your privacy notice or consent options while it is unreachable.</p>
    ${contactBlock()}
  `, visitorFooter());
  const text = `Hi ${name},\n\nOur automatic check could not get through to ${host}, so one of our DPDP specialists will review it by hand and get back to you.\n\nCall ${BRAND.contactPhone}, or reply to this email.\n\n${DISCLAIMER}`;
  return { subject: `We will review ${host} for you`, html, text };
}

// 4. Thirty days later, only for visitors who agreed to updates.
export function recheckEmail({ name, url, result }) {
  const host = hostOf(url);
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}${BASE_PATH ? "" : "/dpdp-check"}?site=${encodeURIComponent(host)}` : "";
  const html = layout(`Fixed anything on ${host}? See your new score`, `
    <p>Hi ${e(name)},</p>
    <p>A month ago <b>${e(host)}</b> scored <b>${e(result.score)}/100 (${e(result.grade)})</b> on our DPDP check. If you have made changes since, run it again in two minutes and see how far you have come.</p>
    <p>There are ${daysLeft()} days left until most DPDP duties apply on 13 May 2027.</p>
    <p style="margin:18px 0 6px">${link ? button(link, 'Check my website again') : ''}</p>
    <p style="margin:6px 0 0;color:#4a4566">Questions? Call ${e(BRAND.contactPhone)} or reply to this email.</p>
  `, `You received this because you agreed to DPDP updates from ${e(BRAND.company)}. Reply "stop" and we will not email you again.<br>${e(BRAND.legalName)}`);
  const text = `Hi ${name},\n\nA month ago ${host} scored ${result.score}/100 (${result.grade}) on our DPDP check. If you have made changes, check again${link ? `: ${link}` : '.'}\n\n${daysLeft()} days left until 13 May 2027.\n\nReply "stop" to opt out.`;
  return { subject: `Fixed anything on ${host}? See your new DPDP score`, html, text };
}

// 5. For the owner, when someone new asks to use the admin.
export function accessEmail({ name, email }) {
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}/admin?view=team` : '';
  const html = layout('Someone asks to use the DPDP admin', `
    <p><b>${e(name)}</b> (${e(email)}) signed in with Google and is waiting for your approval.</p>
    <p>They can see nothing until you approve them. If you do not know this person, refuse the request.</p>
    <p style="margin:18px 0 6px">${link ? button(link, 'Open the Team page') : 'Open the admin and choose Team.'}</p>
  `, `Sent by ${e(BRAND.product)} to the owner of the admin.`);
  const text = `${name} (${email}) signed in with Google and is waiting for your approval.\n\nThey can see nothing until you approve them. If you do not know this person, refuse the request.\n\n${link || 'Open the admin and choose Team.'}`;
  return { subject: `DPDP admin: ${name} asks for access`, html, text };
}

// 6. The one-time code, when email checking is switched on.
export function codeEmail({ code }) {
  const html = layout('Your report code', `
    <p>Enter this code to confirm your email address:</p>
    <p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#17008a;margin:12px 0">${e(code)}</p>
    <p style="color:#4a4566">It works for 10 minutes. If you did not ask for it, you can ignore this email.</p>
  `, e(BRAND.legalName));
  return { subject: `${code} is your DPDP report code`, html, text: `Your DPDP report code is ${code}. It works for 10 minutes.` };
}
