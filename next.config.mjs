// Files Next.js cannot detect on its own, included with the functions that open a browser:
// the compact Chrome used on Vercel (compressed files), and Playwright, which reads files
// such as browsers.json by path when it starts.
const chromiumFiles = ['./node_modules/@sparticuz/chromium/**', './node_modules/playwright-core/**'];

export default {
  serverExternalPackages: ['playwright-core', '@sparticuz/chromium', '@libsql/client', 'postgres'],
  outputFileTracingIncludes: {
    '/api/scan': chromiumFiles,
    '/api/report/**': chromiumFiles,
  },
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
      ],
    }];
  },
};
