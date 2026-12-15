import { Sora } from 'next/font/google';
import './globals.css';
import { BRAND, DISCLAIMER } from '../lib/brand.js';
import { withBase } from '../lib/base.js';
import { SEO, shareImage } from '../lib/seo.js';
import { publicHome } from '../lib/origin.js';

// IKF's site uses Sora. next/font downloads it at build time and serves it locally.
const sora = Sora({ subsets: ['latin'], display: 'swap', variable: '--font-sora' });

// Read on each request, so the public address (PUBLIC_URL, or Vercel's domain) is current.
export async function generateMetadata() {
  const home = await publicHome();
  return {
    // Absolute links in tags (share image, canonical) are built from the site's origin.
    metadataBase: home ? new URL(new URL(home).origin) : undefined,
    title: { default: `${SEO.title} | ${BRAND.company}`, template: `%s | ${BRAND.company} ${BRAND.product}` },
    description: SEO.description,
    applicationName: `${BRAND.company} ${BRAND.product}`,
    authors: [{ name: BRAND.legalName, url: BRAND.website }],
    publisher: BRAND.legalName,
    openGraph: { type: 'website', siteName: `${BRAND.company} ${BRAND.product}`, locale: 'en_IN', title: SEO.shareTitle, description: SEO.description, images: shareImage(home) },
    twitter: { card: 'summary_large_image', title: SEO.shareTitle, description: SEO.description, images: shareImage(home) },
    formatDetection: { telephone: false },
  };
}
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }) {
  const tel = BRAND.contactPhone.replace(/[^\d+]/g, '');
  return (
    <html lang="en-IN" className={sora.variable}>
      <body>
        <a href="#main" className="skip-link">Skip to main content</a>
        <header className="site-header">
          <div className="wrap header-inner">
            <a href={withBase('/')} className="logo" aria-label={`${BRAND.company} ${BRAND.product} home`}>
              <img src={withBase('/ikf-logo-white.svg')} alt={BRAND.company} width="72" height="41" />
              <span>{BRAND.product}</span>
            </a>
            <nav className="header-links">
              <a href={BRAND.website} className="header-site">ikf.co.in</a>
              <a href={`tel:${tel}`} className="header-call">Call {BRAND.contactPhone}</a>
            </nav>
          </div>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <div className="footer-top">
              <img src={withBase('/ikf-logo-white.svg')} alt={BRAND.company} width="64" height="36" />
              <p>A free tool by {BRAND.legalName}</p>
            </div>
            <p className="footer-note">{DISCLAIMER}</p>
            <p className="footer-links">
              <a href={withBase('/privacy')}>Privacy Policy</a> · <a href={withBase('/data-request')}>Data requests and grievances</a> · <a href={BRAND.website}>ikf.co.in</a>
            </p>
            <p className="footer-admin"><a href={withBase('/admin')} rel="nofollow">Admin login</a></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
