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

// What a problem means for the people who visit the website, for someone who knows nothing about
// privacy law. Shown to visitors of the checker under each risk.
const MEANING = {
  'policy-exists': 'A privacy policy is the page that tells people what you do with their details. Without it, visitors cannot know.',
  'policy-linked': 'Visitors look for this link at the bottom of the home page. If it is not there, most people will never find your policy.',
  'policy-data': 'People should be able to read exactly which details you take, such as name, phone number and email.',
  'policy-purpose': 'When you ask for a phone number, people should be able to read why you need it.',
  'policy-rights': 'A person can ask what details you hold about them, and ask you to correct or delete them. Your website should tell them this.',
  'policy-withdraw': 'Someone who said yes can later change their mind. Your website should tell them how to do that.',
  'policy-grievance': 'If someone is unhappy with how you use their details, they should know where to complain.',
  'policy-board': 'If you do not solve a complaint, people can go to a government body, the Data Protection Board. Your website should tell them this.',
  'policy-contact': 'People should know whom to write to or call when they have a question about their details.',
  'policy-timeline': 'When someone complains, they should know how many days you will take to answer.',
  'policy-nominate': 'People can choose someone, such as a family member, to act for them if they die or fall seriously ill. Your website should tell them this.',
  'policy-retention': 'You should not keep people’s details forever. Your website should say when you delete them.',
  'policy-sharing': 'If other companies get your visitors’ details, people should be told who they are.',
  'policy-dpdp': 'India has a new privacy law, the DPDP Act. Your policy should follow it.',
  'policy-date': 'An old policy may not match what your website does today, or the new law.',
  'policy-plain': 'If the policy is hard to read, people cannot really know what they agree to.',
  languages: 'People should be able to read this in their own language, not only in English.',
  'trackers-before-consent': 'As soon as someone opens your website, other companies can start recording what they do. You have to ask first, and start only after they say yes.',
  'consent-banner': 'Visitors should see a simple message asking if you may track them, with an easy way to say no.',
  'third-parties': 'When someone opens your website, it also connects to many other companies. Each one needs a good reason.',
  forms: 'People type their name and number into your forms. They should know and agree to how you will use them.',
  'form-notice': 'People type in their name and number, but nothing next to the form tells them what you will do with it.',
  'form-consent': 'Without a box to tick, it is hard to prove later that a person said yes.',
  'form-prechecked': 'If the box is already ticked, the person never really said yes. They have to tick it themselves.',
  'form-minimal': 'Ask only for what you need. Every extra detail is one more thing you have to keep safe.',
  widgets: 'People also share their name and number in chat. They should be told how you will use it.',
  'rights-route': 'If someone wants to see or delete their details, your website should show them an easy way to ask.',
  children: 'For anyone under 18, a parent has to say yes first, and children should not be tracked.',
  https: 'Details typed into your website can be read by others on the way. Browsers may show visitors a “Not secure” warning.',
  headers: 'These are basic safety settings that help protect your visitors. They are usually quick to add.',
  'secure-cookies': 'Cookies are small files that remember a visitor. Without protection, others may be able to read them.',
};
export const meaningOf = (f) => (['fail', 'review'].includes(f.status) && MEANING[f.id]) || '';

// What we found, without code names.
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
