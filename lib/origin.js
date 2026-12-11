import { headers } from 'next/headers';
import { BASE_PATH } from './base.js';
import { homeUrl } from './seo.js';

// The checker's public home address: the configured one, or else the address this request
// came in on (any domain works, including one added later), with the base path.
export async function publicHome() {
  const known = homeUrl();
  if (known) return known;
  const h = await headers();
  const host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim();
  if (!host) return '';
  const proto = (h.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')).split(',')[0].trim();
  return `${proto}://${host}${BASE_PATH}`;
}
