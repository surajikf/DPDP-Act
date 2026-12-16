// The one report IKF gives a client: six plain pages about their website, filled in from the saved
// check. Sales explain it from the same PDF. The words are in report-words.js, the look in report-style.js.
import { BRAND } from './brand.js';
import { scoreOf, topGaps } from './checks.js';
import { istDay } from './dates.js';
import { escapeHtml as e } from './http.js';
import { hostOf } from './mail.js';
import { headingOf } from './plain.js';
import { reportCss } from './report-style.js';
import { CONFIRM, GAP, GROUPS, INSIDE, NEW_POLICY, ROW_ORDER } from './report-words.js';

const DAY = 86_400_000;
const DEADLINE = Date.parse('2027-05-13T00:00:00+05:30');
// When a person last checked the dates and fines in this file. Change it only after checking them again.
const LAW_CHECKED = 'December 2026';
const date = (t, options) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', ...options });
const dayMonth = (t) => date(t, { day: 'numeric', month: 'short' }).replace('Sept', 'Sep');
const shortDate = (t) => `${dayMonth(t)} ${date(t, { year: 'numeric' })}`;
const longDate = (t) => date(t, { day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const capital = (text) => text[0].toUpperCase() + text.slice(1);

// ---------- The plan ----------

// Website first, then the policy, then the inside of the company. It starts on a Monday about three
// weeks from now, or on the next Monday when the deadline is too close for that.
const PLAN_DAYS = 79;
export function planDates(now = Date.now()) {
  const today = Date.parse(`${istDay(now)}T00:00:00+05:30`);
  const mondayFrom = (t) => { let d = t; while (date(d, { weekday: 'short' }) !== 'Mon') d += DAY; return d; };
  const relaxed = mondayFrom(today + 21 * DAY);
  const start = relaxed + PLAN_DAYS * DAY < DEADLINE ? relaxed : mondayFrom(today + DAY);
  const at = (days) => start + days * DAY;
  const range = (a, b) => `${date(a, { month: 'short' }) === date(b, { month: 'short' }) ? date(a, { day: 'numeric' }) : dayMonth(a)} to ${dayMonth(b)}`;
  const end = at(PLAN_DAYS);
  return {
    start, end,
    daysLeft: Math.max(0, Math.round((DEADLINE - today) / DAY)),
    spareWeeks: Math.floor((DEADLINE - end) / (7 * DAY)), // below 0: the work runs past the deadline
    when: [`${range(start, at(11))} ${date(at(11), { year: 'numeric' })}`, range(at(14), at(39)), range(at(35), end), date(at(PLAN_DAYS + 14), { month: 'long', year: 'numeric' })],
  };
}

// ---------- What the check says ----------

// Checks saved before the area names were made simpler.
const OLD_AREAS = { 'Privacy notice': 'Privacy policy', 'Consent and cookies': 'Cookies and tracking', 'Forms and data collection': 'Forms', 'User rights': "People's rights" };
const basicWords = (f) => GAP[f.id] || { group: 'other', law: f.law || '', title: headingOf(f), today: f.detail || '', change: f.fix || '', missing: headingOf(f), todo: f.fix || '' };
// "3 of 3 forms", from the saved finding.
function formsOf(f) {
  const [, some, all] = /^(\d+) of (\d+) forms/.exec(f?.detail || '') || [];
  return all ? { some: Number(some), all: Number(all) } : null;
}
function todayOf(f) {
  const forms = f.id === 'form-notice' && formsOf(f);
  if (forms) return forms.all === 1 ? 'The form we checked gives no explanation.' : `${forms.some} of ${forms.all} forms ${plural(forms.some, 'gives', 'give')} no explanation.`;
  if (f.id === 'policy-dpdp' && /old 2011 rules/.test(f.detail || '')) return 'Your policy follows the old 2011 rules, not the DPDP Act.';
  if (f.id === 'consent-banner' && /^Your cookie banner/.test(f.detail || '')) return 'Your cookie banner has no way to say no.';
  return basicWords(f).today;
}
// Gives every finding its words for this website, so that no two of them contradict each other.
function withWords(findings) {
  const is = (id, status) => findings.some((f) => f.id === id && f.status === status);
  const noPolicy = is('policy-exists', 'fail');
  const special = (f) => {
    if (noPolicy && NEW_POLICY[f.id]) return NEW_POLICY[f.id];
    if (f.id === 'policy-exists' && is('policy-linked', 'pass')) return { today: 'Your home page has a privacy policy link, but we found no policy there that we could read.' };
    if (f.id === 'rights-route' && is('policy-contact', 'pass')) return { today: 'We found a contact for privacy questions, but no clear way to make these requests.' };
    // "asks for their details" needs someone named before it.
    if (f.id === 'form-notice' && (noPolicy || !is('trackers-before-consent', 'fail'))) return { lead: 'asks visitors for their details without saying what will be done with them' };
    return {};
  };
  return findings.map((f) => ({ ...f, area: OLD_AREAS[f.area] || f.area, words: { ...basicWords(f), today: todayOf(f), ...special(f) } }));
}

// The parts that already look fine, as a few plain sentences.
function goodText(passed) {
  const pick = (pairs) => pairs.filter(([id]) => passed.has(id)).map(([, text]) => text);
  const out = [];
  if (passed.has('policy-exists')) {
    const how = pick([['policy-linked', 'linked from the home page'], ['policy-plain', 'easy to read'], ['policy-date', 'recently updated']]);
    out.push(`You have a privacy policy${how.length ? `, ${list(how)}` : ''}.`);
    const says = pick([['policy-data', 'what details you collect'], ['policy-purpose', 'why you need details'], ['policy-rights', 'people can see, correct or delete their details'],
      ['policy-withdraw', 'how to take back permission'], ['policy-grievance', 'how to complain'], ['policy-timeline', 'how soon you reply'], ['policy-retention', 'how long details are kept'],
      ['policy-sharing', passed.has('policy-rights') ? 'who you share them with' : 'who you share details with']]);
    if (says.length) out.push(`It says ${list(says)}.`);
    const names = pick([['policy-dpdp', 'the DPDP Act'], ['policy-board', 'the Data Protection Board'], ['policy-nominate', 'naming someone to act for you']]);
    if (names.length) out.push(`It mentions ${list(names)}.`);
  }
  out.push(...pick([['policy-contact', 'You share a contact for privacy questions.'], ['languages', 'The site is offered in more than one language.'],
    ['rights-route', 'People have a way to ask about their details.'], ['trackers-before-consent', 'We saw no tracking before visitors agree.'], ['consent-banner', 'Visitors can say no to cookies in one click.']]));
  const forms = pick([['form-minimal', 'ask only for needed details'], ['form-notice', 'explain how details are used'], ['form-consent', 'have a tick box to agree'], ['form-prechecked', 'have no pre-ticked boxes']]);
  if (forms.length) out.push(`Forms ${list(forms)}.`);
  const safe = pick([['https', 'a secure connection (HTTPS, the padlock in the browser)'], ['headers', 'basic security settings'], ['secure-cookies', 'protected cookies']]);
  if (safe.length) out.push(`The site uses ${list(safe)}.`);
  return out.join(' ');
}

// "shop.in home, contacts and privacy policy pages"
function pagesText(result, host) {
  const names = [...new Set((result.pagesChecked || []).map((url) => {
    let last;
    try { last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).at(-1) || ''); } catch { return ''; }
    last = last.replace(/\.\w{2,5}$/, '').replace(/[-_]+/g, ' ').trim().toLowerCase();
    return !last || last === 'index' ? 'home' : last.length > 40 ? '' : last;
  }).filter(Boolean))];
  return names.length ? `${host} ${list(names)} ${plural(names.length, 'page')}` : host;
}

