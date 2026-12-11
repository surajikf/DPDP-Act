import { Sora } from 'next/font/google';
import './globals.css';
import { BRAND, DISCLAIMER } from '../lib/brand.js';
import { withBase } from '../lib/base.js';

// IKF's site uses Sora. next/font downloads it at build time and serves it locally.
const sora = Sora({ subsets: ['latin'], display: 'swap', variable: '--font-sora' });

export const metadata = {
  title: `${BRAND.product} | ${BRAND.company}`,
  description: "Check how ready your website is for India's Digital Personal Data Protection Act. A free tool by IKF.",
};
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }) {
  const tel = BRAND.contactPhone.replace(/[^\d+]/g, '');
  return (
    <html lang="en" className={sora.variable}>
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
          </div>
        </footer>
      </body>
    </html>
  );
}
