// The campaign a visitor put together, as it is saved with their details. The page sends only what was chosen:
// companies and emails are looked up again here, so nobody can put other words or numbers in a proposal.
import { visitorError } from '../errors.js';
import { clean } from '../http.js';
import { COMPANIES } from './companies.js';
import { emailsFor, followUps } from './emails.js';
import { COUNTRIES, MOST_PEOPLE, MOST_PICKED, PLAN, SHOWN } from './plan.js';
import { unlock } from '../settings.js';
import { ROLES, SECTORS, sectorName } from './sectors.js';

const oneLine = (value, most) => clean(value, most).replace(/[\s{}]+/g, ' ').trim();
const NAME = /^\p{L}[\p{L}\p{M}'’.-]{0,29}$/u;
const FULL = /^\p{L}[\p{L}\p{M}'’. -]{0,59}$/u;
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const list = (value) => (Array.isArray(value) ? value.slice(0, 20) : []);

// The people the page showed as locked.
const opened = (rest) => { try { return list(JSON.parse(unlock(clean(rest, 4000)))); } catch { return []; } };

export function readCampaign(c) {
  const host = clean(c?.host, 200).toLowerCase().replace(/^www\./, '');
  const [company, offer] = [oneLine(c?.company, 60), oneLine(c?.offer, 160)];
  const emails = Number(c?.emails);
  const roles = ROLES.filter((r) => list(c?.roles).includes(r.id)).map((r) => r.name);
  const buyers = Object.keys(SECTORS).filter((id) => list(c?.buyers).includes(id)).slice(0, 6);
  const seen = new Set();
  const chosen = [...new Set(list(c?.companies))].map((id) => COMPANIES.find((x) => x.domain === id)?.name).filter(Boolean).slice(0, MOST_PICKED);
  const people = [...list(c?.people).slice(0, SHOWN), ...opened(c?.rest)].flatMap((p) => {
    const found = COMPANIES.find((x) => x.domain === p?.id);
    const first = NAME.test(clean(p?.first, 30)) ? clean(p.first, 30) : '';
    if (!found || !first) return []; // people with a name only
    const name = first && FULL.test(clean(p.name, 60)) ? clean(p.name, 60) : first;
    const title = oneLine(p.title, 80) || 'Decision maker';
    const key = `${found.domain}|${name}|${title}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ first, name, title, domain: found.domain, company: { name: found.name, city: found.city, sector: found.sector } }];
  }).slice(0, MOST_PEOPLE);
  if (!HOST.test(host) || !company || !offer || !roles.length || !list(c?.people).length || !people.length || !COUNTRIES.includes(c?.country)
    || !Number.isInteger(emails) || emails < PLAN.least || emails > PLAN.most) throw visitorError('Please create your proposal again.');
  return {
    host, company, offer, roles, buyers: buyers.map(sectorName), country: c.country, emails, chosen, people,
    samples: emailsFor({ us: company, offer, people }).map(({ subject, body }, i) => ({ who: i, subject, body })), followUps: followUps({ us: company, offer }),
  };
}

export const number = (n) => Number(n).toLocaleString('en-IN');
