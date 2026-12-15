// Plain words for the reports and the admin. Each check has a title that says what good looks
// like ("No tracking before visitors agree"), which reads backwards next to "Fail". These
// headings say what is wrong instead. Words change here only, so old saved checks get them too.

export const TAG = { fail: 'Fix', review: 'Check', pass: 'Good', na: 'Not needed' };

const PROBLEM = {
  'policy-exists': 'No privacy policy that we could read',
  'policy-linked': 'No privacy policy link on the home page',
  'policy-data': 'The policy does not list the details collected',
  'policy-purpose': 'The policy does not say why details are needed',
  'policy-rights': 'People are not told they can see, correct or delete their details',
  'policy-withdraw': 'People are not told how to take back their permission',
  'policy-grievance': 'People are not told how to complain',
  'policy-board': 'The policy does not mention the Data Protection Board',
  'policy-contact': 'No contact person for questions about personal details',
  'policy-timeline': 'The policy does not say how soon complaints are answered',
  'policy-nominate': 'People are not told they can choose someone to act for them',
  'policy-retention': 'The policy does not say how long details are kept',
  'policy-sharing': 'The policy does not say who details are shared with',
  'policy-dpdp': 'The policy is not updated for the DPDP Act',
  'policy-date': 'The privacy policy is old',
  'trackers-before-consent': 'Tracking starts before visitors agree',
  'consent-banner': 'Visitors cannot say no to cookies',
  'form-notice': 'Forms do not say how details will be used',
  'form-prechecked': 'Some boxes are already ticked',
  'rights-route': 'No clear way to ask about personal details',
  children: 'Children may be tracked',
  https: 'The website is not secure (no HTTPS)',
};
// Read after the word "Check": "Check: the policy is up to date".
const TO_CHECK = {
  'policy-exists': 'The privacy policy page opens and is easy to read',
  'policy-data': 'The policy lists every detail you collect',
  'policy-purpose': 'The policy says why you need each detail',
  'policy-rights': 'The policy says people can see, correct or delete their details',
  'policy-withdraw': 'The policy says how to take back permission',
  'policy-grievance': 'The policy says how to complain',
  'policy-board': 'The policy mentions the Data Protection Board',
  'policy-contact': 'The policy names a contact person',
  'policy-timeline': 'The policy says how soon complaints are answered',
  'policy-nominate': 'The policy says people can choose someone to act for them',
  'policy-retention': 'The policy says how long details are kept',
  'policy-sharing': 'The policy says who details are shared with',
  'policy-dpdp': 'The policy is updated for the DPDP Act',
  'policy-date': 'The policy is up to date and shows its date',
  'policy-plain': 'The policy is easy to read',
  languages: 'The policy is offered in Indian languages',
  'consent-banner': 'The cookie banner lets visitors say no',
  'third-parties': 'Every outside company that gets visitor data is needed',
  'form-minimal': 'Forms ask only for details you need',
  'rights-route': 'People have an easy way to ask about their details',
  children: 'A parent agrees before a child’s details are collected',
  headers: 'Basic security settings are in place',
};
const GOOD = {
  'policy-plain': 'The privacy policy is easy to read',
  'form-prechecked': 'Forms have no boxes ticked in advance',
  'form-minimal': 'Forms ask only for details you need',
  'third-parties': 'Only a few outside companies get visitor data',
};
export const headingOf = (f) => (f.status === 'pass' && GOOD[f.id]) || (f.status === 'fail' && PROBLEM[f.id]) || (f.status === 'review' && TO_CHECK[f.id]) || f.title;

// What we found, without code names. The technical report keeps the full detail.
export function plainDetail(f) {
  const text = String(f.detail || '')
    .replace(/^1 of 1 forms do not say/, 'The form does not say').replace(/^1 of 1 forms have no/, 'The form has no');
  if (f.id === 'trackers-before-consent') {
    return text.replace(/(; |: )cookies [^;]*\.$/, (_, before) => (before === ': ' ? ': tracking cookies.' : ' and tracking cookies.')).replace(/; /g, ', ');
  }
  if (f.id === 'headers') return text.replace(/ \([^)]*\)\.$/, '.');
  if (f.id === 'secure-cookies' || f.id === 'third-parties') return text.replace(/:.*$/, '.');
  return text;
}
// The same words when talking about the client, not to them.
export const aboutThem = (text) => text.replace(/\bYour\b/g, 'Their').replace(/\byour\b/g, 'their')
  .replace(/\bdetails you (need|collect)\b/g, 'details they $1').replace(/\bwhy you need\b/g, 'why they need');

export const WORDS = [
  ['DPDP Act', 'India’s law on how companies must handle people’s personal details. DPDP means Digital Personal Data Protection.'],
  ['Personal details', 'Anything that can identify a person, such as a name, phone number or email.'],
  ['Cookie', 'A small file that a website saves in a visitor’s browser.'],
  ['Tracking tool', 'A tool that records what visitors do on a website, such as Google Analytics.'],
  ['Cookie banner', 'The box that asks visitors to accept or reject cookies.'],
  ['Data Protection Board', 'The government body that handles complaints under this law.'],
];
