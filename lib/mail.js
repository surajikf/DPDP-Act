// Emails the app sends. Each builder returns { subject, html, text }. The subject, the heading and
// the message come from WORDS, or from the Settings page when the owner changed them there.
// Kept simple and table-free so they read well in Gmail, Outlook and on phones.
import { BRAND, DISCLAIMER } from './brand.js';
import { escapeHtml as e } from './http.js';
import { number } from './outreach/campaign.js';
import { headingOf, meaningOf } from './plain.js';
import { visibleIssues } from './progress.js';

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

const visitorFooter = (why) => `You received this because you ${why} on ${e(BRAND.product)}. ${e(DISCLAIMER)}${
  BRAND.publicUrl ? ` To have your data erased, use <a href="${e(BRAND.publicUrl)}/data-request" style="color:#6b6688">this form</a>.` : ''}<br>${e(BRAND.legalName)}`;

// ---------- The words ----------

// part: the part of the app it belongs to. visitor: it goes to someone outside the team.
// words: what can be put in with {name}. rest: what the app adds by itself.
// off: what stops when it is switched off.
export const WORDS = {
  alert: {
    part: 'dpdp', name: 'New enquiry', to: 'Sales team', when: 'Someone fills in the form, asks for a manual review, or presses “I need this soon”',
    words: { type: 'Hot lead, New enquiry or URGENT', name: 'their name', website: 'their website', score: 'their score', advice: 'how soon to call them' },
    rest: 'their details, an opening line, and the Call and Email buttons',
    subject: '{type}: {website} · {name} · {score}', title: '{type}: {website}',
    body: '*{advice}* Leads contacted quickly convert far more often.',
    off: 'Nobody gets an email about new enquiries. They still appear in the admin, under Websites.',
  },
  received: {
    part: 'dpdp', name: 'We have received your enquiry', to: 'Visitor', visitor: true, when: 'Straight after they fill in the form',
    words: { name: 'their first name', website: 'their website', score: 'their score', risk: 'High, Medium or Low', contact: 'how we will reach them', days: 'days left until the law applies' },
    rest: 'the short result they saw on the website, what happens next, the Call button, and the legal note at the bottom. The full audit stays with the team',
    subject: 'We have received your DPDP enquiry for {website}', title: 'Thank you, {name}. We have received your enquiry.',
    body: 'Hi {name},\n\nThank you for checking *{website}* with us. Your enquiry and your result are with our DPDP team, so there is nothing more you need to send.\n\nWe will contact you soon {contact}. We will explain each point in plain words and tell you what to fix first.',
    off: 'People who fill in the form get no confirmation by email. They still see the thank-you message on the website.',
  },
  request: {
    part: 'dpdp', name: 'New data request', to: 'Owner', when: 'Someone asks about their personal data',
    words: {}, rest: 'the Open the request button',
    subject: 'DPDP admin: new data request to answer', title: 'Someone sent a data request',
    body: 'A person has asked about their personal data, or made a complaint, on the checker.\n\n*Answer them within 90 days.* Then mark the request as answered in the admin.',
    off: 'You get no email about new data requests. The law gives you 90 days to answer, so open Data requests in the admin often.',
  },
  code: {
    part: 'dpdp', name: 'Report code', to: 'Visitor', visitor: true, when: 'They must confirm their email address before they see the report',
    words: { code: 'the code' }, rest: 'the code in large numbers, and that it works for 10 minutes',
    subject: '{code} is your DPDP report code', title: 'Your report code', body: 'Enter this code to confirm your email address:',
    off: 'People can send the form without confirming their email address, so some addresses may be wrong.',
  },
  reply: {
    part: 'cold', name: 'New reply', to: 'Sales team', when: 'Someone answers a cold email with interest',
    words: { name: 'their name', company: 'their company' }, rest: 'what they wrote, their details, and the Read and Call buttons',
    subject: 'New reply: {name} · {company}', title: '{name} replied to our email',
    body: '*Answer them today.* Leads answered quickly are far more likely to buy.',
    off: 'Nobody gets an email about new replies. They still appear in the admin, under Email replies.',
  },
  campaign: {
    part: 'plans', name: 'New cold email enquiry', to: 'Sales team', when: 'Someone fills in the form on the cold email page, or presses “I need this soon”',
    words: { type: 'New cold email enquiry or URGENT', name: 'their name', company: 'their company' },
    rest: 'their details, the plan they made, and the Open and Call buttons',
    subject: '{type}: {company} · {name}', title: '{name} wants a cold email campaign',
    body: '*Contact them today.* They have been told our team will get in touch.',
    off: 'Nobody gets an email about new cold email enquiries. They still appear in the admin, under Cold email enquiries.',
  },
  proposal: {
    part: 'plans', name: 'Your cold email proposal', to: 'Visitor', visitor: true, when: 'Straight after they fill in the form on the cold email page',
    words: { name: 'their first name', company: 'their company', contact: 'how we will reach them' },
    rest: 'the plan they made, and the Open my proposal and Call buttons',
    subject: 'Your cold email proposal for {company}', title: 'Thank you, {name}. Your proposal is ready.',
    body: 'Hi {name},\n\nThank you for planning a cold email campaign for *{company}* with us. We will contact you soon {contact} to talk it through.',
    off: 'People who fill in the form get no email from us. They can still download the proposal on the website.',
  },
  plancode: {
    part: 'plans', name: 'Proposal code', to: 'Visitor', visitor: true, when: 'They must confirm their email address before they get the proposal',
    words: { code: 'the code' }, rest: 'the code in large numbers, and that it works for 10 minutes',
    subject: '{code} is your code for the cold email proposal', title: 'Your code', body: 'Enter this code to confirm your email address:',
    off: 'People can send the form without confirming their email address, so some addresses may be wrong.',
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

const planRows = (c) => [['Country', c.country], ['Emails a month', number(c.emails)]];
// For the sales team, when someone planned a campaign on the cold email page.
export function campaignEmail({ id, name, email, phone, marketing, urgent = false, campaign: c }, words = WORDS.campaign) {
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}/admin?plan=${id}` : '';
  const w = said(words, { type: urgent ? 'URGENT, needs it soon' : 'New cold email enquiry', name, company: c.company });
  const rows = [['Name', name], ['Email', email], ['Phone', phone || 'not given'], ['Company', `${c.company} (${c.host})`], ['What they sell', c.offer], ...planRows(c), ['Marketing consent', marketing ? 'Yes' : 'No']];
  const html = layout(w.title, `
    ${yellow(w.html)}
    ${table(rows)}
    <p style="margin:16px 0 0">${link ? button(link, 'Open the enquiry') : ''}${phone ? button(tel(phone), `Call ${phone}`, Boolean(link)) : button(`mailto:${email}`, 'Email them', Boolean(link))}</p>
  `, 'Sent by the IKF admin. This email contains personal data: do not forward it outside the sales team.', 'Cold Emails');
  return { subject: w.subject, html, text: `${w.title}\n\n${w.text}\n\n${listed(rows)}\n${link ? `\nOpen the enquiry: ${link}\n` : ''}` };
}
// For the visitor: the link to the proposal, and what they planned.
export function proposalEmail({ token, name, phone, campaign: c }, words = WORDS.proposal) {
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}/api/outreach/pdf/${token}` : '';
  const w = said(words, { name: greetingName(name), company: c.company, contact: phone ? `on ${phone} or by email` : 'by email' });
  const html = layout(w.title, `${w.html}
    ${table(planRows(c))}
    <p style="margin:16px 0 0">${link ? button(link, 'Open my proposal') : ''}${button(tel(BRAND.contactPhone), `Call ${BRAND.contactPhone}`, Boolean(link))}</p>
    <p style="margin:6px 0 0;color:#4a4566">Or simply reply to this email.</p>`, `You received this because you filled in the form on the cold email page of ${e(BRAND.company)}.${
    BRAND.publicUrl ? ` To have your data erased, use <a href="${e(BRAND.publicUrl)}/data-request" style="color:#6b6688">this form</a>.` : ''}<br>${e(BRAND.legalName)}`, 'Cold Emails');
  return { subject: w.subject, html, text: `${w.text}\n\n${listed(planRows(c))}\n\n${link ? `Open my proposal: ${link}\n` : ''}Call ${BRAND.contactPhone}, or reply to this email.` };
}

// The first name, for emails to visitors. Anyone can type anything in the form, with someone
// else's address, so only a real name is used: never a link or a sentence.
const TITLES = /^(mr|mrs|ms|miss|dr|prof|shri|smt|er|ca|adv)\.?$/i;
export function greetingName(name) {
  const first = String(name || '').trim().split(/\s+/).find((w) => !TITLES.test(w)) || '';
  return first.length <= 30 && /^\p{L}[\p{L}\p{M}'’-]*\.?$/u.test(first) ? first.replace(/\.$/, '') : 'there';
}

// The short result the visitor already saw for free. The fixes, and how many points each one is
// worth, stay with the team for the call.
const RISK_COLOUR = { High: '#b3261e', Medium: '#8a5a00', Low: '#11602f' };
function freeResult(result, host) {
  if (result?.score == null) return { html: '', text: '' };
  const { list, hidden } = visibleIssues(result);
  const open = list.filter((f) => f.status !== 'fixed');
  const { fail = 0, review = 0, pass = 0 } = result.counts || {};
  const cell = (n, label, colour) => `<td style="padding:10px 6px;text-align:center;width:33%"><b style="font-size:20px;color:${colour}">${e(n)}</b><br><span style="font-size:13px;color:#4a4566">${label}</span></td>`;
  const heading = open.length === 1 ? 'Your biggest risk' : `Your ${open.length} biggest risks`;
  const more = hidden ? `${hidden} more ${hidden === 1 ? 'point is' : 'points are'} with our team. We will go through ${hidden === 1 ? 'it' : 'them'} with you.` : '';
  const none = 'We found no open problems in the parts we can check from outside.';
  return {
    html: `<div style="border:1px solid #dcd9ea;border-radius:12px;padding:16px 18px;margin:20px 0">
      <p style="margin:0;font-size:13px;color:#4a4566">Your result for ${e(host)}</p>
      <p style="margin:4px 0 0"><b style="font-size:30px;color:#17008a">${e(result.score)}</b><span style="color:#4a4566">/100</span>${result.risk ? ` &nbsp;<b style="color:${RISK_COLOUR[result.risk] || '#1c1640'}">${e(result.risk)} risk</b>` : ''}</p>
      ${result.title ? `<p style="margin:2px 0 0"><b>${e(result.title)}</b></p>` : ''}
      ${result.counts ? `<table role="presentation" style="width:100%;border-collapse:collapse;background:#f4f2fb;border-radius:10px;margin:14px 0 4px"><tr>${cell(fail, 'Problems', '#b3261e')}${cell(review, 'To check', '#8a5a00')}${cell(pass, 'OK', '#11602f')}</tr></table>` : ''}
      ${open.length ? `<p style="margin:14px 0 6px"><b>${heading}</b></p>${open.map((f, i) => `<p style="margin:0 0 10px"><b>${i + 1}. ${f.status === 'review' ? 'To check: ' : ''}${e(headingOf(f))}</b>${meaningOf(f) ? `<br><span style="color:#4a4566;font-size:14px">${e(meaningOf(f))}</span>` : ''}</p>`).join('')}` : `<p style="margin:14px 0 0">${none}</p>`}
      ${more ? `<p style="margin:0;color:#4a4566">${more}</p>` : ''}
    </div>`,
    text: `Your result for ${host}: ${result.score}/100${result.risk ? `, ${result.risk} risk` : ''}${result.counts ? `\nProblems: ${fail}, to check: ${review}, OK: ${pass}` : ''}\n\n${open.length ? `${heading}:\n${open.map((f, i) => `${i + 1}. ${f.status === 'review' ? 'To check: ' : ''}${headingOf(f)}`).join('\n')}` : none}${more ? `\n${more}` : ''}`,
  };
}

// Straight after the form: we have it, what they saw, and what happens next.
export function receivedEmail({ name, phone, url, result }, words = WORDS.received) {
  const host = hostOf(url);
  const w = said(words, {
    name: greetingName(name), website: host, score: result?.score == null ? '' : `${result.score}/100`, risk: result?.risk || '', days: daysLeft(),
    contact: phone ? `on ${phone} or by email` : 'by email',
  });
  const free = freeResult(result, host);
  const next = ['We speak with you and answer your questions.', 'You get your complete audit: every fix in order, and a plan to be ready before 13 May 2027.'];
  const html = layout(w.title, `${w.html}${free.html}
    <p style="margin:0 0 6px"><b>What happens next</b></p>${next.map((x, i) => `<p style="margin:0 0 6px">${i + 1}. ${x}</p>`).join('')}
    <p style="margin:16px 0 0"><b>Need it sooner?</b></p>${contactBlock().replace('margin:18px 0 6px', 'margin:6px 0')}`, visitorFooter('filled in the form'));
  return { subject: w.subject, html, text: `${w.text}\n\n${free.text ? `${free.text}\n\n` : ''}What happens next\n${next.map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\nNeed it sooner? Call ${BRAND.contactPhone}, or reply to this email.\n\n${DISCLAIMER}` };
}

// 2. For the owner, when someone sends a data request. Their details stay in the admin.
export function requestEmail(_, words = WORDS.request) {
  const link = BRAND.publicUrl ? `${BRAND.publicUrl}/admin?view=requests` : '';
  const w = said(words, {});
  const html = layout(w.title, `${w.html}<p style="margin:18px 0 6px">${link ? button(link, 'Open the request') : 'Open the admin and choose Data requests.'}</p>`, `Sent by ${e(BRAND.product)} to the owner of the admin.`);
  return { subject: w.subject, html, text: `${w.text}\n\n${link || 'Open the admin and choose Data requests.'}` };
}

// 3. The one-time code, when email checking is switched on.
export function codeEmail({ code }, words = WORDS.code, part = undefined) {
  const w = said(words, { code });
  const html = layout(w.title, `${w.html}
    <p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#17008a;margin:12px 0">${e(code)}</p>
    <p style="color:#4a4566">It works for 10 minutes. If you did not ask for it, you can ignore this email.</p>
  `, e(BRAND.legalName), part);
  return { subject: w.subject, html, text: `${w.text}\n\n${code}\n\nIt works for 10 minutes.` };
}

// To see on the Settings page that sending works.
export const testEmail = (part) => ({
  subject: 'Test email from the IKF admin',
  html: layout('It works', `<p>This is a test. Emails from <b>${e(part)}</b> will reach people from this address.</p>`, 'Sent from the Settings page of the IKF admin.'),
  text: `It works. This is a test. Emails from ${part} will reach people from this address.`,
});

// Builds an email by its name in WORDS.
const BUILD = { alert: (d, w) => alertEmail(d.lead, d.why, d.urgent, w), reply: replyEmail, received: receivedEmail, request: requestEmail, code: codeEmail,
  campaign: campaignEmail, proposal: proposalEmail, plancode: (d, w) => codeEmail(d, w, 'Cold Emails') };
export const buildEmail = (id, data, words) => BUILD[id](data, words);
// A made-up person, for the preview on the Settings page.
const someone = { name: 'Asha Kulkarni', email: 'asha@example.com', phone: '+91 90000 00001', url: 'https://example.com' };
const examplePlan = { host: 'example.com', company: 'Example Traders', offer: 'office furniture', country: 'India', emails: 4000 };
const EXAMPLE = {
  alert: { why: 'Low score (41/100) and left a phone number', lead: { ...someone, score: 41, grade: 'D', risk: 'High', gap: 'Tracking starts before visitors agree', priority: 'Hot', opener: 'Hello Asha, you checked example.com with our DPDP tool.' } },
  reply: { ...someone, company: 'Example Traders', role: 'Director', service: 'Website', reply_text: 'Please call me tomorrow.' },
  received: {
    ...someone,
    result: {
      score: 41, risk: 'High', title: 'Not ready yet', counts: { fail: 8, review: 4, pass: 10 },
      findings: ['trackers-before-consent', 'form-notice', 'policy-grievance', ...Array(9).fill('headers')].map((id, i) => ({ id, status: i < 8 ? 'fail' : 'review', weight: 9 - i })),
    },
  },
  request: {}, code: { code: '123456' }, plancode: { code: '123456' },
  campaign: { ...someone, id: 1, campaign: examplePlan }, proposal: { ...someone, token: 'example', campaign: examplePlan },
};
export const exampleEmail = (id, words) => buildEmail(id, EXAMPLE[id], words);
