import { allow, clean, clientIp, fail, readJson } from '../../../lib/http.js';
import { busy, study, studyAs } from '../../../lib/outreach/engine.js';
import { SECTORS } from '../../../lib/outreach/sectors.js';
import { streamed } from '../../../lib/outreach/stream.js';
import { addToVisit, saveVisit, siteKey } from '../../../lib/db.js';
import { homeUrl } from '../../../lib/netguard.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

// What the team sees about this audit in the admin (lib/plans.js): the website and what we showed, never a person.
const keep = ({ name, sector, city, offer, buyers, companies, blocked }) => ({ name, sector, city, offer, buyers, companies: companies?.map((c) => c.id), blocked });

// Reads the visitor's website and suggests companies to write to. With a field chosen by the visitor
// (sector), the website is not read again.
export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  const url = clean(body.url, 300);
  if (!url) return fail('Enter your company website');
  if (!await allow(`outreach:${clientIp(request)}`, 12, 3_600_000)) return fail('You have used this page many times. Please try again in an hour.', 429);
  if (!await allow('outreach:all', 200, 3_600_000)) return fail('Many people are using this page right now. Please try again in a few minutes.', 429);
  if (busy()) return fail('We are busy with other audits. Please try again in a minute.', 429);
  const sector = clean(body.sector, 20);
  if (sector && !Object.hasOwn(SECTORS, sector)) return fail('Choose your field from the list');
  if (sector) {
    const list = (value) => (Array.isArray(value) ? value.slice(0, 300).map((v) => clean(v, 100)) : []);
    const host = siteKey(url);
    if (!host) return fail('That does not look like a website address');
    const offer = clean(body.offer, 160);
    return streamed(async (send) => {
      const result = await studyAs({ host, name: clean(body.name, 60) || host, sector, city: clean(body.city, 40), clients: list(body.clients), before: list(body.before) }, send);
      await addToVisit(body.visit, { ...keep(result), offer: offer || result.offer, told: true, picked: undefined, roles: undefined, found: undefined });
      return { ...result, visit: body.visit };
    });
  }
  if (body.authorised !== true) return fail('Confirm that you are allowed to check this website');
  return streamed(async (send) => {
    try {
      const result = await study(url, send);
      return { ...result, visit: await saveVisit('cold', result.host, keep(result)) };
    } catch (error) {
      if (!error?.visitor) await saveVisit('cold', siteKey(homeUrl(url).href), { blocked: { kind: 'ours' } });
      throw error;
    }
  });
}