// ---------- The pages ----------

const AREA_ORDER = ['Cookies and tracking', "People's rights", 'Privacy policy', 'Forms', 'Children', 'Security'];

function cover({ result, host, fails, reviews, first, plan, now }) {
  const left = plan.daysLeft;
  const leads = first.map((f) => f.words.lead).filter(Boolean).slice(0, 2);
  const [title, lead] = fails.length
    ? ['Your website is not yet ready for India’s privacy law', leads.length ? `Today, ${host} ${leads.join(', and ')}.` : `Today, ${host} has gaps to close for the new law.`]
    : reviews.length ? ['Your website looks good, with a few points to confirm', `We found no clear gaps on ${host} from outside. Some points need your team to confirm them.`]
      : ['Your website looks good from outside', `We found no gaps on ${host}. The larger part of the work is inside the company.`];
  const score = Math.min(100, Math.max(0, Math.round(Number(result.score) || 0)));
  const areas = AREA_ORDER.map((name) => [name.replace("'", '’'), scoreOf(result.findings.filter((f) => f.area === name))]).filter(([, s]) => s !== null);
  const decide = [
    'Name one senior person who owns privacy compliance.',
    first.length > 1 ? `Approve the ${first.length} urgent website fixes this month.` : first.length ? 'Approve the urgent website fix this month.'
      : reviews.length ? 'Ask your team to confirm the open points this month.' : 'Plan a check of the parts inside your company this month.',
    `Start the full programme by ${longDate(plan.start)} and finish by ${longDate(plan.end)}.`,
  ];
  const stat = (n, text, calm) => `<div class="card stat${calm ? ' calm' : ''}"><b>${n}</b><p>${text}</p></div>`;
  return `<section><p class="kicker">${e(host)} · Privacy risk report</p><h1>${title}</h1><p class="lead">${e(lead)}</p>
    <div class="dark line"><h4>The bottom line</h4><p>This is a legal duty, not a website improvement. ${left ? 'The main rules apply from <b>13 May 2027</b>. After that, gaps can lead to complaints, investigation and fines.'
    : 'The main rules have applied since <b>13 May 2027</b>. Gaps can lead to complaints, investigation and fines.'}</p></div>
    <div class="three">${left ? stat(left, `${plural(left, 'day')} left, counted from ${shortDate(now)}`) : stat('Now', 'the main rules already apply')}${stat(fails.length, `${plural(fails.length, 'gap')} to fix on the website`, !fails.length)}${stat(reviews.length, `${plural(reviews.length, 'point')} to confirm with your team`, !reviews.length)}</div>
    <h3>Readiness score: ${score} out of 100</h3><div class="bar${score >= 85 ? ' good' : ''}"><i style="width:${score}%"></i></div>
    <p class="areas">Score by area: ${areas.map(([name, s]) => `${e(name)} ${s}`).join(' · ')}</p><p class="own">This is IKF’s own measure of what can be seen from outside. It is not a government rating.</p>
    <h3>What we recommend you decide now</h3>${decide.map((text, i) => `<p class="item"><b>${i + 1}.</b> ${text}</p>`).join('')}</section>`;
}

