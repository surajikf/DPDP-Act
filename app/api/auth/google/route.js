import { googleDoneCookie, googleFinish, googleOn, googleStart, owners } from '../../../../lib/admin-auth.js';
import { withBase } from '../../../../lib/base.js';
import { allow, clientIp } from '../../../../lib/http.js';
import { later } from '../../../../lib/after.js';
import { accessEmail } from '../../../../lib/mail.js';
import { queueMail } from '../../../../lib/send.js';
import { loginPage } from '../../../../lib/admin-view.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CSP = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const refuse = (error, next, status = 403, note = '') => new Response(loginPage({ error, note, next }), { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP } });
function go(location, ...cookies) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}

// Google sign-in for the admin. The button opens this address, and Google sends the person
// back to the same address with a code (or an error, if they cancelled).
export async function GET(request) {
  if (!googleOn()) return refuse('Google sign-in is not set up yet.', '/admin', 503);
  if (!await allow(`google:${clientIp(request)}`, 40, 900_000)) return refuse('Too many tries. Please try again in 15 minutes.', '/admin', 429);
  const query = new URL(request.url).searchParams;
  if (!query.has('code') && !query.has('error')) {
    const start = googleStart(request, query.get('next'));
    return go(start.location, start.cookie);
  }
  try {
    const result = await googleFinish(request);
    // Tell the first owner in ADMIN_EMAILS, once for each person.
    if (result.asked && owners()[0]) later(() => queueMail({ to: owners()[0], ...accessEmail(result.asked) }, { hours: 72 }));
    if (result.note) return refuse('', result.next, 200, result.note);
    return result.cookie ? go(withBase(result.next), result.cookie, googleDoneCookie(request)) : refuse(result.error, result.next);
  } catch (error) {
    console.error('Google sign-in:', error.message);
    return refuse('Google sign-in did not work just now. Please try again in a minute.', '/admin', 502);
  }
}
