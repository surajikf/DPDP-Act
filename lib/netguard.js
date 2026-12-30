// Keeps the scanner away from internal networks. All browser traffic goes through
// a local proxy that resolves each host itself and connects to the checked IP,
// so redirects, sub-resources and DNS rebinding are all covered.
import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import { visitorError } from './errors.js';

const blocked = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(address, prefix, 'ipv4');

// For IPv6 only global unicast (2000::/3) is allowed, minus tunnelling ranges.
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const blockedV6 = new net.BlockList();
for (const [address, prefix] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]]) {
  blockedV6.addSubnet(address, prefix, 'ipv6');
}

export function isPublicIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return !blocked.check(ip, 'ipv4');
  if (family === 6) return globalV6.check(ip, 'ipv6') && !blockedV6.check(ip, 'ipv6');
  return false;
}

// "host:port" entries that skip the checks. Used only by local tests.
function isTestHost(host, port) {
  const list = (process.env.ALLOW_PRIVATE_HOSTS || '').split(',').filter(Boolean);
  return list.includes(`${host}:${port}`);
}

const TEMPORARY = new Set(['EAI_AGAIN', 'ETIMEOUT', 'ESERVFAIL', 'ECONNREFUSED', 'ECANCELLED', 'EAI_FAIL']);
const MISSING = new Set(['ENOTFOUND', 'ENODATA', 'ENONAME', 'EAI_NONAME', 'EAI_NODATA', 'ENOTIMP', 'EREFUSED', 'EBADNAME', 'EFORMERR']);

// Looks a host up, retrying once on temporary DNS failures, and turns DNS codes
// into plain messages a visitor can act on.
async function lookup(host) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await dns.lookup(host, { all: true });
    } catch (error) {
      if (TEMPORARY.has(error.code) && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      console.error(`DNS lookup for ${host} failed:`, error.code || error.message);
      if (TEMPORARY.has(error.code)) {
        throw visitorError(`We could not look up ${host}. Its domain name servers are not answering right now, so the site may be down or set up wrongly. Check the address, or try again in a few minutes.`, { review: true, reason: 'domain name servers not answering', kind: 'dns' });
      }
      if (MISSING.has(error.code)) {
        throw visitorError('We could not find that website. Check the address and try again.', { review: true, reason: 'domain not found', kind: 'notfound' });
      }
      throw visitorError('We could not reach that website. Check the address and try again.', { review: true, reason: 'could not reach the site', kind: 'unreachable' });
    }
  }
}

export async function resolvePublic(hostname, port) {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (isTestHost(host, port)) return host;
  if (port !== 80 && port !== 443) throw visitorError('Only ports 80 and 443 are allowed');
  const addresses = net.isIP(host) ? [{ address: host }] : await lookup(host);
  if (!addresses.length || !addresses.every((a) => isPublicIp(a.address))) {
    throw visitorError('This address is not a public website');
  }
  return (addresses.find((a) => net.isIP(a.address) === 4) || addresses[0]).address;
}

export function normaliseUrl(input) {
  let text = String(input || '').trim();
  if (!text || text.length > 2000) throw visitorError('Enter a website address');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  let url;
  try { url = new URL(text); } catch { throw visitorError('That does not look like a website address'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw visitorError('Only http and https addresses are supported');
  if (url.username || url.password) throw visitorError('Remove the username and password from the address');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!net.isIP(host) && !host.includes('.')) throw visitorError('Enter a full domain, such as example.com');
  url.hash = '';
  return url;
}

// The home page of whatever address was typed or pasted. A link to one page of a website, with or without
// a search in it, still means that website, and a check always starts at its home page.
export const homeUrl = (input) => new URL('/', normaliseUrl(input).origin);

export async function startProxy() {
  const sockets = new Set();
  const track = (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    return socket;
  };

  // Plain http requests.
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url);
      if (url.protocol !== 'http:') throw new Error('Unsupported protocol');
      const port = Number(url.port || 80);
      const address = await resolvePublic(url.hostname, port);
      const headers = { ...req.headers };
      delete headers['proxy-connection'];
      const upstream = http.request(
        { host: address, port, method: req.method, path: url.pathname + url.search, headers },
        (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); },
      );
      upstream.on('socket', track);
      upstream.on('error', () => res.destroy());
      req.pipe(upstream);
    } catch {
      res.writeHead(403).end('Blocked');
    }
  });

  // https and websockets.
  server.on('connect', async (req, client, head) => {
    track(client);
    try {
      const target = new URL(`http://${req.url}`);
      const port = Number(target.port || 80);
      const address = await resolvePublic(target.hostname, port);
      const upstream = track(net.connect(port, address, () => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        upstream.write(head);
        upstream.pipe(client);
        client.pipe(upstream);
      }));
      upstream.on('error', () => client.destroy());
      client.on('close', () => upstream.destroy());
    } catch {
      client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    }
  });

  server.on('connection', track);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => {
      for (const socket of sockets) socket.destroy();
      server.close(resolve);
    }),
  };
}
