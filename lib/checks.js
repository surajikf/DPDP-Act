// Turns collected evidence into findings, scores and a fix plan.
// Pure functions, no network. Legal references are a guide for a reviewer,
// not legal advice: have counsel confirm them before publishing.

export const LINK_PATTERNS = {
  privacy: /privacy|data protection/i,
  contact: /contact/i,
  cookies: /cookie (policy|notice)/i,
  rights: /grievance|data (request|deletion|rights)|delete (my )?(account|data)/i,
};

const TRACKERS = [
  ['Google Analytics', /google-analytics\.com|analytics\.google\.com|googletagmanager\.com\/gtag/],
  ['Google Tag Manager', /googletagmanager\.com\/gtm/],
  ['Google Ads', /doubleclick\.net|googleadservices\.com|googlesyndication\.com/],
  ['Meta (Facebook) Pixel', /connect\.facebook\.net|facebook\.com\/tr/],
  ['LinkedIn Insight', /snap\.licdn\.com|px\.ads\.linkedin\.com/],
  ['Microsoft Clarity', /clarity\.ms/],
  ['Microsoft Ads', /bat\.bing\.com/],
  ['Hotjar', /hotjar\.(com|io)/],
  ['X (Twitter) Ads', /static\.ads-twitter\.com|analytics\.twitter\.com/],
  ['TikTok Pixel', /analytics\.tiktok\.com/],
  ['HubSpot', /hs-analytics\.net|hs-scripts\.com/],
  ['Mixpanel', /mixpanel\.com|mxpnl\.com/],
  ['CleverTap', /clevertap|wzrkt\.com/],
  ['MoEngage', /moengage\.com/],
  ['WebEngage', /webengage\.(com|co)/],
];

// Consent management platforms: their presence means someone has thought about consent.
const CONSENT_TOOLS = [
  ['Cookiebot', /cookiebot/], ['OneTrust', /cookielaw\.org|onetrust/], ['CookieYes', /cookieyes/],
  ['Usercentrics', /usercentrics/], ['iubenda', /iubenda\.com/], ['Didomi', /didomi/],
  ['Termly', /termly\.io/], ['Osano', /osano\.com/], ['TrustArc', /trustarc|truste\.com/],
  ['Complianz', /complianz/], ['Quantcast Choice', /cmp\.quantcast|quantcast\.mgr/],
  ['consentmanager', /consentmanager\.net/], ['CookieScript', /cookie-script\.com/], ['Klaro', /klaro/],
];

// Third-party tools that collect personal data outside the site's own forms.
const WIDGETS = [
  ['HubSpot form', /hsforms\.(net|com)/], ['Google Form', /docs\.google\.com\/forms/],
  ['Typeform', /typeform\.com/], ['Zoho Forms', /forms\.zoho/], ['Jotform', /jotform/],
  ['Tally form', /tally\.so/], ['Microsoft Forms', /forms\.office\.com/],
  ['WhatsApp chat', /wa\.me\/|api\.whatsapp\.com|whatsapp\.com\/send/],
  ['WhatsApp business tool', /interakt|gallabox|wati\.io|aisensy/],
  ['Tawk.to chat', /tawk\.to/], ['Intercom chat', /intercom/], ['Crisp chat', /crisp\.chat/],
  ['Zendesk chat', /zopim|zdassets/], ['Freshchat', /freshchat/], ['Drift chat', /driftt?\.com/],
  ['LiveChat', /livechatinc/],
];

export const isTracker = (url) => TRACKERS.some(([, pattern]) => pattern.test(url));
// Friendly names of the trackers seen in a list of request URLs.
export const trackerNames = (urls) =>
  TRACKERS.filter(([, pattern]) => urls.some((u) => pattern.test(u))).map(([name]) => name);

const TRACKING_COOKIES = /^(_ga|_gid|_gcl|_fbp|_fbc|_hj|_clck|_clsk|li_|_uetsid|_uetvid|__hstc|hubspotutk|mp_)/i;
export const trackingCookies = (cookies) => cookies.map((c) => c.name).filter((n) => TRACKING_COOKIES.test(n));

