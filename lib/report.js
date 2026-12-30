// The two reports IKF gives a client, filled in from the saved check. The detailed one is shown in a
// meeting, so it tells one story: where you stand, what it means for the business, what we saw,
// what to correct, technology and speed (report-tech.js), the plan, and the next step. The
// summary, which goes with the email: three pages that name five problems, count the others
// and say why they cannot wait. Both show one picture of the website, on the first page.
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
import { causesOf, hasSpeed, hasTech, openChecks, speedState, stackShort, techPages, wrongOf } from './report-tech.js';
import { byGroup } from './tech.js';
import { safeImage } from './shots.js';
import { CONFIRM, DUTIES, GAP, GROUPS, IMPACT, INSIDE, NEW_POLICY, NO_POLICY, NOT_FOUND, ROW_ORDER } from './report-words.js';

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
    if (noPolicy && basicWords(f).today === NOT_FOUND) return { today: NO_POLICY };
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
// Which picture shows which gap, and its words: a few on the picture itself, then what is wrong and why it
// matters, for someone who has never heard of the law. Only for a gap this check found.
const PICTURES = {
  home: { of: ['trackers-before-consent', 'consent-banner'],
    // The page may have been changed after the check: the picture must still agree with what the check found.
    // A picture with a cookie box beside "shows no cookie banner", or the other way round, would only confuse.
    ok: (shot, fails) => {
      const none = fails.some((f) => f.id === 'consent-banner' && !/^Your cookie banner/.test(f.detail || ''));
      return shot.banner ? !none && fails.some((f) => f.id === 'trackers-before-consent') : none;
    },
    say: (shot, fails, tools) => {
      if (shot.banner) return ['This box asks, but the tracking has already begun', 'Your website asks, but does not wait for the answer', 'It starts recording visitors before they choose. That is like asking “May I?” after you have already done it. The new law says: wait for the yes.'];
      const early = tools && fails.some((f) => f.id === 'trackers-before-consent');
      return ['Missing here: a box that asks “May we track your visit?”', early ? 'Visitors are tracked without being asked' : 'Visitors are not asked for permission',
        `${early ? `When this page opens, ${tools} ${plural(tools, 'tool starts', 'tools start')} recording what the visitor does. ` : 'Your website saves information about its visitors. '}Nobody asks them first. The new law says: ask, and start only after a yes.`];
    } },
  cookie: { of: ['consent-banner', 'trackers-before-consent'], ok: (shot, fails) => fails.some((f) => f.id === 'consent-banner' && /^Your cookie banner/.test(f.detail || '')),
    say: () => ['Missing here: a button to say no', 'Visitors can only say yes', 'This box lets people accept tracking, but gives them no way to refuse it. The new law says it must be a free choice.'] },
  ticked: { of: ['form-prechecked'], say: () => ['Already ticked', 'Your website says yes for the visitor', 'This box is ticked before the visitor does anything. The new law says people must tick it themselves.'] },
  form: { of: ['form-notice'], say: () => ['Missing here: why you need these details', 'People are not told what happens to their details', 'This form asks for personal details, such as a name or a phone number. It does not say what you will do with them. The new law says: tell people before they send it.'] },
  footer: { of: ['policy-exists', 'policy-linked'], say: (shot) => [shot.link ? 'We found no policy behind this link' : 'Missing here: a link to your privacy policy', 'Visitors cannot read how you use their details', `A privacy policy is the page that explains this. ${shot.link ? 'The link is there, but we could not find the policy behind it.' : 'People look for it here, at the bottom of the page. We found no link to one.'} The new law says: explain it clearly.`] },
  policy: { of: Object.keys(GAP).filter((id) => /^policy-(?!exists|linked)/.test(id)),
    // The page may have been changed after an old check: then its picture proves nothing.
    ok: (shot, fails) => !shot.namesLaw || !fails.some((f) => f.id === 'policy-dpdp'),
    say: (shot, fails) => { const n = fails.filter((f) => /^policy-/.test(f.id)).length; return [`${n} ${plural(n, 'point is', 'points are')} missing on this page`, 'Your privacy policy is not complete', `This page should tell people how you use their details and what they can ask of you. We could not find ${n} of the points that the new law expects.`]; } },
  date: { of: ['policy-date'], say: (shot) => [`Last changed in ${shot.date}`, 'Your privacy policy is older than the new rules', 'The rules of the new law came out in November 2025. This page was written before them, so it needs to be checked again.'] },
  end: { of: ['policy-rights', 'policy-grievance', 'policy-withdraw'], ok: (shot, fails) => fails.some((f) => f.id === shot.lacks),
    say: (shot) => ['The page ends here', ...({
      'policy-rights': ['People are not told about their rights', 'Your privacy policy does not say that people can see, correct and delete their details. The new law gives them this right.'],
      'policy-grievance': ['People are not told how to complain', 'Your privacy policy does not say how to complain to you. The new law says there must be a clear way.'],
      'policy-withdraw': ['People are not told how to say stop', 'Your privacy policy does not say how to take a permission back. The new law says it must be as easy as giving it.'],
    })[shot.lacks]] },
  oldlaw: { of: ['policy-dpdp'], say: () => ['This is the old law', 'Your privacy policy follows the old law', 'It is based on the rules of 2011 and does not name the new law, the DPDP Act.'] },
};
function picturesOf({ shots, fails, result }) {
  const tools = result.facts?.trackers?.length || 0;
  return (shots?.shots || []).filter((shot) => safeImage(shot.src) && PICTURES[shot.id]?.of.some((id) => fails.some((f) => f.id === id)) && PICTURES[shot.id].ok?.(shot, fails) !== false)
    .map((shot) => { const [mark, title, text] = PICTURES[shot.id].say(shot, fails, tools); return { ...shot, of: shot.id === 'end' ? [shot.lacks] : PICTURES[shot.id].of, words: mark, title, text, where: pageOf(shot).trim() }; });
}
const percent = (n) => Math.min(100, Math.max(0, Number(n) || 0));
// The words on a picture are large, because many people open the report on a phone, where a page is less than
// half its size. They stand beside the mark: on the side where there is room, and never past the edge.
const LABEL = { width: 698, letter: 11.4, line: 26, most: 560 };
function drawn(shot) {
  const shape = Math.min(4, Math.max(1, Number(shot.shape) || 1.6));
  const high = LABEL.width / shape;
  const m = shot.mark && shot.words ? { x: percent(shot.mark.x), y: percent(shot.mark.y), w: percent(shot.mark.w), h: percent(shot.mark.h) } : null;
  // Without a spot to mark, a dashed box shows what should stand there. Of such a picture the top part is enough.
  let label = shot.words ? `<b class="ghost">${e(shot.words)}</b>` : '';
  const top = !m && shape < 2 ? ' top" style="aspect-ratio:2' : '';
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
  return `<figure class="shot"><div class="screen${top}"><img src="${safeImage(shot.src)}" alt=""${top ? ' style="height:100%"' : ''}>${m ? `<i style="left:${m.x}%;top:${m.y}%;width:${m.w}%;height:${m.h}%"></i>` : ''}${label}</div><figcaption><b>${e(shot.title)}</b><span>${e(shot.text)}</span>${shot.where ? `<small>${e(shot.where)}</small>` : ''}</figcaption></figure>`;
}
// Each report shows one picture, on its first page: one that points at an exact spot says the most, then the home page.
const strongest = (pictures) => ['form', 'cookie', 'ticked', 'home', 'footer', 'policy', 'oldlaw', 'date', 'end'].map((id) => pictures.find((p) => p.id === id && (p.mark || id === 'home'))).find(Boolean) || pictures[0];
const takenOn = (shots) => (shots?.taken ? `Picture of the website taken on ${shortDate(Date.parse(shots.taken))}.` : '');

