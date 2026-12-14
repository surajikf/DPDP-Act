import { scan } from '../../../lib/scanner.js';
import { sendAfter } from '../../../lib/after.js';
import { getScan, lastScan, saveScan, siteKey } from '../../../lib/db.js';
import { compare, shownIds } from '../../../lib/progress.js';
import { summary } from './summary.js';
import { queueScan } from '../../../lib/sheet.js';
import { publicMessage, reasonOf } from '../../../lib/errors.js';
import { allow, clientIp, fail, readJson } from '../../../lib/http.js';

export const runtime = 'nodejs';
export const maxDuration = 200;

const MAX_RUNNING = 2;
let running = 0;

// The free summary of a saved check, for a page whose progress stream dropped after
// the 'saved' event. The id is a long random value only that browser was sent.
export async function GET(request) {
  const id = request.nextUrl.searchParams.get('id') || '';
  if (!/^[\w-]{20,64}$/.test(id)) return fail('Invalid request');
  let result;
  try { result = await getScan(id); } catch { return fail('We could not load your check just now. Please try again in a minute.', 503); }
  if (!result) return fail('That check was not found. Please run it again.', 404);
  return Response.json({ summary: await summary(id, result) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  let body;
  try { body = await readJson(request); } catch { return fail('Invalid request'); }
  if (body.authorised !== true) return fail('Confirm that you are allowed to check this website');
  const perHour = Number(process.env.SCANS_PER_HOUR) || 5;
  if (!await allow(`scan:${clientIp(request)}`, perHour, 3_600_000) || !await allow('scan:all', Math.max(60, perHour), 3_600_000)) {
    return fail('Too many checks. Please try again in an hour.', 429);
  }
  if (running >= MAX_RUNNING) return fail('The checker is busy. Please try again in a minute.', 429);

  // Streams progress as one JSON object per line, ending with the result or an error.
  running += 1;
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event) => {
        try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { /* client left */ }
      };
      try {
        // A returning site: say so when the lookup answers, and compare once the check is
        // done. The lookup runs alongside the scan, so a slow database never delays the start.
        let scanning = true;
        const earlierLookup = lastScan(siteKey(body.url)).catch(() => null);
        earlierLookup.then((earlier) => {
          if (!scanning || earlier?.result?.score == null) return;
          const day = new Date(earlier.created).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
          send({ type: 'found', text: `Checked before on ${day} (score ${earlier.result.score}). We will show what changed.`, tone: 'info' });
        });
        const result = await scan(body.url, (type, text, tone) => send({ type, text, tone }))
          .finally(() => { scanning = false; });
        const earlier = await earlierLookup;
        const finalSite = siteKey(result.finalUrl);
        const previous = finalSite === siteKey(body.url) ? earlier : await lastScan(finalSite).catch(() => null);
        result.shownIds = shownIds(previous, result);
        const progress = compare(previous, result, result.shownIds);
        const id = await saveScan(result);
        // Tell the browser where the saved result is straight away. If the connection
        // drops from here on (a proxy timeout, the host stopping the function), the page
        // fetches the result with GET instead of showing an error.
        send({ type: 'saved', id });
        send({ type: 'done', summary: await summary(id, result, progress) });
        await queueScan(result, id);
        sendAfter();
      } catch (error) {
        // Offer a manual review whenever the site itself could not be checked. Typing
        // mistakes in the address (not a website, wrong port…) just get the message.
        const review = error?.visitor ? error.review === true : true;
        // What we saw: the kind of failure and, if the site showed a page, a screenshot of it.
        const seen = error?.visitor && error.kind ? { kind: error.kind, status: error.status || undefined, preview: error.preview || undefined } : {};
        send({ type: 'error', error: publicMessage(error), review, reason: review ? reasonOf(error) : undefined, ...seen });
      } finally {
        running -= 1;
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } });
}
