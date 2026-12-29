// The technology and speed parts of the two reports. The detailed one gets a page for each, with what
// to do about it. The summary only says what is wrong. A result we do not have is said to be missing.
import { escapeHtml as e } from './http.js';
import { byGroup } from './tech.js';
import { metricText, METRICS } from './speed.js';

const WORD = { good: 'Good', fair: 'Could be better', bad: 'Needs work', unknown: 'Not checked' };
const mark = (state, word = WORD[state]) => `<span class="mark ${state}">${word}</span>`;
export const speedState = (score) => (score >= 90 ? 'good' : score >= 50 ? 'fair' : 'bad');
const short = (names, most) => (names.length > most ? `${names.slice(0, most).join(', ')} and ${names.length - most} more` : names.join(', '));

export const hasTech = (result) => Array.isArray(result.tech?.checks);
export const hasSpeed = (speed) => speed?.mobile?.score != null || speed?.desktop?.score != null;
const NO_TECH = 'The technology of this website was not read in this check. A new check of the website adds it.';
const NO_SPEED = 'The speed of this website has not been measured yet.';
export const missing = (title, text) => `<div class="card gone"><b>${title}</b><p>${text}</p></div>`;

// ---------- Technology ----------

export const toolTable = (tech, most = 6) => {
  const groups = byGroup(tech);
  return groups.length ? `<div class="tools">${groups.map((g) => `<div><h4>${g.label}</h4><p>${e(short(g.names, most))}</p></div>`).join('')}</div>` : '<p class="point">We did not recognise any tool from outside. That is common for websites made by hand.</p>';
};
const FIX = {
  https: 'Move the whole website to HTTPS.', headers: 'Ask your web team to add the missing settings on the server.', versions: 'Hide the version numbers and keep the software up to date.', title: 'Write a clear title of up to 65 letters.',
  description: 'Write one or two sentences, up to 170 letters.', mobile: 'Add the mobile setting (viewport) and check the pages on a phone.', search: 'Remove the block, unless you want to stay out of search results.', robots: 'Add a simple robots.txt file.', sitemap: 'Create a sitemap and give it to Google Search Console.',
};
export const openChecks = (tech) => (tech?.checks || []).filter((c) => c.state === 'bad');

const goodOf = (result) => result.tech.checks.filter((c) => c.state === 'good').length;
function techPart(result) {
  const { checks } = result.tech;
  const good = goodOf(result);
  return `<h3>What the website is built with</h3><p class="note">Seen from outside, on the home page. Tools that leave no sign are not listed.</p>${toolTable(result.tech)}
    <h3>Technical check: ${good} of ${checks.length} points are good</h3><div class="checks${openChecks(result.tech).length > 5 ? ' snug' : ''}">${checks.map((c) => `<div class="check"><b>${c.name}</b><p>${e(c.text)}${c.state === 'bad' ? ` <em>${FIX[c.id]}</em>` : ''}</p>${mark(c.state)}</div>`).join('')}</div>`;
}

// ---------- Speed ----------

const NAMES = { mobile: 'On a phone', desktop: 'On a computer' };
export const speedCards = (speed) => Object.entries(NAMES).map(([id, name]) => {
  const score = speed?.[id]?.score;
  return score == null ? `<div class="card speed gone"><h4>${name}</h4><b>–</b><p>Not measured</p></div>` : `<div class="card speed ${speedState(score)}"><h4>${name}</h4><b>${score}</b><p>out of 100. ${WORD[speedState(score)]}.</p></div>`;
}).join('');
export const timesTable = (speed, ids) => {
  const cell = (side, id) => { const m = speed[side]?.metrics?.find((x) => x.id === id); return m ? `<span class="${m.state}">${e(m.value)}</span>` : '<span>–</span>'; };
  const rows = METRICS.filter(([id]) => (!ids || ids.includes(id)) && ['mobile', 'desktop'].some((side) => speed[side]?.metrics?.some((m) => m.id === id)));
  return rows.length ? `<div class="times"><div class="heads"><h4>What we measured</h4><h4>Phone</h4><h4>Computer</h4></div>${rows.map(([id, name]) => `<div><b>${name}</b>${cell('mobile', id)}${cell('desktop', id)}</div>`).join('')}</div>` : '';
};
// What slows the page down, from the phone test when there is one: that is the harder one.
export function causesOf(speed) {
  const side = speed?.mobile?.score != null ? 'mobile' : 'desktop';
  return { where: side === 'mobile' ? 'on a phone' : 'on a computer', list: speed?.[side]?.causes || [] };
}
const gain = (c) => (c.ms >= 100 ? `About ${metricText(c.ms, 's')} faster` : c.bytes >= 50_000 ? `About ${c.bytes >= 1_000_000 ? `${(c.bytes / 1_048_576).toFixed(1)} MB` : `${Math.round(c.bytes / 1024)} KB`} less to load` : '');

