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
// Look like consent banners but are not: an enquiry pop-up, a slide-out menu moved off
// screen, and a form inside a frame. None should count as a cookie banner.
const enquiry = `<!doctype html><title>Popup Shop</title><h1>Popup Shop</h1>
<div role="dialog" aria-modal="true" style="width:500px;height:160px">Talk to us. <input name="email" placeholder="Email">
<label><input type="checkbox"> I consent to be contacted about my enquiry.</label> <button>Submit</button></div>`;
const menu = `<!doctype html><title>Menu Shop</title><h1>Menu Shop</h1>
<div role="dialog" style="position:fixed;left:0;top:0;width:300px;height:600px;transform:translateX(-100%)">
<a href="/">Home</a> <a href="/privacy-policy">Privacy policy</a> <a href="/cookies">Cookie policy</a> <button>Manage account</button></div>`;
const formFrame = `<!doctype html><title>Form Shop</title><h1>Form Shop</h1>
<iframe src="/hubspot-form" style="width:600px;height:240px;border:0"></iframe>`;
const hubspotForm = `<!doctype html><body><form><input name="email" placeholder="Email">
<div class="legal-consent-container" style="width:500px;height:80px"><label><input type="checkbox"> I consent to receive communications. We use cookies on our forms.</label></div>
<button>Submit</button></form></body>`;
// The name "cookie" stands on the element around the whole page, before a menu with many buttons.
const wrapped = (box) => `<!doctype html><title>Wrapped Shop</title><div class="cookie-provider"><nav>${'<button>Menu</button> '.repeat(25)}</nav><h1>Wrapped Shop</h1>
<a href="/privacy-policy">Privacy Policy</a><div style="height:2500px"></div><footer>All about cookies <button>Cookie settings</button></footer>${box}</div>`;
const bar = (inside) => `<div style="position:fixed;left:0;bottom:0;width:100%;height:120px;background:#fff">${inside}</div>`;
const beside = `<!doctype html><title>Beside Shop</title><h1>Beside Shop</h1><a href="/privacy-policy">Privacy Policy</a>
${bar('<div class="cookie-text" style="width:600px;height:60px">We use cookies to measure visits.</div><button>OK</button> <span style="cursor:pointer">Accept necessary cookies</span>')}`;
const unnamed = `<!doctype html><title>Unnamed Shop</title><h1>Unnamed Shop</h1><a href="/privacy-policy">Privacy Policy</a>
${bar('<div style="position:relative">A necessary cookie remembers this choice. <button>Reject</button> <button>Accept</button></div>')}`;
const PAGES = { '/unnamed': unnamed, '/wrapped': wrapped(bar('We use cookies to measure visits. <button>Accept All</button> <button>Accept Only Necessary</button>')), '/wrapped-none': wrapped(''), '/beside': beside, '/popup': enquiry, '/menu': menu, '/form-frame': formFrame, '/hubspot-form': hubspotForm, '/': home, '/privacy-policy': privacy, '/contact': '<h1>Contact</h1><p>Office: 020-2567 4321 or <a href="tel:+919876501234">call us</a></p><a href="mailto:info@sample.test">Email</a> <a href="mailto:meera.iyer@sample.test">Meera</a> GST 27ABCDE1234F1Z5', '/shadow': shadow, '/framed': framed, '/banner-frame': bannerFrame };

// A page that checks for robots. One lets the browser through by itself, as Imperva does. The other never does.
const robot = (then = '') => `<!doctype html><head><meta name="robots" content="noindex"><script src="/_Incapsula_Resource?a=1"></script>${then}</head><body></body>`;
PAGES['/robot-stays'] = robot();
const passes = robot('<script>setTimeout(() => { document.cookie = "passed=1; path=/"; location.reload(); }, 6000);</script>');

// A check always starts at the home page, so a test chooses which of the pages stands there.
export function startFixture(port = 4010, front = '/') {
  const server = http.createServer((req, res) => {
    // Turns away the first visit only.
    if (server.front === '/guarded-once' && req.url === '/') { server.visits = (server.visits || 0) + 1; if (server.visits > 1) server.front = '/'; }
    if (server.front.startsWith('/guarded')) { res.writeHead(403, { 'Content-Type': 'text/html', Server: 'cloudflare', 'cf-mitigated': 'challenge' }); res.end('<title>Just a moment...</title>'); return; }
    if (server.front === '/refused') { res.writeHead(403, { 'Content-Type': 'text/html' }); res.end('<h1>Forbidden</h1>'); return; }
    if (req.url === '/' && server.front !== '/') req.url = server.front;
    const body = req.url === '/robot-passes' ? (/passed=1/.test(req.headers.cookie || '') ? home : passes) : PAGES[req.url] ?? null;
    res.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html', ...(req.url === '/' && { 'Set-Cookie': '_ga=sample; Path=/' }) });
    res.end(body || 'Not found');
  });
  server.front = front;
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1]?.endsWith('fixture.js')) await startFixture();