function why({ fails }) {
  const failed = (id) => fails.some((f) => f.id === id);
  const fine = (title, crore, note) => `<div class="fine"><div><b>${title}</b><span>₹${crore} crore</span></div><i style="width:${(crore / 250) * 100}%"></i><p>${note}</p></div>`;
  return `<section><h2>Why this matters to your business</h2>
    <p class="intro">The <b>DPDP Act</b> (Digital Personal Data Protection Act, 2023) is India’s law on how organisations must handle people’s details. In one line: <b>ask clearly, use only for what you said, keep it safe, and let people change their mind.</b></p>
    <div class="three terms"><div class="card"><b>Personal data</b><p>Anything that can identify a person: name, phone, email.</p></div><div class="card"><b>Data Principal</b><p>The person whose details you hold. Your visitor, customer, applicant or employee.</p></div><div class="card"><b>Data Fiduciary</b><p>The organisation that decides why and how details are used. That is you.</p></div></div>
    <h3>The highest fines the law allows</h3>
    ${fine('Not keeping people’s data safe', 250, failed('https') ? 'Your website has a gap here: its connection is not secure.' : 'Example: a customer list leaks because it was not properly protected.')}
    ${fine('Not reporting a data leak', 200, 'A leak must be told to the affected people and to the government.')}
    ${fine('Breaking the rules on children’s data', 200, failed('children') ? 'Your website seems to be for children, so these rules matter to you.' : 'A website check cannot judge this. Confirm it internally.')}
    ${fine('Breaking other duties under the law', 50, fails.some((f) => f.id !== 'https' && f.id !== 'children') ? 'Most gaps found on your website, such as consent and notice, fall here.' : 'Duties such as consent and notice fall here.')}
    <div class="card limits">These are upper limits, not automatic charges. The Data Protection Board (the government body that decides complaints) can fine only a significant breach, after hearing the organisation.</div>
    <h3>The cost is more than a fine</h3><p class="point">• <b>Trust:</b> a visitor, job applicant or customer can see ${fails.length ? 'these gaps' : 'how you treat details'} for themselves.</p><p class="point">• <b>Management time:</b> complaints and inquiries pull senior people away from the business.</p><p class="point">• <b>Rushed spending:</b> fixing under pressure near the deadline costs more and risks mistakes.</p></section>`;
}

