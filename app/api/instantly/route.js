import crypto from 'node:crypto';
import { later } from '../../../lib/after.js';
import { noticeToken, syncCold } from '../../../lib/cold.js';
import { getCold, hit } from '../../../lib/db.js';
import { clean } from '../../../lib/http.js';
import { instantlyOn } from '../../../lib/instantly.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Instantly calls this when someone replies or is marked as interested. The notice only says
// who to look at: what they wrote is read from Instantly itself. scripts/instantly-alerts.mjs
// tells Instantly about this address.
export async function POST(request) {
  const given = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from(`Bearer ${noticeToken()}`);
  if (!instantlyOn() || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return new Response('Unauthorised', { status: 401 });
  const notice = await request.json().catch(() => ({}));
  const email = clean(notice?.lead_email, 200).toLowerCase();
  later(async () => {
    if (!email || !(await hit('cold-notice', 10, 60_000))) return;
    // Most replies say no. Instantly sends a second notice when it marks someone as interested.
    if (notice.event_type === 'reply_received' && !(await getCold(email))) return;
    await syncCold(email);
    if (await getCold(email)) return;
    await new Promise((done) => { setTimeout(done, Number(process.env.NOTICE_WAIT_MS || 15_000)); }); // Instantly's list can be a little behind
    await syncCold(email);
  });
  return Response.json({ ok: true });
}
