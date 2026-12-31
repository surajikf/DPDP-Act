// The cold email audit: reads the visitor's website, works out who usually buys from such a company, and picks
// companies to write to from our own list. Then it reads those companies' own websites for the right person.
// No outside data service is used. Only the companies suggested to each website are remembered, so that the next
// visit starts with new ones.
import crypto from 'node:crypto';
import { newContext } from '../browser.js';
import { visitorError } from '../errors.js';
import { homeUrl } from '../netguard.js';
import { getShown, saveShown, siteKey } from '../db.js';
import { COMPANIES, NO_NAMES } from './companies.js';
import { emailsFor, followUps } from './emails.js';
import { knownClients } from './known.js';
import { firstName, pickPeople, staffIn } from './people.js';
import { MOST_PEOPLE, MOST_PICKED, SHOWN } from './plan.js';
import { lock } from '../settings.js';
import { guardOf, isRobotCheck } from '../scanner.js';
import { ROLES, SECTORS, buyersOf, offerOf, sectorName, sectorOf } from './sectors.js';

const MAX_RUNNING = 3;
let running = 0;
export const busy = () => running >= MAX_RUNNING;
async function counted(work) { running += 1; try { return await work(); } finally { running -= 1; } }

// ---------- Reading a page ----------

function readPage() {
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const meta = (name) => clean(document.querySelector(`meta[name="${name}" i], meta[property="${name}" i]`)?.getAttribute('content')).slice(0, 400);
  const site = (() => { try { return [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => { const j = JSON.parse(s.textContent); return j['@graph'] || [j].flat(); }).find((x) => /Organization|Corporation|LocalBusiness|Hospital|Hotel/i.test(String(x?.['@type'])) && x.name)?.name || ''; } catch { return ''; } })();
  return {
    title: clean(document.title), name: meta('og:site_name') || clean(String(site)).slice(0, 80), description: meta('description') || meta('og:description'),
    text: (document.body?.innerText || '').slice(0, 60_000),
    links: [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, text: clean(a.innerText || a.textContent).slice(0, 80) })).filter((l) => /^https?:/.test(l.href)).slice(0, 500),
    // What the pictures are called: client logos are often the only place where a client is named.
    marks: [...document.querySelectorAll('img')].flatMap((i) => [i.alt, i.title, ...['src', 'data-src', 'data-lazy-src'].map((k) => (i.getAttribute(k) || '').split(/[?#]/)[0].split('/').pop())]).filter((t) => t && t.length <= 120).slice(0, 1500),
  };
}

// Pictures, films and fonts are left out: only the words matter here.
async function withPages(work) {
  const context = await newContext({ acceptDownloads: false, serviceWorkers: 'block', locale: 'en-IN' });
  try {
    await context.route('**/*', (route) => (['image', 'media', 'font'].includes(route.request().resourceType()) ? route.abort() : route.continue()));
    return await work(async (url, { timeout = 20_000 } = {}) => {
      const page = await context.newPage();
      try {
        const response = await page.goto(url, { waitUntil: 'commit', timeout });
        await page.waitForLoadState('domcontentloaded', { timeout }).catch(() => {});
        await page.waitForTimeout(700);
        let data = await page.evaluate(readPage);
        // Some websites draw their words a little later.
        for (let i = 0; i < 4 && data.text.length < 300; i += 1) { await page.waitForTimeout(1200); data = await page.evaluate(readPage); }
        return { ...data, url: page.url(), status: response?.status() ?? 0, headers: response?.headers() ?? {}, frames: page.frames().slice(1).map((f) => f.url()) };
      } finally { await page.close().catch(() => {}); }
    }, context);
  } finally { await context.close().catch(() => {}); }
}
const within = (task, ms) => { let timer; return Promise.race([task, new Promise((done) => { timer = setTimeout(done, ms, null); })]).catch(() => null).finally(() => clearTimeout(timer)); };
const usable = (page) => page && page.status < 400 && page.text.trim().length >= 200;

// ---------- Step 1: the visitor's company ----------

const CITIES = [['Pune', /\bpune\b|pimpri|chinchwad/gi], ['Mumbai', /\bmumbai\b|\bthane\b/gi], ['Delhi', /new delhi|\bdelhi\b/gi], ['Gurugram', /gurugram|gurgaon/gi], ['Noida', /\bnoida\b/gi], ['Bengaluru', /bengaluru|bangalore/gi], ['Chennai', /\bchennai\b/gi],
  ['Hyderabad', /hyderabad/gi], ['Kolkata', /kolkata/gi], ['Ahmedabad', /ahmedabad/gi], ['Coimbatore', /coimbatore/gi], ['Jaipur', /\bjaipur\b/gi], ['Indore', /\bindore\b/gi], ['Nagpur', /\bnagpur\b/gi], ['Nashik', /\bnashik\b/gi], ['Surat', /\bsurat\b/gi], ['Vadodara', /vadodara/gi], ['Kochi', /\bkochi\b|\bcochin\b/gi]];
// Cities in one business region, so that nearby companies come first.
const REGIONS = [['Pune', 'Mumbai', 'Nashik', 'Nagpur', 'Aurangabad'], ['Delhi', 'Noida', 'Gurugram', 'Jaipur', 'Chandigarh', 'Ludhiana'], ['Bengaluru', 'Chennai', 'Hyderabad', 'Coimbatore', 'Kochi', 'Thrissur'], ['Ahmedabad', 'Vadodara', 'Surat', 'Rajkot', 'Valsad'], ['Kolkata']];
const cityOf = (text) => CITIES.map(([city, p]) => [city, (text.match(p) || []).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
const nearness = (city, home) => (city === home ? 2 : home && REGIONS.some((r) => r.includes(city) && r.includes(home)) ? 1 : 0);

// The company's name, from what the website calls itself, checked against its address.
export function companyName({ name = '', title = '' }, host) {
  const key = host.split('.')[0].replace(/[^a-z0-9]/gi, '').toLowerCase();
  const plain = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
  const short = (t) => t.split(' ').map((w) => w[0]).join('').toLowerCase();
  // "Quill | Built to last" is a name and a slogan.
  const pieces = (t) => t.split(/\s*[|–—:•]\s*|\s+-\s+/);
  const parts = [...pieces(name), ...pieces(title)].map((t) => t.trim()).filter((t) => t.length > 1 && t.length <= 45 && !/^(home|homepage|welcome)$/i.test(t));
  const fits = parts.find((t) => plain(t).includes(key) || key.includes(plain(t)) || (key.length > 2 && short(t).startsWith(key)));
  // "tcs" is written TCS.
  const own = key.length <= 3 || !/[aeiouy]/.test(key) ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
  const called = pieces(name)[0].trim();
  return fits || (called.length > 1 && called.length <= 45 ? called : '') || own;
}

export const stoppedByError = (error) => ({ kind: /ERR_CERT|ERR_SSL/.test(error.message) ? 'certificate' : /timeout|timed_out/i.test(error.message) ? 'slow' : 'closed' });
// Why a home page tells us nothing. Empty when it can be read.
export function stoppedBy(page) {
  const robotCheck = isRobotCheck(page);
  const guard = guardOf({ ...page, robotCheck }) || (/errors\.edgesuite\.net/i.test(page.text) ? 'Akamai' : '');
  const { status, text } = page;
  if ((robotCheck && status < 500) || page.headers['cf-mitigated'] === 'challenge') return { kind: 'robot', guard };
  if (status >= 400) return { kind: status === 401 ? 'private' : status === 404 || status === 410 ? 'missing' : status >= 500 ? 'down' : 'guard', guard };
  if (text.length < 600 && page.links.length <= 3) return { kind: /\bcookies?\b/i.test(text) ? 'cookies' : 'empty' };
  return null;
}

const byId = (id) => shown(COMPANIES.find((c) => c.domain === id));
const shown = (c) => ({ id: c.domain, name: c.name, domain: c.domain, city: c.city, sector: c.sector, industry: sectorName(c.sector) });
// Each website gets its own order, so two companies in the same field do not get the same list.
const turn = (host, domain) => crypto.createHash('md5').update(`${host} ${domain}`).digest('hex');
// Companies to write to: from each kind of buyer in turn, near ones first, so the list is not all of one kind.
// skip holds the visitor's own clients and the companies suggested to them before.
export function shortlist({ buyers, city = '', host = '', skip = [], most = 20 }) {
  const lists = buyers.map((id) => COMPANIES.filter((c) => c.sector === id && c.domain !== host && !NO_NAMES.has(c.domain) && !skip.includes(c.domain)).map((c) => ({ c, i: turn(host, c.domain) })).sort((a, b) => nearness(b.c.city, city) - nearness(a.c.city, city) || (a.i < b.i ? -1 : 1)).map((x) => x.c));
  const out = [];
  for (let i = 0; out.length < most && lists.some((l) => l[i]); i += 1) for (const list of lists) if (list[i] && out.length < most) out.push(list[i]);
  return out.map(shown);
}
export const similarTo = (sector, city, host) => COMPANIES.filter((c) => c.sector === sector && c.domain !== host).map((c, i) => ({ c, i })).sort((a, b) => nearness(b.c.city, city) - nearness(a.c.city, city) || a.i - b.i).map((x) => x.c).slice(0, 6);

const ABOUT = /about|services?|solutions?|products?|what we do|industries|clients?|capabilities/i;
const CLIENTS = /clients?\b|customers?\b|portfolio|case[- ]?stud|our[- ]?work|testimonial/i;
const same = (a, b) => siteKey(a) === siteKey(b);

export const study = (input, send = () => {}) => counted(async () => {
  const home = homeUrl(input);
  const host = siteKey(home.href);
  return withPages(async (open, context) => {
    send('step', 'Reading your website');
    let page;
    let stopped;
    // A website that turns us away, or does not answer, often lets the next visit in. So one more visit is made, as the same visitor.
    for (let visit = 1; visit <= 2; visit += 1) {
      const began = Date.now();
      try { page = await open(home.href, { timeout: 30_000 }); stopped = stoppedBy(page); } catch (error) {
        if (error?.visitor) throw error;
        if (/ERR_NAME_NOT_RESOLVED|TUNNEL|ENOTFOUND/.test(error.message)) throw visitorError(`We could not find ${host}. Please check the spelling.`);
        stopped = stoppedByError(error);
      }
      if (!stopped || ['missing', 'private', 'certificate'].includes(stopped.kind)) break;
      if (visit === 1) {
        send('step', Date.now() - began > 20_000 ? 'The website is slow, trying once more' : 'Trying once more');
        await context.clearCookies();
        await new Promise((done) => { setTimeout(done, 2500); });
      }
    }
    if (stopped) {
      console.error(`Cold email page: ${host} not read: ${stopped.kind} ${stopped.guard || ''} ${page?.status ?? ''}`);
      // A company in our own list: we already know its field, so there is nothing to ask.
      const known = COMPANIES.find((c) => c.domain === host);
      if (known) return finish({ host, name: known.name, sector: known.sector, city: known.city, text: '', open, send });
      return { host, name: companyName({}, host), blocked: stopped }; // the visitor tells us instead
    }
    const name = companyName(page, host);
    send('found', `Found ${name}`);
    const more = [...new Map(page.links.filter((l) => same(l.href, page.url) && ABOUT.test(`${l.text} ${new URL(l.href).pathname}`) && !/\.(pdf|jpe?g|png|zip|docx?)$/i.test(new URL(l.href).pathname)).map((l) => [l.href.split(/[?#]/)[0], l])).entries()].filter(([u]) => u.replace(/\/$/, '') !== page.url.replace(/\/$/, '')).map(([u, l]) => ({ url: u, clients: CLIENTS.test(`${l.text} ${new URL(u).pathname}`) }));
    const chosen = [...more.filter((m) => m.clients).slice(0, 2), ...more.filter((m) => !m.clients).slice(0, 2)];
    const read = (await Promise.all(chosen.map(async (m) => { const p = await within(open(m.url), 12_000); return p && { ...p, clients: m.clients }; })));
    const extra = read.filter(usable);
    // A page of logos has few words, so it is looked at even when it says too little for the rest.
    const clients = knownClients([page, ...read.filter((p) => p && p.status < 400)], host);
    const text = [page.text, ...extra.filter((p) => !p.clients).map((p) => p.text)].join('\n'); // what clients do is not what this company does
    const guess = sectorOf({ title: page.title, description: page.description, text });
    if (!guess.id) return { host, name, blocked: { kind: 'unclear' }, city: cityOf(text), clients: clients.map(byId) };
    send('found', `Your field: ${sectorName(guess.id)}`);
    return finish({ host, name, sector: guess.id, sure: guess.sure, city: cityOf(text), text, theirs: extra.filter((p) => p.clients).map((p) => p.text).join('\n'), clients, open, send });
  });
});

// New companies for this website: never its own clients, and never one it was shown before. before holds the list
// shown a moment ago, when the visitor only corrected their field.
export async function suggest({ host, buyers, city, clients = [], before = [] }) {
  // If the memory cannot be read, the visitor still gets a list.
  const seen = (await getShown(host).catch((error) => { console.error('Shown companies not read:', error.message); return []; })).filter((id) => !before.includes(id));
  const fresh = shortlist({ buyers, city, host, skip: [...clients, ...seen] });
  // When the new ones run out, the list is filled with those shown longest ago, so nobody meets an empty page.
  const earlier = shortlist({ buyers, city, host, skip: clients, most: COMPANIES.length }).filter((c) => seen.includes(c.id)).sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id));
  const companies = [...fresh, ...earlier].slice(0, 20);
  const now = companies.map((c) => c.id);
  await saveShown(host, [...seen.filter((id) => !now.includes(id)), ...now]).catch((error) => console.error('Shown companies not saved:', error.message));
  return { companies };
}

async function finish({ host, name, sector, sure = true, city, text, theirs = '', clients = [], before = [], open, send }) {
  send('step', 'Looking at companies like yours');
  const similar = similarTo(sector, city, host);
  // Whom they say they work for tells us who buys in this field.
  const read = await Promise.all(similar.slice(0, 3).map((c) => within(open(`https://${c.domain}/`), 12_000)));
  const texts = read.filter(usable).map((p) => p.text);
  if (texts.length) send('found', `Read ${texts.length} similar ${texts.length === 1 ? 'company' : 'companies'}`);
  send('step', 'Working out who buys from you');
  const buyers = buyersOf(sector, [`${text}\n${theirs}`, ...texts], clients.map((id) => byId(id).sector));
  if (clients.length) send('found', `Left out ${clients.length} ${clients.length === 1 ? 'company' : 'companies'} already named on your website`);
  send('step', 'Choosing companies to write to');
  const { companies } = await suggest({ host, buyers, city, clients, before });
  return {
    host, name, sector, sure, city, offer: offerOf(sector, text), buyers, 
    roles: [...new Set([SECTORS[sector].roles[0], 'founder'])], // the founder or CEO is the one most websites name
    similar: similar.map(shown), companies, clients: clients.map(byId),
  };
}

// The visitor said what their field is, because the website could not be read or we were wrong.
const real = (ids) => [...new Set(ids)].filter((id) => COMPANIES.some((c) => c.domain === id));
export const studyAs = ({ host, name, sector, city, clients = [], before = [] }, send) => counted(() => withPages((open) => finish({ host, name, sector, city, text: '', clients: real(clients), before: real(before), open, send })));

// ---------- Step 2: who to write to ----------

const TEAM = (l) => {
  const t = `${l.text} ${(() => { try { return decodeURIComponent(new URL(l.href).pathname); } catch { return ''; } })()}`;
  if (/career|job|blog|news|risk|waste|asset|policy|course|program|\.pdf|system|software/i.test(t)) return 0;
  return /leadership|management[- ]team|our[- ]leaders/i.test(t) ? 3 : /board|directors|our[- ]?team|\bteam\b|management|founder/i.test(t) ? 2 : /about/i.test(t) ? 1 : 0;
};
async function peopleAt(company, roles, open) {
  let found = [];
  const look = async (url, team = true) => {
    const page = await within(open(url, { timeout: 15_000 }), 17_000);
    // The home page only leads the way: the names on it are often customers.
    return { page, people: team && usable(page) ? pickPeople(staffIn(page.text, company.name), roles) : [] };
  };
  if (company.team) found = (await look(company.team)).people;
  if (!found.length) {
    const { page: home } = await look(`https://${company.domain}/`, false);
    const links = [...new Map((home?.links || []).filter((l) => same(l.href, home.url) && TEAM(l)).sort((a, b) => TEAM(b) - TEAM(a)).map((l) => [l.href.split('#')[0], l])).keys()].filter((u) => u !== company.team).slice(0, 2);
    // The page most likely to be about the leaders goes first, whichever opened first.
    found = (await Promise.all(links.map((url) => look(url)))).find((l) => l.people.length)?.people || [];
  }
  return found;
}

// Who is shown first: one person for every company the visitor chose, then the others we found there, then people
// at other companies we suggested. Only people with a name: we never show a job title in place of a person.
export function lineUp(found) {
  const all = found.map(({ company, added, people }) => ({
    added, named: people.map((p) => ({ company: shown(company), first: firstName(p.name), name: `${p.honour || ''} ${p.name}`.trim(), title: p.title, domain: company.domain })),
  }));
  const [chosen, others] = [all.filter((c) => !c.added), all.filter((c) => c.added)];
  const seen = new Set();
  return [
    ...chosen.flatMap((c) => c.named.slice(0, 1)), ...chosen.flatMap((c) => c.named.slice(1, 2)),
    ...others.flatMap((c) => c.named.slice(0, 1)), ...chosen.flatMap((c) => c.named.slice(2)), ...others.flatMap((c) => c.named.slice(1)),
  ].filter((p) => { const key = `${p.domain}|${p.name}|${p.title}`; return !seen.has(key) && seen.add(key); }).slice(0, MOST_PEOPLE);
}
// The people behind the form travel through the browser locked, so nobody can read them there.
const seal = (people) => { try { return lock(JSON.stringify(people.map((p) => ({ id: p.domain, first: p.first, name: p.name, title: p.title })))); } catch { return ''; } };

export const findPeople = ({ ids, more = [], roles, us, offer }, send = () => {}) => counted(async () => {
  const wanted = roles.filter((id) => ROLES.some((r) => r.id === id));
  const chosen = [...new Set(ids)].map((id) => COMPANIES.find((c) => c.domain === id)).filter(Boolean).slice(0, MOST_PICKED);
  if (!chosen.length) throw visitorError('Choose at least one company');
  if (!wanted.length) throw visitorError('Choose at least one job title');
  // A company that does not name the wanted person often names who runs it.
  const asked = [...new Set([...wanted, 'founder'])];
  const spare = real(more).filter((id) => !NO_NAMES.has(id) && !chosen.some((c) => c.domain === id)).map((id) => COMPANIES.find((c) => c.domain === id));
  const found = [];
  await withPages(async (open) => {
    const read = (companies, added) => Promise.all(companies.map(async (company) => {
      const people = await within(peopleAt(company, asked, open), 30_000) || [];
      send('found', people.length ? `Found someone at ${company.name}` : `No name on the website of ${company.name}`);
      return { company, added, people };
    }));
    // Other companies we suggested join in when the chosen ones name too few people.
    const [mine, first] = await Promise.all([read(chosen, false), read(spare.splice(0, Math.max(0, SHOWN + 1 - chosen.length)), true)]);
    found.push(...mine, ...first);
    for (let round = 0; round < 2 && spare.length && lineUp(found).length <= SHOWN; round += 1) {
      send('step', 'Looking at a few more companies');
      found.push(...await read(spare.splice(0, 4), true));
    }
  });
  // Only what may be shown leaves the server: a name, a job title and the end of the email address.
  const all = lineUp(found);
  if (!all.length) throw visitorError('We could not open the websites of these companies just now. Please try again, or choose other companies.');
  send('step', 'Writing the first emails');
  const people = all.slice(0, SHOWN);
  const rest = all.length > SHOWN ? seal(all.slice(SHOWN)) : '';
  return { people, more: rest ? all.length - SHOWN : 0, rest, emails: emailsFor({ us, offer, people }), followUps: followUps({ us, offer }) };
});
