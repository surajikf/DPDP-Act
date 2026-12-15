// /sitemap.xml (or /dpdp-check/sitemap.xml inside another site): the pages search engines
// should know about. Prefilled ?site= links, /admin and the API are left out on purpose.
import { publicHome } from '../lib/origin.js';

export const dynamic = 'force-dynamic';

export default async function sitemap() {
  const home = await publicHome();
  if (!home) return [];
  const now = new Date();
  return [
    { url: home, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${home}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${home}/privacy/hi`, lastModified: now, changeFrequency: 'yearly', priority: 0.1 },
    { url: `${home}/data-request`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];
}