const realOf = (speed) => (speed?.mobile?.visitors ? speed.mobile : speed?.desktop?.visitors ? speed.desktop : null);
const realPart = (speed, real) => `<h3>What real visitors had in the last 28 days</h3><p class="note">From Google Chrome users${real.wholeSite ? ', for the whole website' : ''}, ${real === speed.mobile ? 'on phones' : 'on computers'}. Three out of four visits were this good or better.</p><div class="three">${real.visitors.map((v) => `<div class="card real"><h4>${v.name}</h4><b class="${v.state}">${e(v.value)}</b></div>`).join('')}</div>`;

function speedPart(speed, day, tech) {
  const { where, list } = causesOf(speed);
  const real = realOf(speed);
  return `<div class="two speeds">${speedCards(speed)}</div><p class="note">Google PageSpeed Insights, tested ${day}. 90 or more is good, below 50 is slow. The score can change from one test to the next.</p>
    ${timesTable(speed)}
    ${list.length ? `<h3>What slows the page down ${where}</h3><div class="causes">${list.slice(0, tech ? 6 : 5).map((c) => `<div><b>${c.wrong}</b><p>${c.fix}</p><small>${gain(c)}</small></div>`).join('')}</div>` : '<p class="point">Google named no clear cause that slows the page down.</p>'}
    ${real ? realPart(speed, real) : '<p class="point muted">Google has no numbers from real visitors for this website. It needs enough visits for that.</p>'}`;
}

// The extra pages of the detailed report. A part without a result shares the page of the other one, so
// that no page is almost empty.
export function techPages({ result, speed, day }) {
  const tech = hasTech(result);
  const fast = hasSpeed(speed);
  const page = (title, body) => `<section><h2>${title}</h2>${body}</section>`;
  if (!tech && !fast) return page('Technology and speed', missing('Technology', NO_TECH) + missing('Speed', NO_SPEED));
  return (tech ? page('Technology and technical check', techPart(result) + (fast ? '' : missing('Speed', NO_SPEED))) : '')
    + (fast ? page('Website speed', speedPart(speed, day, tech) + (tech ? '' : `<p class="note"><b>Technology:</b> ${NO_TECH}</p>`)) : '');
}

// Page 3 of the summary: the same results as the detailed report, without how to fix them.
export function techSummary({ result, speed, day }) {
  // Page 1 already says that both are missing.
  if (!hasTech(result) && !hasSpeed(speed)) return '';
  const { where, list } = causesOf(speed);
  const real = realOf(speed);
  const part = (body, extra) => `<div class="part${extra ? ' extra' : ''}">${body}</div>`;
  return `<section>${part(`<h2>Speed and technology</h2>${hasSpeed(speed) ? `<div class="two speeds">${speedCards(speed)}</div><p class="note">Google PageSpeed Insights, tested ${day}. 90 or more is good, below 50 is slow.</p>${timesTable(speed)}` : missing('Speed', NO_SPEED)}`)}
    ${hasSpeed(speed) && list.length ? part(`<h3>What slows the page down ${where}</h3><div class="names slow">${list.map((c) => `<div><b>${c.wrong}</b><small>${gain(c) && `${gain(c)} if fixed`}</small></div>`).join('')}</div>`) : ''}
    ${part(hasTech(result) ? `<h3>Technical check: ${goodOf(result)} of ${result.tech.checks.length} points are good</h3><div class="checks snug">${result.tech.checks.map((c) => `<div class="check"><b>${c.name}</b><p>${e(c.text)}</p>${mark(c.state)}</div>`).join('')}</div>` : missing('Technology', NO_TECH))}
    ${real ? part(realPart(speed, real), true) : ''}</section>`;
}