// ---------- The problems ----------

// Every problem of a website in one list, for both reports: the first ones, the other privacy gaps, the technical points and
// what slows the page down. The place in this list is the number of a problem, so number 7 is the same in both reports.
const MOST_FIRST = 5;
function problemList({ result, fails, own, speed }) {
  const noPolicy = fails.some((f) => f.id === 'policy-exists');
  const ofPolicy = (f) => noPolicy && Boolean(NEW_POLICY[f.id]); // a part of the policy that has to be written anyway
  const order = GROUPS.map(([id]) => id);
  const place = (f) => order.indexOf(f.words.group) * 100 + (ROW_ORDER.indexOf(f.id) + 1 || 99);
  const sorted = (list) => [...list].sort((a, b) => place(a) - place(b));
  const first = [...own, ...sorted(fails.filter((f) => !own.includes(f) && !ofPolicy(f)))].slice(0, MOST_FIRST);
  const rest = sorted(fails.filter((f) => !first.includes(f)));
  const tech = hasTech(result) ? openChecks(result.tech).filter((c) => !fails.some((f) => f.id === c.id)) : []; // a privacy gap is not counted again
  const list = [...first.map((f) => ({ kind: 'privacy', id: f.id, name: f.words.title || f.words.missing, text: f.words.like ? `<b>In everyday terms:</b> ${e(f.words.like)}` : e(f.words.today || '') })),
    ...rest.map((f) => ({ kind: 'privacy', id: f.id, name: f.words.missing })), ...tech.map((c) => ({ kind: 'technical', id: c.id, name: wrongOf(c) })), ...causesOf(speed).list.map((c) => ({ kind: 'speed', id: c.wrong, name: c.wrong }))];
  return { first, rest, list, numberOf: (kind, id) => list.findIndex((p) => p.kind === kind && p.id === id) + 1 };
}
// "16 about privacy, 6 technical and 6 about speed"
const kindsOf = (problems) => {
  const parts = [['privacy', 'about privacy'], ['technical', 'technical'], ['speed', 'about speed']].map(([kind, words]) => [problems.filter((p) => p.kind === kind).length, words]).filter(([n]) => n);
  return problems.length ? list(parts.map(([n, words]) => `${n} ${words}`)) : '';
};
const totalText = (problems) => `${plural(problems.length, 'problem')} on the website${problems.length ? `: ${kindsOf(problems)}` : ''}`;
// Where each problem is in the detailed report.
function overview({ list: problems, first }) {
  const rows = [['To fix first', problems.slice(0, first.length)], ['More privacy gaps', problems.slice(first.length).filter((p) => p.kind === 'privacy')], ['Technical', problems.filter((p) => p.kind === 'technical')], ['Speed', problems.filter((p) => p.kind === 'speed')]].filter(([, some]) => some.length);
  const range = (some) => { const [from, to] = [problems.indexOf(some[0]) + 1, problems.indexOf(some.at(-1)) + 1]; return from === to ? from : `${from}–${to}`; };
  return problems.length ? `<div class="all keep"><h3>${problems.length === 1 ? 'The problem' : `All ${problems.length} problems`} in this report</h3><div>${rows.map(([name, some]) => `<p><b>${range(some)}</b>${name}</p>`).join('')}</div><small>The summary report uses the same numbers.</small></div>` : '';
}