function steps({ facts, findings }) {
  if (!Array.isArray(facts?.trackers)) return ''; // an old check without these numbers
  const waits = findings.some((f) => f.id === 'trackers-before-consent' && f.status === 'review');
  const tools = facts.trackers;
  const cookies = Number(facts.trackingCookies) || 0;
  const others = Number(facts.thirdParties) || 0;
  const named = tools.length > 3 ? [...tools.slice(0, 2), `${tools.length - 2} more`] : tools;
  const step = (n, big, text) => `<div class="card${big === 0 ? ' calm' : ''}"><h4>Step ${n}</h4><b>${big}</b><p>${text}</p></div>`;
  return `<p class="saw">This is what we saw before the visitor clicked or agreed to anything.</p><div class="four">${step(1, 'Opens', 'A visitor lands on your home page.')}
    ${step(2, tools.length, tools.length ? `tracking ${plural(tools.length, 'tool starts', 'tools start')}: ${e(list(named))}, which ${plural(tools.length, 'records', 'record')} what visitors do.${waits ? ' It may wait for permission.' : ''}` : 'tracking tools start.')}
    ${step(3, cookies, `tracking ${plural(cookies, 'cookie is', 'cookies are')} saved. A cookie is a small file left in the visitor’s browser.`)}
    ${step(4, others, `outside ${plural(others, 'company is', 'companies are')} contacted by the page.`)}</div>`;
}

function visit({ result, first }) {
  const seen = steps(result);
  if (!seen && !first.length) return '';
  return `<section><h2>${seen ? 'What happens when someone opens your website' : 'What to fix first'}</h2>${seen}
    ${first.length ? `<h3>The ${first.length === 1 ? 'problem' : `${first.length} problems`} to fix first</h3>${first.map((f, i) => { const w = f.words; return `<div class="problem"><h3>${i + 1}. ${e(w.title)}</h3>
      <p><b>Today:</b> ${e(w.today)}</p>${w.like ? `<p class="like"><b>In everyday terms:</b> ${e(w.like)}</p>` : ''}<p class="change"><b>What must change:</b> ${e(w.change)}</p></div>`; }).join('')}` : ''}</section>`;
}

function more({ result, fails, rest }) {
  if (!rest.length) return '';
  const failed = (id) => fails.some((f) => f.id === id);
  const place = (f) => (ROW_ORDER.indexOf(f.id) + 1 || 99);
  const rights = failed('rights-route') ? scoreOf(result.findings.filter((f) => f.area === "People's rights")) : null;
  const groups = GROUPS.map(([id, title]) => [id === 'rights' && rights !== null ? `${title}: score ${rights} out of 100` : title,
    rest.filter((f) => f.words.group === id).sort((a, b) => place(a) - place(b))]).filter(([, rows]) => rows.length);
  const need = failed('policy-exists') ? ' You need one that follows the new law.' : failed('policy-dpdp') ? ' It needs to be rewritten for the new law.' : fails.some((f) => f.id.startsWith('policy-')) ? ' It needs some changes for the new law.' : '';
  const row = (f) => { const w = f.words; return `<div class="row"><b>${e(w.missing)}</b><span>${e(w.todo)}</span><small>${e(w.law)}</small></div>`; };
  // A long list is set closer together, and its last rows stay with the box below them, so no page holds only that box.
  const body = groups.map(([title, rows]) => [`<div class="keep"><h3 class="group">${e(title)}</h3>${row(rows[0])}</div>`, ...rows.slice(1).map(row)]).flat();
  return `<section${rest.length > 13 ? ' class="tight"' : ''}><h2>${rest.length} more ${plural(rest.length, 'gap')} to close</h2>
    <p class="policy">Your <b>privacy policy</b> is the page that tells people what you do with their details.${need}</p>
    <div class="row heads"><h4>What is missing</h4><h4>What to do</h4><h4>For legal</h4></div>
    ${body.slice(0, -2).join('')}<div class="last">${body.slice(-2).join('')}<div class="amber test"><b>A simple test for your leadership:</b> if a customer asked today, “What do you hold about me, and can you delete it?”, who would answer, and by when? If there is no clear name and date, this is a gap.</div></div></section>`;
}

