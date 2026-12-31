// The email that goes with the summary report. The team opens it on a person's page, corrects it there
// and sends it from Gmail: nothing goes out by itself. An owner can change the words of both emails with a
// report, and of both WhatsApp messages about it, on the Settings page (LETTERS).
import { escapeHtml as e } from './http.js';
import { number } from './outreach/campaign.js';
import { FRONT_DESK } from './phone.js';

const END = '\n\nYours sincerely,\n{sender}\nI Knowledge Factory Pvt. Ltd.';
const letter = (...paragraphs) => `Dear {name},\n\n${paragraphs.join('\n\n')}${END}`;

// The words of the email. The form does not ask for a company name, so the website
// address stands in its place.
const EMAIL = {
  subject: 'Your DPDP Summary Report Is Ready: {website}',
  body: letter('Thank you for requesting a DPDP review of {website}. Your DPDP summary report is now ready and attached to this email.',
    'It shows where your website stands today and what deserves attention before 13 May 2027, when the principal obligations under the DPDP Act take effect.',
    'We can also share a detailed report, which combines the full DPDP review with a technical audit of your website. The audit covers website speed, Google PageSpeed Insights results and the technology your website is built on.',
    'We would be pleased to present it to you over a call. Kindly let us know a time that suits you.'),
};
// What can be put in with {name}.
export const PLACES = { name: 'their full name', website: 'their website address', sender: 'the name of the person who sends it' };

// For people who did not ask us themselves, and for websites our check could not open. They must not
// read "thank you for requesting", or that a report is attached when there is none.
const OTHERS = {
  checked: {
    subject: 'DPDP Summary Report: {website}',
    body: letter('We checked {website} against the DPDP Act, India’s data protection law. The summary report is attached.',
      'It shows where the website stands today and what deserves attention before 13 May 2027, when the principal obligations under the Act take effect.',
      'We also have a detailed report with a technical audit of the website. We would be pleased to share it over a call. When would be convenient for you?'),
  },
  review: {
    subject: 'Your DPDP Review of {website}',
    body: letter('Thank you for asking us to review {website}. Our automatic check could not open it, so we are looking at it by hand.',
      'We would be pleased to explain what we find over a call. When would be convenient for you?'),
  },
  intro: {
    subject: '{website} and the DPDP Act',
    body: letter('I would like to talk to you about {website} and the DPDP Act, India’s data protection law. Its principal obligations take effect on 13 May 2027.',
      'We can check the website and explain what to do first. When would be convenient for a short call?'),
  },
};

// The WhatsApp message about the report. lib/messages.js fills it in.
const CHAT_PLACES = {
  ...PLACES,
  results: 'their score, phone speed and website tools, one on each line',
};
const chat = (start) => `Hello {name}, this is {sender} from IKF.\n\n${start}.\n\n{results}\n\nThe main DPDP rules apply from 13 May 2027. We can explain the detailed report on a call. What time suits you?`;

// The messages an owner can change: the name on the Settings page, and the setting its own words are kept in.
// For people who planned a campaign on the cold email page. The link opens their proposal: a link to Gmail or
// WhatsApp cannot carry the PDF itself.
const PLAN_PLACES = { name: 'their full name', company: 'their company', emails: 'how many emails a month', country: 'the country they chose', link: 'the link to their proposal PDF', sender: PLACES.sender };
// For a website that was audited on the cold email page without a form. Nobody there asked us, so it does not thank them.
const AUDITED_PLACES = { name: 'their full name', company: 'their company', website: 'their website address', companies: 'three companies the audit suggested', sender: PLACES.sender };
export const LETTERS = {
  plan: { key: 'letter:plan', part: 'plans', places: PLAN_PLACES, name: 'Email about their proposal', who: 'someone who asked for a campaign',
    subject: 'Your cold email campaign for {company}',
    body: letter('Thank you for planning a cold email campaign for {company} with us.',
      'Your plan is for {emails} emails a month to companies in {country}. You can open your proposal here:\n{link}',
      'It shows the people we would write to and the emails we would send. Before anything goes out, we will agree the final list, the emails and the start date with you.',
      'We would be pleased to go through it with you on a short call. Kindly let us know a time that suits you.') },
  'whatsapp-plan': { key: 'whatsapp:plan', part: 'plans', places: PLAN_PLACES, chat: true, name: 'WhatsApp message about their proposal', who: 'someone who asked for a campaign',
    body: 'Hello {name}, this is {sender} from IKF.\n\nThank you for planning a cold email campaign for {company}. You can open your proposal here:\n{link}\n\n• {emails} emails a month\n• Companies in {country}\n\nWhat time suits you for a short call?' },
  audited: { key: 'letter:audited', part: 'plans', places: AUDITED_PLACES, name: 'Email for audited websites without a form', who: 'a website that was audited without filling in the form',
    subject: 'New customers for {company}',
    body: letter('We looked at {website} to see how {company} could win new customers through email.',
      'We found companies that fit what you offer, such as {companies}. We can find the right person at each company and write to them for you.',
      'We prepare the list and the emails, and agree both with you before anything goes out.',
      'We would be pleased to show you what we found on a short call. When would be convenient for you?') },
  'whatsapp-audited': { key: 'whatsapp:audited', part: 'plans', places: AUDITED_PLACES, chat: true, name: 'WhatsApp message for audited websites without a form', who: 'a website that was audited without filling in the form',
    body: 'Hello {name}, this is {sender} from IKF.\n\nWe looked at {website} and found companies that fit what you offer, such as {companies}. We can write to the right person at each of them for you.\n\nWhat time suits you for a short call?' },
  summary: { key: 'summary', name: 'Summary report for people who filled in our form', who: 'someone who filled in our form', ...EMAIL },
  checked: { key: 'summary:checked', name: 'Summary report for websites we audited', who: 'a contact we added to a website that we audited', ...OTHERS.checked },
  whatsapp: { key: 'whatsapp', chat: true, name: 'WhatsApp message for people who filled in our form', who: 'someone who filled in our form', body: chat('Thank you for requesting a DPDP review of {website}. Your summary report is ready') },
  'whatsapp-checked': { key: 'whatsapp:checked', chat: true, name: 'WhatsApp message for websites we audited', who: 'a contact we added to a website that we audited', body: chat('We checked {website} against the DPDP Act, India’s data protection law. The summary report is ready') },
};
const LETTER_OF = { asked: 'summary', checked: 'checked' };
export const CHAT_OF = { asked: 'whatsapp', checked: 'whatsapp-checked' };
export const placesOf = (id) => LETTERS[id].places || (LETTERS[id].chat ? CHAT_PLACES : PLACES);

