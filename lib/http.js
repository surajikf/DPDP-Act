import { countHits, hit } from './db.js';

const hits = new Map();

// Limits are kept in the database so they hold across every copy of the app (Vercel runs
// many). If the database cannot be reached, a per-copy memory limit is used instead, so a
// database problem never locks visitors out. The client address header can be faked unless
// the host or reverse proxy overwrites it (Vercel does).
export async function allow(key, max, windowMs) {
  try {
    return await hit(key, max, windowMs);
  } catch (error) {
    console.error('Rate limit store unavailable, using memory:', error.message);
    return allowInMemory(key, max, windowMs);
  }
}

function allowInMemory(key, max, windowMs) {
  const time = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(key) || []).filter((t) => time - t < windowMs);
  if (recent.length >= max) return false;
  recent.push(time);
  hits.set(key, recent);
  return true;
}

// The visitor's address, for rate limits. On Vercel the last X-Forwarded-For entry is the
// visitor. Behind Cloudflare and your own proxy it would be Cloudflare's address, so set
// CLIENT_IP_HEADER=cf-connecting-ip there (only when every request comes through Cloudflare).
export function clientIp(request) {
  const header = (process.env.CLIENT_IP_HEADER || '').trim().toLowerCase();
  const chosen = header && request.headers.get(header);
  if (chosen) return network(chosen.split(',')[0].trim());
  return network((request.headers.get('x-forwarded-for') || 'unknown').split(',').pop().trim());
}
// One IPv6 connection has a great many addresses, so its first half stands for the visitor.
function network(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const all = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

export const fail = (message, status = 400) => Response.json({ error: message }, { status });

// JSON only: a browser does not let another website send that here, so a visitor cannot be
// made to submit our forms from somewhere else.
export async function readJson(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) throw new Error('Send JSON');
  if (Number(request.headers.get('content-length')) > 40_000) throw new Error('Request is too large');
  const text = await request.text();
  if (text.length > 10_000) throw new Error('Request is too large');
  const body = JSON.parse(text);
  if (!body || typeof body !== 'object') throw new Error('Invalid request');
  return body;
}

export const clean = (value, max) => String(value ?? '').trim().slice(0, max);
export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
