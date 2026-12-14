// A small sample site with known gaps, for tests and demos.
import http from 'node:http';

const home = `<!doctype html><title>Sample Shop</title><h1>Sample Shop</h1>
<a href="/privacy-policy">Privacy Policy</a> <a href="/contact">Contact us</a>
<form><input type="email" name="email" placeholder="Email"><label><input type="checkbox" checked> Send me offers</label><button>Subscribe</button></form>`;
const privacy = `<!doctype html><title>Privacy Policy</title><h1>Privacy Policy</h1>
<p>We collect personal information such as your name and email. The purpose is to process orders.
We may share it with service providers. We retain it for two years. You may access, correct or delete your data.
Write to privacy@sample.test with any complaint.</p><p>${'This is sample text for our privacy policy page. '.repeat(8)}</p>`;

// Banners that a plain document search misses: one drawn in a shadow root (as
// Usercentrics does) and one inside an embedded frame (as Sourcepoint does).
const bannerBox = '<div role="dialog" style="width:500px;height:120px">We use cookies to measure visits. <button>Accept all</button> <button>Reject all</button></div>';
const shadow = `<!doctype html><title>Shadow Shop</title><h1>Shadow Shop</h1><a href="/privacy-policy">Privacy Policy</a>
<div id="cmp-host"></div><script>document.getElementById('cmp-host').attachShadow({ mode: 'open' }).innerHTML = ${JSON.stringify(bannerBox)};</script>`;
const framed = `<!doctype html><title>Framed Shop</title><h1>Framed Shop</h1><a href="/privacy-policy">Privacy Policy</a>
<iframe src="/banner-frame" style="width:600px;height:200px;border:0"></iframe>`;
const bannerFrame = `<!doctype html><body>${bannerBox}</body>`;
const PAGES = { '/': home, '/privacy-policy': privacy, '/contact': '<h1>Contact</h1>', '/shadow': shadow, '/framed': framed, '/banner-frame': bannerFrame };

export function startFixture(port = 4010) {
  const server = http.createServer((req, res) => {
    const body = PAGES[req.url] ?? null;
    res.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html', ...(req.url === '/' && { 'Set-Cookie': '_ga=sample; Path=/' }) });
    res.end(body || 'Not found');
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1]?.endsWith('fixture.js')) await startFixture();