// ---------- The pages ----------

const AREA_ORDER = ['Cookies and tracking', "People's rights", 'Privacy policy', 'Forms', 'Children', 'Security'];

const bottomLine = (plan) => `<div class="dark line"><h4>The bottom line</h4><p>This is a legal duty, not a website improvement. ${plan.daysLeft ? 'The main rules apply from <b>13 May 2027</b>. After that, gaps can lead to complaints, investigation and fines.'
  : 'The main rules have applied since <b>13 May 2027</b>. Gaps can lead to complaints, investigation and fines.'}</p></div>`;

// With a picture on the page, the bottom line moves to the next page and the agenda becomes one line.
function cover({ result, host, shots, fails, reviews, first, list: problems, plan, now, picture }) {
  const left = plan.daysLeft;
  const leads = first.map((f) => f.words.lead).filter(Boolean).slice(0, 2);
  const [title, lead] = fails.length
    ? ['Your website is not yet ready for India’s privacy law', leads.length ? `Today, ${host} ${leads.join(', and ')}.` : `Today, ${host} has gaps to close for the new law.`]
    : reviews.length ? ['Your website looks good, with a few points to confirm', `We found no clear gaps on ${host} from outside. Some points need your team to confirm them.`]
      : ['Your website looks good from outside', `We found no privacy gaps on ${host}. The larger part of the work is inside the company.`];
  const score = Math.min(100, Math.max(0, Math.round(Number(result.score) || 0)));
  const areas = AREA_ORDER.map((name) => [name.replace("'", '’'), areaScore(result.findings, name)]).filter(([, s]) => s !== null);
  const stat = (n, text, calm) => `<div class="card stat${calm ? ' calm' : ''}"><b>${n}</b><p>${text}</p></div>`;
  const agenda = ['What this means for your business', fails.length ? 'What we saw on your website' : 'What is already in order', fails.length ? 'What to correct, and how' : 'What your team should confirm', 'The plan and the next step'];
  return `<section${picture ? ' class="pictured"' : ''}>${logos({ host, shots })}<p class="kicker">Privacy review of ${e(host)}</p><h1>${title}</h1><p class="lead">${e(lead)}</p>
    ${picture ? drawn(picture) : bottomLine(plan)}
    <div class="three">${left ? stat(left, `${plural(left, 'day')} left, counted from ${shortDate(now)}`) : stat('Now', 'the main rules already apply')}${stat(problems.length, totalText(problems), !problems.length)}${stat(reviews.length, `${plural(reviews.length, 'point')} to confirm with your team`, !reviews.length)}</div>
    <h3>Readiness score: ${score} out of 100</h3><div class="bar${score >= 85 ? ' good' : ''}"><i style="width:${score}%"></i></div>
    <p class="areas">Score by area: ${areas.map(([name, s]) => `${e(name)} ${s}`).join(' · ')}</p><p class="own">This is IKF’s own measure of what can be seen from outside. It is not a government rating.</p>
    ${picture ? '' : `<h3>What we will go through</h3><div class="agenda">${agenda.map((text, i) => `<div><b>${i + 1}</b><p>${text}</p></div>`).join('')}</div>`}</section>`;
}

