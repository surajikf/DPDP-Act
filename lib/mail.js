// Emails the app sends. Each builder returns { subject, html, text }. The subject, the heading and
// the message come from WORDS, or from the Settings page when the owner changed them there.
// Kept simple and table-free so they read well in Gmail, Outlook and on phones.
import { BRAND, DISCLAIMER } from './brand.js';
import { BASE_PATH } from './base.js';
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

function layout(title, body, footer, part = BRAND.product) {
  return `<!doctype html><html><body style="margin:0;background:#f4f2fb;font-family:Arial,Helvetica,sans-serif;color:#1c1640">
<div style="max-width:600px;margin:0 auto;padding:24px 16px">
  <div style="background:#17008a;color:#ffffff;padding:18px 22px;border-radius:14px 14px 0 0;font-weight:700;font-size:16px">${e(BRAND.company)} · ${e(part)}</div>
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

const visitorFooter = () => `You received this because you asked for a DPDP review on ${e(BRAND.product)}. ${e(DISCLAIMER)}${
  BRAND.publicUrl ? ` To have your data erased, use <a href="${e(BRAND.publicUrl)}/data-request" style="color:#6b6688">this form</a>.` : ''}<br>${e(BRAND.legalName)}`;

// ---------- The words ----------

// part: the part of the app it belongs to. visitor: it goes to someone outside the team.
// words: what can be put in with {name}. rest: what the app adds by itself.
// always: it cannot be switched off.
export const WORDS = {
  alert: {
    part: 'dpdp', name: 'New enquiry', to: 'Sales team', when: 'Someone fills in the form, asks for a manual review, or presses “I need this soon”',
    words: { type: 'Hot lead, New enquiry or URGENT', name: 'their name', website: 'their website', score: 'their score', advice: 'how soon to call them' },
    rest: 'their details, an opening line, and the Call and Email buttons',
    subject: '{type}: {website} · {name} · {score}', title: '{type}: {website}',
    body: '*{advice}* Leads contacted quickly convert far more often.',
  },
  review: {
    part: 'dpdp', name: 'We will review your website', to: 'Visitor', visitor: true, when: 'Our check could not open their website and they ask for a manual review',
    words: { name: 'their name', website: 'their website' }, rest: 'the Call button, and the legal note at the bottom',
    subject: 'We will review {website} for you', title: 'We will review {website} for you',
    body: 'Hi {name},\n\nOur automatic check could not get through to *{website}*, so one of our DPDP specialists will review it by hand and get back to you with the findings.\n\nIf the site was down for everyone, that matters too: visitors and regulators cannot see your privacy notice or consent options while it is unreachable.',
  },
  recheck: {
    part: 'dpdp', name: 'Check your website again', to: 'Visitor', visitor: true, when: '30 days after the form, only if they agreed to updates',
    words: { name: 'their name', website: 'their website', score: 'their score then', days: 'days left until the law applies' }, rest: 'the Check again button, and how to stop these emails',
    subject: 'Fixed anything on {website}? See your new DPDP score', title: 'Fixed anything on {website}? See your new score',
    body: 'Hi {name},\n\nA month ago *{website}* scored *{score}* on our DPDP check. If you have made changes since, run it again in two minutes and see how far you have come.\n\nThere are {days} days left until most DPDP duties apply on 13 May 2027.',
  },
  request: {
    part: 'dpdp', name: 'New data request', to: 'Owner', when: 'Someone asks about their personal data', always: true,
    words: {}, rest: 'the Open the request button',
    subject: 'DPDP admin: new data request to answer', title: 'Someone sent a data request',
    body: 'A person has asked about their personal data, or made a complaint, on the checker.\n\n*Answer them within 90 days.* Then mark the request as answered in the admin.',
  },
  access: {
    part: 'dpdp', name: 'Someone asks to use the admin', to: 'Owner', when: 'A new person signs in with Google',
    words: { name: 'their name', email: 'their email address' }, rest: 'the Open the Team page button',
    subject: 'DPDP admin: {name} asks for access', title: 'Someone asks to use the DPDP admin',
    body: '*{name}* ({email}) signed in with Google and is waiting for your approval.\n\nThey can see nothing until you approve them. If you do not know this person, refuse the request.',
  },
  code: {
    part: 'dpdp', name: 'Report code', to: 'Visitor', visitor: true, when: 'They must confirm their email address before they see the report', always: true,
    words: { code: 'the code' }, rest: 'the code in large numbers, and that it works for 10 minutes',
    subject: '{code} is your DPDP report code', title: 'Your report code', body: 'Enter this code to confirm your email address:',
  },
  reply: {
    part: 'cold', name: 'New reply', to: 'Sales team', when: 'Someone answers a cold email with interest',
    words: { name: 'their name', company: 'their company' }, rest: 'what they wrote, their details, and the Read and Call buttons',
    subject: 'New reply: {name} · {company}', title: '{name} replied to our email',
    body: '*Answer them today.* Leads answered quickly are far more likely to buy.',
  },
};

// {name} becomes the value. What people typed is escaped and can never become part of the design.
const put = (text, values, safe = (v) => v) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? safe(values[key] ?? '') : whole));
const unstar = (text) => text.replace(/\*([^*\n]+)\*/g, '$1');
const paragraphs = (text) => text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
const line = (text, values) => String(put(unstar(text), values)).split(' · ').map((x) => x.trim()).filter(Boolean).join(' · ').replace(/\s+/g, ' ').trim();
const said = (words, values) => ({
  subject: line(words.subject, values),
  title: line(words.title, values),
  html: paragraphs(words.body).map((p) => `<p>${put(e(p).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>'), values, e)}</p>`).join(''),
  text: put(unstar(words.body), values),
});
const yellow = (html) => `<div style="background:#fff4cc;border-radius:10px;padding:1px 14px;margin:0 0 14px">${html.replaceAll('<p>', '<p style="margin:9px 0">')}</div>`;
const table = (rows) => `<table style="border-collapse:collapse;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6b6688;vertical-align:top;white-space:nowrap">${e(k)}</td><td style="padding:6px 0"><b>${e(v)}</b></td></tr>`).join('')}</table>`;
const listed = (rows) => rows.map(([k, v]) => `${k}: ${v}`).join('\n');

// ---------- The emails ----------

// 1. For the sales team: every enquiry, marked hot when it is.
// urgent gives the email its own subject, so that Gmail does not hide it under the first alert.
export function alertEmail(lead, why, urgent = false, words = WORDS.alert) {
  const type = urgent ? 'URGENT, needs it soon' : /^(Warm|Cool)/.test(lead.priority || '') ? 'New enquiry' : 'Hot lead';
  const w = said(words, {
    type, name: lead.name, website: hostOf(lead.url), score: lead.score == null ? '' : `${lead.score}/100`,
    advice: type === 'New enquiry' ? 'Contact them today. They have been told our team will get in touch.' : 'Call within the hour.',
  });
  const rows = [
    ['Why', why], ['Name', lead.name], ['Email', lead.email], ['Phone', lead.phone || 'not given'], ['Website', lead.url],
    ['Score', lead.score == null ? 'check failed' : `${lead.score}/100 (${lead.grade}) · ${lead.risk} risk`],
    ['Biggest gap', lead.gap || lead.reason || ''], ['Marketing consent', lead.marketing ? 'Yes' : 'No'],
  ];
  const actions = [lead.phone ? button(tel(lead.phone), `Call ${lead.phone}`) : '', button(`mailto:${lead.email}`, 'Email them', Boolean(lead.phone))].join('');
  const html = layout(w.title, `
    ${yellow(w.html)}
    ${table(rows)}
    ${lead.opener ? `<p style="margin-top:14px"><b>Suggested opening line</b><br>${e(lead.opener)}</p>` : ''}
    <p style="margin:16px 0 0">${actions}</p>
  `, `Sent by ${e(BRAND.product)}. This email contains personal data: do not forward it outside the sales team.`);
  return { subject: w.subject, html, text: `${why}\n\n${w.text}\n\n${listed(rows)}\n\n${lead.opener ? `Opening line: ${lead.opener}\n` : ''}` };
}

// For the sales team, when someone answers a cold email with interest (lib/cold.js).
export function replyEmail(l, words = WORDS.reply) {
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}/admin?lead=${encodeURIComponent(l.email)}` : '';
  const w = said(words, { name: l.name, company: l.company });
  const rows = [['Company', l.company], ['Role', l.role], ['Phone', l.phone], ['Asked about', l.service === 'Other' ? '' : l.service], ['Looked after by', l.owner]].filter(([, v]) => v);
  const wrote = String(l.reply_text || '').trim();
  const html = layout(w.title, `
    ${yellow(w.html)}
    ${wrote ? `<p style="white-space:pre-line;border-left:4px solid #17008a;padding:4px 0 4px 14px;margin:0 0 14px">${e(wrote)}</p>` : ''}
    ${table(rows)}
    <p style="margin:16px 0 0">${link ? button(link, 'Read and answer') : ''}${l.phone ? button(tel(l.phone), `Call ${l.phone}`, Boolean(link)) : ''}</p>
    <p style="margin:10px 0 0;color:#4a4566">Do not reply to this email: it does not go to them.</p>
  `, `Sent by the IKF admin. This email contains personal data: do not forward it outside the sales team.`, 'Cold Emails');
  return { subject: w.subject, html, text: `${w.title}\n\n${w.text}\n\n${wrote}\n\n${listed(rows)}\n\n${link ? `Read and answer: ${link}\n` : ''}Do not reply to this email: it does not go to them.` };
}

