// Why a website could not be checked, in words anyone understands. Used by the public page and by "Audit a website".
// No server code here: the public page loads this file too.

// The name our checker gives to every website it visits, so that a website's own team can let it in.
export const CHECKER_NAME = 'IKF-DPDP-Checker';

const SHIELD = (guard) => `a security guard${guard ? ` called ${guard}` : ''}`;

// seen: what the checker met (kind, status, guard). Gives the icon, a headline, the reason, and what can help:
// allow (their team can let us in), later (trying again can help), address (the address may be wrong).
export function whyStopped(seen, host) {
  const { kind = '', status = 0, guard = '' } = seen || {};
  const say = (icon, title, why, help = {}) => ({ icon, title, why, ...help });
  if (kind === 'robot') return say('shield', `${host} did not let our checker in this time`, `This website is protected by ${SHIELD(guard)}. It often lets people in without showing them anything, but it can stop automatic tools like our checker. We tried twice. The address is correct, and the same check can work a few minutes later.`, { allow: true });
  if (kind === 'http') {
    if (status === 404 || status === 410) return say('search', `${host} has no home page`, 'The website answered, but it said that nothing is published at this address. Check the spelling.', { address: true });
    if (status === 401) return say('shield', `${host} asks for a password`, 'This website is private. It opens only after signing in, so our checker could not see it.', { allow: true });
    if (status === 429) return say('clock', `${host} asked us to slow down`, 'The website had too many visits in a short time and stopped answering for now. We tried twice.', { later: true });
    if (status >= 500) return say('alert', `${host} has a problem of its own right now`, 'The website’s own server is not working properly, so our checker could not read it. People may not be able to open it either.', { later: true });
    return say('shield', `${host} did not let our checker in`, `This website uses ${guard ? SHIELD(guard) : 'a security setting'} that turns away automatic tools like our checker. We tried twice. The address is correct, and people can usually still open the website normally.`, { allow: true });
  }
  if (kind === 'timeout') return say('clock', `${host} is not responding`, 'We waited, but the website did not load. It may be very slow, down for a moment, or turning away automatic tools.', { later: true });
  if (kind === 'empty') return say('alert', `${host} opened, but the page was blank`, 'There was nothing on the page for our checker to read. The website may still be loading, or may need a sign-in first.', { later: true });
  if (kind === 'dns') return say('alert', `${host} cannot be reached right now`, 'The internet could not tell us where this website is. It may be down for everyone, or set up wrongly.', { later: true, address: true });
  if (kind === 'notfound') return say('search', `There is no website at ${host}`, 'Check the spelling. The website name may also have expired.', { address: true });
  return say('alert', `We could not open ${host}`, 'The website closed the connection when we tried to open it.', { later: true, address: true });
}

// The cold email page only needs to know what the visitor's company does. Why it has to ask, in a title and one or two sentences.
export function whyAsked({ kind = '', guard = '' } = {}, host = '') {
  const [title, why] = {
    guard: [`${host} did not let us in`, `This website has a firewall${guard ? ` (${guard})` : ''}, a security guard that stops automatic visits like ours. Your address is correct, and people can usually open the website normally.`],
    robot: [`${host} asks visitors to prove they are not a robot`, `This is a security check${guard ? ` by ${guard}` : ''}. Only a person can answer it, so we could not read the website. Your address is correct.`],
    cookies: [`${host} shows only a cookie message`, 'The website stays hidden until someone answers its cookie message. That choice belongs to a person, so we did not answer it.'],
    private: [`${host} asks for a password`, 'This website opens only after signing in, so we could not read it.'],
    missing: [`${host} has no home page`, 'The website answered, but nothing is published at this address. Please check the spelling, or continue below.'],
    down: [`${host} has a problem of its own right now`, 'The website’s own server is not working properly, so we could not read it.'],
    slow: [`${host} did not open in time`, 'We tried twice, but the website did not answer. It may be very slow, or down for a moment.'],
    closed: [`${host} closed the connection`, 'We tried twice, and each time the website ended our visit before it opened. This is usually a firewall that stops automatic visits. People can usually open the website normally.'],
    certificate: [`${host} has a problem with its security certificate`, 'Browsers show a warning before they open this website, so we did not open it. Please check the address, or continue below.'],
    empty: [`${host} opened, but the page was almost blank`, 'There were not enough words on it for us to read.'],
  }[kind] || [`${host} does not say clearly what you sell`, 'We opened and read your website, but its words did not tell us your field.'];
  return { title, why };
}
