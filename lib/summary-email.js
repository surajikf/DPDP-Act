// The email that goes with the summary report. The team opens it on a person's page, corrects it there
// and presses Send: nothing goes out by itself. There are five versions to choose from. An owner chooses
// the one that is used first, and can change the words, on the Settings page (setting "summary").
import { escapeHtml as e } from './http.js';
import { FRONT_DESK } from './phone.js';

const END = '\n\nYours sincerely,\n{sender}\nI Knowledge Factory Pvt. Ltd.';
const letter = (...paragraphs) => `Dear {name},\n\n${paragraphs.join('\n\n')}${END}`;

// The words the team sent us, unchanged. The form does not ask for a company name, so the website
// address stands in its place.
export const OPTIONS = {
  1: {
    name: 'Report ready', subject: 'Your DPDP Summary Report Is Ready: {website}',
    body: letter('Thank you for requesting a DPDP review of {website}. Your DPDP summary report is now ready and attached to this email.',
      'It shows where your website stands today and what deserves attention before 13 May 2027, when the principal obligations under the DPDP Act take effect.',
      'We can also share a detailed report, which combines the full DPDP review with a technical audit of your website. The audit covers website speed, Google PageSpeed Insights results and the technology your website is built on.',
      'We would be pleased to present it to you over a call. Kindly let us know a time that suits you.'),
  },
  2: {
    name: 'Where to begin', subject: 'DPDP Review of {website}: Summary Report',
    body: letter('Thank you for your interest in understanding how the DPDP Act applies to {website}. We have reviewed {website} and your summary report is attached.',
      'The principal obligations under the Act take effect on 13 May 2027. The report shows which areas of your website to look at first, so your team can plan the work well before that date.',
      'Our detailed report goes further. Along with the full DPDP review, it includes a technical audit covering website speed, Google PageSpeed Insights and your technology stack.',
      'We would be pleased to share it with you over a call. When would be convenient for you?'),
  },
  3: {
    name: 'Customer details', subject: 'Your Requested DPDP Report for {website}',
    body: letter('Further to your request on our website, we have completed the DPDP review of {website}. The summary report is attached for your consideration.',
      'A website is often the first place where customers share their personal details with a business. From 13 May 2027, the DPDP Act will require those details to be collected with clear notice and protected with proper safeguards.',
      'The detailed report examines this in full and adds a technical audit of your website, including its speed, Google PageSpeed Insights results and underlying technology.',
      'We would be glad to share it over a call. Kindly suggest a suitable date and time.'),
  },
  4: {
    name: 'Firm deadline', subject: '{website}: DPDP Findings for Your Review',
    body: letter('Thank you for entrusting us with the DPDP review of {website}. Our summary report is attached.',
      'The government has stated that the compliance date of 13 May 2027 will not be extended. We therefore recommend reading the report this week and sharing it with the colleagues who manage your website and legal matters.',
      'For your technical team, the detailed report also includes a website audit covering speed, Google PageSpeed Insights and the technology stack, alongside the full DPDP review.',
      'We would be pleased to present it to you and your team over a call. May we request a convenient time?'),
    warning: 'This email says the government has stated that the date will not be extended. We have not confirmed that, and our report says an earlier date has been discussed. Please check it before you use this email.',
  },
  5: {
    name: 'Brief', subject: 'DPDP Summary Report: {website}',
    body: letter('Thank you for your request. The DPDP review of {website} is complete and the summary report is attached.',
      'It highlights the points that merit your attention before the principal obligations under the DPDP Act take effect on 13 May 2027.',
      'A detailed report is also available, covering DPDP along with a technical audit of your website’s speed, performance and technology. We would be pleased to share it over a call at your convenience.'),
  },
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

export const isOption = (id) => Object.hasOwn(OPTIONS, String(id ?? ''));
export const firstOption = (all) => (isOption(all.summary?.chosen) ? String(all.summary.chosen) : '1');
export const ownWords = (all, id) => all.summary?.words?.[id] || null;
export const optionWords = (all, id) => ({ ...OPTIONS[id], ...ownWords(all, id) });

// Which of the four situations fits. Only people who filled in the form have a token.
export const caseOf = (person, result) => (Array.isArray(result?.findings) ? (person.token ? 'asked' : 'checked') : person.token ? 'review' : 'intro');

// The email for this person, ready to correct and send.
export function draftFor({ person, host, result, user, all, option }) {
  const kind = caseOf(person, result);
  const id = kind === 'asked' ? (isOption(option) ? String(option) : firstOption(all)) : '';
  const words = id ? optionWords(all, id) : OTHERS[kind];
  const values = { name: person.name === FRONT_DESK ? 'Sir or Madam' : person.name, website: host, sender: user };
  return { kind, option: id, to: person.email || '', subject: put(words.subject, values), body: put(words.body, values), withReport: kind === 'asked' || kind === 'checked' };
}

// A plain letter, as if someone typed it. No logo and no buttons.
export const letterHtml = (body) => `<!doctype html><html><body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1c1640"><div style="max-width:640px">${
  body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p style="margin:0 0 14px">${e(p).replace(/\n/g, '<br>')}</p>`).join('')}</div></body></html>`;

// With a made-up person, for the Settings page.
export function exampleSummary({ subject, body }) {
  const values = { name: 'Asha Kulkarni', website: 'example.com', sender: 'Priya Rao' };
  return { subject: put(subject, values), html: letterHtml(put(body, values)) };
}
