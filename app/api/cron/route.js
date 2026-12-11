import crypto from 'node:crypto';
import { flush } from '../../../lib/sheet.js';
import { mailFailing, outboxCount, purgeOld } from '../../../lib/db.js';
import { serverError } from '../../../lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Backstop for serverless hosts: sends sheet rows and emails that are still queued (retries
// and the scheduled 30-day recheck emails) and clears old records. Vercel Cron calls it with
// "Authorization: Bearer <CRON_SECRET>". On a normal server the app's own timer does this.
export async function GET(request) {
  const secret = process.env.CRON_SECRET || '';
  const given = request.headers.get('authorization') || '';
  const expected = `Bearer ${secret}`;
  const ok = secret.length >= 16 && given.length === expected.length
    && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return new Response('Unauthorised', { status: 401 });
  try {
    await purgeOld();
    await flush();
    return Response.json({ ok: true, waiting: await outboxCount(), emailsFailing: await mailFailing() });
  } catch (error) {
    return serverError(error);
  }
}
