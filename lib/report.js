// The two reports IKF gives a client, filled in from the saved check. The detailed one is shown in a
// meeting, so it tells one story: where you stand, what it means for the business, what we saw with pictures
// of the website, what to correct, technology and speed (report-tech.js), the plan, and the next step. The
// summary, which goes with the email: three pages that name the problems and say why they cannot wait.
// The words are in report-words.js, the look in report-style.js.
import fs from 'node:fs';
import path from 'node:path';
import { BRAND } from './brand.js';
import { areaScore, scoreOf, topGaps } from './checks.js';
import { istDay } from './dates.js';
import { escapeHtml as e } from './http.js';
import { hostOf } from './mail.js';
import { headingOf } from './plain.js';
import { reportCss } from './report-style.js';
import { causesOf, hasSpeed, hasTech, openChecks, speedState, techPages, wrongOf } from './report-tech.js';
import { safeImage } from './shots.js';
import { CONFIRM, GAP, GROUPS, IMPACT, INSIDE, NEW_POLICY, ROW_ORDER } from './report-words.js';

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

// ---------- Logos and pictures ----------

let ikf;
const ikfLogo = () => (ikf ??= `data:image/svg+xml;base64,${fs.readFileSync(path.join(process.cwd(), 'public', 'ikf-logo.svg')).toString('base64')}`);
// The client on the left, IKF on the right. Without a logo we could read, the client's web address stands there.
function logos({ host, shots }) {
  const src = safeImage(shots?.logo?.src);
  return `<div class="logos">${src ? `<span class="client${shots.logo.dark ? ' ondark' : ''}"><img src="${src}" alt="${e(host)}"></span>` : `<b>${e(host)}</b>`}<img class="ikf" src="${ikfLogo()}" alt="${e(BRAND.company)}"></div>`;
}

