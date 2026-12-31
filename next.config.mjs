// Files Next.js cannot detect on its own, included with the functions that open a browser:
// the compact Chrome used on Vercel (compressed files), and Playwright, which reads files
// such as browsers.json by path when it starts.
import crypto from 'node:crypto';
import fs from 'node:fs';

const chromiumFiles = ['./node_modules/@sparticuz/chromium/**', './node_modules/playwright-core/**'];
const reportFonts = ['./assets/fonts/**', './public/ikf-logo.svg']; // read by path when a report PDF is made

// BASE_PATH=/dpdp-check serves the whole checker under that path, for running it inside
// another website (see INTEGRATION.md). Leave it empty on its own domain. Read at build time.
const basePath = (process.env.BASE_PATH || '').trim().replace(/\/+$/, '').replace(/^(?=[^/])/, '/');

// The presentation's own rules: only the scripts inside it, found here when the app is built, so a
// new version of the file works by itself. Browsers count every line end as \n, so the code is read that way. Its fonts come from Google.
const deckScripts = [...fs.readFileSync(new URL('./public/ai-cold-emails-ppt.html', import.meta.url), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(([, code]) => `'sha256-${crypto.createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64')}'`);
const deckRules = [
  "default-src 'none'", `script-src ${deckScripts.join(' ')}`, "style-src 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com',
  "img-src 'self' data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

export default {
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  serverExternalPackages: ['playwright-core', '@sparticuz/chromium', '@libsql/client', 'postgres', 'nodemailer'],
  outputFileTracingIncludes: {
    '/api/scan': chromiumFiles,
    '/api/outreach': chromiumFiles, // the cold email preview reads websites too
    '/api/outreach/people': chromiumFiles,
    '/api/outreach/pdf/**': [...chromiumFiles, ...reportFonts], // makes the proposal
    '/api/lead': chromiumFiles, // takes the pictures for the report after the form is sent
    '/admin': [...chromiumFiles, ...reportFonts], // looks for a phone number on a website, and sends the summary PDF
    '/api/report/**': [...chromiumFiles, ...reportFonts],
  },
  poweredByHeader: false,
  // A separate IKF presentation, kept as one page in public/. Linked only from the sign-in page.
  async rewrites() {
    return [{ source: '/ai-cold-emails-ppt', destination: '/ai-cold-emails-ppt.html' }];
  },
  async headers() {
    // Keep the admin page and the API out of search results.
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    return [
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/admin', headers: noindex },
      { source: '/ai-cold-emails-ppt', headers: [...noindex, { key: 'Content-Security-Policy', value: deckRules }] },
      { source: '/ai-cold-emails-ppt.html', headers: [...noindex, { key: 'Content-Security-Policy', value: deckRules }] },
      { source: '/api/:path*', headers: noindex },
      {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      ],
    }];
  },
};
