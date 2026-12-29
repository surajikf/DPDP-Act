// The WhatsApp message about the summary report, the first words on the phone, and the links that open
// WhatsApp or an email app. They only open with the text filled in: the person checks it and sends it.
import { FRONT_DESK } from './phone.js';
import { mainTools } from './tech.js';
import { caseOf, CHAT_OF, EMAILED, fillChat, summaryWords } from './summary-email.js';

// person is an enquiry or a contact the team added, result the newest check, speed the newest speed test.
// sent is true when the email with the report really went out. A line without data is left out.
// all is what the owner saved on the Settings page: the words of the messages about a report can be their own.
export function whatsappText({ person, host, result, speed, user, sent = false, all = {} }) {
  const hello = `Hello${person.name === FRONT_DESK ? '' : ` ${person.name}`}, this is ${user} from IKF.`;
  const kind = caseOf(person, result);
  const call = 'What time suits you for a short call?';
  if (kind === 'review') return `${hello}\n\nThank you for asking us to review ${host}. Our automatic check could not open it, so we are looking at it by hand.\n\n${call}`;
  if (kind === 'intro') return `${hello}\n\nI would like to talk to you about ${host} and the DPDP Act, India’s data protection law. The main DPDP rules apply from 13 May 2027.\n\n${call}`;
  const gaps = result.findings.filter((f) => f.status === 'fail').length;
  const tools = mainTools(result.tech);
  const lines = [
    result.score != null && `DPDP score: ${result.score} out of 100${gaps ? `, with ${gaps} ${gaps === 1 ? 'gap' : 'gaps'} to fix` : ''}`,
    speed?.mobile?.score != null && `Mobile speed: ${speed.mobile.score} out of 100`,
    tools.length && `Built with: ${tools.join(', ')}`,
  ].filter(Boolean).map((line) => `• ${line}`).join('\n');
  return fillChat(summaryWords(all, CHAT_OF[kind]).body, { name: person.name === FRONT_DESK ? '' : person.name, website: host, sender: user, results: lines, emailed: sent ? EMAILED : '' });
}

// The first words on the phone. Without a name, it asks for the right person.
export function openingLine({ site: { host, score }, person, user }) {
  const about = person?.kind === 'review' ? `You asked us to review ${host}`
    : person?.token ? `You checked ${host} with our DPDP checker`
      : score == null ? `I am calling about ${host} and the new data protection law`
        : `We checked ${host} for the new data protection law`;
  const known = person && person.name !== FRONT_DESK;
  return `Hello${known ? ` ${person.name}` : ''}, this is ${user} from IKF. ${about}${score == null || person?.kind === 'review' ? '' : `, and it scored ${score} out of 100`}. ${known ? 'Do you have two minutes?' : 'Who looks after your website and privacy policy?'}`;
}

// WhatsApp needs the country code. Ten digits alone are an Indian number. A number that starts with + or 00
// already has its code. public/admin.js does the same with a number typed on the page.
export function whatsappLink(phone, text) {
  const abroad = /^\s*(\+|00)/.test(phone || '');
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length < (abroad ? 8 : 10) || digits.length > 15) return '';
  return `https://wa.me/${!abroad && digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text)}`;
}
// The address is encoded, so one typed into the form cannot add recipients of its own.
export const emailLink = (email, { subject, text }) =>
  `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
