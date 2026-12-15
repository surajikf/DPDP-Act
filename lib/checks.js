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
  security: { crore: 250, label: 'Up to ₹250 crore: for not keeping data safe' },
  children: { crore: 200, label: "Up to ₹200 crore: for misusing children's data" },
  general: { crore: 50, label: 'Up to ₹50 crore: for breaking other rules of the Act' },
};

export const AREAS = ['Privacy policy', 'Cookies and tracking', 'Forms', "People's rights", 'Children', 'Security'];

// What a scanner can never see. Shown in the full report as the internal audit scope.
export const MANUAL_CHECKS = [
  { title: 'Plan for data leaks', detail: 'If data leaks, tell the people affected and the government quickly, with a full report within 72 hours.', law: 'Section 8(6), Rule 7', penalty: 'Up to ₹200 crore' },
  { title: 'Keeping data safe', detail: 'Lock data away, control who can see it, watch for misuse and keep access records for at least a year.', law: 'Section 8(5), Rule 6', penalty: 'Up to ₹250 crore' },
  { title: 'Contracts with partners', detail: 'A contract with every company that handles people’s details for you.', law: 'Section 8(2)', penalty: 'Up to ₹50 crore' },
  { title: 'List of the data you keep', detail: 'Know what details you hold, where, why, and when you delete them.', law: 'Section 8(7), Rule 8', penalty: 'Up to ₹50 crore' },
  { title: 'Records of permission', detail: 'Proof of what each person agreed to and when. It is up to you to prove it.', law: 'Section 6(10)', penalty: 'Up to ₹50 crore' },
  { title: 'Apps, customer lists and paper forms', detail: 'Mobile apps, call centres, customer databases and paper forms that are typed in later.', law: 'Section 3', penalty: 'Varies' },
];

// The version of these rules, saved with each check. When a rule changes, add the check ids
// under the new version so a re-check does not report our change as a change on the site.
export const RULES = {
  version: 2,
  changed: { 2: ['consent-banner', 'policy-data', 'policy-purpose', 'policy-contact', 'children'] },
};

// Kinds of personal data a policy can list (Rule 3 asks for an itemised list).
const DATA_ITEMS = [/\bname\b/i, /e-?mail/i, /phone|mobile/i, /\baddress\b/i, /\bip address|device/i, /location/i,
  /date of birth|\bage\b/i, /payment|card|bank/i, /cookies?/i, /\bphotos?\b|images?/i];
// "within 30 days", "within thirty (30) working days", "in 72 hours".
const sentences = (text) => text.split(/(?<=[.!?])\s+/);
const WITHIN = '\\b(within|in)\\s+(\\d{1,3}|one|two|three|seven|ten|fifteen|thirty|forty-five|sixty|ninety)\\s*(\\(\\d+\\)\\s*)?(working |business |calendar )?(days?|hours?|weeks?|months?)\\b';

const WITHIN_RE = new RegExp(WITHIN, 'i');

