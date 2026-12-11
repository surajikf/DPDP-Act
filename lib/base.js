// Where the checker lives on its domain. Empty for its own domain (dpdpikf.vercel.app,
// dpdp.ikf.co.in); for example /dpdp-check when it is served inside www.ikf.co.in.
// Set with BASE_PATH before building; next.config.mjs passes it to the browser code too.
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

// A path inside the checker, such as /privacy, as the browser must request it.
export const withBase = (path) => `${BASE_PATH}${path}`;

// Where shareable links (?site=example.in) open: the checker's home under a base path,
// or /dpdp-check on its own domain.
export const CHECK_PATH = BASE_PATH || '/dpdp-check';
