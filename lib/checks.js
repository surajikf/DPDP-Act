// Turns collected evidence into findings, scores and a fix plan.
// Pure functions, no network. Legal references are a guide for a reviewer,
// not legal advice: have counsel confirm them before publishing.

import { companyOf } from './companies.js';
import { beforeRules, boardIn, complaintIn, contactIn, dateText, inIndianLanguage, policyDate, PRIVACY_WORDS, retentionIn, rightsIn, sharingIn, withdrawIn } from './policy-text.js';

export const LINK_PATTERNS = {
  privacy: new RegExp(`${PRIVACY_WORDS}|data protection`, 'i'),
  contact: /contact/i,
  cookies: /cookie (policy|notice)/i,
  rights: /grievance|data (request|deletion|rights)|delete (my )?(account|data)/i,
};

// A tool is named only when the page really loads something from it. The patterns look at the host and
// path of an address: a word in someone else's address, such as "video-intercom", is not a sign.
const from = (...hosts) => new RegExp(`^https?://([\\w-]+\\.)*(${hosts.map((h) => h.replace(/\./g, '\\.')).join('|')})`, 'i');
function address(url) {
  const [path] = String(url).split(/[?#]/);
  // Google uses one file for Analytics and for Ads. Only its id tells them apart.
  const id = /\/gtag\/js$/.test(path) ? /[?&]id=([\w-]+)/.exec(url)?.[1] : '';
  return id ? `${path}?id=${id}` : path;
}
const seenIn = (tools, urls) => { const all = urls.map(address); return tools.filter(([, pattern]) => all.some((a) => pattern.test(a))).map(([name]) => name); };

const TRACKERS = [
  ['Google Analytics', /google-analytics\.com|analytics\.google\.com|googletagmanager\.com\/gtag(?!\/js\?id=(AW|DC)-)/],
  ['Google Tag Manager', /googletagmanager\.com\/gtm/],
  ['Google Ads', /googletagmanager\.com\/gtag\/js\?id=(AW|DC)-|doubleclick\.net|googleadservices\.com|googlesyndication\.com/],
  ['Meta (Facebook) Pixel', /connect\.facebook\.net|facebook\.com\/tr/],
  ['LinkedIn Insight', /snap\.licdn\.com|px\.ads\.linkedin\.com/],
  ['Microsoft Clarity', /clarity\.ms/],
  ['Microsoft Ads', /bat\.bing\.com/],
  ['Hotjar', /hotjar\.(com|io)/],
  ['X (Twitter) Ads', /static\.ads-twitter\.com|analytics\.twitter\.com/],
  ['TikTok Pixel', /analytics\.tiktok\.com/],
  ['HubSpot', /hs-analytics\.net|hs-scripts\.com/],
  ['Mixpanel', /mixpanel\.com|mxpnl\.com/],
  ['CleverTap', /clevertap\.com|clevertap-prod|wzrkt\.com/],
  ['MoEngage', /moengage\.com/],
  ['WebEngage', /webengage\.(com|co)/],
];

// Consent management platforms: their presence means someone has thought about consent.
const CONSENT_TOOLS = [
  ['Cookiebot', from('cookiebot.com/', 'cookiebot.eu/')], ['OneTrust', from('cookielaw.org/', 'onetrust.com/', 'cookiepro.com/')], ['CookieYes', /^https?:\/\/([\w-]+\.)*cookieyes\.com\/|\/plugins\/cookie-law-info\//],
  ['Usercentrics', from('usercentrics.eu/', 'usercentrics.com/')], ['iubenda', from('iubenda.com/')], ['Didomi', from('didomi.io/', 'privacy-center.org/')],
  ['Termly', from('termly.io/')], ['Osano', from('osano.com/')], ['TrustArc', from('trustarc.com/', 'truste.com/')],
  ['Complianz', /\/plugins\/complianz/], ['Quantcast Choice', /cmp\.quantcast|quantcast\.mgr/],
  ['consentmanager', from('consentmanager.net/')], ['CookieScript', from('cookie-script.com/')], ['Klaro', /\/klaro(-[\w-]+)?(\.min)?\.js$|^https?:\/\/([\w-]+\.)*kiprotect\.com\//],
];

// Third-party tools that collect personal data outside the site's own forms.
const LINKED_WIDGETS = [ // a link to one of these is the form or the chat itself
  ['HubSpot form', from('hsforms.net/', 'hsforms.com/')], ['Google Form', from('docs.google.com/forms/', 'forms.gle/')],
  ['Typeform', from('typeform.com/to/', 'embed.typeform.com/')], ['Zoho Forms', from('forms.zoho.', 'forms.zohopublic.')], ['Jotform', from('form.jotform.com/', 'jotform.com/\\d', 'jotform.com/jsform')],
  ['Tally form', from('tally.so/r/', 'tally.so/embed', 'tally.so/widgets')], ['Microsoft Forms', from('forms.office.com/', 'forms.cloud.microsoft/')],
  ['WhatsApp chat', from('wa.me/', 'api.whatsapp.com/', 'whatsapp.com/send')],
];
const LOADED_WIDGETS = [ // these count only when the page loads them
  ['WhatsApp business tool', from('interakt.shop/', 'interakt.ai/', 'gallabox.com/', 'wati.io/', 'aisensy.com/')],
  ['Tawk.to chat', from('tawk.to/')], ['Intercom chat', from('intercom.io/', 'intercomcdn.com/')], ['Crisp chat', from('crisp.chat/')],
  ['Zendesk chat', from('zopim.com/', 'zdassets.com/')], ['Freshchat', from('freshchat.com/')], ['Drift chat', from('driftt.com/', 'drift.com/')],
  ['LiveChat', from('livechatinc.com/')],
];

export const isTracker = (url) => TRACKERS.some(([, pattern]) => pattern.test(address(url)));
// Friendly names of the trackers seen in a list of request URLs.
export const trackerNames = (urls) => seenIn(TRACKERS, urls);

const TRACKING_COOKIES = /^(_ga|_gid|_gcl|_fbp|_fbc|_hj|_clck|_clsk|li_|_uetsid|_uetvid|__hstc|hubspotutk|mp_)/i;
export const trackingCookies = (cookies) => cookies.map((c) => c.name).filter((n) => TRACKING_COOKIES.test(n));

// Maximum penalty bands in the Schedule to the DPDP Act, 2023.
export const PENALTY = {
  security: { crore: 250, label: 'Up to ₹250 crore: for not keeping data safe' },
  children: { crore: 200, label: "Up to ₹200 crore: for misusing children's data" },
  general: { crore: 50, label: 'Up to ₹50 crore: for breaking other rules of the Act' },
};

export const AREAS = ['Privacy policy', 'Cookies and tracking', 'Forms', "People's rights", 'Children', 'Security'];

// What a cookie box offers, and the words of the old law. Also used to take the pictures for the reports.
export const SAY_NO = /reject|decline|deny|refuse|disagree|necessary only|only (necessary|essential|required)|(essential|required|necessary) (cookies )?only|(accept|allow|use) (the )?(strictly )?(necessary|essential|required)|without accepting|no,? thanks|do not (accept|allow)|don['’]t (accept|allow)/i;
export const COOKIE_SETTINGS = /manage|preferences|settings|customi[sz]e|options|choices/i;
export const OLD_LAW = /information technology \(reasonable security|spdi|sensitive personal data or information|rules,? 2011/i;
export const NEW_LAW = /digital personal data protection|\bdpdpa?\b|डीपीडीपी|डिजिटल (व्यक्तिगत|वैयक्तिक) डेटा संरक्षण/i;

// The version of these rules, saved with each check. When a rule changes, add the check ids
// under the new version so a re-check does not report our change as a change on the site.
export const RULES = {
  version: 3,
  changed: {
    2: ['consent-banner', 'policy-data', 'policy-purpose', 'policy-contact', 'children'],
    3: ['policy-exists', 'policy-linked', 'policy-rights', 'policy-withdraw', 'policy-grievance', 'policy-board', 'policy-contact', 'policy-retention', 'policy-sharing', 'policy-date', 'languages',
      'trackers-before-consent', 'consent-banner', 'third-parties', 'form-notice', 'form-consent', 'form-minimal', 'widgets', 'rights-route', 'children'],
  },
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
    check: rightsIn,
    reviewDetail: 'Your policy mentions some of these rights, but not clearly all three: seeing, correcting and deleting details.',
    fix: 'Explain how people can see, correct, update or delete their details.' },
  { id: 'policy-withdraw', title: 'Tells people how to take back their permission', weight: 3, law: 'Section 6(4), Rule 3',
    check: withdrawIn,
    fix: 'Tell people how to take back their permission. It must be as easy as giving it.' },
  { id: 'policy-grievance', title: 'Tells people how to complain', weight: 2, law: 'Section 13',
    check: complaintIn,
    fix: 'Explain how people can complain to you and how quickly you will reply.' },
  { id: 'policy-board', title: 'Mentions complaining to the government', weight: 2, law: 'Section 5(1)(iii)',
    check: boardIn,
    reviewDetail: 'Your policy names the Data Protection Board, but does not say that people can complain to it.',
    fix: 'Tell people they can also complain to India’s Data Protection Board, and how.' },
  { id: 'policy-contact', title: 'Names a person to contact about data', weight: 2, law: 'Section 8(9), Rule 9',
    site: /data protection officer|grievance officer|privacy officer|\bdpo\b|\b(privacy|dpo|grievance|dataprotection|data\.protection)[\w.+-]*@[\w-]+\.[a-z]/i,
    check: contactIn,
    fix: 'Share the name and contact of the person who answers questions about people’s details.' },
  { id: 'policy-timeline', title: 'Says how quickly complaints are answered', weight: 1, law: 'Rule 14(3)',
    // One sentence that names complaints, a reply and a time, not "returns within 7 days".
    pattern: { test: (text) => sentences(text).some((s) => /grievance|complaint|request/i.test(s)
      && /respond|response|resolv|redress|address|repl|answer|acknowledg|dispos|handl/i.test(s) && WITHIN_RE.test(s)) },
    fix: 'Say how many days you take to answer complaints and requests. The law allows up to 90 days.' },
  { id: 'policy-nominate', title: 'Tells people they can name someone to act for them', weight: 1, law: 'Section 14, Rule 14(4)',
    // About naming a person to act for you, not an award nomination.
    pattern: { test: (text) => sentences(text).some((s) => /nominat/i.test(s) && /\b(person|individual|someone|another|behalf|rights?|death|incapacity)\b/i.test(s)) },
    fix: 'Tell people they can name another person to use their data rights for them after death or in serious illness.' },
  { id: 'policy-retention', title: 'Says how long you keep the details', weight: 1, law: 'Section 8(7)',
    check: retentionIn,
    reviewDetail: 'Your policy mentions keeping details, but does not clearly say for how long.',
    fix: 'Say how long you keep people’s details and when you delete them.' },
  { id: 'policy-sharing', title: 'Says who you share the details with', weight: 1, law: 'Section 11(1)(b)',
    check: sharingIn,
    reviewDetail: 'Your policy mentions sharing details, but does not clearly say with whom.',
    fix: 'Name the companies and partners you share people’s details with.' },
];

const WEIGHT_VALUE = { pass: 1, review: 0.5, fail: 0 };
const SEVERITY = (weight) => (weight >= 5 ? 'critical' : weight >= 3 ? 'high' : weight >= 2 ? 'medium' : 'low');

// What we could not look at (unknown) counts neither for nor against a website.
export function scoreOf(findings) {
  let got = 0;
  let total = 0;
  for (const f of findings) {
    if (!(f.status in WEIGHT_VALUE) || f.unknown) continue;
    got += WEIGHT_VALUE[f.status] * f.weight;
    total += f.weight;
  }
  return total ? Math.round((got / total) * 100) : null;
}

// The score of one area, or null when it cannot be known. Without having read the policy, the few points
// around it say nothing about the policy itself.
export const policyUnread = (findings) => findings.some((f) => f.id === 'policy-dpdp' && f.unknown);
export function areaScore(findings, name) {
  return name === 'Privacy policy' && policyUnread(findings) ? null : scoreOf(findings.filter((f) => f.area === name));
}
// A website whose policy we could not read is never called "well prepared".
const MOST_UNREAD = 84;
const totalOf = (findings) => { const score = scoreOf(findings); return score !== null && policyUnread(findings) ? Math.min(score, MOST_UNREAD) : score; };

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

// How many things there are to fix. The visitor is told only the number: the fixes themselves
// are for the sales call.
export function fixCount(findings) {
  const { now, soon } = actionPlan(findings);
  return now.length + soon.length;
}

// example.co.in -> example.co.in, www.shop.example.com -> example.com
export function siteOf(hostname) {
  const parts = hostname.toLowerCase().split('.');
  const twoPart = /^(co|com|net|org|gov|ac|edu|res|gen|firm|ind|nic|or|ne|go)\.[a-z]{2}$/.test(parts.slice(-2).join('.'));
  return parts.slice(twoPart ? -3 : -2).join('.');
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
  const add = (area, id, title, weight, status, detail, { fix = '', law = '', penalty = 'general', effort = 'quick', unknown = false } = {}) =>
    findings.push({
      area, id, title, weight, status, detail, law, effort,
      severity: SEVERITY(weight),
      penalty: PENALTY[penalty].label,
      penaltyCrore: PENALTY[penalty].crore,
      fix: status === 'pass' || status === 'na' ? '' : fix,
      ...(unknown && status === 'review' && { unknown: true }),
    });

  const allPages = [home, ...Object.values(pages)];
  const allLinks = allPages.flatMap((p) => p.links.map((l) => l.href));
  const allFrames = allPages.flatMap((p) => p.frames || []);
  const loaded = [...requests, ...allFrames];

  // ---------- Privacy notice ----------
  const policy = pages.privacy;
  const linked = home.links.some((l) => LINK_PATTERNS.privacy.test(`${l.text} ${l.href}`));
  const isPdf = /pdf/i.test(policy?.contentType || '');
  // A page that timed out or refused our checker is not proof that something is missing.
  const notOpened = !policy && unloaded.includes('privacy') && linked;
  const isPolicy = Boolean(policy) && !isPdf && policy.text.length > 400 && policy.url !== home.url;
  // Our checks read English. A policy in Hindi or another Indian language is there, but a person has to read it.
  const local = isPolicy && inIndianLanguage(policy.text) && (linked || LINK_PATTERNS.privacy.test(`${policy.title} ${policy.text}`));
  const readable = isPolicy && !local && /privacy|personal (data|information)/i.test(policy.text);
  // The words are in a file or a frame inside the page.
  const embedded = Boolean(policy) && !isPdf && !readable && !local && (policy.frames || []).some((f) => /\.pdf($|[?#])|docs\.google\.com\/(document|viewer|gview)|drive\.google\.com\/file|app\.termly\.io|iubenda\.com\/privacy-policy/i.test(f));
  const unread = isPdf || notOpened || embedded || local;
  const policyText = readable || local ? policy.text : '';
  const notRead = unread ? 'review' : 'fail';
  const why = isPdf ? 'Your privacy policy is a PDF file, which we cannot read automatically.'
    : embedded ? 'Your privacy policy is a file shown inside the page, which we cannot read automatically.'
      : local ? 'Your privacy policy is in an Indian language, which we cannot read automatically.'
        : 'Your home page links to a privacy policy, but the page did not open for our checker.';
  const notReadDetail = readable ? 'We could not find this in your privacy policy.'
    : unread ? `${why} A person needs to check this.` : 'We could not find a privacy policy to read.';

  add('Privacy policy', 'policy-exists', 'Has a privacy policy page', 5,
    readable || local ? 'pass' : notRead,
    readable ? `Found at ${policy.url}` : local ? `Found at ${policy.url}, in an Indian language.` : unread ? why
      : policy && linked ? 'Your privacy policy link opens a page, but we found no policy text on it.' : 'We could not find a privacy policy page.',
    { fix: 'Put a simple privacy policy on its own web page and link to it from every page.', law: 'Section 5, Rule 3', effort: 'project', unknown: true });

  const siteText = allPages.map((p) => p.text).join(' ');
  for (const topic of POLICY_TOPICS) {
    const read = !policyText ? null : topic.check ? topic.check(policyText) : topic.pattern.test(policyText) ? 'pass' : 'fail';
    // In another language, not finding the English words proves nothing.
    const inPolicy = local && read !== 'pass' ? null : read;
    const onSite = Boolean(topic.site) && topic.site.test(siteText);
    const status = inPolicy === 'pass' ? 'pass' : onSite ? 'pass' : inPolicy || notRead;
    add('Privacy policy', topic.id, topic.title, topic.weight, status,
      inPolicy === 'pass' ? 'Found in your privacy policy. Worth a quick check that it is complete.'
        : onSite ? 'Found on your website.' : inPolicy === 'review' ? topic.reviewDetail : notReadDetail,
      { fix: topic.fix, law: topic.law, unknown: inPolicy === null });
  }

  // Written for DPDP, or for the old IT Rules?
  const mentionsDpdp = NEW_LAW.test(policyText);
  const mentionsOld = OLD_LAW.test(policyText);
  add('Privacy policy', 'policy-dpdp', 'Updated for the new law (DPDP Act)', 3,
    mentionsDpdp ? 'pass' : readable ? 'fail' : notRead,
    mentionsDpdp ? 'Your policy mentions the DPDP Act.'
      : mentionsOld ? 'Your policy follows the old 2011 rules, not the new DPDP Act. It is out of date.'
        : readable ? 'Your policy does not mention the DPDP Act.' : notReadDetail,
    { fix: 'Rewrite your privacy policy for the new DPDP Act.', law: 'Section 5, Rule 3', effort: 'project', unknown: true });

  const dated = policyDate(policyText);
  const old = dated && beforeRules(dated);
  add('Privacy policy', 'policy-date', 'Policy updated recently', 1,
    dated ? (old === null ? 'review' : old ? 'fail' : 'pass') : readable ? 'review' : unread ? 'review' : 'na',
    !dated ? (readable ? 'Your policy does not show when it was last updated.' : notReadDetail)
      : old === null ? 'Last updated in 2025. The new rules came out in November 2025, so check that the update was after that.'
        : old ? `Last updated in ${dateText(dated)}, before the new rules came out in November 2025.` : `Last updated in ${dateText(dated)}.`,
    { fix: 'Review your policy and show a "last updated" date.', law: 'Rule 3', unknown: !dated && !readable });

  if (readable) {
    const { words, perSentence } = readability(policyText);
    const hard = words > 6000 || perSentence > 32;
    add('Privacy policy', 'policy-plain', 'Easy to read', 1, hard ? 'review' : 'pass',
      `${words.toLocaleString('en-IN')} words, about ${perSentence} words per sentence.${hard ? ' Most people will find this hard to read.' : ''}`,
      { fix: 'Use shorter sentences and add a one-page summary in simple words.', law: 'Rule 3(a)' });
  }

  const languages = allPages.flatMap((p) => p.languages || []);
  const inLanguage = languages.length > 0 || local;
  add('Privacy policy', 'languages', 'Offered in Indian languages', 1, inLanguage ? 'pass' : 'review',
    languages.length ? `Language options found: ${[...new Set(languages)].slice(0, 5).join(', ')}.`
      : local ? 'Your privacy policy is in an Indian language.' : 'We saw no way to read your site in an Indian language other than English.',
    { fix: 'Let people read your privacy policy in Indian languages, not only English.', law: 'Section 5(3)', effort: 'project' });

  add('Privacy policy', 'policy-linked', 'Home page links to the privacy policy', 2,
    linked ? 'pass' : 'fail',
    linked ? 'Your home page links to a privacy policy.' : 'We looked for a privacy policy link on your home page and did not find one.',
    { fix: 'Add a "Privacy Policy" link at the bottom of every page.', law: 'Rule 9, Rule 14(1)' });

  // ---------- Consent and cookies ----------
  const trackers = trackerNames(requests);
  const trackingCookieList = trackingCookies(cookies);
  const tracked = trackers.length > 0 || trackingCookieList.length > 0;
  const consentTools = seenIn(CONSENT_TOOLS, requests);
  // Consent Mode is Google's own. It says nothing about the other tools on the page.
  const googleWaits = consentModeDenied(requests) && trackingCookieList.length === 0;
  const started = googleWaits ? trackers.filter((name) => !/^Google /.test(name)) : trackers;
  const deniedByDefault = googleWaits && !started.length;

  add('Cookies and tracking', 'trackers-before-consent', 'No tracking before visitors agree', 5,
    !tracked ? 'pass' : deniedByDefault ? 'review' : 'fail',
    !tracked ? 'We saw no tracking tools start before visitors agree.'
      : deniedByDefault ? `${trackers.join(', ')} start straight away, but seem to wait for the visitor to agree. Worth confirming nothing is collected before that.`
        : `These start tracking before visitors agree: ${[...started, ...(trackingCookieList.length ? [`cookies ${trackingCookieList.slice(0, 6).join(', ')}`] : [])].join('; ')}.`,
    { fix: 'Stop analytics and ad tools from running until the visitor clicks "Accept".', law: 'Section 6(1)' });

  const buttons = (home.banner?.buttons || []).join(' | ');
  // Rule 3: saying no must be as easy as saying yes, so a one-click reject passes and a
  // settings button alone needs a look. A banner with only "OK" is fine if nothing tracks.
  const oneClick = SAY_NO.test(buttons);
  const settingsOnly = COOKIE_SETTINGS.test(buttons);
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
    .filter((s) => s && s !== own).map(companyOf))];
  add('Cookies and tracking', 'third-parties', 'Few outside companies get visitor data', 1,
    thirdParties.length > 12 ? 'review' : 'pass',
    `Your home page connects to ${thirdParties.length} outside ${thirdParties.length === 1 ? 'company' : 'companies'}${thirdParties.length ? `: ${thirdParties.slice(0, 8).join(', ')}${thirdParties.length > 8 ? '…' : ''}` : ''}.`,
    { fix: 'Remove tools you no longer use, and have a contract with each one you keep.', law: 'Section 8(2)', effort: 'project' });

  // ---------- Forms and data collection ----------
  // The same form at the bottom of every page is one form.
  const allForms = allPages.flatMap((p) => p.forms.map((f) => ({ ...f, page: p.url })))
    .filter((f, i, list) => !f.key || list.findIndex((x) => x.key === f.key) === i);
  if (!allForms.length) {
    add('Forms', 'forms', 'Forms ask for permission', 4, 'review',
      'We found no forms on the pages we checked. Pop-up and sign-up forms need a person to check.',
      { fix: 'Make sure every form says why you need the details and asks for permission.', law: 'Sections 5 and 6', unknown: true });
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

  const widgets = [...seenIn(LINKED_WIDGETS, [...loaded, ...allLinks]), ...seenIn(LOADED_WIDGETS, loaded)];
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
      : unloaded.length ? 'Some pages did not open for our checker, so we could not check this.'
        : 'We found no way for people to ask to see or delete their details, or to complain.',
    { fix: 'Add a form or email address where people can ask to see, correct or delete their details, or complain.', law: 'Sections 11–14, Rule 14', effort: 'project', unknown: true });

  // ---------- Children ----------
  // Title only: body text often names clients or case studies.
  // "Grade 5" alone can be a kind of steel, so a class or grade needs a word about school next to it.
  const childHint = !/\b(hospital|clinic|charity|foundation|trust|ngo)\b/i.test(home.title)
    && (/\b(for kids|for children|children's|kids' |school students|play ?school|preschool|kindergarten|toys for)/i.test(home.title)
      || (/\b(class|grade) ([1-9]|1[0-2])\b/i.test(home.title) && /\b(schools?|students?|tuitions?|cbse|icse|ncert|maths?|syllabus|worksheets?|admissions?|homework|olympiad)\b/i.test(home.title)));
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
      trackers: started.length ? started : trackers,
      trackersWait: deniedByDefault && trackers.length > 0,
      trackingCookies: trackingCookieList.length,
      consentTools,
      widgets,
      thirdParties: thirdParties.length,
      forms: allForms.length,
      banner: Boolean(home.banner),
      policyWords: policyText ? policyText.split(/\s+/).length : 0,
      policyUnread: unread,
      policyDpdp: mentionsDpdp,
      policyYear: dated?.year ?? null,
      policyOld: old,
    },
  });
}

// The raw evidence behind the findings, kept with the check so a question about it can be answered.
// Cookie values are never kept: only names and settings. Nothing here is sent to the visitor's browser.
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
  const score = totalOf(findings) ?? 0;
  const grade = gradeOf(score);

  const areas = AREAS.map((name) => {
    const items = findings.filter((f) => f.area === name && f.status in WEIGHT_VALUE);
    const areaPoints = areaScore(findings, name);
    const worst = topGaps(items, 1)[0];
    return {
      name,
      score: areaPoints,
      passed: items.filter((f) => f.status === 'pass').length,
      total: items.length,
      label: areaPoints >= 85 ? 'Strong' : areaPoints >= 60 ? 'Needs work' : 'At risk',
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
  const projected = totalOf(findings.map((f) => (quick.has(f.id) ? { ...f, status: 'pass' } : f))) ?? score;

  const exposure = failing.reduce((max, f) => Math.max(max, f.penaltyCrore), 0);
  const coverage = policyUnread(findings) || unloaded.includes('privacy') ? 'Limited' : unloaded.length ? 'Partial' : 'Full';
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