// Maximum penalty bands in the Schedule to the DPDP Act, 2023.
export const PENALTY = {
  security: { crore: 250, label: 'Up to ₹250 crore: failing to take reasonable security safeguards' },
  children: { crore: 200, label: "Up to ₹200 crore: breaching duties on children's data" },
  general: { crore: 50, label: 'Up to ₹50 crore: breaching other provisions of the Act' },
};

export const AREAS = ['Privacy notice', 'Consent and cookies', 'Forms and data collection', 'User rights', 'Children', 'Security'];

// What a scanner can never see. Shown in the full report as the internal audit scope.
export const MANUAL_CHECKS = [
  { title: 'Breach response plan', detail: 'Tell affected people and the Data Protection Board without delay, with a full report within 72 hours.', law: 'Section 8(6), Rule 7', penalty: 'Up to ₹200 crore' },
  { title: 'Security safeguards', detail: 'Encryption, access control, monitoring and access logs kept for at least a year.', law: 'Section 8(5), Rule 6', penalty: 'Up to ₹250 crore' },
  { title: 'Vendor contracts', detail: 'A contract with every processor that handles personal data for you.', law: 'Section 8(2)', penalty: 'Up to ₹50 crore' },
  { title: 'Data inventory and erasure schedule', detail: 'Know what data you hold, where, why, and when it is deleted.', law: 'Section 8(7), Rule 8', penalty: 'Up to ₹50 crore' },
  { title: 'Consent records', detail: 'Proof of what each person agreed to and when. The burden of proof is on you.', law: 'Section 6(10)', penalty: 'Up to ₹50 crore' },
  { title: 'Apps, CRM and offline data', detail: 'Mobile apps, call centres, CRMs and paper forms that are later digitised.', law: 'Section 3', penalty: 'Varies' },
];

const POLICY_TOPICS = [
  { id: 'policy-data', title: 'Says what personal data is collected', weight: 3, law: 'Section 5(1), Rule 3',
    pattern: /(personal (data|information)|information)[^.]{0,80}\b(we )?(collect|process)|\bwe (may )?collect\b|categories of (personal )?data/i,
    fix: 'List each item of personal data you collect, such as name, email, phone and location.' },
  { id: 'policy-purpose', title: 'Says why the data is used', weight: 3, law: 'Section 5(1), Rule 3',
    pattern: /purposes?\b|how we use|use[sd]? (of )?(your|the|this) (personal )?(data|information)|we use your/i,
    fix: 'For each item of data, state the purpose and the service it is used for.' },
  { id: 'policy-rights', title: 'Explains the right to access, correct and erase data', weight: 3, law: 'Sections 11–13, Rule 3',
    pattern: /(?=[\s\S]*\b(access|obtain)\b)(?=[\s\S]*\b(correct|rectif|updat))(?=[\s\S]*\b(delet|eras))/i,
    fix: 'Explain how people can access, correct, update and erase their data.' },
  { id: 'policy-withdraw', title: 'Explains how to withdraw consent', weight: 3, law: 'Section 6(4), Rule 3',
    pattern: /(withdr(aw|ew)|revoke)[^.]{0,60}consent|consent[^.]{0,60}(withdr(aw|ew)|revok)/i,
    fix: 'Tell people how to withdraw consent. It must be as easy as giving it.' },
  { id: 'policy-grievance', title: 'Gives a way to raise a complaint', weight: 2, law: 'Section 13',
    pattern: /grievance|complaint/i,
    fix: 'Describe your grievance process and how long you take to respond.' },
  { id: 'policy-board', title: 'Mentions complaints to the Data Protection Board', weight: 2, law: 'Section 5(1)(iii)',
    pattern: /data protection board/i,
    fix: 'Tell people they can complain to the Data Protection Board of India, and how.' },
  { id: 'policy-contact', title: 'Names a contact for data questions', weight: 2, law: 'Section 8(9)',
    pattern: /(data protection officer|grievance officer|privacy (officer|team)|\bdpo\b|(privacy|dpo|grievance|data)[\w.+-]*@[\w-]+\.[\w.]+|contact (us|our)[\s\S]{0,120}@[\w-]+\.[a-z]{2,})/i,
    fix: 'Publish the business contact of your Data Protection Officer or the person who answers data questions.' },
  { id: 'policy-retention', title: 'Says how long data is kept', weight: 1, law: 'Section 8(7)',
    pattern: /retain|retention|how long|storage period/i,
    fix: 'State how long you keep data and when it is erased.' },
  { id: 'policy-sharing', title: 'Says who data is shared with', weight: 1, law: 'Section 8(2)',
    pattern: /third[- ]part(y|ies)|service providers|we (may )?(share|disclose)/i,
    fix: 'Describe the processors and others who receive personal data.' },
];