// "Page: shop.in/contact-us", so that the client can open the same page and see it.
function pageOf(shot) {
  try { const u = new URL(shot.url); const at = `${u.host.replace(/^www\./, '')}${decodeURIComponent(u.pathname).replace(/\/$/, '')}`; return ` Page: ${at.length > 70 ? `${at.slice(0, 67)}...` : at}`; } catch { return ''; }
}
const WRONG_COUNT = (n) => `${n} ${plural(n, 'point')} of the new law ${plural(n, 'is', 'are')} missing here`;
// Which picture shows which gap, the words on the mark and the line under it. Only for a gap this check found.
const PICTURES = {
  home: { of: ['trackers-before-consent', 'consent-banner'],
    // The page may have been changed after the check: the picture must still agree with what the check found.
    // A picture with a cookie box beside "shows no cookie banner", or the other way round, would only confuse.
    ok: (shot, fails) => {
      const none = fails.some((f) => f.id === 'consent-banner' && !/^Your cookie banner/.test(f.detail || ''));
      return shot.banner ? !none && fails.some((f) => f.id === 'trackers-before-consent') : none;
    },
    say: (shot, fails, tools) => {
      const early = tools && fails.some((f) => f.id === 'trackers-before-consent') ? `${tools} tracking ${plural(tools, 'tool has', 'tools have')} already started` : '';
      if (shot.banner) return ['Tracking does not wait for an answer', 'The cookie box on your home page.'];
      return [`Nobody has been asked about cookies${early ? `, and ${early}` : ''}`, 'Your home page as a new visitor sees it. We saw no box that asks about cookies.'];
    } },
  cookie: { of: ['consent-banner', 'trackers-before-consent'], ok: (shot, fails) => fails.some((f) => f.id === 'consent-banner' && /^Your cookie banner/.test(f.detail || '')),
    say: () => ['There is no button to say no', 'The cookie box on your website, close up.'] },
  ticked: { of: ['form-prechecked'], say: () => ['Already ticked', 'A box on your website that is ticked before the visitor chooses.'] },
  form: { of: ['form-notice'], say: () => ['Nothing here says how details are used', 'A form on your website. It asks for personal details without a notice.'] },
  footer: { of: ['policy-exists', 'policy-linked'], say: (shot) => (shot.link ? ['We found no policy behind this link', 'The privacy link on your home page.'] : ['No link to a privacy policy here', 'The bottom of your home page, where visitors look for a privacy policy. We found no link to one.']) },
  policy: { of: Object.keys(GAP).filter((id) => /^policy-(?!exists|linked)/.test(id)),
    // The page may have been changed after an old check: then its picture proves nothing.
    ok: (shot, fails) => !shot.namesLaw || !fails.some((f) => f.id === 'policy-dpdp'),
    say: (shot, fails) => [WRONG_COUNT(fails.filter((f) => /^policy-/.test(f.id)).length), 'Your privacy policy page.'] },
  date: { of: ['policy-date'], say: (shot) => [`Not updated since ${shot.date}`, 'The date in your privacy policy. The new rules came out in November 2025.'] },
  end: { of: ['policy-rights', 'policy-grievance', 'policy-withdraw'], ok: (shot, fails) => fails.some((f) => f.id === shot.lacks),
    say: (shot) => ({
      'policy-rights': ['It ends here, with no word on rights', 'The last lines of your privacy policy. It does not tell people that they can see, correct and delete their details.'],
      'policy-grievance': ['It ends here, with no way to complain', 'The last lines of your privacy policy. It does not tell people how to complain to you.'],
      'policy-withdraw': ['It ends here, with no way to say stop', 'The last lines of your privacy policy. It does not tell people how to take their permission back.'],
    })[shot.lacks] },
  oldlaw: { of: ['policy-dpdp'], say: () => ['This is the old law, not the new one', 'A line in your privacy policy. It follows the 2011 rules and does not name the DPDP Act.'] },
};
function picturesOf({ shots, fails, result }) {
  const tools = result.facts?.trackers?.length || 0;
  return (shots?.shots || []).filter((shot) => safeImage(shot.src) && PICTURES[shot.id]?.of.some((id) => fails.some((f) => f.id === id)) && PICTURES[shot.id].ok?.(shot, fails) !== false)
    .map((shot) => { const [mark, text] = PICTURES[shot.id].say(shot, fails, tools); return { ...shot, of: shot.id === 'end' ? [shot.lacks] : PICTURES[shot.id].of, words: mark, text: text + pageOf(shot) }; });
}
const percent = (n) => Math.min(100, Math.max(0, Number(n) || 0));
// The words on a picture are large, because many people open the report on a phone, where a page is less than
// half its size. They stand beside the mark: on the side where there is room, and never past the edge.
const LABEL = { width: 698, letter: 12.6, line: 29, most: 560 };
function drawn(shot, look = '') {
  const shape = Math.min(4, Math.max(1, Number(shot.shape) || 1.6));
  const high = LABEL.width / shape;
  const m = shot.mark && shot.words ? { x: percent(shot.mark.x), y: percent(shot.mark.y), w: percent(shot.mark.w), h: percent(shot.mark.h) } : null;
  let label = shot.words ? `<b class="flag">${e(shot.words)}</b>` : '';
  if (m) {
    const px = (part, whole) => (part / 100) * whole;
    const long = shot.words.length * LABEL.letter + 34;
    const wide = Math.min(long, LABEL.most);
    const tall = Math.ceil(long / (LABEL.most - 20)) * LABEL.line + 30;
    const room = { over: px(m.y, high) - tall, under: px(100 - m.y - m.h, high) - tall };
    const [one, two] = ['form', 'ticked', 'end'].includes(shot.id) ? ['under', 'over'] : ['over', 'under'];
    const side = room[one] > 0 ? one : room[two] > 0 ? two : 'inside';
    const up = side === 'over' ? `bottom:calc(${100 - m.y}% + 10px)` : side === 'under' ? `top:calc(${m.y + m.h}% + 10px)` : `bottom:calc(${Math.max(0, 100 - m.y - m.h)}% + 14px)`;
    const inset = side === 'inside' ? 2 : 0;
    const middle = px(m.x + m.w / 2, LABEL.width);
    const across = side !== 'inside' && m.w < 90 && middle > wide / 2 + 12 && middle < LABEL.width - wide / 2 - 12 ? `left:${m.x + m.w / 2}%;transform:translateX(-50%)` : px(m.x + inset, LABEL.width) + wide < LABEL.width - 8 ? `left:${Math.max(1, m.x + inset)}%` : px(m.x + m.w, LABEL.width) > wide + 8 ? `right:${Math.max(1, 100 - m.x - m.w + inset)}%` : 'left:1.5%';
    label = `<b class="says" style="${across};${up}">${e(shot.words)}</b>`;
  }
  return `<figure class="shot${look}"><div class="screen"><img src="${safeImage(shot.src)}" alt="">${m ? `<i style="left:${m.x}%;top:${m.y}%;width:${m.w}%;height:${m.h}%"></i>` : ''}${label}</div><figcaption>${e(shot.text)}</figcaption></figure>`;
}
// The one picture of the summary: one that points at an exact spot says the most.
const strongest = (pictures) => ['form', 'cookie', 'ticked', 'home', 'footer', 'policy', 'oldlaw', 'date', 'end'].map((id) => pictures.find((p) => p.id === id && p.mark)).find(Boolean) || pictures[0];
const takenOn = (shots) => (shots?.taken ? `Pictures of the website taken on ${shortDate(Date.parse(shots.taken))}.` : '');

// ---------- The pages ----------

const AREA_ORDER = ['Cookies and tracking', "People's rights", 'Privacy policy', 'Forms', 'Children', 'Security'];

function cover({ result, host, shots, fails, reviews, first, plan, now }) {
  const left = plan.daysLeft;
  const leads = first.map((f) => f.words.lead).filter(Boolean).slice(0, 2);
  const [title, lead] = fails.length
    ? ['Your website is not yet ready for India’s privacy law', leads.length ? `Today, ${host} ${leads.join(', and ')}.` : `Today, ${host} has gaps to close for the new law.`]
    : reviews.length ? ['Your website looks good, with a few points to confirm', `We found no clear gaps on ${host} from outside. Some points need your team to confirm them.`]
      : ['Your website looks good from outside', `We found no gaps on ${host}. The larger part of the work is inside the company.`];
  const score = Math.min(100, Math.max(0, Math.round(Number(result.score) || 0)));
  const areas = AREA_ORDER.map((name) => [name.replace("'", '’'), areaScore(result.findings, name)]).filter(([, s]) => s !== null);
  const stat = (n, text, calm) => `<div class="card stat${calm ? ' calm' : ''}"><b>${n}</b><p>${text}</p></div>`;
  return `<section>${logos({ host, shots })}<p class="kicker">Privacy review of ${e(host)}</p><h1>${title}</h1><p class="lead">${e(lead)}</p>
    <div class="dark line"><h4>The bottom line</h4><p>This is a legal duty, not a website improvement. ${left ? 'The main rules apply from <b>13 May 2027</b>. After that, gaps can lead to complaints, investigation and fines.'
    : 'The main rules have applied since <b>13 May 2027</b>. Gaps can lead to complaints, investigation and fines.'}</p></div>
    <div class="three">${left ? stat(left, `${plural(left, 'day')} left, counted from ${shortDate(now)}`) : stat('Now', 'the main rules already apply')}${stat(fails.length, `${plural(fails.length, 'gap')} to fix on the website`, !fails.length)}${stat(reviews.length, `${plural(reviews.length, 'point')} to confirm with your team`, !reviews.length)}</div>
    <h3>Readiness score: ${score} out of 100</h3><div class="bar${score >= 85 ? ' good' : ''}"><i style="width:${score}%"></i></div>
    <p class="areas">Score by area: ${areas.map(([name, s]) => `${e(name)} ${s}`).join(' · ')}</p><p class="own">This is IKF’s own measure of what can be seen from outside. It is not a government rating.</p>
    <h3>What we will go through</h3><div class="agenda">${['What this means for your business', fails.length ? 'What we saw on your website' : 'What is already in order', fails.length ? 'What to correct, and how' : 'What your team should confirm', 'The plan and the next step'].map((text, i) => `<div><b>${i + 1}</b><p>${text}</p></div>`).join('')}</div></section>`;
}

