// The email that goes with the summary report. The team opens it on a person's page, corrects it there
// and presses Send: nothing goes out by itself. An owner can change the words on the Settings page
// (setting "summary").
import { escapeHtml as e } from './http.js';
import { FRONT_DESK } from './phone.js';

const END = '\n\nYours sincerely,\n{sender}\nI Knowledge Factory Pvt. Ltd.';
const letter = (...paragraphs) => `Dear {name},\n\n${paragraphs.join('\n\n')}${END}`;

// The words the team sent us, unchanged. The form does not ask for a company name, so the website
// address stands in its place.
export const EMAIL = {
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

const LEFTOVER = /\{[^{}]*\}/;
export const leftover = (text) => LEFTOVER.exec(text)?.[0] || '';
const put = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? values[key] : whole));

// The words an owner wrote, or null for ours.
export const ownWords = (all) => (all.summary?.subject && all.summary?.body ? { subject: all.summary.subject, body: all.summary.body } : null);
export const summaryWords = (all) => ownWords(all) || EMAIL;

// Which of the four situations fits. Only people who filled in the form have a token.
export const caseOf = (person, result) => (Array.isArray(result?.findings) ? (person.token ? 'asked' : 'checked') : person.token ? 'review' : 'intro');

// The email for this person, ready to correct and send.
export function draftFor({ person, host, result, user, all }) {
  const kind = caseOf(person, result);
  const words = kind === 'asked' ? summaryWords(all) : OTHERS[kind];
  const values = { name: person.name === FRONT_DESK ? 'Sir or Madam' : person.name, website: host, sender: user };
  return { kind, to: person.email || '', subject: put(words.subject, values), body: put(words.body, values), withReport: kind === 'asked' || kind === 'checked' };
}

// A plain letter, as if someone typed it. No logo and no buttons.
export const letterHtml = (body) => `<!doctype html><html><body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1c1640"><div style="max-width:640px">${
  body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p style="margin:0 0 14px">${e(p).replace(/\n/g, '<br>')}</p>`).join('')}</div></body></html>`;

// With a made-up person, for the Settings page.
export function exampleSummary({ subject, body }) {
  const values = { name: 'Asha Kulkarni', website: 'example.com', sender: 'Priya Rao' };
  return { subject: put(subject, values), html: letterHtml(put(body, values)) };
}
