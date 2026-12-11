// A small sample site with known gaps, for tests and demos.
import http from 'node:http';

const home = `<!doctype html><title>Sample Shop</title><h1>Sample Shop</h1>
<a href="/privacy-policy">Privacy Policy</a> <a href="/contact">Contact us</a>
<form><input type="email" name="email" placeholder="Email"><label><input type="checkbox" checked> Send me offers</label><button>Subscribe</button></form>`;
const privacy = `<!doctype html><title>Privacy Policy</title><h1>Privacy Policy</h1>
<p>We collect personal information such as your name and email. The purpose is to process orders.
We may share it with service providers. We retain it for two years. You may access, correct or delete your data.
Write to privacy@sample.test with any complaint.</p><p>${'This is sample text for our privacy policy page. '.repeat(8)}</p>`;

export function startFixture(port = 4010) {
  const server = http.createServer((req, res) => {
    const body = req.url === '/' ? home : req.url === '/privacy-policy' ? privacy : req.url === '/contact' ? '<h1>Contact</h1>' : null;
    res.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html', ...(req.url === '/' && { 'Set-Cookie': '_ga=sample; Path=/' }) });
    res.end(body || 'Not found');
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1]?.endsWith('fixture.js')) await startFixture();
