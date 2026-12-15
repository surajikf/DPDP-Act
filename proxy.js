import { NextResponse } from 'next/server';
import { BRAND } from './lib/brand.js';

// On the admin's own address: the front page is the admin, and the checker's pages live on
// the checker's address. Returns where to go, or '' to show the page.
export function adminRedirect(request) {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim().toLowerCase();
  if (host !== BRAND.adminHost) return '';
  const { pathname, search } = request.nextUrl;
  if (pathname === '/') return `https://${host}${request.nextUrl.basePath}/admin`;
  const home = BRAND.publicUrl;
  return home && new URL(home).host !== host ? `${home}${pathname}${search}` : '';
}

// Lets the public pages run only our own scripts. Each visit gets a new random value (nonce),
// and Next.js puts it on the scripts it writes, so a script someone else slips into a page
// does not run. This matters for the admin too, because it shares this address.
// The admin sends its own, stricter rules (app/admin/route.js).
export function proxy(request) {
  const elsewhere = adminRedirect(request);
  if (elsewhere) return NextResponse.redirect(elsewhere);
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const development = process.env.NODE_ENV === 'development'; // React's debugging needs eval there
  const rules = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', rules); // Next.js reads the nonce from here
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', rules);
  return response;
}

// Pages only: not the admin, the API or files. '/' is listed so it also works under BASE_PATH.
export const config = { matcher: ['/', '/((?!admin|api/|_next/|.*\\.).*)'] };