function why({ fails, plan, picture }) {
  return `<section><h2>What this means for your business</h2>
    ${picture ? bottomLine(plan) : ''}
    <p class="intro">The DPDP Act is India’s law on how companies handle people’s details, such as names, phone numbers and emails. In one line: <b>ask clearly, use only for what you said, keep it safe, and let people change their mind.</b></p>
    <div class="two effects"><div class="card"><b>Your customers</b><p>Any visitor, customer or job applicant can see ${fails.length ? 'these gaps' : 'how you treat details'} for themselves. Trust is hard to win back.</p></div>
    <div class="card"><b>Your sales and marketing</b><p>You must be able to prove that people agreed. Enquiries and contact lists without that proof are hard to rely on.</p></div>
    <div class="card"><b>Your bigger clients and partners</b><p>They have the same duties, so they may ask how you protect the details they share with you.</p></div>
    <div class="card"><b>Your management’s time</b><p>Complaints and inquiries pull senior people away from work. Fixing in a hurry also costs more.</p></div></div>
    <h3>The highest fines the law allows</h3>
    ${finesOf(fails)}
    <div class="card limits">These are upper limits, not automatic charges. The Data Protection Board (the government body that decides complaints) can fine only a significant breach, after hearing the organisation. It also looks at how serious the problem was and what the company did to reduce the harm, so early work counts. After two or more fines, it can advise the government to block a website.</div></section>`;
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

// What a visitor meets. The first problems follow on the same page.
function visit(all) {
  const { result, first } = all;
  const seen = steps(result);
  return seen ? `<section${first.length ? ' class="flow"' : ''}><h2>When someone opens your website</h2>${seen}${overview(all)}</section>` : '';
}

// The first problems, one after the other: what we saw, what it means for the business, what to correct.
function urgent(all) {
  const { result, first } = all;
  if (!first.length) return '';
  const box = (f, i) => {
    const w = f.words;
    return `<div class="problem"><h3>${i + 1}. ${e(w.title)}</h3>
      <div class="trio"><div><h4>What we saw</h4><p>${e(w.today)}</p>${w.like ? `<p class="like">In everyday terms: ${e(w.like)}</p>` : ''}</div>
      <div><h4>What it means for you</h4><p>${e(IMPACT[f.id] || 'This is a duty under the new law, so it needs an owner in your company.')}</p></div>
      <div class="change"><h4>What to correct</h4><p>${e(w.change)}</p></div></div></div>`;
  };
  return `<section class="urgent flow${steps(result) ? ' run' : ''}"><h2>The ${first.length === 1 ? 'problem' : `${first.length} problems`} to fix first</h2>${steps(result) ? '' : overview(all)}${first.map(box).join('')}</section>`;
}
function more(all) {
  const { result, fails, reviews, rest, early, numberOf } = all;
  if (!rest.length) return '';
  const failed = (id) => fails.some((f) => f.id === id);
  const rights = failed('rights-route') ? scoreOf(result.findings.filter((f) => f.area === "People's rights")) : null;
  const groups = GROUPS.map(([id, title]) => [id === 'rights' && rights !== null ? `${title}: score ${rights} out of 100` : title,
    rest.filter((f) => f.words.group === id)]).filter(([, rows]) => rows.length);
  const need = failed('policy-exists') ? ' You need one that follows the new law.' : failed('policy-dpdp') ? ' It needs to be rewritten for the new law.' : fails.some((f) => f.id.startsWith('policy-')) ? ' It needs some changes for the new law.' : '';
  const row = (f) => { const w = f.words; return `<div class="row"><div><b>${numberOf('privacy', f.id)}. ${e(w.missing)}</b>${w.law ? `<small>${e(w.law)}</small>` : ''}</div><span>${e(IMPACT[f.id] || '')}</span><span class="do">${e(w.todo)}</span></div>`; };
  const heads = '<div class="row heads"><h4>What is missing</h4><h4>What it means for you</h4><h4>What to correct</h4></div>';
  // A long list is set closer together, and its last rows stay with the box below them, so no page holds only that box.
  const body = groups.map(([title, rows]) => [`<div class="keep">${title === groups[0][0] ? heads : ''}<h3 class="group">${e(title)}</h3>${row(rows[0])}</div>`, ...rows.slice(1).map(row)]).flat();
  // The title stays with the first row, so it never stands alone at the end of a page.
  body[0] = body[0].replace('<div class="keep">', () => `<div class="keep"><h2>${rest.length} more privacy ${plural(rest.length, 'gap')} to close</h2>
    <p class="policy">Your <b>privacy policy</b> is the page that tells people what you do with their details.${need}</p>`);
  return `<section class="more flow run${rest.length > 13 ? ' tight' : ''}">
    ${body.slice(0, -2).join('')}<div class="last">${body.slice(-2).join('')}<div class="amber test"><b>A simple test for your leadership:</b> if a customer asked today, “What do you hold about me, and can you delete it?”, who would answer, and by when? If there is no clear name and date, this is a gap.</div></div>${early ? openPoints(reviews) : ''}</section>`;
}

// The open points follow the list of gaps when there is room for them there. If not, they open the page after it (reportPdf tries both).
const openPoints = (reviews) => (reviews.length ? `<div class="keep"><h3 class="confirm">${reviews.length} ${plural(reviews.length, 'point')} your team should confirm</h3><div class="amber asks">${reviews.map((f) => `<p>• ${e(CONFIRM[f.id] || headingOf(f))}</p>`).join('')}</div></div>` : '');
// The foreign companies whose tools on this website receive details of people. A tool we do not know is left out.
const ABROAD = [['Google', /^Google (?!Fonts|Tag Manager)/], ['Meta (Facebook)', /^(Meta|Facebook)\b/], ['Microsoft', /^Microsoft (365|Clarity|Ads)/], ['LinkedIn', /^LinkedIn/], ['HubSpot', /^HubSpot/], ['Hotjar', /^Hotjar/], ['X (Twitter)', /^X \(Twitter\)/], ['TikTok', /^TikTok/],
  ['Mixpanel', /^Mixpanel/], ['Mailchimp', /^Mailchimp/], ['Salesforce', /^Salesforce/], ['Tawk.to', /^Tawk/], ['Intercom', /^Intercom/], ['Zendesk', /^Zendesk/], ['Stripe', /^Stripe/], ['PayPal', /^PayPal/]];
function duties(result) {
  const names = [...(result.facts?.trackers || []), ...(hasTech(result) ? byGroup(result.tech).filter((g) => g.people).flatMap((g) => g.names) : [])];
  const has = (id, ...states) => result.findings.some((f) => f.id === id && (!states.length || states.includes(f.status)));
  const seen = { forms: has('form-notice'), child: has('children', 'fail', 'review'), email: (result.tech?.tools || []).some((t) => t.group === 'email' && ABROAD.some(([, tool]) => tool.test(t.name))), abroad: ABROAD.filter(([, tool]) => names.some((n) => tool.test(n))).map(([name]) => name) };
  return `<h3>Other duties to check with your team</h3><p class="door">A website check cannot see these, so they are not counted as problems.</p>
    <div class="duties">${DUTIES.map((d) => `<div><div><b>${d.title}</b><small>${d.law}</small></div><p>${e(d.text(seen))}</p></div>`).join('')}</div>`;
}
function beyond({ result, reviews, first, rest, early }) {
  const passed = new Set(result.findings.filter((f) => f.status === 'pass').map((f) => f.id));
  const good = goodText(passed);
  // Told of a right, but given no way to use it.
  const route = passed.has('policy-rights') && [...first, ...rest].some((f) => f.id === 'rights-route');
  return `<section><h2>Beyond what a website check can prove</h2>
    ${early && rest.length ? '' : openPoints(reviews)}
    <h3>Inside the company: the larger part of the work</h3><p class="door">The website is the front door. The law also covers apps, customer databases, call centres, employee records and paper forms that are typed in later.</p>
    <div class="two">${INSIDE.map(([title, text]) => `<div class="card"><b>${title}</b><p>${text}</p></div>`).join('')}</div>
    ${!(early && rest.length) && reviews.length > 14 ? '</section><section>' : '' /* a long list of open points needs the page for itself */}${duties(result)}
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
  const { result, host, fails, reviews, first, rest, list: problems, plan, shots, picture } = all;
  const count = `${problems.length} ${plural(problems.length, 'problem')}`;
  const found = fails.length ? `We have found ${count} on ${e(host)}: ${kindsOf(problems)}. The next step is to correct ${plural(problems.length, 'it', 'them')}.`
    : problems.length ? `We found no clear privacy gaps on ${e(host)}, but ${count} to correct: ${kindsOf(problems)}. The next step is to correct ${plural(problems.length, 'it', 'them')} and check the inside of the company.`
    : reviews.length ? `We found no clear gaps on ${e(host)}. The next step is to confirm ${reviews.length} ${plural(reviews.length, 'point')} and check the inside of the company.` : `We found no gaps on ${e(host)}. The next step is to check the inside of the company.`;
  const step = (n, title, text) => `<div class="card"><h4>Step ${n}</h4><b>${title}</b><p>${text}</p></div>`;
  const decide = [
    'Name one senior person who owns privacy in your company.',
    fails.length ? `Approve the work on ${first.length > 1 ? `the first ${first.length} problems` : 'the first problem'}, so that it can start.` : 'Ask your team to confirm the open points this month.',
    `Agree the dates: start by ${longDate(plan.start)} and finish by ${longDate(plan.end)}.`,
  ];
  return `<section class="close">${logos({ host, shots })}<h2>The next step: ${fails.length ? 'make your website compliant' : 'finish the work inside'}</h2><p class="lead">${found}</p>
    <div class="three path">${step(1, 'We agree the work', 'Your team and ours go through this report and settle what is done first, and by whom.')}${step(2, 'We correct it together', fails.length ? `${e(BRAND.company)} makes the changes on the website with your web team. Your legal adviser approves the words.` : `${e(BRAND.company)} helps your team with the open points. Your legal adviser approves the words.`)}${step(3, 'We check again', 'We run this same check on the finished website and show you what has changed.')}</div>
    <h3>To decide today</h3><div class="decide">${decide.map((text) => `<p><i></i>${text}</p>`).join('')}</div>
    <div class="dark call"><h3>Let us start now</h3><p>We are ready to begin with the ${fails.length ? 'website fixes' : 'review'} as soon as you say yes.</p><p><b>${e(BRAND.contactPhone)} · ${e(BRAND.contactEmail)} · ${e(BRAND.website.replace(/^https?:\/\/(www\.)?/, ''))}</b></p></div>
    <p class="legal"><b>Law references:</b> S. means a Section of the Act. R. means a Rule under the DPDP Rules, 2025.</p>
    <p class="legal">This is an automated check of publicly visible pages: ${e(pagesText(result, host))}. ${picture ? `${takenOn(shots)} ` : ''}It is not legal advice and does not certify compliance. Please confirm the points with your legal adviser. Dates and fines reflect the position as understood in ${LAW_CHECKED}${plan.daysLeft ? '; the government has discussed an earlier deadline, so check before relying on the date' : ''}.</p></section>`;
}

// ---------- The summary ----------

// Three pages that make one point: act now. It names the first problems of this website and leaves the rest to the
// detailed report. Every number is from the check, the calendar or the law. Nothing may be made to look worse.
const part = (body, extra) => (body ? `<div class="part${extra ? ' extra' : ''}">${body}</div>` : '');
const cross = (text, look = '') => `<p class="cross${look}">${text}</p>`;

// What a visitor meets, and why it matters. Beside the picture there is no room for these, so then they stand on the second page.
function seenBefore({ facts }) {
  if (!Array.isArray(facts?.trackers)) return '';
  const [cookies, others] = [Number(facts.trackingCookies) || 0, Number(facts.thirdParties) || 0];
  const seen = [[facts.trackers.length, `tracking ${plural(facts.trackers.length, 'tool starts', 'tools start')}`], [cookies, `tracking ${plural(cookies, 'cookie is', 'cookies are')} saved`], [others, `outside ${plural(others, 'company is', 'companies are')} contacted`]];
  return part(`<h3>What happens before a visitor agrees to anything</h3><div class="three stats">${seen.map(([n, text]) => `<div class="card stat${n ? '' : ' calm'}"><b>${n}</b><p>${text}</p></div>`).join('')}</div>`);
}
const cannotWait = ({ plan }) => part(`<h3>Why this cannot wait</h3>${plan.daysLeft ? cross('Website fixes alone usually take <b>6 to 10 weeks</b>.') : ''}${cross('The law also covers <b>customer lists, apps, call centres, employee records and paper forms</b>.')}${cross('Every visitor, customer and job applicant can see for themselves how you treat their details.')}`);

function alarm(all) {
  const { result, host, shots, fails, reviews, first, list: problems, plan, speed, now, picture } = all;
  const score = Math.min(100, Math.max(0, Math.round(Number(result.score) || 0)));
  const stat = (n, text, look) => `<div class="card stat${look}"><b>${n}</b><p>${text}</p></div>`;
  const side = speed?.mobile?.score != null ? 'mobile' : 'desktop';
  const fast = speed?.[side]?.score;
  const leads = first.map((f) => f.words.lead).filter(Boolean).slice(0, 2);
  const [title, lead] = fails.length
    ? ['Your website is not ready for India’s privacy law', leads.length ? `Today, ${host} ${leads.join(', and ')}.` : `Today, ${host} has gaps to close for the new law.`]
    : ['Your website looks good. Is your company ready too?', `We found no clear gaps on ${host} from outside. The larger part of the work is inside the company.`];
  return `<section${picture ? ' class="pictured"' : ''}><div class="part">${logos({ host, shots })}<p class="kicker">Summary report for ${e(host)}</p><h1 class="loud">${title}</h1><p class="lead">${e(lead)}</p></div>
    ${part(picture && drawn(picture))}
    ${part(`<div class="alarm">${plan.daysLeft ? `<b>${plan.daysLeft}</b><div><h3>${plural(plan.daysLeft, 'day')} left</h3><p>The main rules of the DPDP Act apply from <b>13 May 2027</b>. After that, gaps can lead to complaints, investigation and fines of up to <b>₹250 crore</b>.</p><small>Counted from ${shortDate(now)}</small></div>`
    : '<b>Now</b><div><h3>The law already applies</h3><p>The main rules of the DPDP Act have applied since <b>13 May 2027</b>. Gaps can lead to complaints, investigation and fines of up to <b>₹250 crore</b>.</p></div>'}</div>`)}
    ${part(`<div class="three stats">${stat(problems.length, totalText(problems), problems.length ? '' : ' calm')}${stat(score, 'DPDP score out of 100', score >= 85 ? ' calm' : score >= 60 ? ' amberish' : '')}${fast == null ? stat(reviews.length, `${plural(reviews.length, 'point')} only your team can confirm`, reviews.length ? ' amberish' : ' calm') : stat(fast, `speed out of 100 on a ${side === 'mobile' ? 'phone' : 'computer'}`, { good: ' calm', fair: ' amberish', bad: '' }[speedState(fast)])}</div>
    <p class="own">The DPDP score is IKF’s own measure of what can be seen from outside. It is not a government rating.${fast == null ? '' : ' The speed score comes from Google PageSpeed Insights.'}</p>`)}
    ${picture ? '' : seenBefore(result) + cannotWait(all)}</section>`;
}

// Five problems by name, the most urgent first. The others are only counted: they are a reason to go through the detailed
// report with our team. Their names are not in the file at all, not even under the blur: every letter is replaced.
const SHOWN = MOST_FIRST;
const LINES = 6;
const unreadable = (text) => [...text].map((c, i) => (/\s/.test(c) ? ' ' : 'noeasrumc'[(i * 7) % 9])).join('');
function problems(all) {
  const { result, fails, reviews, list: found, speed, picture } = all;
  const total = found.length;
  const hidden = found.slice(SHOWN);
  const missing = [!hasTech(result) && 'the technology', !hasSpeed(speed) && 'the speed'].filter(Boolean);
  return `<section><div class="part"><h2 class="loud">${total ? `${total} ${plural(total, 'problem')} on your website` : 'What your team should confirm'}</h2>
    <p class="intro">${total ? `${hidden.length ? `Here are ${SHOWN} of them. ` : ''}We saw all of this from outside, without any login. So can your visitors, your customers and anyone who wants to complain.` : 'We saw no problem from outside. These are the points only your team can answer.'}</p></div>
    ${part(total && `<div class="worst">${found.slice(0, SHOWN).map((x, i) => `<div><h3>${i + 1}. ${e(x.name)}</h3>${x.text ? `<p>${x.text}</p>` : ''}</div>`).join('')}</div>`)}
    ${part(hidden.length && `<div class="locked"><div class="blurred" aria-hidden="true">${hidden.slice(0, LINES).map((x) => `<p>${unreadable(x.name)}</p>`).join('')}</div>
      <div class="dark unlock"><h3>${hidden.length} more ${plural(hidden.length, 'problem')} found</h3><p>${capital(kindsOf(hidden))}. ${hidden.length > 1 ? `They are numbers ${SHOWN + 1} to ${total}` : `It is number ${total}`} in the detailed report. Talk to our team, and we will go through ${plural(hidden.length, 'it', 'them')} with you.</p><p><b>${e(BRAND.contactPhone)} · ${e(BRAND.contactEmail)}</b></p></div></div>`)}
    ${part(stackShort(result))}
    ${picture ? seenBefore(result) : ''}
    ${part(!fails.length && reviews.length && `<h3>${reviews.length} ${plural(reviews.length, 'point')} to confirm</h3><div class="crosses">${reviews.slice(0, 8).map((f) => cross(e(CONFIRM[f.id] || headingOf(f)), ' open')).join('')}</div>${reviews.length > 8 ? `<p class="own">The other ${reviews.length - 8} are in the detailed report.</p>` : ''}`)}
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

function price({ result, host, fails, plan, picture }) {
  const late = plan.spareWeeks < 0;
  const step = (when, text) => `<div class="card"><h4>${when}</h4><p>${text}</p></div>`;
  return `<section><div class="part"><h2 class="loud">What waiting can cost you</h2><p class="intro">The highest fines the law allows:</p>${finesOf(fails)}
    <p class="own">These are upper limits, not automatic charges. The Data Protection Board can fine only a significant breach, after hearing the organisation.</p></div>
    ${part(`<h3>And the cost is more than a fine</h3>${cross('<b>Lost trust.</b> People do not give their details to a company that is careless with them.')}${cross('<b>Lost time.</b> Complaints and inquiries pull senior people away from the business.')}${cross('<b>Rushed spending.</b> Fixing under pressure costs more and risks mistakes.')}`)}
    ${part(`<h3>${late ? 'The time is already short. Start now.' : 'To be ready in time, start now'}</h3>${picture ? `<p class="own">Website fixes alone usually take 6 to 10 weeks. The law also covers customer lists, apps, call centres, employee records and paper forms.</p>` : ''}<div class="three when">${step('This week', 'Name one person who looks after privacy. See the detailed report with us.')}${step(`By ${longDate(plan.start)}`, 'Start the work on the website, the policy and the inside of the company.')}${step(`By ${longDate(plan.end)}`, `Finish the main work. ${!plan.daysLeft ? 'The rules already apply.' : late ? 'This is already after the deadline.' : plan.spareWeeks ? `That leaves only about ${plan.spareWeeks} ${plural(plan.spareWeeks, 'week')} spare.` : 'That leaves no time to spare.'}`)}</div>`)}
    ${part(`<div class="alarm call"><div><h3>Do not wait for the first complaint</h3><p>Talk to ${e(BRAND.company)} this week. We show you how to fix every problem.</p><p><b>${e(BRAND.contactPhone)} · ${e(BRAND.contactEmail)} · ${e(BRAND.website.replace(/^https?:\/\/(www\.)?/, ''))}</b></p></div></div>
    <p class="legal">This is an automated check of publicly visible pages: ${e(pagesText(result, host))}. It is not legal advice and does not certify compliance. Please confirm the points with your legal adviser. Dates and fines reflect the position as understood in ${LAW_CHECKED}${plan.daysLeft ? '; the government has discussed an earlier deadline, so check before relying on the date' : ''}.</p>`)}</section>`;
}

// Runs inside the page. Makes each page of the summary full: extra parts go when there is no room, a page
// that is still too long is set a little smaller, and room that is left goes between the parts.
function fillPages(room) {
  for (const page of document.querySelectorAll('section')) {
    const high = () => page.getBoundingClientRect().height;
    // The picture gives way first, but stays large enough to read on a phone.
    const figure = page.querySelector('figure');
    for (let size = 98; figure && high() > room && size >= 80; size -= 2) Object.assign(figure.style, { zoom: size / 100, width: '698px', marginLeft: `${349 * (100 / size - 1)}px` });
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
  const found = problemList({ result, fails, own, speed });
  const all = { result, host, fails, reviews: gaps.filter((f) => f.status === 'review'), own, ...found, plan: planDates(now), now, speed, day: speed?.tested ? shortDate(Date.parse(speed.tested)) : '' };
  Object.assign(all, { shots, early, picture: strongest(picturesOf({ shots, fails, result })) });
  const summary = kind === 'summary';
  const checked = Date.parse(result.scannedAt);
  const about = `${summary ? 'Summary report' : 'Website privacy check'} for ${host}${Number.isNaN(checked) ? '' : ` · Checked ${shortDate(checked)}`}`;
  // One line beside the page number: a long address leaves no room for the company name.
  const footer = about.length > 66 ? about : `${BRAND.legalName} · ${about}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(host)}: ${summary ? 'summary report' : 'privacy review'}</title><style>${reportCss(footer)}</style></head>
    <body${fit ? ` class="fit fit${fit}"` : ''}>${summary ? alarm(all) + problems(all) + price(all)
    : `${cover(all)}${why(all)}${visit(all)}${urgent(all)}${more(all)}${techPages(all)}${beyond(all)}${planPage(all)}${nextStep(all)}`}</body></html>`;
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
