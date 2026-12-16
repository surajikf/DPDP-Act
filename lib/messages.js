// Ready-made messages to a contact, for WhatsApp or email. They are only opened with the text
// filled in: the person checks them and sends them. They talk about the check and nothing
// else, because some people did not agree to offers.
import { headingOf } from './plain.js';
import { FRONT_DESK } from './phone.js';

// person is an enquiry or a contact the team added. gap is the biggest problem, if known.
// Returns the messages with the one that fits this website's status first.
export function messagesFor({ site, person, gap, user }) {
  const { host, score } = site;
  const hello = person.name === FRONT_DESK ? 'Hello,' : `Hello ${person.name},`;
  const me = `this is ${user} from IKF.`;
  const scored = score == null ? '' : ` It scored ${score} out of 100.`;
  const problem = gap ? `The main thing to ${gap.status === 'fail' ? 'fix' : 'check'}: ${headingOf(gap)}.\n\n` : '';
  // Only enquiries carry a token: those people came to us themselves.
  const start = person.kind === 'review' ? `Thank you for asking us to review ${host}. Our automatic check could not open it, so we are looking at it by hand.`
    : person.token ? `Thank you for checking ${host} with our DPDP checker.${scored}`
      : score == null ? `I would like to talk to you about ${host} and the new data protection law (the DPDP Act).`
        : `We checked ${host} against the new data protection law (the DPDP Act).${scored}`;
  const about = `the DPDP check of ${host}`;
  const list = [
    { id: 'first', label: 'First message', subject: `Your website and the DPDP Act: ${host}`,
      text: `${hello} ${me}\n\n${start}\n\n${problem}Most of the law’s rules apply from 13 May 2027. Can we talk for 10 minutes this week? I can explain what to fix first.` },
    { id: 'missed', label: 'After a missed call', subject: `I tried to call you about ${host}`,
      text: `${hello} ${me}\n\nI tried to call you about ${about}.\n\n${problem}What would be a good time to call you back?` },
    { id: 'follow', label: 'Follow-up', subject: `Following up on ${host}`,
      text: `${hello} ${me}\n\nI am following up on ${about}.\n\n${problem}Do you have any questions, or shall we plan the next step together?` },
  ];
  const best = { called: 'missed', interested: 'follow', won: 'follow' }[site.status] || 'first';
  return [...list.filter((m) => m.id === best), ...list.filter((m) => m.id !== best)];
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

// WhatsApp needs the country code. Ten digits alone are an Indian number.
export function whatsappLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length < 10) return '';
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text)}`;
}
// The address is encoded, so one typed into the form cannot add recipients of its own.
export const emailLink = (email, { subject, text }) =>
  (email ? `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}` : '');
