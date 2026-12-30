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
  if (kind === 'robot') return say('shield', `${host} only lets people in, not automatic tools`, `This website uses ${SHIELD(guard)} that asks each visitor to prove they are human. Our checker is an automatic tool, so it was stopped before it could see the website. The address is correct, and people can still open the website normally.`, { allow: true });
  if (kind === 'http') {
    if (status === 404 || status === 410) return say('search', `${host} has no home page`, 'The website answered, but it said that nothing is published at this address. Check the spelling.', { address: true });
    if (status === 401) return say('shield', `${host} asks for a password`, 'This website is private. It opens only after signing in, so our checker could not see it.', { allow: true });
    if (status === 429) return say('clock', `${host} asked us to slow down`, 'The website had too many visits in a short time and stopped answering for now.', { later: true });
    if (status >= 500) return say('alert', `${host} has a problem of its own right now`, 'The website’s own server is not working properly, so our checker could not read it. People may not be able to open it either.', { later: true });
    return say('shield', `${host} did not let our checker in`, `This website uses ${guard ? SHIELD(guard) : 'a security setting'} that turns away automatic tools like our checker. The address is correct, and people can usually still open the website normally.`, { allow: true });
  }
  if (kind === 'timeout') return say('clock', `${host} is not responding`, 'We waited, but the website did not load. It may be very slow, down for a moment, or turning away automatic tools.', { later: true });
  if (kind === 'empty') return say('alert', `${host} opened, but the page was blank`, 'There was nothing on the page for our checker to read. The website may still be loading, or may need a sign-in first.', { later: true });
  if (kind === 'dns') return say('alert', `${host} cannot be reached right now`, 'The internet could not tell us where this website is. It may be down for everyone, or set up wrongly.', { later: true, address: true });
  if (kind === 'notfound') return say('search', `There is no website at ${host}`, 'Check the spelling. The website name may also have expired.', { address: true });
  return say('alert', `We could not open ${host}`, 'The website closed the connection when we tried to open it.', { later: true, address: true });
}

// What the sales team can send to the people who look after the website.
export const letUsIn = (host, guard = '') => `Hello,

We would like to do a DPDP privacy check of ${host}. The website's security${guard ? ` (${guard})` : ''} is stopping our checker.

Could you please let it in? Our checker gives its name as "${CHECKER_NAME}" in the User-Agent.
${guard === 'Cloudflare' ? `
In Cloudflare: add a custom security rule at the top of the list. If "User Agent" contains "${CHECKER_NAME}", then choose "Skip". If "Bot Fight Mode" or "Under Attack Mode" is on, it may need to be turned off during the check.
` : ''}
The checker only opens public pages. It does not fill in or send any form. You can remove the permission after the check.

Thank you.`;