const POLICY_TOPICS = [
  { id: 'policy-data', title: 'Says what details you collect', weight: 3, law: 'Section 5(1), Rule 3(b)(i)',
    // Rule 3 asks for an itemised list, so a sentence saying "we collect data" is not enough.
    check: (text) => {
      // Count the kinds of data named in each "we collect" statement.
      const says = /(personal (data|information)|information)[^.]{0,80}\b(we )?(collect|process)|\bwe (may )?(collect|obtain|gather)\b|categories of (personal )?data/gi;
      // The statement runs to the end of its sentence; a list after "the following:" has no full stop.
      const near = [...text.matchAll(says)].map((m) => text.slice(m.index, m.index + 600).split(/\.\s+(?=[A-Z])/)[0]).join(' ');
      const items = DATA_ITEMS.filter((item) => item.test(near)).length;
      return near && items >= 2 ? 'pass' : near ? 'review' : 'fail';
    },
    reviewDetail: 'Your policy talks about collecting data, but does not clearly list which details (like name, email or phone).',
    fix: 'List each detail you collect, like name, email, phone number and location.' },
  { id: 'policy-purpose', title: 'Says why you need the details', weight: 3, law: 'Section 5(1), Rule 3(b)(ii)',
    // A real purpose ("to deliver your order"), not just the word "purpose".
    check: (text) => (/(purposes? (of|for) (which|collecting|processing|using)|for the (following )?purposes?|how we use (your|the|this|such)? ?(personal )?(data|information|details)|we (may )?use (your|the|this|such|collected) (personal )?(data|information|details)|use[sd]? (of )?(your|the|this) (personal )?(data|information))[^.]{0,200}\bto (provide|process|deliver|send|respond|reply|improve|contact|fulfil|fulfill|manage|verify|personali[sz]e|communicate|market|operate|offer|comply|prevent|detect|analy[sz]e|understand|notify|administer|book|ship|answer)\b/i.test(text) ? 'pass'
      : /purposes?\b|how we use|we use your/i.test(text) ? 'review' : 'fail'),
    reviewDetail: 'Your policy mentions purposes, but does not clearly say what each detail is used for.',
    fix: 'For each detail, say what you use it for.' },
  { id: 'policy-rights', title: 'Tells people they can see, correct or delete their details', weight: 3, law: 'Sections 11–13, Rule 3',
    pattern: /(?=[\s\S]*\b(access|obtain)\b)(?=[\s\S]*\b(correct|rectif|updat))(?=[\s\S]*\b(delet|eras))/i,
    fix: 'Explain how people can see, correct, update or delete their details.' },
  { id: 'policy-withdraw', title: 'Tells people how to take back their permission', weight: 3, law: 'Section 6(4), Rule 3',
    pattern: /(withdr(aw|ew)|revoke)[^.]{0,60}consent|consent[^.]{0,60}(withdr(aw|ew)|revok)/i,
    fix: 'Tell people how to take back their permission. It must be as easy as giving it.' },
  { id: 'policy-grievance', title: 'Tells people how to complain', weight: 2, law: 'Section 13',
    pattern: /grievance|complaint/i,
    fix: 'Explain how people can complain to you and how quickly you will reply.' },
  { id: 'policy-board', title: 'Mentions complaining to the government', weight: 2, law: 'Section 5(1)(iii)',
    pattern: /data protection board/i,
    fix: 'Tell people they can also complain to India’s Data Protection Board, and how.' },
  { id: 'policy-contact', title: 'Names a person to contact about data', weight: 2, law: 'Section 8(9), Rule 9',
    site: /data protection officer|grievance officer|privacy officer|\bdpo\b|\b(privacy|dpo|grievance|dataprotection|data\.protection)[\w.+-]*@[\w-]+\.[a-z]/i,
    pattern: /(data protection officer|grievance officer|privacy (officer|team)|\bdpo\b|(privacy|dpo|grievance|data)[\w.+-]*@[\w-]+\.[\w.]+|contact (us|our)[\s\S]{0,120}@[\w-]+\.[a-z]{2,})/i,
    fix: 'Share the name and contact of the person who answers questions about people’s details.' },
  { id: 'policy-timeline', title: 'Says how quickly complaints are answered', weight: 1, law: 'Rule 14(3)',
    // One sentence that names complaints, a reply and a time, not "returns within 7 days".
    pattern: { test: (text) => sentences(text).some((s) => /grievance|complaint|request/i.test(s)
      && /respond|response|resolv|redress|address|repl|answer|acknowledg|dispos|handl/i.test(s) && WITHIN_RE.test(s)) },
    fix: 'Say how many days you take to answer complaints and requests. The law allows up to 90 days.' },
  { id: 'policy-nominate', title: 'Tells people they can name someone to act for them', weight: 1, law: 'Section 14, Rule 14(4)',
    // About naming a person to act for you, not an award nomination.
    pattern: { test: (text) => sentences(text).some((s) => /nominat/i.test(s) && /\b(person|individual|someone|another|behalf|rights?|death|incapacity)\b/i.test(s)) },
    fix: 'Tell people they can name another person to use their data rights for them, for example if they fall ill.' },
  { id: 'policy-retention', title: 'Says how long you keep the details', weight: 1, law: 'Section 8(7)',
    pattern: /retain|retention|how long|storage period/i,
    fix: 'Say how long you keep people’s details and when you delete them.' },
  { id: 'policy-sharing', title: 'Says who you share the details with', weight: 1, law: 'Section 8(2)',
    pattern: /third[- ]part(y|ies)|service providers|we (may )?(share|disclose)/i,
    fix: 'Name the companies and partners you share people’s details with.' },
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
  const notReadDetail = readable ? 'We could not find this in your privacy policy.'
    : timedOut ? 'Your privacy policy page took too long to open, so this needs a person to check.' : 'We could not find a privacy policy to read.';

  add('Privacy policy', 'policy-exists', 'Has a privacy policy page', 5,
    readable ? 'pass' : notRead,
    readable ? `Found at ${policy.url}` : isPdf ? 'Your privacy policy is a PDF file, which we cannot read automatically.'
      : timedOut ? 'Your privacy policy page took too long to open.' : 'We could not find a privacy policy page.',
    { fix: 'Put a simple privacy policy on its own web page and link to it from every page.', law: 'Section 5, Rule 3', effort: 'project' });

  const siteText = allPages.map((p) => p.text).join(' ');
  for (const topic of POLICY_TOPICS) {
    const inPolicy = !readable ? null : topic.check ? topic.check(policyText) : topic.pattern.test(policyText) ? 'pass' : 'fail';
    const onSite = Boolean(topic.site) && topic.site.test(siteText);
    const status = inPolicy === 'pass' ? 'pass' : onSite ? 'pass' : inPolicy || notRead;
    add('Privacy policy', topic.id, topic.title, topic.weight, status,
      inPolicy === 'pass' ? 'Found in your privacy policy. Worth a quick check that it is complete.'
        : onSite ? 'Found on your website.' : inPolicy === 'review' ? topic.reviewDetail : notReadDetail,
      { fix: topic.fix, law: topic.law });
  }

  // Written for DPDP, or for the old IT Rules?
  const mentionsDpdp = /digital personal data protection|\bdpdp\b/i.test(policyText);
  const mentionsOld = /information technology \(reasonable security|spdi|sensitive personal data or information|rules,? 2011/i.test(policyText);
  add('Privacy policy', 'policy-dpdp', 'Updated for the new law (DPDP Act)', 3,
    mentionsDpdp ? 'pass' : readable ? 'fail' : notRead,
    mentionsDpdp ? 'Your policy mentions the DPDP Act.'
      : mentionsOld ? 'Your policy follows the old 2011 rules, not the new DPDP Act. It is out of date.'
        : readable ? 'Your policy does not mention the DPDP Act.' : notReadDetail,
    { fix: 'Rewrite your privacy policy for the new DPDP Act.', law: 'Section 5, Rule 3', effort: 'project' });

  const year = policyYear(policyText);
  add('Privacy policy', 'policy-date', 'Policy updated recently', 1,
    !readable ? (unchecked ? 'review' : 'na') : year === null ? 'review' : year >= 2025 ? 'pass' : 'fail',
    !readable ? notReadDetail : year === null ? 'Your policy does not show when it was last updated.'
      : year >= 2025 ? `Last updated in ${year}.` : `Last updated in ${year}, before the new rules came out in November 2025.`,
    { fix: 'Review your policy and show a "last updated" date.', law: 'Rule 3' });

  if (readable) {
    const { words, perSentence } = readability(policyText);
    const hard = words > 6000 || perSentence > 32;
    add('Privacy policy', 'policy-plain', 'Easy to read', 1, hard ? 'review' : 'pass',
      `${words.toLocaleString('en-IN')} words, about ${perSentence} words per sentence.${hard ? ' Most people will find this hard to read.' : ''}`,
      { fix: 'Use shorter sentences and add a one-page summary in simple words.', law: 'Rule 3(a)' });
  }

  const languages = allPages.flatMap((p) => p.languages || []);
  add('Privacy policy', 'languages', 'Offered in Indian languages', 1, languages.length ? 'pass' : 'review',
    languages.length ? `Language options found: ${[...new Set(languages)].slice(0, 5).join(', ')}.`
      : 'We saw no way to read your site in an Indian language other than English.',
    { fix: 'Let people read your privacy policy in Indian languages, not only English.', law: 'Section 5(3)', effort: 'project' });

  add('Privacy policy', 'policy-linked', 'Home page links to the privacy policy', 2,
    home.links.some((l) => LINK_PATTERNS.privacy.test(`${l.text} ${l.href}`)) ? 'pass' : 'fail',
    'We looked for a privacy policy link on your home page.',
    { fix: 'Add a "Privacy Policy" link at the bottom of every page.', law: 'Section 5' });

  // ---------- Consent and cookies ----------
  const trackers = TRACKERS.filter(([, pattern]) => requests.some((r) => pattern.test(r))).map(([name]) => name);
  const trackingCookieList = trackingCookies(cookies);
  const tracked = trackers.length > 0 || trackingCookieList.length > 0;
  const consentTools = CONSENT_TOOLS.filter(([, pattern]) => requests.some((r) => pattern.test(r))).map(([name]) => name);
  const deniedByDefault = consentModeDenied(requests) && trackingCookieList.length === 0;

  add('Cookies and tracking', 'trackers-before-consent', 'No tracking before visitors agree', 5,
    !tracked ? 'pass' : deniedByDefault ? 'review' : 'fail',
    !tracked ? 'We saw no tracking tools start before visitors agree.'
      : deniedByDefault ? `${trackers.join(', ')} start straight away, but seem to wait for the visitor to agree. Worth confirming nothing is collected before that.`
        : `These start tracking before visitors agree: ${[...trackers, ...(trackingCookieList.length ? [`cookies ${trackingCookieList.slice(0, 6).join(', ')}`] : [])].join('; ')}.`,
    { fix: 'Stop analytics and ad tools from running until the visitor clicks "Accept".', law: 'Section 6(1)' });

  const buttons = (home.banner?.buttons || []).join(' | ');
  // Rule 3: saying no must be as easy as saying yes, so a one-click reject passes and a
  // settings button alone needs a look. A banner with only "OK" is fine if nothing tracks.
  const oneClick = /reject|decline|deny|refuse|disagree|necessary only|only (necessary|essential|required)|(essential|required|necessary) (cookies )?only|no,? thanks|do not accept|don't accept/i.test(buttons);
  const settingsOnly = /manage|preferences|settings|customi[sz]e|options|choices/i.test(buttons);
  const bannerStatus = home.banner ? (oneClick ? 'pass' : settingsOnly || !tracked ? 'review' : 'fail')
    : consentTools.length ? 'review' : tracked ? 'fail' : 'na';
  add('Cookies and tracking', 'consent-banner', 'Cookie banner that lets visitors say no', 3, bannerStatus,
    home.banner ? (oneClick ? 'Your cookie banner lets visitors say no in one click.'
      : settingsOnly ? 'Your cookie banner has settings, but no one-click "Reject" button. Saying no should be as easy as saying yes.'
        : tracked ? 'Your cookie banner has no way to say no.' : 'Your cookie banner only has an "OK" button. That is fine only if you use no tracking cookies.')
      : consentTools.length ? `${consentTools.join(', ')} is set up, but we could not see its banner. Check that it shows and lets visitors say no.`
        : tracked ? 'Your site tracks visitors but shows no cookie banner.' : 'We saw no tracking, so you may not need a banner.',
    { fix: 'Show a cookie banner where saying no is as easy as saying yes.', law: 'Section 6(1) and 6(4)' });

  const own = siteOf(new URL(home.url).hostname);
  const thirdParties = [...new Set(requests.map((r) => { try { return siteOf(new URL(r).hostname); } catch { return null; } })
    .filter((s) => s && s !== own))];
  add('Cookies and tracking', 'third-parties', 'Few outside companies get visitor data', 1,
    thirdParties.length > 12 ? 'review' : 'pass',
    `Your home page sends visitor data to ${thirdParties.length} outside companies${thirdParties.length ? `: ${thirdParties.slice(0, 8).join(', ')}${thirdParties.length > 8 ? '…' : ''}` : ''}.`,
    { fix: 'Remove tools you no longer use, and have a contract with each one you keep.', law: 'Section 8(2)', effort: 'project' });

  // ---------- Forms and data collection ----------
  const allForms = allPages.flatMap((p) => p.forms.map((f) => ({ ...f, page: p.url })));
  if (!allForms.length) {
    add('Forms', 'forms', 'Forms ask for permission', 4, 'review',
      'We found no forms on the pages we checked. Pop-up and sign-up forms need a person to check.',
      { fix: 'Make sure every form says why you need the details and asks for permission.', law: 'Sections 5 and 6' });
  } else {
    const noNotice = allForms.filter((f) => !f.privacyMention);
    add('Forms', 'form-notice', 'Forms explain how details are used', 4,
      noNotice.length ? 'fail' : 'pass',
      noNotice.length ? `${noNotice.length} of ${allForms.length} forms do not say how the details will be used. For example: ${noNotice[0].page}` : `Checked ${allForms.length} forms.`,
      { fix: 'Next to each Submit button, say why you need the details and link to your privacy policy.', law: 'Section 5(1)' });
    const noBox = allForms.filter((f) => !f.checkboxes);
    add('Forms', 'form-consent', 'Forms have a tick box to agree', 3,
      noBox.length ? 'review' : 'pass',
      noBox.length ? `${noBox.length} of ${allForms.length} forms have no tick box to agree. This is fine only in some cases.` : 'Every form has a tick box.',
      { fix: 'Add an empty tick box to agree, especially for marketing messages.', law: 'Section 6(1)' });
    const preChecked = allForms.filter((f) => f.preChecked);
    add('Forms', 'form-prechecked', 'No boxes ticked in advance', 3,
      preChecked.length ? 'fail' : 'pass',
      preChecked.length ? `Boxes already ticked on ${preChecked[0].page}` : 'No boxes are ticked in advance.',
      { fix: 'Leave all tick boxes empty so people choose for themselves.', law: 'Section 6(1)' });
    const sensitive = [...new Set(allForms.flatMap((f) => f.sensitive || []))];
    const longForms = allForms.filter((f) => f.personalFields > 6);
    add('Forms', 'form-minimal', 'Asks only for details you need', 3,
      sensitive.length ? 'review' : longForms.length ? 'review' : 'pass',
      sensitive.length ? `Your forms ask for ${sensitive.join(', ')}. Make sure you really need each one.`
        : longForms.length ? `A form asks for ${longForms[0].personalFields} personal details on ${longForms[0].page}.`
          : 'Your forms ask only for a few details.',
      { fix: 'Remove fields you do not need. Ask for ID numbers only when you really have to.', law: 'Section 6(1)', effort: 'project' });
  }

  const widgets = WIDGETS.filter(([, pattern]) => evidence.some((e) => pattern.test(e))).map(([name]) => name);
  if (widgets.length) {
    add('Forms', 'widgets', 'Chat boxes explain how details are used', 2, 'review',
      `These tools collect people’s details outside your own forms: ${widgets.join(', ')}. Check that each one explains this and that your privacy policy names it.`,
      { fix: 'Add a short note to each chat box about how details are used, and name these tools in your privacy policy.', law: 'Sections 5, 6 and 8(2)' });
  }

  // ---------- User rights ----------
  const rightsText = allPages.map((p) => p.text).join(' ');
  const hasRoute = Boolean(pages.rights)
    || /(data|privacy|erasure|deletion) request|delete (my|your) (account|data)|grievance (officer|redressal)/i.test(rightsText);
  add("People's rights", 'rights-route', 'An easy way to ask about their details', 3,
    hasRoute ? 'pass' : unloaded.length ? 'review' : 'fail',
    hasRoute ? 'Your site tells people how to ask about or complain about their details.'
      : unloaded.length ? 'Some pages took too long to open, so we could not check this.'
        : 'We found no way for people to ask to see or delete their details, or to complain.',
    { fix: 'Add a form or email address where people can ask to see, correct or delete their details, or complain.', law: 'Sections 11–14, Rule 14', effort: 'project' });

  // ---------- Children ----------
  // Title only: body text often names clients or case studies.
  const childHint = /\b(for kids|children's|kids' |school students|play ?school|preschool|toys for|class [1-9]\b|grade [1-9]\b)/i.test(home.title);
  const asksAge = allForms.some((f) => (f.sensitive || []).includes('date of birth'));
  add('Children', 'children', 'Parent’s OK for children under 18', 4,
    childHint ? (tracked && !deniedByDefault ? 'fail' : 'review') : 'na',
    childHint ? (tracked && !deniedByDefault
      ? 'Your site seems to be for children, and it tracks visitors. The law does not allow tracking children or showing them targeted ads.'
      : 'Your site seems to be for children. Check how you get a parent’s OK.')
      : `Your site does not seem to be for children.${asksAge ? ' A form asks for date of birth, so check what happens for under-18s.' : ''}`,
    { fix: 'Get a parent’s OK before collecting a child’s details, and do not track children or show them targeted ads.', law: 'Section 9, Rule 10', penalty: 'children', effort: 'project' });

  // ---------- Security ----------
  const https = home.url.startsWith('https:');
  add('Security', 'https', 'Uses a secure connection (HTTPS)', 5, https ? 'pass' : 'fail',
    https ? 'Your site uses a secure connection.' : 'Your site does not use a secure connection.',
    { fix: 'Ask your web team to switch the whole site to HTTPS.', law: 'Section 8(5), Rule 6', penalty: 'security' });
  const missing = [
    ['strict-transport-security', 'HSTS'], ['content-security-policy', 'Content-Security-Policy'],
    ['x-content-type-options', 'X-Content-Type-Options'],
  ].filter(([header]) => !home.headers[header]).map(([, name]) => name);
  add('Security', 'headers', 'Basic security settings', 1,
    missing.length ? 'review' : 'pass',
    missing.length ? `Some basic security settings are missing (${missing.join(', ')}).` : 'The basic security settings are in place.',
    { fix: 'Ask your web team to add the missing security settings.', law: 'Section 8(5), Rule 6', penalty: 'security' });
  const host = new URL(home.url).hostname.replace(/^www\./, '');
  const weak = cookies.filter((c) => c.domain.replace(/^\./, '').endsWith(host) && !c.secure);
  add('Security', 'secure-cookies', 'Cookies are protected', 1,
    weak.length ? 'review' : cookies.length ? 'pass' : 'na',
    weak.length ? `Some cookies are not protected: ${weak.slice(0, 6).map((c) => c.name).join(', ')}.` : 'No problems seen.',
    { fix: 'Ask your web team to mark these cookies as "Secure".', law: 'Section 8(5), Rule 6', penalty: 'security' });

  return summarise({
    requestedUrl, home, pages, unloaded, findings,
    evidence: evidenceOf({ home, requests, cookies, allForms, own }),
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

// The raw evidence behind the findings, for the technical report. Cookie values are never
// kept: only names and settings. Nothing here is sent to the visitor's browser.
const HEADERS = ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy'];
function evidenceOf({ home, requests, cookies, allForms, own }) {
  const sites = new Map();
  for (const url of requests) {
    let host;
    try { host = new URL(url).hostname; } catch { continue; }
    if (!host || siteOf(host) === own) continue;
    const entry = sites.get(host) || { host, requests: 0, names: new Set() };
    for (const name of trackerNames([url])) entry.names.add(name);
    entry.requests += 1;
    sites.set(host, entry);
  }
  const hosts = [...sites.values()].map(({ host, requests: count, names }) => ({ host, requests: count, tracker: [...names].join(', ') }));
  return {
    hosts: hosts.sort((a, b) => Boolean(b.tracker) - Boolean(a.tracker) || b.requests - a.requests).slice(0, 40),
    cookies: cookies.slice(0, 40).map((c) => ({
      name: String(c.name).slice(0, 80), domain: c.domain, secure: Boolean(c.secure), httpOnly: Boolean(c.httpOnly), sameSite: c.sameSite || '',
      days: c.expires > 0 ? Math.max(0, Math.round((c.expires - Date.now() / 1000) / 86_400)) : null,
      // Known by its name, or set by a tracker's own site.
      tracking: TRACKING_COOKIES.test(c.name) || isTracker(`https://${String(c.domain).replace(/^\./, '')}/`),
    })),
    headers: HEADERS.map((name) => ({ name, value: String(home.headers[name] || '').slice(0, 160) })),
    forms: allForms.slice(0, 20).map(({ page, personalFields, sensitive = [], checkboxes, preChecked, privacyMention }) =>
      ({ page, personalFields, sensitive, checkboxes, preChecked, privacyMention: Boolean(privacyMention) })),
    bannerButtons: home.banner ? (home.banner.buttons || []).filter(Boolean).map((b) => b.slice(0, 60)).slice(0, 10) : null,
  };
}

// Plain phrases for the one-line verdict, most serious first.
const VERDICT = {
  'policy-exists': 'has no privacy policy we could read',
  https: 'does not use a secure connection',
  'trackers-before-consent': 'starts tracking visitors before they agree',
  'form-notice': 'has forms that do not say how details are used',
  'consent-banner': 'does not let visitors say no to cookies',
  'form-prechecked': 'has boxes ticked in advance',
  'rights-route': 'gives people no clear way to access or delete their data',
  'policy-dpdp': 'has a privacy policy not yet updated for the new law',
  'policy-withdraw': 'does not tell people how to take back their permission',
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
      ? 'No big problems. A few things need a person to check.'
      : 'Everything we can check from outside looks good.';
  }
  return `Your website ${phrases.join(' and ')}.`;
}

const TITLES = {
  A: 'Well prepared for the DPDP Act',
  B: 'A good start, a few things to fix',
  C: 'Partly ready, some work to do',
  D: 'Not ready yet',
  F: 'Not ready: most basics are missing',
};

function summarise({ requestedUrl, home, pages, unloaded, findings, facts, evidence }) {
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
    rulesVersion: RULES.version,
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
    evidence,
    findings,
  };
}
