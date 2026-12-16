// For the sales team, on a website’s page in the admin: why a gap matters to the business, and a
// question that opens the conversation. Keyed by check id.
const PITCH = {
  'policy-exists': ['A privacy policy is the first thing a customer, partner or regulator looks for. Without one, it is hard to show that anything else is in order.', 'Who in your company looks after the privacy policy today?'],
  'policy-data': ['The new law wants a clear list of what is collected. A general line is not enough.', 'Do you have a list of every detail you collect from customers?'],
  'policy-purpose': ['People must be told why each detail is needed. Vague reasons weaken any permission they gave.', 'If a customer asked why you need their phone number, where would they find the answer?'],
  'policy-rights': ['People get new rights to see, correct and delete their details. They need to be told how.', 'If a customer asked you today to delete their details, who would handle it?'],
  'policy-withdraw': ['Taking permission back must be as easy as giving it. Older policies often miss this.', 'How does someone stop hearing from you today?'],
  'policy-grievance': ['People need a clear way to complain to the company first.', 'Where do privacy complaints land in your company?'],
  'policy-contact': ['The law asks for a contact who can answer questions about people’s details.', 'Who would you name as the contact person?'],
  'policy-dpdp': ['The policy does not mention the new law, so it is likely to miss several things the law asks for.', 'When was your privacy policy last reviewed, and by whom?'],
  'policy-linked': ['If visitors cannot find the policy from the home page, it does not do its job.', 'Can we show you where visitors expect to see it?'],
  'trackers-before-consent': ['Analytics and ad tools start the moment someone opens the site, before they agree. Anyone can see this from outside, so it is easy to spot.', 'Did you know these tools start before visitors agree? Who added them?'],
  'consent-banner': ['Visitors should get a fair chance to say no. This is one of the easiest gaps for anyone to notice.', 'Has anyone asked you about a cookie banner before?'],
  'third-parties': ['Visitor details go to many outside companies. Each one needs a reason and a contract.', 'Do you know every outside tool connected to your site?'],
  forms: ['Enquiry and sign-up forms are where many personal details come in, so they matter most.', 'How do enquiries reach you from the website?'],
  'form-notice': ['People fill in a form without being told how their details will be used. This affects every enquiry the company gets from it.', 'What happens to an enquiry after someone presses Submit?'],
  'form-consent': ['Without a tick box, it is hard to prove later that a person agreed to marketing messages.', 'Do you send offers to people who fill in this form?'],
  'form-prechecked': ['A box that is already ticked does not count as real permission.', 'Were you aware this box is ticked by default?'],
  'form-minimal': ['Asking for more than is needed adds risk, and long forms can put people off.', 'Which of these fields does your team really use?'],
  widgets: ['Chat tools collect names and numbers outside the main forms, and are easy to forget.', 'Who reads the chats, and where are they stored?'],
  'rights-route': ['People will be able to ask to see or delete their details. The site gives them no clear way to ask.', 'If ten people asked for their details tomorrow, how would you cope?'],
  children: ['Children’s details have the strictest rules, including a parent’s OK and no tracking.', 'Do under-18s use your site or service?'],
  https: ['Details sent through the site can be read on the way, and browsers may warn visitors that the site is not secure.', 'Have customers mentioned a “Not secure” warning?'],
  headers: ['These are small settings that a security review may ask about. They take little effort to add.', 'Who manages your website hosting?'],
};
const PITCH_AREA = {
  'Privacy policy': ['The privacy policy is missing something the new law asks for.', 'When was your privacy policy last reviewed?'],
  'Cookies and tracking': ['Visitors have less control over tracking than the new law expects.', 'Which tracking tools do you use, and who looks at the data?'],
  Forms: ['Forms collect personal details, so they need clear wording and permission.', 'What happens to an enquiry after it is sent?'],
  "People's rights": ['People need a clear way to ask about their details.', 'Who answers these requests today?'],
  Children: ['Children’s details have the strictest rules.', 'Do under-18s use your site?'],
  Security: ['Some basic website safety settings need a look.', 'Who looks after your website hosting?'],
};
export const pitchOf = (f) => PITCH[f.id] || PITCH_AREA[f.area] || ['This is something the new law asks for.', 'Who looks after this today?'];