const LEFTOVER = /\{[^{}]*\}/;
export const leftover = (text) => LEFTOVER.exec(text)?.[0] || '';
const put = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? values[key] : whole));

// The words an owner wrote, or null for ours.
export function ownWords(all, id) {
  const own = all[LETTERS[id].key];
  if (LETTERS[id].chat) return own?.body ? { body: own.body } : null;
  return own?.subject && own?.body ? { subject: own.subject, body: own.body } : null;
}
export const summaryWords = (all, id) => ownWords(all, id) || LETTERS[id];

// Which of the four situations fits. Only people who filled in the form have a token.
export const caseOf = (person, result) => (Array.isArray(result?.findings) ? (person.token ? 'asked' : 'checked') : person.token ? 'review' : 'intro');

// The email for this person, ready to correct and send.
export function draftFor({ person, host, result, user, all }) {
  const kind = caseOf(person, result);
  const id = LETTER_OF[kind];
  const words = id ? summaryWords(all, id) : OTHERS[kind];
  const values = { name: person.name === FRONT_DESK ? 'Sir or Madam' : person.name, website: host, sender: user };
  return { kind, letter: id || '', to: person.email || '', subject: put(words.subject, values), body: put(words.body, values), withReport: Boolean(id) };
}

// The email and the WhatsApp message for someone who planned a campaign (lib/plans.js), ready to correct.
export function planDrafts({ plan: p, link, user, all }) {
  const values = { name: p.name, company: p.company, emails: number(p.emails), country: p.country, link, sender: user };
  const words = summaryWords(all, 'plan');
  return { email: { to: p.email, subject: put(words.subject, values), body: put(words.body, values) }, chat: put(summaryWords(all, 'whatsapp-plan').body, values) };
}

// When the audit could not read the website, there are no companies to name.
const UNREAD = {
  subject: 'New customers for {company}',
  body: letter('I would like to talk to you about winning new customers for {company} through email.',
    'We find companies that fit what you offer and write to the right person at each of them for you. We agree the list and the emails with you before anything goes out.',
    'When would be convenient for a short call?'),
  chat: 'Hello {name}, this is {sender} from IKF.\n\nWe help companies win new customers through email, and I would like to talk to you about {company}. What time suits you for a short call?',
};
// The same for a website nobody left their details for: the address stays empty until the team has one.
export function auditedDrafts({ host, name, companies, user, all }) {
  const values = { name: 'Sir or Madam', company: name || host, website: host, companies: companies.length > 1 ? `${companies.slice(0, -1).join(', ')} and ${companies.at(-1)}` : companies.join(''), sender: user };
  const [words, chat] = companies.length ? [summaryWords(all, 'audited'), summaryWords(all, 'whatsapp-audited').body] : [UNREAD, UNREAD.chat];
  return { letter: companies.length ? 'audited' : '', email: { to: '', subject: put(words.subject, values), body: put(words.body, values) }, chat: fillChat(chat, { ...values, name: '' }) };
}

// A WhatsApp message filled in. Without a name, the space before it goes too, and a line without data leaves no gap.
export const fillChat = (body, values) => put(values.name ? body : body.replace(/[ \t]*\{name\}/g, ''), values).replace(/\n{3,}/g, '\n\n').trim();

// A plain letter, as if someone typed it. No logo and no buttons.
export const letterHtml = (body) => `<!doctype html><html><body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1c1640"><div style="max-width:640px">${
  body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p style="margin:0 0 14px">${e(p).replace(/\n/g, '<br>')}</p>`).join('')}</div></body></html>`;

// With a made-up person, for the Settings page.
export function exampleSummary(id, { subject, body }) {
  const values = { name: 'Asha Kulkarni', website: 'example.com', sender: 'Priya Rao', company: 'Kestrel Pumps', emails: number(4000), country: 'India', link: 'https://example.com/proposal', companies: 'Company A, Company B and Company C' };
  if (LETTERS[id].chat) {
    const text = fillChat(body, { ...values, results: '• DPDP score: 41 out of 100, with 8 privacy gaps to fix\n• Mobile speed: 38 out of 100\n• Built with: WordPress, Google Analytics' });
    // WhatsApp shows *words between stars* in bold.
    return { subject: '', html: letterHtml(text).replace(/\*([^*<>\n]+)\*/g, '<b>$1</b>') };
  }
  return { subject: put(subject, values), html: letterHtml(put(body, values)) };
}
