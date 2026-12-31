import { audit, busy } from '../../../lib/audit.js';
import { sendAfter } from '../../../lib/after.js';
import { getScan, saveVisit, siteKey } from '../../../lib/db.js';
import { summary } from './summary.js';
import { publicMessage, reasonOf } from '../../../lib/errors.js';
import { allow, clientIp, fail, readJson } from '../../../lib/http.js';
import { homeUrl } from '../../../lib/netguard.js';
import { scanId } from '../../../lib/share.js';

export const runtime = 'nodejs';
export const maxDuration = 200;

// The free summary of a saved check, for a page whose progress stream dropped after
// the 'saved' event, and for an earlier check in the history. No sign-in: the same summary
// opens for anyone who was given its link (see lib/share.js), so it must stay the free one.
export async function GET(request) {
  const id = scanId(request.nextUrl.searchParams.get('id'));
  if (!id) return fail('Invalid request');
  let result;
  try { result = await getScan(id); } catch { return fail('We could not load your check just now. Please try again in a minute.', 503); }
  if (!result) return fail('That check was not found. Please run it again.', 404);
  return Response.json({ summary: await summary(id, result) }, { headers: { 'Cache-Control': 'no-store' } });
}

const hostOf = (url) => { try { return siteKey(homeUrl(url).href); } catch { return ''; } };

export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (body.authorised !== true) return fail('Confirm that you are allowed to check this website');
  const perHour = Number(process.env.SCANS_PER_HOUR) || 5;
  if (!await allow(`scan:${clientIp(request)}`, perHour, 3_600_000)) return fail('Too many checks. Please try again in an hour.', 429);
  // For everyone together, so that misuse cannot run up a large bill. A busy hour stays well below it.
  if (!await allow('scan:all', Math.max(Number(process.env.SCANS_PER_HOUR_ALL) || 200, perHour), 3_600_000)) return fail('Many people are using the checker right now. Please try again in a few minutes.', 429);
  if (busy()) return fail('The checker is busy. Please try again in a minute.', 429);

  // Streams progress as one JSON object per line, ending with the result or an error.
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event) => {
        try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { /* client left */ }
      };
      try {
        const { id, result, progress } = await audit(body.url, (type, text, tone) => send({ type, text, tone }));
        // Tell the browser where the saved result is straight away. If the connection
        // drops from here on (a proxy timeout, the host stopping the function), the page
        // fetches the result with GET instead of showing an error.
        send({ type: 'saved', id });
        send({ type: 'done', summary: await summary(id, result, progress) });
        sendAfter(); // a good moment to retry emails that failed earlier
      } catch (error) {
        // Offer a manual review whenever the site itself could not be checked. Typing
        // mistakes in the address (not a website, wrong port…) just get the message.
        const review = error?.visitor ? error.review === true : true;
        // What we saw: the kind of failure and, if the site showed a page, a screenshot of it.
        const seen = error?.visitor && error.kind ? { kind: error.kind, status: error.status || undefined, guard: error.guard || undefined, preview: error.preview || undefined } : {};
        // The team sees which websites could not be checked, and why. A mistyped address is not one of them.
        if (!error?.visitor || (error.kind && error.kind !== 'notfound')) await saveVisit('dpdp', hostOf(body.url), { kind: error?.visitor ? error.kind : 'ours', status: seen.status, guard: seen.guard });
        send({ type: 'error', error: publicMessage(error), review, reason: review ? reasonOf(error) : undefined, ...seen });
      } finally {
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } });
}