const WEIGHT_VALUE = { pass: 1, review: 0.5, fail: 0 };
const SEVERITY = (weight) => (weight >= 5 ? 'critical' : weight >= 3 ? 'high' : weight >= 2 ? 'medium' : 'low');

export function scoreOf(findings) {
  let got = 0;
  let total = 0;
  for (const f of findings) {
    if (!(f.status in WEIGHT_VALUE)) continue;
    got += WEIGHT_VALUE[f.status] * f.weight;
    total += f.weight;
  }
  return total ? Math.round((got / total) * 100) : null;
}

export const gradeOf = (score) => (score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F');

export function topGaps(findings, count = 3) {
  const rank = { fail: 0, review: 1 };
  return findings
    .filter((f) => f.status in rank)
    .sort((a, b) => rank[a.status] - rank[b.status] || b.weight - a.weight)
    .slice(0, count);
}

// Groups open findings into a plan a client can act on.
export function actionPlan(findings) {
  const open = topGaps(findings, findings.length);
  return {
    now: open.filter((f) => f.status === 'fail' && f.effort === 'quick'),
    soon: open.filter((f) => !(f.status === 'fail' && f.effort === 'quick')),
  };
}

export const FREE_FIXES = 5;

// The free report: the first few fixes in full, the rest named but without the how-to.
export function freeReport(findings, shownCount = FREE_FIXES) {
  const plan = actionPlan(findings);
  const ordered = [...plan.now.map((f) => ({ ...f, phase: 'now' })), ...plan.soon.map((f) => ({ ...f, phase: 'soon' }))];
  const shown = ordered.slice(0, shownCount);
  const shownIds = new Set(shown.map((f) => f.id));
  const locked = ordered.slice(shownCount).map(({ id, title, status, severity, phase }) => ({ id, title, status, severity, phase }));
  return {
    shown,
    locked,
    total: ordered.length,
    lockedCritical: locked.filter((f) => f.status === 'fail' && (f.severity === 'critical' || f.severity === 'high')).length,
    findings: findings.map((f) => (f.fix && !shownIds.has(f.id) && (f.status === 'fail' || f.status === 'review')
      ? { ...f, fix: '', locked: true } : f)),
    manual: MANUAL_CHECKS.map(({ title, law }) => ({ title, law })),
  };
}

// example.co.in -> example.co.in, www.shop.example.com -> example.com
export function siteOf(hostname) {
  const parts = hostname.toLowerCase().split('.');
  const twoPart = /^(co|com|net|org|gov|ac|edu|res|gen|firm|ind)\.(in|uk|au|nz|jp|sg)$/.test(parts.slice(-2).join('.'));
  return parts.slice(twoPart ? -3 : -2).join('.');
}

function policyYear(text) {
  const match = text.match(/(last (updated|modified|revised)|effective (date|from)|updated on)[^0-9]{0,40}(?:[^\n]{0,30}?)\b(20\d{2}|19\d{2})\b/i);
  return match ? Number(match[4]) : null;
}

function readability(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  const sentences = Math.max(1, (text.match(/[.!?](\s|$)/g) || []).length);
  return { words, perSentence: Math.round(words / sentences) };
}

// Google Consent Mode: gcs=G1xy, where x is ad storage and y is analytics storage (0 = denied).
function consentModeDenied(requests) {
  const values = requests.map((r) => { try { return new URL(r).searchParams.get('gcs'); } catch { return null; } }).filter(Boolean);
  return values.length > 0 && values.every((v) => /^G1[0-]0$/.test(v) || v === 'G100');
}

export function evaluate({ requestedUrl, home, pages, unloaded = [], requests, cookies }) {
  const findings = [];
  const add = (area, id, title, weight, status, detail, { fix = '', law = '', penalty = 'general', effort = 'quick' } = {}) =>
    findings.push({
      area, id, title, weight, status, detail, law, effort,
      severity: SEVERITY(weight),
      penalty: PENALTY[penalty].label,
      penaltyCrore: PENALTY[penalty].crore,
      fix: status === 'pass' || status === 'na' ? '' : fix,
    });

  const allPages = [home, ...Object.values(pages)];
  const allLinks = allPages.flatMap((p) => p.links.map((l) => l.href));
  const allFrames = allPages.flatMap((p) => p.frames || []);
  const evidence = [...requests, ...allLinks, ...allFrames];

  // ---------- Privacy notice ----------
  const policy = pages.privacy;
  const isPdf = /pdf/i.test(policy?.contentType || '');
  // A page that timed out is not proof that something is missing.
  const timedOut = !policy && unloaded.includes('privacy')
    && home.links.some((l) => LINK_PATTERNS.privacy.test(`${l.text} ${l.href}`));
  const unchecked = isPdf || timedOut;
  const readable = Boolean(policy) && !isPdf && policy.text.length > 400
    && /privacy|personal (data|information)/i.test(policy.text) && policy.url !== home.url;
  const policyText = readable ? policy.text : '';
  const notRead = unchecked ? 'review' : 'fail';
  const notReadDetail = readable ? 'We did not find this in the privacy policy.'
    : timedOut ? 'The policy page did not load in time, so a person must check this.' : 'There is no readable policy to check.';

  add('Privacy notice', 'policy-exists', 'Has a privacy policy', 5,
    readable ? 'pass' : notRead,
    readable ? `Found at ${policy.url}` : isPdf ? 'The policy is a file we cannot read automatically.'
      : timedOut ? 'The policy page did not load in time.' : 'We could not find a readable privacy policy.',
    { fix: 'Publish a plain-language privacy notice as a web page and link to it from every page.', law: 'Section 5, Rule 3', effort: 'project' });

  for (const topic of POLICY_TOPICS) {
    const found = readable && topic.pattern.test(policyText);
    add('Privacy notice', topic.id, topic.title, topic.weight,
      found ? 'pass' : notRead,
      found ? 'Wording found in the privacy policy. A person should confirm it is complete.' : notReadDetail,
      { fix: topic.fix, law: topic.law });
  }

  // Written for DPDP, or for the old IT Rules?
  const mentionsDpdp = /digital personal data protection|\bdpdp\b/i.test(policyText);
  const mentionsOld = /information technology \(reasonable security|spdi|sensitive personal data or information|rules,? 2011/i.test(policyText);
  add('Privacy notice', 'policy-dpdp', 'Written for the DPDP Act', 3,
    mentionsDpdp ? 'pass' : readable ? 'fail' : notRead,
    mentionsDpdp ? 'The policy refers to the DPDP Act.'
      : mentionsOld ? 'The policy refers to the IT Rules, 2011 but not the DPDP Act. It looks out of date.'
        : readable ? 'The policy does not mention the DPDP Act.' : notReadDetail,
    { fix: 'Rewrite the policy for the DPDP Act, 2023 and DPDP Rules, 2025.', law: 'Section 5, Rule 3', effort: 'project' });

  const year = policyYear(policyText);
  add('Privacy notice', 'policy-date', 'Policy updated since the DPDP Rules', 1,
    !readable ? (unchecked ? 'review' : 'na') : year === null ? 'review' : year >= 2025 ? 'pass' : 'fail',
    !readable ? notReadDetail : year === null ? 'The policy shows no "last updated" date.'
      : year >= 2025 ? `Last updated in ${year}.` : `Last updated in ${year}, before the DPDP Rules were notified in November 2025.`,
    { fix: 'Review the policy and show a "last updated" date.', law: 'Rule 3' });

  if (readable) {
    const { words, perSentence } = readability(policyText);
    const hard = words > 6000 || perSentence > 32;
    add('Privacy notice', 'policy-plain', 'Written in clear, plain language', 1, hard ? 'review' : 'pass',
      `${words.toLocaleString('en-IN')} words, about ${perSentence} words per sentence.${hard ? ' This is hard for most people to read.' : ''}`,
      { fix: 'Shorten sentences and add a one-page summary. The notice must be understandable on its own.', law: 'Rule 3(a)' });
  }

  const languages = allPages.flatMap((p) => p.languages || []);
  add('Privacy notice', 'languages', 'Offered in Indian languages', 1, languages.length ? 'pass' : 'review',
    languages.length ? `Language options found: ${[...new Set(languages)].slice(0, 5).join(', ')}.`
      : 'We saw no option to read the site in an Indian language other than English.',
    { fix: 'Let people read the notice in English or any language in the Eighth Schedule to the Constitution.', law: 'Section 5(3)', effort: 'project' });

  add('Privacy notice', 'policy-linked', 'Privacy policy is linked from the home page', 2,
    home.links.some((l) => LINK_PATTERNS.privacy.test(`${l.text} ${l.href}`)) ? 'pass' : 'fail',
    'We looked for a privacy link on the home page.',
    { fix: 'Add a clearly labelled "Privacy Policy" link to the footer of every page.', law: 'Section 5' });

  // ---------- Consent and cookies ----------
  const trackers = TRACKERS.filter(([, pattern]) => requests.some((r) => pattern.test(r))).map(([name]) => name);
  const trackingCookieList = trackingCookies(cookies);
  const tracked = trackers.length > 0 || trackingCookieList.length > 0;
  const consentTools = CONSENT_TOOLS.filter(([, pattern]) => requests.some((r) => pattern.test(r))).map(([name]) => name);
  const deniedByDefault = consentModeDenied(requests) && trackingCookieList.length === 0;

  add('Consent and cookies', 'trackers-before-consent', 'No tracking before consent', 5,
    !tracked ? 'pass' : deniedByDefault ? 'review' : 'fail',
    !tracked ? 'We saw no common analytics or advertising trackers on first load.'
      : deniedByDefault ? `${trackers.join(', ')} load first, but Google Consent Mode denies storage until the visitor agrees. Confirm no data is collected before consent.`
        : `Loaded before any consent: ${[...trackers, ...(trackingCookieList.length ? [`cookies ${trackingCookieList.slice(0, 6).join(', ')}`] : [])].join('; ')}.`,
    { fix: 'Block analytics and advertising scripts until the visitor agrees, for example with a consent tool and Google Consent Mode.', law: 'Section 6(1)' });

  const buttons = (home.banner?.buttons || []).join(' | ');
  const canReject = /reject|decline|deny|necessary only|only (necessary|essential)|essential only|manage|preferences|settings|customi[sz]e/i.test(buttons);
  const bannerStatus = home.banner ? (canReject ? 'pass' : 'fail')
    : consentTools.length ? 'review' : tracked ? 'fail' : 'na';
  add('Consent and cookies', 'consent-banner', 'Consent banner with a real choice', 3, bannerStatus,
    home.banner ? (canReject ? 'A banner with a reject or settings option was found.' : 'A banner was found, but no reject or settings option.')
      : consentTools.length ? `${consentTools.join(', ')} is installed, but we could not see its banner. Check that it appears and offers a reject option.`
        : tracked ? 'Trackers are used but we saw no consent banner.' : 'No trackers seen, so a banner may not be needed.',
    { fix: 'Show a banner that lets visitors reject as easily as they accept.', law: 'Section 6(1) and 6(4)' });

  const own = siteOf(new URL(home.url).hostname);
  const thirdParties = [...new Set(requests.map((r) => { try { return siteOf(new URL(r).hostname); } catch { return null; } })
    .filter((s) => s && s !== own))];
  add('Consent and cookies', 'third-parties', 'Few third parties receive visitor data', 1,
    thirdParties.length > 12 ? 'review' : 'pass',
    `${thirdParties.length} outside services were contacted on first load${thirdParties.length ? `: ${thirdParties.slice(0, 8).join(', ')}${thirdParties.length > 8 ? '…' : ''}` : ''}.`,
    { fix: 'Remove tools you no longer use, and have a processing contract with each one you keep.', law: 'Section 8(2)', effort: 'project' });

  // ---------- Forms and data collection ----------
  const allForms = allPages.flatMap((p) => p.forms.map((f) => ({ ...f, page: p.url })));
  if (!allForms.length) {
    add('Forms and data collection', 'forms', 'Consent on data collection forms', 4, 'review',
      'We found no standard forms on the pages checked. Pop-up, embedded and sign-up forms need a manual check.',
      { fix: 'Make sure each form shows a notice and asks for consent.', law: 'Sections 5 and 6' });
  } else {
    const noNotice = allForms.filter((f) => !f.privacyMention);
    add('Forms and data collection', 'form-notice', 'Forms show a privacy notice or link', 4,
      noNotice.length ? 'fail' : 'pass',
      noNotice.length ? `${noNotice.length} of ${allForms.length} forms have no privacy wording. Example: ${noNotice[0].page}` : `Checked ${allForms.length} forms.`,
      { fix: 'Next to each submit button, say why you need the data and link to the privacy notice.', law: 'Section 5(1)' });
    const noBox = allForms.filter((f) => !f.checkboxes);
    add('Forms and data collection', 'form-consent', 'Forms ask for clear consent', 3,
      noBox.length ? 'review' : 'pass',
      noBox.length ? `${noBox.length} of ${allForms.length} forms have no consent checkbox. This is acceptable only in some cases.` : 'Every form has a checkbox.',
      { fix: 'Add an unticked consent checkbox, especially for marketing messages.', law: 'Section 6(1)' });
    const preChecked = allForms.filter((f) => f.preChecked);
    add('Forms and data collection', 'form-prechecked', 'No pre-ticked boxes', 3,
      preChecked.length ? 'fail' : 'pass',
      preChecked.length ? `Pre-ticked boxes found on ${preChecked[0].page}` : 'No pre-ticked boxes found.',
      { fix: 'Leave all consent boxes unticked.', law: 'Section 6(1)' });
    const sensitive = [...new Set(allForms.flatMap((f) => f.sensitive || []))];
    const longForms = allForms.filter((f) => f.personalFields > 6);
    add('Forms and data collection', 'form-minimal', 'Asks only for data that is needed', 3,
      sensitive.length ? 'review' : longForms.length ? 'review' : 'pass',
      sensitive.length ? `Forms ask for ${sensitive.join(', ')}. Make sure each is truly needed for the purpose.`
        : longForms.length ? `A form asks for ${longForms[0].personalFields} personal details on ${longForms[0].page}.`
          : 'Forms ask for a small amount of personal data.',
      { fix: 'Remove fields you do not need. Collect identity numbers only where a law or the service requires them.', law: 'Section 6(1)', effort: 'project' });
  }

  const widgets = WIDGETS.filter(([, pattern]) => evidence.some((e) => pattern.test(e))).map(([name]) => name);
  if (widgets.length) {
    add('Forms and data collection', 'widgets', 'Chat and embedded forms are covered', 2, 'review',
      `These tools collect personal data outside your own forms: ${widgets.join(', ')}. Check that each shows a notice and that your policy names it.`,
      { fix: 'Add a short notice to each chat or embedded form, and list these providers in your policy.', law: 'Sections 5, 6 and 8(2)' });
  }

  // ---------- User rights ----------
  const rightsText = allPages.map((p) => p.text).join(' ');
  const hasRoute = Boolean(pages.rights)
    || /(data|privacy|erasure|deletion) request|delete (my|your) (account|data)|grievance (officer|redressal)/i.test(rightsText);
  add('User rights', 'rights-route', 'A visible way to make data requests', 3,
    hasRoute ? 'pass' : unloaded.length ? 'review' : 'fail',
    hasRoute ? 'A request or grievance route is mentioned.'
      : unloaded.length ? 'Some pages did not load in time, so we could not check this.'
        : 'We found no request form, grievance officer or deletion route.',
    { fix: 'Publish a form or email address for access, correction, erasure, nomination and grievance requests.', law: 'Sections 11–14, Rule 14', effort: 'project' });

  // ---------- Children ----------
  // Title only: body text often names clients or case studies.
  const childHint = /\b(for kids|children's|kids' |school students|play ?school|preschool|toys for|class [1-9]\b|grade [1-9]\b)/i.test(home.title);
  const asksAge = allForms.some((f) => (f.sensitive || []).includes('date of birth'));
  add('Children', 'children', 'Parental consent for users under 18', 4,
    childHint ? 'review' : 'na',
    childHint ? 'The site appears to involve children. Check how parental consent is verified.'
      : `We saw no sign that the site is aimed at children.${asksAge ? ' A form asks for date of birth, so check what happens for under-18s.' : ''}`,
    { fix: 'Get verifiable parental consent and do not track or target ads at children.', law: 'Section 9, Rule 10', penalty: 'children', effort: 'project' });

  // ---------- Security ----------
  const https = home.url.startsWith('https:');
  add('Security', 'https', 'Uses HTTPS', 5, https ? 'pass' : 'fail',
    https ? 'The home page loads over HTTPS.' : 'The home page loads without encryption.',
    { fix: 'Install a TLS certificate and redirect all traffic to HTTPS.', law: 'Section 8(5), Rule 6', penalty: 'security' });
  const missing = [
    ['strict-transport-security', 'HSTS'], ['content-security-policy', 'Content-Security-Policy'],
    ['x-content-type-options', 'X-Content-Type-Options'],
  ].filter(([header]) => !home.headers[header]).map(([, name]) => name);
  add('Security', 'headers', 'Security headers', 1,
    missing.length ? 'review' : 'pass',
    missing.length ? `Missing: ${missing.join(', ')}.` : 'Key headers are present.',
    { fix: 'Add the missing headers in your server or CDN settings.', law: 'Section 8(5), Rule 6', penalty: 'security' });
  const host = new URL(home.url).hostname.replace(/^www\./, '');
  const weak = cookies.filter((c) => c.domain.replace(/^\./, '').endsWith(host) && !c.secure);
  add('Security', 'secure-cookies', 'Cookies are marked secure', 1,
    weak.length ? 'review' : cookies.length ? 'pass' : 'na',
    weak.length ? `Without the Secure flag: ${weak.slice(0, 6).map((c) => c.name).join(', ')}.` : 'No problems seen.',
    { fix: 'Set the Secure flag on cookies.', law: 'Section 8(5), Rule 6', penalty: 'security' });

  return summarise({
    requestedUrl, home, pages, unloaded, findings,
    facts: {
      trackers,
      trackingCookies: trackingCookieList.length,
      consentTools,
      widgets,
      thirdParties: thirdParties.length,
      forms: allForms.length,
      banner: Boolean(home.banner),
      policyWords: readable ? policyText.split(/\s+/).length : 0,
      policyDpdp: mentionsDpdp,
      policyYear: year,
    },
  });
}

// Plain phrases for the one-line verdict, most serious first.
const VERDICT = {
  'policy-exists': 'has no readable privacy policy',
  https: 'does not use HTTPS',
  'trackers-before-consent': 'starts tracking visitors before they agree',
  'form-notice': 'collects form data without a privacy notice',
  'consent-banner': 'gives visitors no real cookie choice',
  'form-prechecked': 'uses pre-ticked consent boxes',
  'rights-route': 'gives people no clear way to access or delete their data',
  'policy-dpdp': 'has a privacy policy not yet written for the DPDP Act',
  'policy-withdraw': 'does not explain how to withdraw consent',
  'policy-rights': "does not explain people's data rights",
};

function verdictOf(findings) {
  const phrases = findings
    .filter((f) => f.status === 'fail' && VERDICT[f.id])
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2)
    .map((f) => VERDICT[f.id]);
  if (!phrases.length) {
    return findings.some((f) => f.status === 'review')
      ? 'No clear failures. A few items need a person to confirm them.'
      : 'Strong foundations on everything we can check from outside.';
  }
  return `Your website ${phrases.join(' and ')}.`;
}

const TITLES = {
  A: 'Well prepared for the DPDP Act',
  B: 'Good foundations, some gaps to close',
  C: 'Partly ready, with work to do',
  D: 'Not ready yet',
  F: 'Not ready: most basics are missing',
};

function summarise({ requestedUrl, home, pages, unloaded, findings, facts }) {
  const score = scoreOf(findings) ?? 0;
  const grade = gradeOf(score);

  const areas = AREAS.map((name) => {
    const items = findings.filter((f) => f.area === name && f.status in WEIGHT_VALUE);
    const areaScore = scoreOf(items);
    const worst = topGaps(items, 1)[0];
    return {
      name,
      score: areaScore,
      passed: items.filter((f) => f.status === 'pass').length,
      total: items.length,
      label: areaScore >= 85 ? 'Strong' : areaScore >= 60 ? 'Needs work' : 'At risk',
      issue: worst ? worst.title : '',
    };
  }).filter((a) => a.score !== null);

  // Risk follows how serious the failures are, not just the score, so it stays in line with the grade.
  const failing = findings.filter((f) => f.status === 'fail');
  const critical = failing.filter((f) => f.severity === 'critical').length;
  const high = failing.filter((f) => f.severity === 'high').length;
  const points = critical * 3 + high * 2 + failing.length - critical - high;
  const risk = critical >= 2 || points >= 12 || score < 45 ? 'High' : critical === 1 || points >= 5 || score < 70 ? 'Medium' : 'Low';
  const riskReason = critical || high
    ? [critical && `${critical} critical`, high && `${high} high-severity`].filter(Boolean).join(' and ') + ` gap${critical + high === 1 ? '' : 's'}`
    : failing.length ? `${failing.length} minor gap${failing.length === 1 ? '' : 's'}` : 'No failed checks';

  // What fixing the quick wins would do to the score.
  const quick = new Set(actionPlan(findings).now.map((f) => f.id));
  const projected = scoreOf(findings.map((f) => (quick.has(f.id) ? { ...f, status: 'pass' } : f))) ?? score;

  const exposure = failing.reduce((max, f) => Math.max(max, f.penaltyCrore), 0);
  const coverage = unloaded.includes('privacy') ? 'Limited' : unloaded.length ? 'Partial' : 'Full';
  const count = (status) => findings.filter((f) => f.status === status).length;

  return {
    requestedUrl,
    finalUrl: home.url,
    scannedAt: new Date().toISOString(),
    pagesChecked: [home.url, ...Object.values(pages).map((p) => p.url)],
    unloaded,
    score,
    grade,
    title: TITLES[grade],
    verdict: verdictOf(findings),
    risk,
    riskReason,
    confidence: coverage === 'Full' ? 'High' : coverage === 'Partial' ? 'Medium' : 'Low',
    coverage,
    exposure: exposure ? Object.values(PENALTY).find((p) => p.crore === exposure).label : '',
    exposureCrore: exposure,
    projection: { quickWins: quick.size, score: projected, grade: gradeOf(projected) },
    checks: findings.filter((f) => f.status in WEIGHT_VALUE).length,
    areas,
    counts: { pass: count('pass'), fail: count('fail'), review: count('review') },
    facts,
    findings,
  };
}
