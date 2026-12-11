import crypto from 'node:crypto';
import { allow, clientIp } from './http.js';

const digest = (value) => crypto.createHash('sha256').update(value).digest();

// Basic sign-in for the sales team. Returns a response to send when access is refused, or null.
export function denied(request) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return new Response('Set ADMIN_PASSWORD to use this page.', { status: 503 });
  const given = request.headers.get('authorization') || '';
  const wanted = `Basic ${Buffer.from(`admin:${password}`).toString('base64')}`;
  if (crypto.timingSafeEqual(digest(given), digest(wanted))) return null;
  if (given && !allow(`admin:${clientIp(request)}`, 10, 900_000)) return new Response('Too many attempts', { status: 429 });
  return new Response('Sign in required', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Leads"' } });
}
