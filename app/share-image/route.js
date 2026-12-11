// /share-image: the picture shown when the checker's link is shared (WhatsApp, LinkedIn,
// email, search). A plain route, so its address includes any base path; see lib/seo.js.
import { ImageResponse } from 'next/og';

const size = { width: 1200, height: 630 };

export function GET() {
  const days = Math.max(0, Math.ceil((new Date('2027-05-13T00:00:00+05:30') - Date.now()) / 86_400_000));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 72px', background: 'linear-gradient(120deg, #17008a 0%, #4b0aa0 55%, #8100ba 100%)', color: '#fff', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', fontSize: 28, fontWeight: 700, letterSpacing: 4, color: '#fecb1a' }}>FREE DPDP COMPLIANCE CHECKER</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 76, fontWeight: 800, lineHeight: 1.1 }}>Is your website ready for</div>
          <div style={{ display: 'flex', fontSize: 76, fontWeight: 800, lineHeight: 1.1, color: '#fecb1a' }}>India&apos;s DPDP Act?</div>
          <div style={{ display: 'flex', fontSize: 32, marginTop: 24, color: '#e6e1ff' }}>Score, top risks and a fix plan in about two minutes.</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: 28, color: '#e6e1ff' }}>
          <div style={{ display: 'flex', fontSize: 40, fontWeight: 800, color: '#fff' }}>IKF</div>
          <div style={{ display: 'flex' }}>{days} days until most duties apply · 13 May 2027</div>
        </div>
      </div>
    ),
    { ...size, headers: { 'Cache-Control': 'public, max-age=86400' } },
  );
}
