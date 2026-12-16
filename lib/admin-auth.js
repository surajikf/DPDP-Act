// Sign-in for the IKF team, with Google only. The session is a signed cookie that holds the
// person's name, so the history shows who did what. The addresses in ADMIN_EMAILS are the
// owners. Anyone else waits until an owner approves them on the Team page (lib/db.js, team).
// Access is checked on every request, so removing someone ends their session straight away.
import crypto from 'node:crypto';
import { BASE_PATH, withBase } from './base.js';
import { accessOf, askAccess } from './db.js';
import { clean } from './http.js';

const SESSION = 'dpdp_admin';
const GOOGLE = 'dpdp_google';
const HOURS = 12;

// The live site on Vercel has these saved as Client_ID and Client_secret, so both names work.
const clientId = () => process.env.GOOGLE_CLIENT_ID || process.env.Client_ID;
const clientSecret = () => process.env.GOOGLE_CLIENT_SECRET || process.env.Client_secret;

const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
// For locking saved passwords (lib/settings.js). Null when there is no secret to lock them with.
export const keyFor = (purpose) => (clientSecret() ? Buffer.from(crypto.hkdfSync('sha256', clientSecret(), 'dpdp-admin', purpose, 32)) : null);
// purpose keeps one kind of cookie from being used as the other.
const sign = (purpose, text) => crypto.createHmac('sha256', digest(`${purpose}:${clientSecret()}`)).update(text).digest('base64url');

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
  if (!googleOn()) return null;
  const value = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || '';
  const [body, signature] = value.split('.');
  if (!body || !signature || !same(signature, sign(name, body))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.until > Date.now() ? data : null;
  } catch { return null; }
}

// ---------- Who is signed in ----------

// ADMIN_EMAILS lists the owners by address. An entry such as @company.in lets in everyone
// there without asking, but does not make them owners.
const allowed = () => (process.env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
export const owners = () => allowed().filter((entry) => !entry.startsWith('@'));
export const companies = () => allowed().filter((entry) => entry.startsWith('@'));
export const googleOn = () => Boolean(clientId() && clientSecret() && allowed().length);

// domain is the company Google itself says the account belongs to, so a personal account
// that only uses a company address is not enough for an @company.in entry.
const listed = (email, domain) => owners().includes(email) || companies().some((entry) => email.endsWith(entry) && `@${domain}` === entry);

// The signed-in person as { name, email, owner }, or null.
export async function currentUser(request) {
  const session = readSigned(request, SESSION);
  if (!session?.name || !session.email) return null;
  if (!listed(session.email, session.domain) && await accessOf(session.email) !== 'approved') return null;
  return { name: String(session.name), email: session.email, owner: owners().includes(session.email) };
}
const sessionCookie = (request, person) => signed(request, SESSION, person, HOURS * 3600);
export const signOutCookie = (request) => cookie(request, SESSION, '', 0);
const cleanName = (value) => clean(value, 40).replace(/\s+/g, ' ');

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
    client_id: clientId(), redirect_uri: googleReturn(request), response_type: 'code', scope: 'openid email profile',
    state, nonce, code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
  });
  return { location: `https://accounts.google.com/o/oauth2/v2/auth?${query}`, cookie: signed(request, GOOGLE, { state, nonce, verifier, next: safeNext(next) }, 600) };
}

// Google sent the person back. Returns { cookie, next }, or { error } or { note } to show.
// asked is the person, the first time they ask for access.
export async function googleFinish(request) {
  const query = new URL(request.url).searchParams;
  const started = readSigned(request, GOOGLE);
  if (!started || !same(query.get('state') || '', started.state)) return { error: 'That sign-in took too long or was started in another window. Please try again.' };
  if (!query.get('code')) return { next: started.next, error: 'Google sign-in was cancelled.' };
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code: query.get('code'), client_id: clientId(), client_secret: clientSecret(),
      redirect_uri: googleReturn(request), grant_type: 'authorization_code', code_verifier: started.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.id_token) throw new Error(`Google refused the sign-in: ${data.error || response.status}`);
  // The token comes straight from Google over HTTPS, so its signature needs no second check
  // (OpenID Connect Core 3.1.3.7). What it says still has to be about this app and this try.
  const id = JSON.parse(Buffer.from(data.id_token.split('.')[1], 'base64url').toString());
  const ours = ['https://accounts.google.com', 'accounts.google.com'].includes(id.iss) && id.aud === clientId()
    && id.exp * 1000 > Date.now() && id.nonce === started.nonce;
  if (!ours) throw new Error('Google sign-in answer did not match the request');
  const email = String(id.email || '').toLowerCase();
  const domain = String(id.hd || '').toLowerCase();
  const name = cleanName(id.name) || email.slice(0, 40);
  if (id.email_verified !== true || !email || email.length > 200) return { next: started.next, error: 'Google has not confirmed the email address of that account. Please use another one.' };
  const access = listed(email, domain) ? 'approved' : await askAccess(email, name);
  if (access === 'approved') return { next: started.next, cookie: sessionCookie(request, { name, email, domain }) };
  if (access === 'waiting' || access === 'asked') return { next: started.next, asked: access === 'asked' ? { name, email } : null, note: `Your request is with the owner. Once they approve ${email}, sign in here again.` };
  return { next: started.next, error: access === 'full' ? 'Too many people are waiting for approval. Please ask the owner.' : `${email} does not have access. Please ask the owner.` };
}
export const googleDoneCookie = (request) => cookie(request, GOOGLE, '', 0);

// ---------- Guards ----------

// Only addresses inside the admin, so a link cannot send someone to another site after sign-in.
export const safeNext = (next) => (/^\/(admin(\?|$)|api\/report\/)[\w\-./?=&%+]*$/.test(next || '') && !String(next).includes('..') ? next : '/admin');

// For the PDFs: sends a signed-out person to the sign-in page and back again.
export async function denied(request) {
  if (await currentUser(request)) return null;
  const { pathname, search } = new URL(request.url);
  const path = BASE_PATH && pathname.startsWith(BASE_PATH) ? pathname.slice(BASE_PATH.length) : pathname;
  return new Response(null, { status: 303, headers: { Location: withBase(`/admin?next=${encodeURIComponent(safeNext(path + search))}`), 'Cache-Control': 'no-store' } });
}

// False for forms sent from other websites.
export function sameOrigin(request) {
  try { return hostsOf(request).includes(new URL(request.headers.get('origin')).host); } catch { return false; }
}