function beyond({ result, reviews, first, rest, hasVisit }) {
  const passed = new Set(result.findings.filter((f) => f.status === 'pass').map((f) => f.id));
  const good = goodText(passed);
  // Told of a right, but given no way to use it: say where in this report that gap is.
  const route = !passed.has('policy-rights') ? 0 : first.some((f) => f.id === 'rights-route') ? 3 : rest.some((f) => f.id === 'rights-route') ? (hasVisit ? 4 : 3) : 0;
  return `<section><h2>Beyond what a website check can prove</h2>
    ${reviews.length ? `<h3 class="confirm">${reviews.length} ${plural(reviews.length, 'point')} your team should confirm</h3><div class="amber asks">${reviews.map((f) => `<p>• ${e(CONFIRM[f.id] || headingOf(f))}</p>`).join('')}</div>` : ''}
    <h3>Inside the company: the larger part of the work</h3><p class="door">The website is the front door. The law also covers apps, customer databases, call centres, employee records and paper forms that are typed in later.</p>
    <div class="two">${INSIDE.map(([title, text]) => `<div class="card"><b>${title}</b><p>${text}</p></div>`).join('')}</div>
    ${good ? `<div class="green"><h3>What is already working</h3><p>${e(good)}</p></div>` : ''}
    ${route ? `<p class="right">Saying people have a right is not enough. They also need a clear way to use it, which is the gap on page ${route}.</p>` : ''}</section>`;
}

