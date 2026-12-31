import { allow, clean, clientIp, fail, readJson } from '../../../../lib/http.js';
import { addToVisit } from '../../../../lib/db.js';
import { busy, findPeople } from '../../../../lib/outreach/engine.js';
import { streamed } from '../../../../lib/outreach/stream.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

// Finds the right person at each chosen company and writes the sample emails. Companies come from our own
// list only: any other address is ignored, so this can never be pointed at another website.
export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  const list = (value) => (Array.isArray(value) ? value.slice(0, 10).map((v) => clean(v, 100)) : []);
  if (!await allow(`outreach-people:${clientIp(request)}`, 12, 3_600_000)) return fail('You have used this page many times. Please try again in an hour.', 429);
  if (!await allow('outreach-people:all', 200, 3_600_000)) return fail('Many people are using this page right now. Please try again in a few minutes.', 429);
  if (busy()) return fail('We are busy with other audits. Please try again in a minute.', 429);
  const [us, offer] = [clean(body.name, 60), clean(body.offer, 160)];
  if (!us || !offer) return fail('Say what your company sells');
  return streamed(async (send) => {
    const [picked, roles] = [list(body.companies), list(body.roles)];
    await addToVisit(body.visit, { picked, roles, offer });
    const result = await findPeople({ ids: picked, more: list(body.more), roles, us, offer }, send);
    await addToVisit(body.visit, { found: result.people.length + result.more }); // how many, not who
    return result;
  });
}
