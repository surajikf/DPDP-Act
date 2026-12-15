// Sign-in for the IKF team, with Google or with one shared password and each person's own
// name, so the history shows who did what. The session is a signed cookie. Changing
// ADMIN_PASSWORD, or taking someone off ADMIN_EMAILS, ends their session straight away.
import crypto from 'node:crypto';
import { BASE_PATH, withBase } from './base.js';
import { allow, clean, clientIp, overLimit } from './http.js';

const SESSION = 'dpdp_admin';
const GOOGLE = 'dpdp_google';
const HOURS = 12;
const TRIES = 10;
const WINDOW_MS = 900_000;

const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
// purpose keeps one kind of cookie from being used as the other.
const sign = (purpose, text) => crypto.createHmac('sha256', digest(`${purpose}:${process.env.ADMIN_PASSWORD || ''}:${process.env.GOOGLE_CLIENT_SECRET || ''}`)).update(text).digest('base64url');

// ---------- Cookies ----------

// Behind a proxy (Plesk, nginx) the public host may arrive in X-Forwarded-Host instead.
const hostsOf = (request) => [...(request.headers.get('x-forwarded-host') || '').split(','), request.headers.get('host')].map((h) => (h || '').trim()).filter(Boolean);
const isHttps = (request) => new URL(request.url).protocol === 'https:' || (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
const cookie = (request, name, value, seconds) =>
  `${name}=${value}; Path=${BASE_PATH || '/'}; Max-Age=${seconds}; HttpOnly; SameSite=Lax${isHttps(request) ? '; Secure' : ''}`;

function signed(request, name, data, seconds) {
  const body = Buffer.from(JSON.stringify({ ...data, until: Date.now() + seconds * 1000 })).toString('base64url');
  return cookie(request, name, `${body}.${sign(name, body)}`, seconds);
}
function readSigned(request, name) {
  if (!canSignIn()) return null;
  const value = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || '';
  const [body, signature] = value.split('.');
  if (!body || !signature || !same(signature, sign(name, body))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.until > Date.now() ? data : null;
  } catch { return null; }
}

// ---------- Who is signed in ----------

// ADMIN_EMAILS lists who may use Google sign-in: addresses, or @company.in for everyone there.
const allowed = () => (process.env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
export const googleOn = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && allowed().length);
export const passwordOn = () => Boolean(process.env.ADMIN_PASSWORD);
export const canSignIn = () => passwordOn() || googleOn();

// domain is the company Google itself says the account belongs to, so a personal account
// that only uses a company address is not enough for an @company.in entry.
const mayEnter = (email, domain) => allowed().some((entry) => (entry.startsWith('@') ? email.endsWith(entry) && `@${domain}` === entry : email === entry));

// The signed-in person's name, or null.
export function currentUser(request) {
  const session = readSigned(request, SESSION);
  if (!session?.name) return null;
  if (session.email ? !(googleOn() && mayEnter(session.email, session.domain)) : !passwordOn()) return null;
  return String(session.name);
}
const sessionCookie = (request, person) => signed(request, SESSION, person, HOURS * 3600);
export const signOutCookie = (request) => cookie(request, SESSION, '', 0);
const cleanName = (value) => clean(value, 40).replace(/\s+/g, ' ');

// ---------- Password ----------

// Returns { cookie } to set, or { status, error } to show.
export async function signIn(request, form) {
  if (!passwordOn()) return { status: 403, error: 'Please sign in with Google.' };
  const key = `admin:${clientIp(request)}`;
  // Checked before the password, so once the limit is reached even a right guess is refused.
  if (await overLimit(key, TRIES, WINDOW_MS)) return { status: 429, error: 'Too many wrong passwords. Please try again in 15 minutes.' };
  if (!same(String(form.get('password') ?? ''), process.env.ADMIN_PASSWORD)) {
    await allow(key, TRIES, WINDOW_MS); // counts this wrong try
    return { status: 403, error: 'That password is not right. Please try again.' };
  }
  const name = cleanName(form.get('name'));
  return name ? { cookie: sessionCookie(request, { name }) } : { status: 422, error: 'Please enter your name.' };
}

// ---------- Google ----------

const random = () => crypto.randomBytes(32).toString('base64url');
// Must match an "Authorized redirect URI" of the Google client exactly.
const googleReturn = (request) => `${isHttps(request) ? 'https' : 'http'}://${hostsOf(request)[0] || new URL(request.url).host}${withBase('/api/auth/google')}`;

// Sends the person to Google. The cookie ties Google's answer to this browser.
export function googleStart(request, next) {
  const state = random();
  const nonce = random();
  const verifier = random();
  const query = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: googleReturn(request), response_type: 'code', scope: 'openid email profile',
    state, nonce, code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
  });
  return { location: `https://accounts.google.com/o/oauth2/v2/auth?${query}`, cookie: signed(request, GOOGLE, { state, nonce, verifier, next: safeNext(next) }, 600) };
}

// Google sent the person back. Returns { cookie, next }, or { error } to show.
export async function googleFinish(request) {
  const query = new URL(request.url).searchParams;
  const started = readSigned(request, GOOGLE);
  if (!started || !same(query.get('state') || '', started.state)) return { error: 'That sign-in took too long or was started in another window. Please try again.' };
  if (!query.get('code')) return { next: started.next, error: 'Google sign-in was cancelled.' };
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code: query.get('code'), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: googleReturn(request), grant_type: 'authorization_code', code_verifier: started.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.id_token) throw new Error(`Google refused the sign-in: ${data.error || response.status}`);
  // The token comes straight from Google over HTTPS, so its signature needs no second check
  // (OpenID Connect Core 3.1.3.7). What it says still has to be about this app and this try.
  const id = JSON.parse(Buffer.from(data.id_token.split('.')[1], 'base64url').toString());
  const ours = ['https://accounts.google.com', 'accounts.google.com'].includes(id.iss) && id.aud === process.env.GOOGLE_CLIENT_ID
    && id.exp * 1000 > Date.now() && id.nonce === started.nonce;
  if (!ours) throw new Error('Google sign-in answer did not match the request');
  const email = String(id.email || '').toLowerCase();
  const domain = String(id.hd || '').toLowerCase();
  if (id.email_verified !== true || !mayEnter(email, domain)) return { next: started.next, error: `${email || 'That account'} is not allowed in here. Ask for it to be added to ADMIN_EMAILS.` };
  return { next: started.next, cookie: sessionCookie(request, { name: cleanName(id.name) || email.slice(0, 40), email, domain }) };
}
export const googleDoneCookie = (request) => cookie(request, GOOGLE, '', 0);

// ---------- Guards ----------

// Only addresses inside the admin, so a link cannot send someone to another site after sign-in.
export const safeNext = (next) => (/^\/(admin(\?|$)|api\/report\/)[\w\-./?=&%+]*$/.test(next || '') && !String(next).includes('..') ? next : '/admin');

// For the PDFs: sends a signed-out person to the sign-in page and back again.
export function denied(request) {
  if (currentUser(request)) return null;
  const { pathname, search } = new URL(request.url);
  const path = BASE_PATH && pathname.startsWith(BASE_PATH) ? pathname.slice(BASE_PATH.length) : pathname;
  return new Response(null, { status: 303, headers: { Location: withBase(`/admin?next=${encodeURIComponent(safeNext(path + search))}`), 'Cache-Control': 'no-store' } });
}

// False for forms sent from other websites.
export function sameOrigin(request) {
  try { return hostsOf(request).includes(new URL(request.headers.get('origin')).host); } catch { return false; }
}
