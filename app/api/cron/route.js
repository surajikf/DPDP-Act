import crypto from 'node:crypto';
import { flush } from '../../../lib/send.js';
import { syncCold } from '../../../lib/cold.js';
import { mailFailing, purgeOld } from '../../../lib/db.js';
import { serverError } from '../../../lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Backstop for serverless hosts: sends emails that are still queued (retries
// and the scheduled 30-day recheck emails), copies new leads from Instantly and clears old records. Vercel Cron calls it with
// "Authorization: Bearer <CRON_SECRET>". On a normal server the app's own timer does this.
export async function GET(request) {
  const secret = process.env.CRON_SECRET || '';
  const given = request.headers.get('authorization') || '';
  const expected = `Bearer ${secret}`;
  const ok = secret.length >= 16 && given.length === expected.length
    && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return new Response('Unauthorised', { status: 401 });
  try {
    // Waiting emails do not wait for Instantly, which can be slow. The second time sends the news about replies.
    const done = await Promise.allSettled([purgeOld(), flush(), syncCold()]);
    await flush();
    const failed = done.find((d) => d.status === 'rejected');
    if (failed) throw failed.reason;
    return Response.json({ ok: true, emailsFailing: await mailFailing() });
  } catch (error) {
    return serverError(error);
  }
}