function why({ fails }) {
  return `<section><h2>What this means for your business</h2>
    <p class="intro">The DPDP Act is India’s law on how companies handle people’s details, such as names, phone numbers and emails. In one line: <b>ask clearly, use only for what you said, keep it safe, and let people change their mind.</b></p>
    <div class="two effects"><div class="card"><b>Your customers</b><p>Any visitor, customer or job applicant can see ${fails.length ? 'these gaps' : 'how you treat details'} for themselves. Trust is hard to win back.</p></div>
    <div class="card"><b>Your sales and marketing</b><p>You must be able to prove that people agreed. Enquiries and contact lists without that proof are hard to rely on.</p></div>
    <div class="card"><b>Your bigger clients and partners</b><p>They have the same duties, so they may ask how you protect the details they share with you.</p></div>
    <div class="card"><b>Your management’s time</b><p>Complaints and inquiries pull senior people away from work. Fixing in a hurry also costs more.</p></div></div>
    <h3>The highest fines the law allows</h3>
    ${finesOf(fails)}
    <div class="card limits">These are upper limits, not automatic charges. The Data Protection Board (the government body that decides complaints) can fine only a significant breach, after hearing the organisation.</div></section>`;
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

// What a visitor meets, with a picture of the home page when it shows a gap.
function visit({ result, pictures }) {
  const seen = steps(result);
  const home = pictures.find((p) => p.id === 'home');
  if (!seen && !home) return '';
  return `<section><h2>When someone opens your website</h2>${seen}${home ? drawn(home, ' wide') : ''}</section>`;
}

// Each picture is used once: the home page has its own place, the first problems choose next (the picture that
// proves exactly this problem before one that proves several), and what is
// left gets a part of its own.
function placedIn(first, pictures) {
  const placed = new Map();
  for (const f of first) { const shot = pictures.filter((p) => p.id !== 'home' && p.of.includes(f.id) && ![...placed.values()].includes(p)).sort((a, b) => a.of.length - b.of.length)[0]; if (shot) placed.set(f.id, shot); }
  return placed;
}

// The first problems, one after the other: what we saw, what it means for the business, what to correct.
function urgent({ first, pictures }) {
  if (!first.length) return '';
  const placed = placedIn(first, pictures);
  const box = (f, i) => {
    const w = f.words;
    const shot = placed.get(f.id);
    return `<div class="problem${shot ? ' open' : ''}"><h3>${i + 1}. ${e(w.title)}</h3>${shot ? drawn(shot) : ''}
      <div class="trio"><div><h4>What we saw</h4><p>${e(w.today)}</p>${w.like ? `<p class="like">In everyday terms: ${e(w.like)}</p>` : ''}</div>
      <div><h4>What it means for you</h4><p>${e(IMPACT[f.id] || 'This is a duty under the new law, so it needs an owner in your company.')}</p></div>
      <div class="change"><h4>What to correct</h4><p>${e(w.change)}</p></div></div></div>`;
  };
  return `<section class="urgent flow${pictures.some((p) => p.id === 'home') ? '' : ' run'}"><h2>The ${first.length === 1 ? 'problem' : `${first.length} problems`} to fix first</h2>${first.map(box).join('')}</section>`;
}
// The other pictures, large, one under the other. A report that is already long shows fewer.
const PROOFS = [4, 4, 2, 1];
function proof({ first, pictures, fit }) {
  const used = [...placedIn(first, pictures).values()];
  const left = pictures.filter((p) => p.id !== 'home' && !used.includes(p)).slice(0, PROOFS[fit]);
  if (!left.length) return '';
  return `<section class="flow run proof"><h2>${used.length || pictures.some((p) => p.id === 'home') ? 'More proof from your website' : 'What we saw on your website'}</h2>${left.map((p) => drawn(p)).join('')}</section>`;
}
function more(all) {
  const { result, fails, reviews, rest, early } = all;
  if (!rest.length) return '';
  const failed = (id) => fails.some((f) => f.id === id);
  const place = (f) => (ROW_ORDER.indexOf(f.id) + 1 || 99);
  const rights = failed('rights-route') ? scoreOf(result.findings.filter((f) => f.area === "People's rights")) : null;
  const groups = GROUPS.map(([id, title]) => [id === 'rights' && rights !== null ? `${title}: score ${rights} out of 100` : title,
    rest.filter((f) => f.words.group === id).sort((a, b) => place(a) - place(b))]).filter(([, rows]) => rows.length);
  const need = failed('policy-exists') ? ' You need one that follows the new law.' : failed('policy-dpdp') ? ' It needs to be rewritten for the new law.' : fails.some((f) => f.id.startsWith('policy-')) ? ' It needs some changes for the new law.' : '';
  const row = (f) => { const w = f.words; return `<div class="row"><div><b>${e(w.missing)}</b>${w.law ? `<small>${e(w.law)}</small>` : ''}</div><span>${e(IMPACT[f.id] || '')}</span><span class="do">${e(w.todo)}</span></div>`; };
  const heads = '<div class="row heads"><h4>What is missing</h4><h4>What it means for you</h4><h4>What to correct</h4></div>';
  // A long list is set closer together, and its last rows stay with the box below them, so no page holds only that box.
  const body = groups.map(([title, rows]) => [`<div class="keep">${title === groups[0][0] ? heads : ''}<h3 class="group">${e(title)}</h3>${row(rows[0])}</div>`, ...rows.slice(1).map(row)]).flat();
  return `<section class="more flow run${rest.length > 13 ? ' tight' : ''}"><h2>${rest.length} more ${plural(rest.length, 'gap')} to close</h2>
    <p class="policy">Your <b>privacy policy</b> is the page that tells people what you do with their details.${need}</p>
    ${body.slice(0, -2).join('')}<div class="last">${body.slice(-2).join('')}<div class="amber test"><b>A simple test for your leadership:</b> if a customer asked today, “What do you hold about me, and can you delete it?”, who would answer, and by when? If there is no clear name and date, this is a gap.</div></div>${early ? openPoints(reviews) : ''}</section>`;
}

// The open points follow the list of gaps when there is room for them there. If not, they open the page after it (reportPdf tries both).
const openPoints = (reviews) => (reviews.length ? `<div class="keep"><h3 class="confirm">${reviews.length} ${plural(reviews.length, 'point')} your team should confirm</h3><div class="amber asks">${reviews.map((f) => `<p>• ${e(CONFIRM[f.id] || headingOf(f))}</p>`).join('')}</div></div>` : '');
function beyond({ result, reviews, first, rest, early }) {
  const passed = new Set(result.findings.filter((f) => f.status === 'pass').map((f) => f.id));
  const good = goodText(passed);
  // Told of a right, but given no way to use it.
  const route = passed.has('policy-rights') && [...first, ...rest].some((f) => f.id === 'rights-route');
  return `<section><h2>Beyond what a website check can prove</h2>
    ${early && rest.length ? '' : openPoints(reviews)}
    <h3>Inside the company: the larger part of the work</h3><p class="door">The website is the front door. The law also covers apps, customer databases, call centres, employee records and paper forms that are typed in later.</p>
    <div class="two">${INSIDE.map(([title, text]) => `<div class="card"><b>${title}</b><p>${text}</p></div>`).join('')}</div>
    ${good ? `<div class="green"><h3>What is already working</h3><p>${e(good)}</p></div>` : ''}
    ${route ? `<p class="right">Saying people have a right is not enough. They also need a clear way to use it, which is one of the gaps in this report.</p>` : ''}</section>`;
}

// The four steps of the plan.
function planSteps({ fails, reviews, plan }) {
  const failed = (...ids) => fails.some((f) => ids.includes(f.id));
  const open = (...ids) => failed(...ids) || reviews.some((f) => ids.includes(f.id));
  const forms = formsOf(fails.find((f) => f.id === 'form-notice'));
  const web = [open('consent-banner') && 'cookie banner', open('trackers-before-consent') && 'pause tracking until permission',
    failed('form-notice') && (!forms ? 'notice on all forms' : forms.all === 1 ? 'notice on the form' : forms.some === forms.all ? `notice on ${forms.all === 2 ? 'both' : `all ${forms.all}`} forms` : `notice on ${forms.some} of ${forms.all} forms`),
    failed('form-prechecked') && 'empty tick boxes', failed('https') && 'secure connection', failed('children') && 'no tracking of children'].filter(Boolean);
  const policy = [failed('policy-exists', 'policy-dpdp') ? 'new privacy policy' : [...fails, ...reviews].some((f) => f.id.startsWith('policy-')) && 'privacy policy changes',
    failed('rights-route', 'policy-grievance', 'policy-rights') && 'request and complaint channel', failed('policy-contact') && 'named contact person'].filter(Boolean);
  const line = (items, none) => (items.length ? `${capital(items.join(', '))}.` : none);
  return [
    [failed('consent-banner', 'trackers-before-consent', 'form-notice', 'form-prechecked', 'https', 'children') ? 'Stop the visible risks' : 'Confirm the website points', line(web, 'Check the open points and keep the website as it is.'), 'IKF, with your web and marketing team'],
    ['Fix the policy and people’s rights', line(policy, 'Have the privacy policy reviewed and keep it up to date.'), 'Your privacy owner and legal adviser, supported by IKF'],
    ['Fix the inside of the company', 'Data list, permission records, vendor contracts, data leak plan, staff training.', 'Your department heads, led by the privacy owner'],
    ['Test and keep it running', 'Re-check the website, run a practice data leak, set a quarterly review.', 'Privacy owner, reporting to leadership'],
  ].map(([title, text, owner], i) => ({ title: `${i + 1}. ${title}`, text, owner, when: plan.when[i] }));
}

function planPage(all) {
  const { plan } = all;
  const late = plan.spareWeeks < 0;
  const deadline = !plan.daysLeft ? 'The main rules have applied since 13 May 2027, so this work is due now.'
    : `13 May 2027: the main rules apply. ${late ? 'Some of this work ends later, so start step 1 now.' : plan.spareWeeks ? `This plan leaves about ${plan.spareWeeks} ${plural(plan.spareWeeks, 'week')} spare.` : 'This plan ends just in time, so start now.'}`;
  return `<section><h2>${late ? 'The plan: start now' : 'The plan: ready before the deadline'}</h2><p class="weeks">Website fixes usually take 6 to 10 weeks. Company-wide checks run alongside and may take longer, so start early.</p>
    ${planSteps(all).map((x) => `<div class="card step"><div><b>${x.title}</b><span>${x.when}</span></div><p>${x.text}</p><small>Owner: ${x.owner}</small></div>`).join('\n    ')}
    <div class="dark next"><b>${deadline}</b></div></section>`;
}

// The last page, for the end of the meeting: what we found, what happens now, and what to decide today.
function nextStep(all) {
  const { result, host, fails, reviews, first, rest, plan, shots, pictures } = all;
  const found = fails.length ? `We have found ${fails.length} ${plural(fails.length, 'gap')} on ${e(host)}. The next step is to close ${plural(fails.length, 'it', 'them')}.`
    : reviews.length ? `We found no clear gaps on ${e(host)}. The next step is to confirm ${reviews.length} ${plural(reviews.length, 'point')} and check the inside of the company.` : `We found no gaps on ${e(host)}. The next step is to check the inside of the company.`;
  const step = (n, title, text) => `<div class="card"><h4>Step ${n}</h4><b>${title}</b><p>${text}</p></div>`;
  const decide = [
    'Name one senior person who owns privacy in your company.',
    fails.length ? `Approve the ${first.length > 1 ? `${first.length} urgent website fixes` : 'urgent website fix'}, so that the work can start.` : 'Ask your team to confirm the open points this month.',
    `Agree the dates: start by ${longDate(plan.start)} and finish by ${longDate(plan.end)}.`,
  ];
  return `<section class="close">${logos({ host, shots })}<h2>The next step: ${fails.length ? 'make your website compliant' : 'finish the work inside'}</h2><p class="lead">${found}</p>
    <div class="three path">${step(1, 'We agree the work', 'Your team and ours go through this report and settle what is done first, and by whom.')}${step(2, 'We correct it together', fails.length ? `${e(BRAND.company)} makes the changes on the website with your web team. Your legal adviser approves the words.` : `${e(BRAND.company)} helps your team with the open points. Your legal adviser approves the words.`)}${step(3, 'We check again', 'We run this same check on the finished website and show you what has changed.')}</div>
    <h3>To decide today</h3><div class="decide">${decide.map((text) => `<p><i></i>${text}</p>`).join('')}</div>
    <div class="dark call"><h3>Let us start now</h3><p>We are ready to begin with the ${fails.length ? 'website fixes' : 'review'} as soon as you say yes.</p><p><b>${e(BRAND.contactPhone)} · ${e(BRAND.contactEmail)} · ${e(BRAND.website.replace(/^https?:\/\/(www\.)?/, ''))}</b></p></div>
    ${rest.length ? '<p class="legal"><b>Law references:</b> S. means a Section of the Act. R. means a Rule under the DPDP Rules, 2025.</p>' : ''}
    <p class="legal">This is an automated check of publicly visible pages: ${e(pagesText(result, host))}. ${pictures.length ? `${takenOn(shots)} ` : ''}It is not legal advice and does not certify compliance. Please confirm the points with your legal adviser. Dates and fines reflect the position as understood in ${LAW_CHECKED}${plan.daysLeft ? '; the government has discussed an earlier deadline, so check before relying on the date' : ''}.</p></section>`;
}

// ---------- The summary ----------

// Three pages that make one point: act now. It names the problems of this website and leaves the rest to the
// detailed report. Every number is from the check, the calendar or the law. Nothing may be made to look worse.
const part = (body, extra) => (body ? `<div class="part${extra ? ' extra' : ''}">${body}</div>` : '');
const cross = (text, look = '') => `<p class="cross${look}">${text}</p>`;

function alarm({ result, host, shots, fails, reviews, first, plan, speed, now }) {
  const score = Math.min(100, Math.max(0, Math.round(Number(result.score) || 0)));
  const stat = (n, text, look) => `<div class="card stat${look}"><b>${n}</b><p>${text}</p></div>`;
  const side = speed?.mobile?.score != null ? 'mobile' : 'desktop';
  const fast = speed?.[side]?.score;
  const { facts } = result;
  const seen = Array.isArray(facts?.trackers) && [[facts.trackers.length, `tracking ${plural(facts.trackers.length, 'tool starts', 'tools start')}`], [Number(facts.trackingCookies) || 0, `tracking ${plural(Number(facts.trackingCookies) || 0, 'cookie is', 'cookies are')} saved`], [Number(facts.thirdParties) || 0, `outside ${plural(Number(facts.thirdParties) || 0, 'company is', 'companies are')} contacted`]];
  const leads = first.map((f) => f.words.lead).filter(Boolean).slice(0, 2);
  const [title, lead] = fails.length
    ? ['Your website is not ready for India’s privacy law', leads.length ? `Today, ${host} ${leads.join(', and ')}.` : `Today, ${host} has gaps to close for the new law.`]
    : ['Your website looks good. Is your company ready too?', `We found no clear gaps on ${host} from outside. The larger part of the work is inside the company.`];
  return `<section><div class="part">${logos({ host, shots })}<p class="kicker">Summary report for ${e(host)}</p><h1 class="loud">${title}</h1><p class="lead">${e(lead)}</p></div>
    ${part(`<div class="alarm">${plan.daysLeft ? `<b>${plan.daysLeft}</b><div><h3>${plural(plan.daysLeft, 'day')} left</h3><p>The main rules of the DPDP Act apply from <b>13 May 2027</b>. After that, gaps can lead to complaints, investigation and fines of up to <b>₹250 crore</b>.</p><small>Counted from ${shortDate(now)}</small></div>`
    : '<b>Now</b><div><h3>The law already applies</h3><p>The main rules of the DPDP Act have applied since <b>13 May 2027</b>. Gaps can lead to complaints, investigation and fines of up to <b>₹250 crore</b>.</p></div>'}</div>`)}
    ${part(`<div class="three stats">${stat(fails.length, `${plural(fails.length, 'gap')} in privacy that anyone can see`, fails.length ? '' : ' calm')}${stat(score, 'DPDP score out of 100', score >= 85 ? ' calm' : score >= 60 ? ' amberish' : '')}${fast == null ? stat(reviews.length, `${plural(reviews.length, 'point')} only your team can confirm`, reviews.length ? ' amberish' : ' calm') : stat(fast, `speed out of 100 on a ${side === 'mobile' ? 'phone' : 'computer'}`, { good: ' calm', fair: ' amberish', bad: '' }[speedState(fast)])}</div>
    <p class="own">The DPDP score is IKF’s own measure of what can be seen from outside. It is not a government rating.${fast == null ? '' : ' The speed score comes from Google PageSpeed Insights.'}</p>`)}
    ${part(seen && `<h3>What happens before a visitor agrees to anything</h3><div class="three stats">${seen.map(([n, text]) => stat(n, text, n ? '' : ' calm')).join('')}</div>`)}
    ${part(`<h3>Why this cannot wait</h3>${plan.daysLeft ? cross('Website fixes alone usually take <b>6 to 10 weeks</b>.') : ''}${cross('The law also covers <b>customer lists, apps, call centres, employee records and paper forms</b>.')}${cross('Every visitor, customer and job applicant can see for themselves how you treat their details.')}`)}</section>`;
}

// Every gap by name, without how it works or how to fix it. The first three stand out.
function problems({ result, fails, reviews, first, rest, speed, pictures }) {
  const noPolicy = fails.some((f) => f.id === 'policy-exists');
  const ofPolicy = (f) => noPolicy && Boolean(NEW_POLICY[f.id]);
  const names = (title, items) => part(items.length && `<h3>${title}</h3><div class="crosses">${items.map((text) => cross(e(text))).join('')}</div>`);
  const others = rest.filter((f) => !ofPolicy(f));
  const policy = rest.filter(ofPolicy);
  const tech = hasTech(result) ? openChecks(result.tech).filter((c) => !fails.some((f) => f.id === c.id)).map(wrongOf) : []; // a privacy gap is not counted again here
  const { where, list: slow } = causesOf(speed);
  const total = fails.length + tech.length + slow.length;
  const big = strongest(pictures);
  const nameOf = (f) => f.words.title || f.words.missing;
  const missing = [!hasTech(result) && 'the technology', !hasSpeed(speed) && 'the speed'].filter(Boolean);
  return `<section><div class="part"><h2 class="loud">${total ? `${total} ${plural(total, 'problem')} on your website` : 'What your team should confirm'}</h2>
    <p class="intro">${total ? 'We saw all of this from outside, without any login. So can your visitors, your customers and anyone who wants to complain.' : 'We saw no problem from outside. These are the points only your team can answer.'}</p></div>
    ${part(big && drawn(big))}
    ${first.length ? part(`<div class="worst${big ? ` side${first.length}` : ''}">${first.map((f) => `<div><h3>${e(nameOf(f))}</h3><p${big ? ' class="extra"' : ''}>${f.words.like ? `<b>In everyday terms:</b> ${e(f.words.like)}` : e(f.words.today)}</p></div>`).join('')}</div>`) : ''}
    ${names(`${others.length} more privacy ${plural(others.length, 'gap')}`, others.map(nameOf))}${names(`${policy.length} ${plural(policy.length, 'thing')} missing because there is no privacy policy`, policy.map((f) => f.words.missing))}
    ${names(`${tech.length} technical ${plural(tech.length, 'problem')}`, tech)}${names(`${slow.length} ${plural(slow.length, 'thing')} that ${plural(slow.length, 'makes', 'make')} it slow ${where}`, slow.map((c) => c.wrong))}
    ${part(!fails.length && reviews.length && `<h3>${reviews.length} ${plural(reviews.length, 'point')} to confirm</h3><div class="crosses">${reviews.map((f) => cross(e(CONFIRM[f.id] || headingOf(f)), ' open')).join('')}</div>`)}
    ${part(fails.length && reviews.length && `<div class="amber"><b>${reviews.length} more ${plural(reviews.length, 'point')}</b> could not be judged from outside. Only your team can confirm ${plural(reviews.length, 'it', 'them')}.</div>`)}
    ${part(missing.length && `<p class="own">We have not measured ${list(missing)} of this website yet, so there may be more.</p>`)}
    ${part(!fails.length && !reviews.length && `<h3>Inside the company: the larger part of the work</h3><div class="two">${INSIDE.map(([title, text]) => `<div class="card"><b>${title}</b><p>${text}</p></div>`).join('')}</div>`, true)}</section>`;
}

const fine = (title, crore, note) => `<div class="fine"><div><b>${title}</b><span>₹${crore} crore</span></div><i style="width:${(crore / 250) * 100}%"></i><p>${note}</p></div>`;
const finesOf = (fails) => {
  const failed = (id) => fails.some((f) => f.id === id);
  return `${fine('Not keeping people’s data safe', 250, failed('https') ? 'Your website has a gap here: its connection is not secure.' : 'Example: a customer list leaks because it was not properly protected.')}
    ${fine('Not reporting a data leak', 200, 'A leak must be told to the affected people and to the government.')}
    ${fine('Breaking the rules on children’s data', 200, failed('children') ? 'Your website seems to be for children, so these rules matter to you.' : 'A website check cannot judge this. Confirm it internally.')}
    ${fine('Breaking other duties under the law', 50, fails.some((f) => f.id !== 'https' && f.id !== 'children') ? 'Most gaps found on your website, such as consent and notice, fall here.' : 'Duties such as consent and notice fall here.')}`;
};

function price({ result, host, fails, plan }) {
  const late = plan.spareWeeks < 0;
  const step = (when, text) => `<div class="card"><h4>${when}</h4><p>${text}</p></div>`;
  return `<section><div class="part"><h2 class="loud">What waiting can cost you</h2><p class="intro">The highest fines the law allows:</p>${finesOf(fails)}
    <p class="own">These are upper limits, not automatic charges. The Data Protection Board can fine only a significant breach, after hearing the organisation.</p></div>
    ${part(`<h3>And the cost is more than a fine</h3>${cross('<b>Lost trust.</b> People do not give their details to a company that is careless with them.')}${cross('<b>Lost time.</b> Complaints and inquiries pull senior people away from the business.')}${cross('<b>Rushed spending.</b> Fixing under pressure costs more and risks mistakes.')}`)}
    ${part(`<h3>${late ? 'The time is already short. Start now.' : 'To be ready in time, start now'}</h3><div class="three when">${step('This week', 'Name one person who looks after privacy. See the detailed report with us.')}${step(`By ${longDate(plan.start)}`, 'Start the work on the website, the policy and the inside of the company.')}${step(`By ${longDate(plan.end)}`, `Finish the main work. ${!plan.daysLeft ? 'The rules already apply.' : late ? 'This is already after the deadline.' : plan.spareWeeks ? `That leaves only about ${plan.spareWeeks} ${plural(plan.spareWeeks, 'week')} spare.` : 'That leaves no time to spare.'}`)}</div>`)}
    ${part(`<div class="alarm call"><div><h3>Do not wait for the first complaint</h3><p>Talk to ${e(BRAND.company)} this week. We show you how to fix every problem.</p><p><b>${e(BRAND.contactPhone)} · ${e(BRAND.contactEmail)} · ${e(BRAND.website.replace(/^https?:\/\/(www\.)?/, ''))}</b></p></div></div>
    <p class="legal">This is an automated check of publicly visible pages: ${e(pagesText(result, host))}. It is not legal advice and does not certify compliance. Please confirm the points with your legal adviser. Dates and fines reflect the position as understood in ${LAW_CHECKED}${plan.daysLeft ? '; the government has discussed an earlier deadline, so check before relying on the date' : ''}.</p>`)}</section>`;
}

// Runs inside the page. Makes each page of the summary full: extra parts go when there is no room, a page
// that is still too long is set a little smaller, and room that is left goes between the parts.
function fillPages(room) {
  for (const page of document.querySelectorAll('section')) {
    const high = () => page.getBoundingClientRect().height;
    for (const extra of [...page.querySelectorAll('.extra')].reverse()) if (high() > room) extra.remove();
    for (let zoom = 0.98; high() > room && zoom > 0.7; zoom -= 0.02) page.style.zoom = zoom;
    const parts = [...page.children].slice(1);
    const gap = Math.min(34, (room - high()) / parts.length);
    if (gap > 0) for (const one of parts) one.style.paddingTop = `${Math.floor(gap)}px`;
  }
  return document.querySelectorAll('section').length;
}
// The same for the detailed report. Most parts are one page: a part that is a little too long is set smaller,
// and a short one gets more air. Only the gaps (.flow) may run over several pages.
function onePageEach(room) {
  // The further pictures stand after the first problems when there is room on that page, else after the list of gaps.
  const [urgent, proof, more] = ['.urgent', '.proof', '.more'].map((name) => document.querySelector(name));
  if (urgent) {
    let left = room;
    const put = (high) => { left = (left < high ? room : left) - high; };
    put(urgent.querySelector('h2').getBoundingClientRect().height + 19);
    for (const box of urgent.querySelectorAll('.problem')) {
      const last = box.querySelector('.trio').getBoundingClientRect().height + 28;
      let all = box.getBoundingClientRect().height + 18;
      const figure = box.querySelector('figure');
      // A picture that is only a little too tall for the page is set a little smaller, so that the card stays in one piece.
      for (let zoom = 0.97; figure && left < all + 6 && zoom > 0.79; zoom -= 0.03) {
        Object.assign(figure.style, { zoom, width: `${box.clientWidth - 32}px`, marginLeft: `${(box.clientWidth - 32) * (1 / zoom - 1) / 2}px` });
        all = box.getBoundingClientRect().height + 18;
      }
      if (figure && left < all + 6) { figure.removeAttribute('style'); all = box.getBoundingClientRect().height + 18; }
      // When the words have to go to the next page, they take the title with them.
      if (figure && left < all && left > all - last + 6) {
        const title = document.createElement('h3');
        title.textContent = `${box.querySelector('h3').textContent} (continued)`;
        title.style.gridColumn = '1 / -1';
        box.querySelector('.trio').prepend(title);
        box.querySelector('.trio').style.breakBefore = 'page';
        put(room);
        put(last + title.getBoundingClientRect().height + 18);
        continue;
      }
      if (figure) { if (left < all) { put(all - last); put(last); } else left -= all; } else put(all);
    }
    const first = proof && proof.querySelector('figure').getBoundingClientRect().bottom - proof.getBoundingClientRect().top;
    if (proof && more && left < first + 10) more.after(proof);
  }
  for (const page of document.querySelectorAll('section:not(.flow)')) {
    const high = () => page.getBoundingClientRect().height;
    for (let zoom = 0.98; high() > room && zoom > 0.74; zoom -= 0.02) page.style.zoom = zoom;
    const parts = [...page.children].filter((el) => el.previousElementSibling && !/^H[1-3]$/.test(el.previousElementSibling.tagName) && !el.matches('.own, .areas, .note, .legal, .lead'));
    const gap = Math.min(20, (room - high()) / parts.length);
    if (gap > 2) for (const one of parts) one.style.marginTop = `${parseFloat(getComputedStyle(one).marginTop) + Math.floor(gap)}px`;
  }
}
const A4 = { width: 698, height: 1027 }; // inside the margins of report-style.js

// ---------- The whole report ----------

export const KINDS = ['summary', 'detailed'];
const MOST = 14; // pages of the detailed report
const FITS = 4;
// speed is what lib/speed.js kept for this website, or null. shots is the same from lib/shots.js. fit sets a long report closer together: 0 is
// the approved look, and each step after it saves more room (report-style.js).
export function reportHtml(saved, now = Date.now(), { kind = 'detailed', speed = null, shots = null, fit = 0, early = false } = {}) {
  const result = { ...saved, findings: withWords(saved.findings) };
  const host = hostOf(result.finalUrl);
  const gaps = topGaps(result.findings, result.findings.length);
  const fails = gaps.filter((f) => f.status === 'fail');
  // The fix for early tracking is the cookie banner, so a missing banner is not a second urgent problem.
  // In the same way, what a policy should say is not a separate urgent problem when there is no policy.
  const failed = (id) => fails.some((f) => f.id === id);
  const partOf = (f) => (f.id === 'consent-banner' && failed('trackers-before-consent')) || (/^policy-(?!exists)/.test(f.id) && failed('policy-exists'));
  const own = fails.filter((f) => !partOf(f));
  const first = own.slice(0, 3);
  const all = { result, host, fails, reviews: gaps.filter((f) => f.status === 'review'), own, first, rest: fails.filter((f) => !first.includes(f)), plan: planDates(now), now, speed, day: speed?.tested ? shortDate(Date.parse(speed.tested)) : '' };
  Object.assign(all, { shots, early, fit, pictures: picturesOf({ shots, fails, result }) });
  const summary = kind === 'summary';
  const checked = Date.parse(result.scannedAt);
  const about = `${summary ? 'Summary report' : 'Website privacy check'} for ${host}${Number.isNaN(checked) ? '' : ` · Checked ${shortDate(checked)}`}`;
  // One line beside the page number: a long address leaves no room for the company name.
  const footer = about.length > 66 ? about : `${BRAND.legalName} · ${about}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(host)}: ${summary ? 'summary report' : 'privacy review'}</title><style>${reportCss(footer)}</style></head>
    <body${fit ? ` class="fit fit${fit}"` : ''}>${summary ? alarm(all) + problems(all) + price(all)
    : `${cover(all)}${why(all)}${visit(all)}${urgent(all)}${proof(all)}${more(all)}${techPages(all)}${beyond(all)}${planPage(all)}${nextStep(all)}`}</body></html>`;
}

export const pagesIn = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
// A website with very many gaps would need more pages than promised, so it is set closer together until it fits.
export async function reportPdf(result, options = {}) {
  // Loaded only when a PDF is made, because it brings a whole browser with it.
  const { newContext } = await import('./browser.js');
  const context = await newContext({ javaScriptEnabled: false, offline: true });
  try {
    const page = await context.newPage();
    let pdf;
    if (options.kind === 'summary') {
      await page.setViewportSize(A4);
      await page.emulateMedia({ media: 'print' });
      // The printed page can come out a little longer than the measured one: then try again with less room.
      for (let spare = 26; spare <= 86; spare += 20) {
        await page.setContent(reportHtml(result, Date.now(), options));
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        const sections = await page.evaluate(fillPages, A4.height - spare);
        pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
        if (pagesIn(pdf) <= sections) break;
      }
      return pdf;
    }
    await page.setViewportSize(A4);
    await page.emulateMedia({ media: 'print' });
    for (let fit = 0; fit < FITS; fit++) {
      // The open points go where they leave the least empty paper.
      for (const early of [true, false]) {
        await page.setContent(reportHtml(result, Date.now(), { ...options, fit, early }));
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        await page.evaluate(onePageEach, A4.height - 26);
        const made = await page.pdf({ preferCSSPageSize: true, printBackground: true });
        if (early || pagesIn(made) < pagesIn(pdf)) pdf = made;
      }
      if (pagesIn(pdf) <= MOST) break;
    }
    return pdf;
  } finally {
    await context.close();
  }
}
