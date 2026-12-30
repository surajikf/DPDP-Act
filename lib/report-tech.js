// The technology and speed parts of the two reports. The detailed one gets a page for each, with what
// to do about it. The summary only names what is wrong. A result we do not have is said to be missing.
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
const missing = (title, text) => `<div class="card gone"><b>${title}</b><p>${text}</p></div>`;

// ---------- Technology ----------

const PEOPLE = '<span class="sees">Handles people’s details</span>';
const toolTable = (tech, most = 8) => {
  const groups = byGroup(tech);
  return groups.length ? `<div class="stack">${groups.map((g) => `<div><div><b>${g.label}</b><small>${g.about}</small></div><p>${e(short(g.names, most))}</p>${g.people ? PEOPLE : '<span></span>'}</div>`).join('')}</div>` : '<p class="point">We did not recognise any tool from outside. That is common for websites made by hand.</p>';
};
// The short form for the summary: the kinds of tools a client knows, without what each one does.
const SHORT = ['site', 'shop', 'code', 'server', 'analytics', 'ads', 'email', 'marketing', 'chat', 'payments', 'cdn'];
export function stackShort(result) {
  if (!hasTech(result)) return '';
  const groups = byGroup(result.tech).filter((g) => SHORT.includes(g.id)).sort((a, b) => SHORT.indexOf(a.id) - SHORT.indexOf(b.id)).slice(0, 6);
  if (groups.length < 2) return '';
  return `<h3>What your website is built with</h3><div class="tools brief">${groups.map((g) => `<div><h4>${g.label}</h4><p>${e(short(g.names, 3))}</p></div>`).join('')}</div>
    <p class="own"><b>Technical check: ${goodOf(result)} of ${result.tech.checks.length} points are good.</b> The detailed report shows every point and how to correct it.</p>`;
}
const FIX = {
  old: 'Ask your web team to update it, and test the website after that.', certificate: 'Renew the certificate now, or browsers will warn your visitors.', spoof: 'Set up SPF and DMARC in your domain settings, so that fake emails are stopped.', compressed: 'Switch on compression (gzip or Brotli) on the server.',
  https: 'Move the whole website to HTTPS.', headers: 'Ask your web team to add the missing settings on the server.', versions: 'Hide the version numbers and keep the software up to date.', title: 'Write a clear title of up to 65 letters.',
  description: 'Write one or two sentences, up to 170 letters.', mobile: 'Add the mobile setting (viewport) and check the pages on a phone.', search: 'Remove the block, unless you want to stay out of search results.', robots: 'Add a simple robots.txt file.', sitemap: 'Create a sitemap and give it to Google Search Console.',
};
// The same points as problems, for the summary.
const WRONG = {
  old: 'It runs on old software with weak points', certificate: 'The security certificate is about to end', spoof: 'Others can send fake emails in your name', compressed: 'Pages are sent larger than they need to be',
  https: 'The website is not fully on a secure connection', headers: 'Basic safety settings are missing', versions: 'It tells everyone which software versions it runs', title: 'The title for Google needs work', description: 'The description for Google needs work',
  mobile: 'It is not set up for phones', search: 'It asks search engines to stay away', robots: 'There is no robots.txt file for search engines', sitemap: 'There is no sitemap for Google',
};
export const wrongOf = (check) => WRONG[check.id] || check.name;
export const openChecks = (tech) => (tech?.checks || []).filter((c) => c.state === 'bad');

const goodOf = (result) => result.tech.checks.filter((c) => c.state === 'good').length;
// numberOf gives the number a problem has in both reports. A problem that is also a privacy gap points to that one.
function techPart(result, numberOf) {
  const { checks } = result.tech;
  const good = goodOf(result);
  return `<div class="card count"><b>${good} of ${checks.length}</b><p>points are good. ${good === checks.length ? 'There is nothing to correct here.' : 'The points marked “Needs work” come with what to do.'}</p></div><div class="checks${openChecks(result.tech).length > 5 ? ' snug' : ''}">${checks.map((c) => `<div class="check"><b>${c.state === 'bad' && numberOf('technical', c.id) ? `${numberOf('technical', c.id)}. ${e(wrongOf(c))}` : c.name}</b><p>${e(c.text)}${c.state === 'bad' ? ` <em>${FIX[c.id]}</em>${numberOf('privacy', c.id) ? ` This is problem ${numberOf('privacy', c.id)} in this report.` : ''}` : ''}</p>${mark(c.state)}</div>`).join('')}</div>`;
}

// ---------- Speed ----------

const NAMES = { mobile: 'On a phone', desktop: 'On a computer' };
const speedCards = (speed) => Object.entries(NAMES).map(([id, name]) => {
  const score = speed?.[id]?.score;
  return score == null ? `<div class="card speed gone"><h4>${name}</h4><b>–</b><p>Not measured</p></div>` : `<div class="card speed ${speedState(score)}"><h4>${name}</h4><b>${score}</b><p>out of 100. ${WORD[speedState(score)]}.</p></div>`;
}).join('');
const timesTable = (speed, ids) => {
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

function speedPart(speed, day, numberOf) {
  const { where, list } = causesOf(speed);
  const real = realOf(speed);
  return `<div class="two speeds">${speedCards(speed)}</div><p class="note">Google PageSpeed Insights, tested ${day}. 90 or more is good, below 50 is slow. The score can change from one test to the next.</p>
    ${timesTable(speed)}
    ${list.length ? `<h3>What slows the page down ${where}</h3><div class="causes">${list.map((c) => `<div><b>${numberOf('speed', c.wrong)}. ${c.wrong}</b><p>${c.fix}</p><small>${gain(c)}</small></div>`).join('')}</div>` : '<p class="point">Google named no clear cause that slows the page down.</p>'}
    ${real ? realPart(speed, real) : '<p class="point muted">Google has no numbers from real visitors for this website. It needs enough visits for that.</p>'}`;
}

// The extra pages of the detailed report. A part without a result shares the page of the other one, so
// that no page is almost empty.
export function techPages({ result, speed, day, numberOf }) {
  const tech = hasTech(result);
  const fast = hasSpeed(speed);
  const page = (title, body) => `<section><h2>${title}</h2>${body}</section>`;
  if (!tech && !fast) return page('Technology and speed', missing('Technology', NO_TECH) + missing('Speed', NO_SPEED));
  const means = (text) => `<div class="means"><b>What this means for your business:</b> ${text}</div>`;
  return (tech ? page('What your website is built with', means(`A website is made of many tools from different companies. Those marked ${PEOPLE} receive information about your visitors or customers, so your privacy policy must explain them.`)
    + toolTable(result.tech) + '<p class="note">Seen from outside, on the home page. Tools that leave no sign are not listed.</p>')
    + page('Technical check of your website', means('These settings keep the website safe, help people find it on Google and protect your company’s name. Safe settings also make a data leak less likely.') + techPart(result, numberOf) + (fast ? '' : missing('Speed', NO_SPEED))) : '')
    + (fast ? page('Website speed', means('Visitors leave a page that opens slowly, before they read it or send an enquiry. Speed is not part of the DPDP Act, but it can be improved in the same round of work.') + speedPart(speed, day, numberOf) + (tech ? '' : `<p class="note"><b>Technology:</b> ${NO_TECH}</p>`)) : '');
}
