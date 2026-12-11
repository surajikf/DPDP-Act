// /robots.txt when the checker has its own domain. Inside another website, search engines
// read that site's robots.txt instead (see INTEGRATION.md for the lines to add there).
import { BASE_PATH } from '../lib/base.js';
import { publicHome } from '../lib/origin.js';

export const dynamic = 'force-dynamic';

export default async function robots() {
  const home = await publicHome();
  return {
    rules: { userAgent: '*', allow: '/', disallow: [`${BASE_PATH}/admin`, `${BASE_PATH}/api/`] },
    sitemap: home ? `${home}/sitemap.xml` : undefined,
  };
}