// 2. When an automatic check failed and the visitor asked for a manual review.
export function reviewEmail({ name, url }, words = WORDS.review) {
  const w = said(words, { name, website: hostOf(url) });
  return { subject: w.subject, html: layout(w.title, `${w.html}${contactBlock()}`, visitorFooter()), text: `${w.text}\n\nCall ${BRAND.contactPhone}, or reply to this email.\n\n${DISCLAIMER}` };
}

// 3. Thirty days later, only for visitors who agreed to updates.
export function recheckEmail({ name, url, result }, words = WORDS.recheck) {
  const host = hostOf(url);
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}${BASE_PATH ? "" : "/dpdp-check"}?site=${encodeURIComponent(host)}` : "";
  const w = said(words, { name, website: host, score: `${result.score}/100 (${result.grade})`, days: daysLeft() });
  const html = layout(w.title, `${w.html}
    <p style="margin:18px 0 6px">${link ? button(link, 'Check my website again') : ''}</p>
    <p style="margin:6px 0 0;color:#4a4566">Questions? Call ${e(BRAND.contactPhone)} or reply to this email.</p>
  `, `You received this because you agreed to DPDP updates from ${e(BRAND.company)}. Reply "stop" and we will not email you again.<br>${e(BRAND.legalName)}`);
  return { subject: w.subject, html, text: `${w.text}\n\n${link ? `Check again: ${link}\n\n` : ''}Reply "stop" to opt out.` };
}

// 4. For the owner, when someone new asks to use the admin.
export function accessEmail({ name, email }, words = WORDS.access) {
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}/admin?view=team` : '';
  const w = said(words, { name, email });
  const html = layout(w.title, `${w.html}<p style="margin:18px 0 6px">${link ? button(link, 'Open the Team page') : 'Open the admin and choose Team.'}</p>`, `Sent by ${e(BRAND.product)} to the owner of the admin.`);
  return { subject: w.subject, html, text: `${w.text}\n\n${link || 'Open the admin and choose Team.'}` };
}

