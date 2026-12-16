// A tiny mail server for tests: checks the password and keeps what it receives.
import net from 'node:net';

export function startMailbox(port, { user, password }) {
  const received = [];
  const server = net.createServer((socket) => {
    let data = null;
    let left = '';
    const say = (line) => socket.write(`${line}\r\n`);
    say('220 sample');
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      left += chunk;
      for (let end; (end = left.indexOf('\r\n')) >= 0;) {
        const line = left.slice(0, end);
        left = left.slice(end + 2);
        if (data) {
          if (line === '.') { received.push({ ...data, raw: data.lines.join('\n') }); data = null; say('250 kept'); } else data.lines.push(line);
        } else if (/^EHLO/i.test(line)) { say('250-sample'); say('250 AUTH PLAIN'); } else if (/^AUTH PLAIN/i.test(line)) {
          const [, name, secret] = Buffer.from(line.split(' ')[2], 'base64').toString().split('\0');
          say(name === user && secret === password ? '235 ok' : '535 wrong');
        } else if (/^RCPT TO/i.test(line)) { socket.to = [...(socket.to || []), line.match(/<(.+)>/)[1]]; say('250 ok'); } else if (/^DATA/i.test(line)) { data = { to: socket.to, lines: [] }; say('354 go'); } else if (/^QUIT/i.test(line)) { say('221 bye'); socket.end(); } else say('250 ok');
      }
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ received, close: () => server.close() })));
}
