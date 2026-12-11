import { withBase } from '../lib/base.js';
export const metadata = { title: 'Page not found | IKF' };

export default function NotFound() {
  return (
    <section className="card not-found">
      <p className="eyebrow-dark">Page not found</p>
      <h1>This page does not exist</h1>
      <p>The link may be old or mistyped. You can still check your website against the DPDP Act in about two minutes.</p>
      <a className="button" href={withBase('/')}>Check my website free</a>
    </section>
  );
}