function planPage({ result, host, fails, reviews, rest, plan }) {
  const failed = (...ids) => fails.some((f) => ids.includes(f.id));
  const open = (...ids) => failed(...ids) || reviews.some((f) => ids.includes(f.id));
  const forms = formsOf(fails.find((f) => f.id === 'form-notice'));
  const web = [open('consent-banner') && 'cookie banner', open('trackers-before-consent') && 'pause tracking until permission',
    failed('form-notice') && (!forms ? 'notice on all forms' : forms.all === 1 ? 'notice on the form' : forms.some === forms.all ? `notice on all ${forms.all} forms` : `notice on ${forms.some} of ${forms.all} forms`),
    failed('form-prechecked') && 'empty tick boxes', failed('https') && 'secure connection', failed('children') && 'no tracking of children'].filter(Boolean);
  const policy = [failed('policy-exists', 'policy-dpdp') ? 'new privacy policy' : [...fails, ...reviews].some((f) => f.id.startsWith('policy-')) && 'privacy policy changes',
    failed('rights-route', 'policy-grievance', 'policy-rights') && 'request and complaint channel', failed('policy-contact') && 'named contact person'].filter(Boolean);
  const line = (items, none) => (items.length ? `${capital(items.join(', '))}.` : none);
  const step = (i, title, text, owner) => `<div class="card step"><div><b>${i + 1}. ${title}</b><span>${plan.when[i]}</span></div><p>${text}</p><small>Owner: ${owner}</small></div>`;
  const late = plan.spareWeeks < 0;
  const deadline = !plan.daysLeft ? 'The main rules have applied since 13 May 2027, so this work is due now.'
    : `13 May 2027: the main rules apply. ${late ? 'Some of this work ends later, so start step 1 now.' : plan.spareWeeks ? `This plan leaves about ${plan.spareWeeks} ${plural(plan.spareWeeks, 'week')} spare.` : 'This plan ends just in time, so start now.'}`;
  return `<section><h2>${late ? 'The plan: start now' : 'The plan: ready before the deadline'}</h2><p class="weeks">Website fixes usually take 6 to 10 weeks. Company-wide checks run alongside and may take longer, so start early.</p>
    ${step(0, failed('consent-banner', 'trackers-before-consent', 'form-notice', 'form-prechecked', 'https', 'children') ? 'Stop the visible risks' : 'Confirm the website points', line(web, 'Check the open points and keep the website as it is.'), 'IKF, with your web and marketing team')}
    ${step(1, 'Fix the policy and people’s rights', line(policy, 'Have the privacy policy reviewed and keep it up to date.'), 'Your privacy owner and legal adviser, supported by IKF')}
    ${step(2, 'Fix the inside of the company', 'Data list, permission records, vendor contracts, data leak plan, staff training.', 'Your department heads, led by the privacy owner')}
    ${step(3, 'Test and keep it running', 'Re-check the website, run a practice data leak, set a quarterly review.', 'Privacy owner, reporting to leadership')}
    <div class="dark next"><b>${deadline}</b><p>${e(BRAND.company)} can update your policy, cookie banner and forms, and check the parts inside your company. Next step: a 45-minute review with your leadership, IT, marketing and legal. ${e(BRAND.contactEmail)} · ${e(BRAND.contactPhone)}</p></div>
    ${rest.length ? '<p class="legal"><b>Reading the “For legal” column:</b> S. means a Section of the Act. R. means a Rule under the DPDP Rules, 2025.</p>' : ''}
    <p class="legal">This is an automated check of publicly visible pages: ${e(pagesText(result, host))}. It is not legal advice and does not certify compliance. Please confirm the points with your legal adviser. Dates and fines reflect the position as understood in ${LAW_CHECKED}${plan.daysLeft ? '; the government has discussed an earlier deadline, so check before relying on the date' : ''}.</p></section>`;
}

export function reportHtml(saved, now = Date.now()) {
  const result = { ...saved, findings: withWords(saved.findings) };
  const host = hostOf(result.finalUrl);
  const gaps = topGaps(result.findings, result.findings.length);
  const fails = gaps.filter((f) => f.status === 'fail');
  // The fix for early tracking is the cookie banner, so a missing banner is not a second urgent problem.
  // In the same way, what a policy should say is not a separate urgent problem when there is no policy.
  const failed = (id) => fails.some((f) => f.id === id);
  const partOf = (f) => (f.id === 'consent-banner' && failed('trackers-before-consent')) || (/^policy-(?!exists)/.test(f.id) && failed('policy-exists'));
  const first = fails.filter((f) => !partOf(f)).slice(0, 3);
  const all = { result, host, fails, reviews: gaps.filter((f) => f.status === 'review'), first, rest: fails.filter((f) => !first.includes(f)), plan: planDates(now), now };
  const third = visit(all);
  const checked = Date.parse(result.scannedAt);
  const about = `Website privacy check for ${host}${Number.isNaN(checked) ? '' : ` · Checked ${shortDate(checked)}`}`;
  // One line beside the page number: a long address leaves no room for the company name.
  const footer = about.length > 66 ? about : `${BRAND.legalName} · ${about}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(host)}: privacy risk report</title><style>${reportCss(footer)}</style></head>
    <body>${cover(all)}${why(all)}${third}${more(all)}${beyond({ ...all, hasVisit: Boolean(third) })}${planPage(all)}</body></html>`;
}

export async function reportPdf(result) {
  // Loaded only when a PDF is made, because it brings a whole browser with it.
  const { newContext } = await import('./browser.js');
  const context = await newContext({ javaScriptEnabled: false, offline: true });
  try {
    const page = await context.newPage();
    await page.setContent(reportHtml(result));
    return await page.pdf({ preferCSSPageSize: true, printBackground: true });
  } finally {
    await context.close();
  }
}