// 5. For the owner, when someone sends a data request. Their details stay in the admin.
export function requestEmail(_, words = WORDS.request) {
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}/admin?view=requests` : '';
  const w = said(words, {});
  const html = layout(w.title, `${w.html}<p style="margin:18px 0 6px">${link ? button(link, 'Open the request') : 'Open the admin and choose Data requests.'}</p>`, `Sent by ${e(BRAND.product)} to the owner of the admin.`);
  return { subject: w.subject, html, text: `${w.text}\n\n${link || 'Open the admin and choose Data requests.'}` };
}

// 6. The one-time code, when email checking is switched on.
export function codeEmail({ code }, words = WORDS.code) {
  const w = said(words, { code });
  const html = layout(w.title, `${w.html}
    <p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#17008a;margin:12px 0">${e(code)}</p>
    <p style="color:#4a4566">It works for 10 minutes. If you did not ask for it, you can ignore this email.</p>
  `, e(BRAND.legalName));
  return { subject: w.subject, html, text: `${w.text}\n\n${code}\n\nIt works for 10 minutes.` };
}

// To see on the Settings page that sending works.
export const testEmail = (part) => ({
  subject: 'Test email from the IKF admin',
  html: layout('It works', `<p>This is a test. Emails from <b>${e(part)}</b> will reach people from this address.</p>`, 'Sent from the Settings page of the IKF admin.'),
  text: `It works. This is a test. Emails from ${part} will reach people from this address.`,
});

// Builds an email by its name in WORDS.
const BUILD = { alert: (d, w) => alertEmail(d.lead, d.why, d.urgent, w), reply: replyEmail, review: reviewEmail, recheck: recheckEmail, access: accessEmail, request: requestEmail, code: codeEmail };
export const buildEmail = (id, data, words) => BUILD[id](data, words);
// A made-up person, for the preview on the Settings page.
const someone = { name: 'Asha Kulkarni', email: 'asha@example.com', phone: '+91 90000 00001', url: 'https://example.com' };
const EXAMPLE = {
  alert: { why: 'Low score (41/100) and left a phone number', lead: { ...someone, score: 41, grade: 'D', risk: 'High', gap: 'Tracking starts before visitors agree', priority: 'Hot', opener: 'Hello Asha, you checked example.com with our DPDP tool.' } },
  reply: { ...someone, company: 'Example Traders', role: 'Director', service: 'Website', reply_text: 'Please call me tomorrow.' },
  review: someone, recheck: { ...someone, result: { score: 41, grade: 'D' } }, access: someone, request: {}, code: { code: '123456' },
};
export const exampleEmail = (id, words) => buildEmail(id, EXAMPLE[id], words);
