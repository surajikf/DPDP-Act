// The words behind the two team reports, keyed by check id.

// Sales: why it matters to the business, and a question that opens the conversation.
export const PITCH = {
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
export const PITCH_AREA = {
  'Privacy policy': ['The privacy policy is missing something the new law asks for.', 'When was your privacy policy last reviewed?'],
  'Cookies and tracking': ['Visitors have less control over tracking than the new law expects.', 'Which tracking tools do you use, and who looks at the data?'],
  Forms: ['Forms collect personal details, so they need clear wording and permission.', 'What happens to an enquiry after it is sent?'],
  "People's rights": ['People need a clear way to ask about their details.', 'Who answers these requests today?'],
  Children: ['Children’s details have the strictest rules.', 'Do under-18s use your site?'],
  Security: ['Some basic website safety settings need a look.', 'Who looks after your website hosting?'],
};

// What IKF can do for each area.
export const OFFER = {
  'Privacy policy': 'Update the privacy policy for the DPDP Act, in simple words',
  'Cookies and tracking': 'Set up a proper cookie banner and stop tracking until visitors agree',
  Forms: 'Fix the forms: clear wording, a tick box and a link to the policy',
  "People's rights": 'Add a page where people can ask to see, correct or delete their details',
  Children: 'Set up a parent’s OK and remove tracking for children',
  Security: 'Add the missing website security settings',
};

// Technical: how to make the change, and how to confirm it worked. code is [label, text].
const CLAUSE = 'Sample wording, to be reviewed by a lawyer';
export const HOW = {
  'policy-exists': { steps: ['Publish the notice as a web page at a stable address such as /privacy-policy, not only as a PDF or pop-up.', 'Make sure it returns HTTP 200 without a login.'], verify: 'Open the page in a private window, then run this check again.' },
  'policy-linked': { steps: ['Add the link to the shared footer template so it appears on every page.', 'Use the plain words “Privacy Policy” as the link text.'], verify: 'Open several page types and look for the link in the footer.' },
  'policy-data': { steps: ['List each field stored by every form, the CRM, chat tools and analytics.', 'Publish the list as a table: detail, where it is collected, purpose.'], verify: 'Compare the table with the field names in each form and database.' },
  'policy-purpose': { steps: ['Give one specific purpose for each detail in the list. Avoid “business purposes”.'], verify: 'Every row in the data table has its own purpose.' },
  'policy-rights': { steps: ['Add a “Your rights” section and link it to the request form or email address.'], code: [CLAUSE, 'You can ask us for a summary of your personal data, and ask us to correct,\ncomplete, update or erase it. Write to [email] or use [request form link].'], verify: 'Send a test request and confirm someone receives it.' },
  'policy-withdraw': { steps: ['Offer withdrawal with the same effort as giving consent.', 'On withdrawal, stop processing and tell the outside companies that process the data for you.'], code: [CLAUSE, 'You can withdraw your consent at any time at [link]. It is as easy as giving it.'], verify: 'Withdraw a test consent and confirm the tools and mailing lists stop.' },
  'policy-grievance': { steps: ['Publish an email address or form for complaints and say how long a reply takes.'], verify: 'Send a test complaint and check it is logged.' },
  'policy-board': { steps: ['Say that a person can complain to the Data Protection Board of India after using your own complaint process.'], verify: 'The policy names the Board and says how to reach it.' },
  'policy-contact': { steps: ['Show the contact details of the person who answers data questions.', 'Show the same contact in replies to data requests.'], verify: 'The contact is on the policy page and someone reads the mailbox.' },
  'policy-timeline': { steps: ['State the number of days for answering complaints. The limit in the Rules is 90 days.'], verify: 'The number in the policy matches your internal process.' },
  'policy-nominate': { steps: ['Explain how a person can name someone to use their rights if they die or cannot act.'], verify: 'The policy has a nomination section with a way to do it.' },
  'policy-retention': { steps: ['Set a period for each kind of data and publish it.', 'Automate deletion with a scheduled job covering the database, CRM, exports and backups.'], verify: 'Query for records older than the limit. There should be none.' },
  'policy-sharing': { steps: ['Name each outside company, or type of company, that receives data, and why.', 'Use the list of outside hosts in this report as a starting point.'], verify: 'Each outside host that receives personal data is covered by the policy.' },
  'policy-dpdp': { steps: ['Rewrite the notice around Section 5 and Rule 3: itemised data, purpose, rights, withdrawal and complaints to the Board.', 'If the policy relies only on the 2011 rules, update those references.'], verify: 'The policy names the Digital Personal Data Protection Act, 2023.' },
  'policy-date': { steps: ['Show “Last updated: [date]” at the top and keep earlier versions.'], verify: 'The date is visible on the page.' },
  'policy-plain': { steps: ['Cut sentences to about 20 words and add a short summary at the top.'], verify: 'Run a readability check on the page.' },
  languages: { steps: ['Offer the notice in English and the Indian languages your visitors use.', 'Link to each version from the notice and mark it with hreflang.'], code: ['HTML head', '<link rel="alternate" hreflang="hi" href="https://example.com/hi/privacy-policy">'], verify: 'Each language version opens from the policy page.' },
  'trackers-before-consent': { steps: ['Load analytics, ad and session-recording scripts only after the visitor accepts.', 'In Google Tag Manager, set Consent Mode defaults to denied before the container loads, and add consent checks to every non-Google tag.', 'Hold back session-recording tools such as Hotjar and Clarity until the visitor accepts.', 'Look for copies of the same tag that are hard-coded in the theme, and remove them.'], code: ['Place before the Google tag or GTM snippet', "window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag('consent', 'default', {\n  ad_storage: 'denied', analytics_storage: 'denied',\n  ad_user_data: 'denied', ad_personalization: 'denied'\n});\n// After the visitor accepts analytics:\ngtag('consent', 'update', { analytics_storage: 'granted' });"], verify: 'In a private window, open DevTools > Network and Application > Cookies. Before you click Accept, no tracking cookie should be set and no session-recording tool should load.' },
  'consent-banner': { steps: ['Show Accept and Reject with equal size and weight on the first screen.', 'Store the choice with its date and the notice version, and reuse it on later visits.', 'Add a “Cookie settings” link in the footer so the choice can be changed.'], verify: 'Click Reject, reload, and confirm no tracking cookies are set.' },
  'third-parties': { steps: ['Go through the list of outside hosts and remove the ones nobody uses.', 'Host fonts and common libraries yourself where possible.', 'Sign a data processing contract with each company that handles personal data for you.'], verify: 'Run this check again and compare the number of hosts.' },
  forms: { steps: ['Find pop-up, embedded and logged-in forms by hand. This check sees only forms on the pages it opened.'], verify: 'Every form has a notice and, where needed, a consent box.' },
  'form-notice': { steps: ['Add the notice inside the form, next to the Submit button.', 'Apply it to the shared form template so new forms include it.'], code: ['Inside the form', '<p>We use these details only to reply to your enquiry.\n  See our <a href="/privacy-policy">Privacy Policy</a>.</p>'], verify: 'Each form listed in this report shows the notice on desktop and mobile.' },
  'form-consent': { steps: ['Use a separate, empty tick box for marketing. Do not join it to “Submit” or to the terms.', 'Store the wording shown, the choice and the time with each submission.'], code: ['Inside the form', '<label><input type="checkbox" name="marketing" value="yes">\n  Send me offers and updates by email or phone.</label>'], verify: 'Submit with and without the tick and compare the saved records.' },
  'form-prechecked': { steps: ['Remove the checked attribute, and any script or form-builder default that sets it.'], verify: 'Load the form in a private window. Every box is empty.' },
  'form-minimal': { steps: ['Remove fields no one uses. Make the rest optional where possible.', 'Where ID or bank details are needed, encrypt them when stored and limit who can see them.'], verify: 'Each field left has a purpose in the policy.' },
  widgets: { steps: ['Add a one-line notice before the chat starts, with a link to the policy.', 'Load the chat tool only when the visitor opens it.', 'Name the tool in the policy and check how long it keeps chats.'], verify: 'Open the chat in a private window and check the notice comes first.' },
  'rights-route': { steps: ['Publish a request form or address for access, correction, erasure and complaints.', 'Confirm who the person is before sending or deleting anything.', 'Log each request with its date, action and reply.'], verify: 'Send a test request and check it is logged and answered.' },
  children: { steps: ['Ask for age before collecting details, and get a verifiable parent’s consent for under-18s.', 'Turn off tracking, behaviour monitoring and targeted ads on pages for children.'], verify: 'Go through sign-up with an under-18 age and confirm it stops for a parent’s consent.' },
  https: { steps: ['Install a TLS certificate and redirect every HTTP address to HTTPS with a 301.', 'Fix links that still load over HTTP.'], code: ['nginx', 'server {\n  listen 80;\n  server_name example.com www.example.com;\n  return 301 https://$host$request_uri;\n}'], verify: 'curl -I http://example.com should return 301 to an https address.' },
  headers: { steps: ['Add the missing headers at the web server or CDN.', 'Start HSTS with a short max-age, then raise it once every page works over HTTPS.', 'Run Content-Security-Policy in report-only mode first, as it can block scripts the site needs. Switch to the real header once the reports are clean.'], code: ['nginx: starting values, test before going live', 'add_header Strict-Transport-Security "max-age=86400" always;\nadd_header X-Content-Type-Options "nosniff" always;\nadd_header Content-Security-Policy-Report-Only "default-src \'self\'" always;'], verify: 'curl -I https://example.com and look for the three headers.' },
  'secure-cookies': { steps: ['Set Secure and SameSite on every cookie. Add HttpOnly to login and session cookies.', 'For Google Analytics cookies, set cookie_flags in the Google tag.'], code: ['Server cookie, then Google tag', "Set-Cookie: session=...; Path=/; Secure; HttpOnly; SameSite=Lax\n\ngtag('config', 'G-XXXXXXX', { cookie_flags: 'SameSite=Lax;Secure' });"], verify: 'DevTools > Application > Cookies shows a tick in the Secure column.' },
};
