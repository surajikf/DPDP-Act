// The compact Chrome used on Vercel ships as compressed files that Next.js cannot detect on
// its own, so they are listed here to be included with the functions that open a browser.
const chromiumFiles = ['./node_modules/@sparticuz/chromium/bin/**'];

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
