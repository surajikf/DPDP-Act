// Files Next.js cannot detect on its own, included with the functions that open a browser:
// the compact Chrome used on Vercel (compressed files), and Playwright, which reads files
// such as browsers.json by path when it starts.
const chromiumFiles = ['./node_modules/@sparticuz/chromium/**', './node_modules/playwright-core/**'];
const reportFonts = ['./assets/fonts/**']; // read by path when a report PDF is made

// BASE_PATH=/dpdp-check serves the whole checker under that path, for running it inside
// another website (see INTEGRATION.md). Leave it empty on its own domain. Read at build time.
const basePath = (process.env.BASE_PATH || '').trim().replace(/\/+$/, '').replace(/^(?=[^/])/, '/');

export default {
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  serverExternalPackages: ['playwright-core', '@sparticuz/chromium', '@libsql/client', 'postgres', 'nodemailer'],
  outputFileTracingIncludes: {
    '/api/scan': chromiumFiles,
    '/admin': chromiumFiles, // looks for a company's phone number on its website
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
      { source: '/ai-cold-emails-ppt', headers: noindex },
      { source: '/ai-cold-emails-ppt.html', headers: noindex },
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
