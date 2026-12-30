// What a website is built with, and a short technical check of its home page. Our own scan: it reads
// only what the check has already loaded, plus robots.txt, the sitemap and the domain's mail records.
// Kept with the check as result.tech. It never changes the DPDP score.
import dns from 'node:dns/promises';
import net from 'node:net';
import { siteOf, trackerNames } from './checks.js';

// ---------- Runs inside the page ----------

export function collectTech() {
  const has = (selector) => Boolean(document.querySelector(selector));
  const meta = (name) => document.querySelector(`meta[name="${name}" i]`)?.getAttribute('content')?.trim().slice(0, 400) || '';
  const own = (key) => { try { return window[key] !== undefined && !(window[key] instanceof Element) && !(window[key] instanceof HTMLCollection); } catch { return false; } };
  const version = (read) => { try { return String(read() || '').slice(0, 20); } catch { return ''; } };
  return {
    assets: [...document.querySelectorAll('script[src], link[href], iframe[src], img[src]')]
      .filter((el) => el.tagName !== 'LINK' || /stylesheet|preload|preconnect|icon|api\.w\.org/i.test(el.rel))
      .map((el) => String(el.src || el.href).slice(0, 300)).filter((url) => /^https?:/.test(url)).slice(0, 500),
    generator: [...document.querySelectorAll('meta[name="generator" i]')].map((m) => m.content || '').join(' | ').slice(0, 300),
    description: meta('description'),
    viewport: meta('viewport'),
    robots: `${meta('robots')} ${meta('googlebot')}`.trim(),
    marks: Object.entries({
      next: '#__next, script#__NEXT_DATA__', nuxt: '#__nuxt, script#__NUXT_DATA__', gatsby: '#___gatsby', angular: '[ng-version]', vue: '[data-v-app]', react: '[data-reactroot]',
      webflow: 'html[data-wf-site]', woo: 'body.woocommerce, body.woocommerce-page, body[class*="woocommerce-"]', elementor: '.elementor', yoast: 'script.yoast-schema-graph', rankmath: 'script.rank-math-schema, script.rank-math-schema-pro',
      svelte: '[class*="svelte-"]', astro: 'astro-island, [data-astro-cid]', cf7: 'form.wpcf7-form', gravity: '.gform_wrapper form', wpforms: 'form.wpforms-form',
    }).filter(([, selector]) => has(selector)).map(([id]) => id),
    globals: ['Shopify', 'jQuery', 'React', 'Vue', '__NUXT__', 'next', 'Webflow', 'Squarespace', 'wixBiSession', 'Drupal', 'Joomla', 'BCData', 'prestashop', '__remixContext'].filter(own),
    libraries: Object.entries({
      React: () => [...document.querySelectorAll('body, body > *, body > * > *')].slice(0, 200).some((el) => el._reactRootContainer || Object.keys(el).some((k) => /^__react(Container|Fiber|Props)\$/.test(k))),
      Vue: () => window.__VUE__ || [...document.querySelectorAll('body > *, body > * > *')].slice(0, 200).some((el) => el.__vue_app__ || el.__vue__),
      AngularJS: () => window.angular?.version?.full, GSAP: () => window.gsap?.version, Swiper: () => typeof window.Swiper === 'function', 'Alpine.js': () => window.Alpine?.version, Lenis: () => typeof window.Lenis === 'function',
      'Slick slider': () => window.jQuery?.fn?.slick, 'Owl Carousel': () => window.jQuery?.fn?.owlCarousel, AOS: () => window.AOS?.init,
    }).filter(([, seen]) => { try { return Boolean(seen()); } catch { return false; } }).map(([name]) => name),
    versions: { bootstrap: version(() => window.bootstrap?.Tooltip?.VERSION || window.jQuery?.fn?.tooltip?.Constructor?.VERSION), angularjs: version(() => window.angular?.version?.full), jquery: version(() => window.jQuery?.fn?.jquery), angular: version(() => document.querySelector('[ng-version]')?.getAttribute('ng-version')) },
  };
}

// ---------- The tools we can recognise ----------

export const GROUPS = {
  site: 'Website system', theme: 'Design (theme)', shop: 'Online shop', code: 'Built with', addons: 'Add-ons (plugins)', server: 'Server and hosting', cdn: 'Delivery network', dns: 'Domain settings', analytics: 'Visitor statistics', ads: 'Advertising',
  marketing: 'Leads and marketing', chat: 'Chat', forms: 'Forms', payments: 'Payments', consent: 'Cookie permission tool', fonts: 'Fonts and icons', other: 'Other services', email: 'Company email',
};
// What each kind of tool does, for someone who is not technical.
export const MEANING = {
  site: 'The software your team uses to change the pages.', theme: 'Decides how the pages look.', shop: 'Runs the products, the cart and the orders.', code: 'The building blocks of the pages.', addons: 'Extra parts added to the website. Each one needs updates.',
  server: 'The computers that keep the website online.', cdn: 'Keeps copies near the visitor, so pages open faster.', dns: 'The company that holds the address book of your domain.', analytics: 'Records which pages people open and what they click.', ads: 'Tells ad companies who visited, so they can show ads.',
  marketing: 'Collects leads and sends messages to them.', chat: 'Visitors write to you here.', forms: 'Collects what people type in.', payments: 'Takes payments from customers.', consent: 'Asks visitors for permission.', fonts: 'Letters and icons for the pages.', other: 'Maps, videos and safety tools from other companies.', email: 'Where mail to your company address arrives.',
};
// These handle details of visitors, so the privacy policy has to speak about them.
export const SEES_PEOPLE = new Set(['shop', 'analytics', 'ads', 'marketing', 'chat', 'forms', 'payments', 'email']);

// A tool is named only on clear evidence: an address only that tool uses, a header or cookie it sets,
// or a mark it leaves in the page. A link to a tool is not evidence. In each line:
//   file: a path on the website's own address    host: the address of a file or request from outside
//   gen: the "generator" the page names          mark, global: from collectTech
//   head: [header, pattern]                      cookie: a cookie name
const TOOLS = [
  ['site', 'WordPress', { file: /^\/(.*\/)?wp-(content|includes)\//, gen: /^WordPress|\| WordPress/i, head: ['link', /api\.w\.org/] }],
  ['site', 'Joomla', { file: /^\/(.*\/)?media\/(system|vendor|com_\w+)\/js\//, gen: /Joomla!/i, both: ['file', 'global'], global: 'Joomla' }],
  ['site', 'Drupal', { file: /^\/(core\/misc\/drupal|sites\/(default|all)\/(files|modules|themes)\/)/, gen: /Drupal \d/i, head: ['x-generator', /drupal/i] }],
  ['site', 'Wix', { host: /(^|\.)(wixstatic|parastorage)\.com$/, gen: /Wix\.com/i, head: ['x-wix-request-id', /./] }],
  ['site', 'Squarespace', { host: /(^|\.)(squarespace-cdn|static1\.squarespace)\.com$/, gen: /Squarespace/i, head: ['server', /^Squarespace/i] }],
  ['site', 'Webflow', { host: /(^|\.)website-files\.com$/, gen: /Webflow/i, mark: 'webflow' }],
  ['site', 'Framer', { host: /(^|\.)framerusercontent\.com$/, gen: /Framer/i, both: ['host', 'gen'] }],
  ['site', 'HubSpot website', { gen: /^HubSpot/i, head: ['x-hs-hub-id', /./] }],
  ['site', 'Ghost', { gen: /^Ghost \d/i }],
  ['site', 'TYPO3', { file: /^\/(typo3conf|typo3temp|_assets\/[0-9a-f]{32})\//, gen: /TYPO3/i }],
  ['site', 'Blogger', { gen: /^blogger$/i }],
  ['site', 'Adobe Experience Manager', { file: /^\/etc\.clientlibs\// }],
  ['site', 'GoDaddy Website Builder', { gen: /GoDaddy Website Builder/i, host: /^img1\.wsimg\.com$/, both: ['gen'] }],
  ['site', 'Zoho Sites', { host: /(^|\.)zohositescontent\.(com|in)$/, gen: /Zoho Sites/i }],
  ['shop', 'Shopify', { host: /^cdn\.shopify\.com$/, head: ['x-shopid', /./], cookie: /^_shopify_(y|s|essential)$/, global: 'Shopify', both: ['host', 'global'] }],
  ['shop', 'WooCommerce', { file: /\/wp-content\/plugins\/woocommerce\//, gen: /WooCommerce/i, mark: 'woo' }],
  ['shop', 'Magento (Adobe Commerce)', { file: /^\/(static\/version\d+|static\/frontend)\//, cookie: /^mage-(cache|messages|translation)/, head: ['x-magento-cache-debug', /./] }],
  ['shop', 'BigCommerce', { host: /^cdn\d+\.bigcommerce\.com$/ }],
  ['shop', 'PrestaShop', { gen: /PrestaShop/i, cookie: /^PrestaShop-/i, global: 'prestashop' }],
  ['shop', 'OpenCart', { cookie: /^OCSESSID$/, file: /^\/catalog\/view\/(theme|javascript)\// }],
  ['code', 'Elementor', { file: /\/wp-content\/plugins\/elementor(-pro)?\//, gen: /Elementor/i }],
  ['code', 'WPBakery', { file: /\/wp-content\/plugins\/js_composer\//, gen: /WPBakery|Visual Composer/i }],
  ['code', 'Divi', { file: /\/wp-content\/themes\/divi\//i }],
  ['code', 'Next.js', { file: /^\/(.*\/)?_next\/static\//, mark: 'next', head: ['x-powered-by', /^Next\.js/i] }],
  ['code', 'Nuxt', { file: /^\/_nuxt\//, mark: 'nuxt', global: '__NUXT__' }],
  ['code', 'Astro', { gen: /^Astro v?\d|\| Astro v?\d/i, file: /^\/_astro\//, mark: 'astro' }],
  ['code', 'Svelte', { mark: 'svelte', file: /^\/_app\/immutable\// }],
  ['code', 'Gatsby', { mark: 'gatsby', gen: /^Gatsby/i }],
  ['code', 'Remix', { global: '__remixContext' }],
  ['code', 'Angular', { mark: 'angular', version: 'angular' }],
  ['code', 'Vue', { mark: 'vue', library: 'Vue' }],
  ['code', 'React', { mark: 'react', library: 'React' }],
  ['code', 'AngularJS', { library: 'AngularJS', version: 'angularjs' }],
  ['code', 'Tailwind CSS', { hostPath: /^cdn\.tailwindcss\.com\// }],
  ['code', 'CodeIgniter', { cookie: /^ci_session$/ }],
  ['code', 'Django', { cookie: /^csrftoken$/, head: ['server', /^WSGIServer/i], both: ['cookie', 'head'] }],
  ['code', 'Java', { cookie: /^JSESSIONID$/ }],
  ['code', 'Laravel', { cookie: /^laravel_session$/ }],
  ['code', 'ASP.NET', { cookie: /^(ASP\.NET_SessionId|\.AspNetCore\.)/, head: ['x-powered-by', /ASP\.NET/i] }],
  ['code', 'PHP', { cookie: /^PHPSESSID$/, head: ['x-powered-by', /^PHP/i] }],
  ['code', 'jQuery', { global: 'jQuery', version: 'jquery' }],
  ['code', 'Bootstrap', { file: /\/bootstrap(\.bundle)?(\.min)?\.(js|css)$/, hostPath: /^(cdn\.jsdelivr\.net\/npm\/bootstrap@|(stackpath|maxcdn|netdna)\.bootstrapcdn\.com\/bootstrap\/)/, version: 'bootstrap' }],
  ...['GSAP', 'Swiper', 'Alpine.js', 'Lenis', 'Slick slider', 'Owl Carousel', 'AOS'].map((name) => ['code', name, { library: name }]),
  ['server', 'nginx', { head: ['server', /^(nginx|openresty)/i] }],
  ['server', 'Apache', { head: ['server', /^Apache/i] }],
  ['server', 'LiteSpeed', { head: ['server', /^LiteSpeed/i] }],
  ['server', 'Microsoft IIS', { head: ['server', /^Microsoft-IIS/i] }],
  ['server', 'Vercel', { head: ['x-vercel-id', /./] }],
  ['server', 'Netlify', { head: ['x-nf-request-id', /./] }],
  ['server', 'GitHub Pages', { head: ['server', /^GitHub\.com/i] }],
  ['server', 'Amazon S3', { head: ['server', /^AmazonS3/i] }],
  ['server', 'Hostinger', { head: ['platform', /^hostinger/i] }],
  ['server', 'WP Engine', { head: ['x-powered-by', /^WP Engine/i] }],
  ['server', 'Kinsta', { head: ['x-kinsta-cache', /./] }],
  ['server', 'Amazon Web Services', { cookie: /^AWSALB(CORS|APP-\d+)?$/, head: ['server', /^awselb/i] }],
  ['server', 'Microsoft Azure', { cookie: /^ARRAffinity/, head: ['x-azure-ref', /./] }],
  ['server', 'Pantheon', { head: ['x-pantheon-styx-hostname', /./] }],
  ['cdn', 'Cloudflare', { head: ['cf-ray', /./] }],
  ['cdn', 'Amazon CloudFront', { head: ['x-amz-cf-id', /./] }],
  ['cdn', 'Fastly', { head: ['x-served-by', /^cache-/i] }],
  ['cdn', 'Akamai', { head: ['server', /^AkamaiGHost/i] }],
  ['cdn', 'Sucuri', { head: ['x-sucuri-id', /./] }],
  ['cdn', 'bunny.net', { head: ['server', /^BunnyCDN/i] }],
  ['chat', 'Tawk.to', { host: /(^|\.)tawk\.to$/ }],
  ['chat', 'Intercom', { host: /^(widget\.intercom\.io|js\.intercomcdn\.com)$/ }],
  ['chat', 'Crisp', { host: /(^|\.)crisp\.chat$/ }],
  ['chat', 'Zendesk', { host: /(^|\.)(zdassets|zopim)\.com$/ }],
  ['chat', 'Freshchat', { host: /(^|\.)freshchat\.com$/ }],
  ['chat', 'Drift', { host: /(^|\.)driftt\.com$/ }],
  ['chat', 'LiveChat', { host: /(^|\.)livechatinc\.com$/ }],
  ['chat', 'Zoho SalesIQ', { host: /^salesiq\.zoho(public)?\.(com|in|eu)$/ }],
  ['chat', 'HubSpot chat', { host: /^js(-[a-z]{2}\d)?\.usemessages\.com$/ }],
  ['marketing', 'Mailchimp', { host: /(^|\.)(list-manage|chimpstatic)\.com$/ }],
  ['marketing', 'Klaviyo', { host: /(^|\.)klaviyo\.com$/ }],
  ['marketing', 'WebEngage', { host: /(^|\.)webengage\.(com|co)$/ }],
  ['marketing', 'MoEngage', { host: /(^|\.)moengage\.com$/ }],
  ['marketing', 'CleverTap', { host: /(^|\.)(clevertap|wzrkt)\.com$/ }],
  ['marketing', 'LeadSquared', { host: /(^|\.)(leadsquared|lsqscripts)\.com$/ }],
  ['marketing', 'Meritto (NoPaperForms)', { host: /(^|\.)(nopaperforms|npfs|meritto)\.(com|co|in)$/ }],
  ['marketing', 'Salesforce', { host: /(^|\.)(pardot|salesforce)\.com$/ }],
  ['marketing', 'OneSignal', { host: /(^|\.)onesignal\.com$/ }],
  ['marketing', 'Brevo', { host: /(^|\.)(brevo|sibautomation|sendinblue)\.com$/ }],
  ['chat', 'Facebook chat', { hostPath: /^connect\.facebook\.net\/.*customerchat/ }],
  ['other', 'Elfsight', { host: /(^|\.)elfsight(cdn)?\.com$/ }],
  ['payments', 'Razorpay', { host: /(^|\.)razorpay\.com$/ }],
  ['payments', 'Stripe', { host: /^js\.stripe\.com$/ }],
  ['payments', 'PayPal', { host: /(^|\.)paypal(objects)?\.com$/ }],
  ['payments', 'Cashfree', { host: /(^|\.)cashfree\.com$/ }],
  ['payments', 'PayU', { host: /(^|\.)payu(biz)?\.in$/ }],
  ['forms', 'HubSpot forms', { host: /(^|\.)hsforms\.(net|com)$/ }],
  ['forms', 'Google Forms', { hostPath: /^docs\.google\.com\/forms\// }],
  ['forms', 'Typeform', { host: /(^|\.)typeform\.com$/ }],
  ['forms', 'Zoho Forms', { host: /^forms\.zoho(public)?\.(com|in|eu)$/ }],
  ['forms', 'Jotform', { host: /(^|\.)jotform\.com$/ }],
  ['forms', 'Contact Form 7', { mark: 'cf7' }],
  ['forms', 'Gravity Forms', { mark: 'gravity' }],
  ['forms', 'WPForms', { mark: 'wpforms' }],
  ['fonts', 'Google Fonts', { host: /^fonts\.(googleapis|gstatic)\.com$/ }],
  ['fonts', 'Adobe Fonts', { host: /^use\.typekit\.net$/ }],
  ['fonts', 'Font Awesome', { host: /(^|\.)fontawesome\.com$/, file: /\/font-?awesome[^/]*(\/.*)?\.(css|js)$/i }],
  ['other', 'Google reCAPTCHA', { hostPath: /^(www\.google\.com|www\.recaptcha\.net)\/recaptcha\// }],
  ['other', 'hCaptcha', { host: /(^|\.)hcaptcha\.com$/ }],
  ['other', 'Google Maps', { hostPath: /^(maps\.googleapis\.com\/|www\.google\.com\/maps\/embed)/ }],
  ['other', 'YouTube', { hostPath: /^www\.youtube(-nocookie)?\.com\/(embed|iframe_api)/ }],
  ['other', 'Vimeo', { host: /^player\.vimeo\.com$/ }],
  ['other', 'Cloudflare Turnstile', { hostPath: /^challenges\.cloudflare\.com\/turnstile\// }],
  ['other', 'Trustpilot', { host: /(^|\.)trustpilot\.com$/ }],
  ['other', 'Sentry', { host: /(^|\.)(sentry-cdn\.com|ingest(\.\w+)?\.sentry\.io)$/ }],
  ['other', 'Yoast SEO', { mark: 'yoast' }],
  ['other', 'Rank Math SEO', { mark: 'rankmath' }],
];
const ADS = new Set(['Google Ads', 'Meta (Facebook) Pixel', 'LinkedIn Insight', 'Microsoft Ads', 'X (Twitter) Ads', 'TikTok Pixel']);

const MAIL = [
  ['Google Workspace', /(^|\.)(google|googlemail|smtp\.google)\.com$/], ['Microsoft 365', /\.mail\.protection\.outlook\.com$|\.mx\.microsoft$/], ['Zoho Mail', /(^|\.)zoho(mail)?\.(com|in|eu)$/],
  ['Rediffmail', /(^|\.)rediffmailpro\.com$/], ['GoDaddy email', /(^|\.)secureserver\.net$/], ['Titan', /(^|\.)titan\.email$/], ['Hostinger email', /(^|\.)hostinger\.(com|in)$/],
  ['Mimecast', /(^|\.)mimecast\.(com|co\.za)$/], ['Proofpoint', /(^|\.)(pphosted|ppe-hosted)\.com$/], ['Barracuda', /(^|\.)barracudanetworks\.com$/],
];
export function mailProvider(records) {
  const hosts = [...(records || [])].sort((a, b) => a.priority - b.priority).map((r) => String(r.exchange).toLowerCase().replace(/\.$/, ''));
  return hosts.map((host) => MAIL.find(([, pattern]) => pattern.test(host))?.[0]).find(Boolean) || '';
}

// The company behind the server, from the name its address carries, and the one that keeps the domain settings.
const HOSTING = [
  ['Amazon Web Services', /\.amazonaws\.com$|\.cloudfront\.net$/], ['Google Cloud', /\.googleusercontent\.com$|\.1e100\.net$/], ['Microsoft Azure', /\.(cloudapp\.azure|azurewebsites|azurefd)\.(com|net)$/], ['Vercel', /\.vercel-dns(-\d+)?\.com$/], ['Netlify', /\.netlify\.(app|com)$/],
  ['GoDaddy', /\.secureserver\.net$/], ['HostGator', /\.(websitewelcome|hostgator)\.(com|in)$/], ['Bluehost', /\.bluehost\.(com|in)$/], ['Hostinger', /\.(hostinger|hstgr|main-hosting)\.(com|io|eu|net)$/], ['BigRock', /\.bigrock(servers)?\.(com|in)$/],
  ['DigitalOcean', /\.(digitalocean|ondigitalocean)\.(com|app)$/], ['Linode (Akamai)', /\.(linode|linodeusercontent)\.com$/], ['SiteGround', /\.(siteground|sgvps)\.(com|net|biz|eu)$/], ['Hetzner', /\.your-server\.de$/], ['OVH', /\.ovh\.(net|ca|com)$/], ['Contabo', /\.contabo(server|host)?\.(net|com)$/], ['A2 Hosting', /\.a2hosting\.com$/], ['MilesWeb', /\.milesweb\.(com|in|cloud)$/],
];
const DOMAINS = [
  ['Cloudflare', /\.ns\.cloudflare\.com$/], ['GoDaddy', /\.domaincontrol\.com$/], ['Amazon Route 53', /\.awsdns-\d+\./], ['Google', /\.(googledomains|google)\.com$/], ['Microsoft Azure', /\.azure-dns\./], ['Hostinger', /\.dns-parking\.com$|\.hostinger\./], ['BigRock', /\.bigrock\./], ['Vercel', /\.vercel-dns\.com$/],
  ['Namecheap', /\.registrar-servers\.com$/], ['HostGator', /\.hostgator\./], ['Bluehost', /\.bluehost\./], ['Wix', /\.wixdns\.net$/], ['Squarespace', /\.squarespacedns\.com$/], ['DigitalOcean', /\.digitalocean\.com$/], ['Akamai', /\.akam\.net$/], ['National Informatics Centre (NIC)', /\.nic\.in$/], ['ERNET India', /\.ernet\.in$/],
];
const known = (table, hosts) => { const clean = (hosts || []).map((h) => `.${String(h).toLowerCase().replace(/\.$/, '')}`); return table.find(([, p]) => clean.some((h) => p.test(h)))?.[0] || ''; };

// Add-ons and the theme of WordPress stand in the address of their files.
const ADDON_NAMES = { 'wordpress-seo': 'Yoast SEO', 'seo-by-rank-math': 'Rank Math SEO', 'all-in-one-seo-pack': 'All in One SEO', 'contact-form-7': 'Contact Form 7', 'wpforms-lite': 'WPForms', gravityforms: 'Gravity Forms', js_composer: 'WPBakery', 'elementor-pro': 'Elementor Pro', revslider: 'Slider Revolution', 'wp-rocket': 'WP Rocket', 'litespeed-cache': 'LiteSpeed Cache', 'w3-total-cache': 'W3 Total Cache', 'google-site-kit': 'Google Site Kit', 'click-to-chat-for-whatsapp': 'Click to Chat for WhatsApp', 'cookie-law-info': 'CookieYes', 'cookie-notice': 'Cookie Notice', 'essential-addons-for-elementor-lite': 'Essential Addons for Elementor', 'premium-addons-for-elementor': 'Premium Addons for Elementor', 'header-footer-elementor': 'Header Footer Elementor', 'mailchimp-for-wp': 'Mailchimp for WP', 'sitepress-multilingual-cms': 'WPML', 'instagram-feed': 'Instagram Feed', jetpack: 'Jetpack', gtranslate: 'GTranslate' };
const nameOf = (slug, names = {}) => names[slug.toLowerCase()] || slug.replace(/[-_]+/g, ' ').trim().replace(/\b(wp|seo|css|js|ui|api|faq|pdf|gdpr)\b/gi, (w) => w.toUpperCase()).replace(/\b[a-z]/g, (c) => c.toUpperCase());
const partsOf = (files, kind) => [...new Set(files.map((f) => new RegExp(`/wp-content/${kind}/([\\w.-]{2,60})/`).exec(f)?.[1]).filter(Boolean))];

const cleanVersion = (text) => (/^\d+(\.\d+){1,3}$/.test(text || '') ? text : '');

function toolsOf({ page, home, requests, cookies, facts, mx, servers, names }) {
  const bare = (host) => host.replace(/^www\./, '');
  const here = bare(new URL(home.url).hostname);
  const files = [];
  const hosts = new Set();
  const outside = [];
  for (const address of new Set([...page.assets, ...requests])) {
    let url;
    try { url = new URL(address); } catch { continue; }
    if (bare(url.hostname) === here) files.push(url.pathname);
    else { hosts.add(url.hostname); outside.push(url.hostname + url.pathname); }
  }
  const tests = {
    file: (p) => files.some((f) => p.test(f)), host: (p) => [...hosts].some((h) => p.test(h)), hostPath: (p) => outside.some((u) => p.test(u)), gen: (p) => p.test(page.generator),
    mark: (id) => page.marks.includes(id), global: (key) => page.globals.includes(key), library: (name) => (page.libraries || []).includes(name), cookie: (p) => cookies.some((c) => p.test(c.name) && here.endsWith(bare(c.domain.replace(/^\./, '')))),
    head: ([name, p]) => p.test(home.headers[name] || ''),
  };
  const found = TOOLS.filter(([, , { both = [], version: _, ...signs }]) => {
    const hit = Object.entries(signs).filter(([kind, sign]) => tests[kind](sign)).map(([kind]) => kind);
    // Signs in "both" are too weak alone: another website's picture can come from the same address.
    return hit.some((kind) => !both.includes(kind)) || (both.length > 0 && both.every((kind) => hit.includes(kind)));
  }).map(([group, name, { version }]) => ({ group, name, ...(version && cleanVersion(page.versions[version]) && { version: page.versions[version] }) }));

  const add = (group, name) => { if (name && !found.some((t) => t.name === name)) found.push({ group, name }); };
  for (const name of trackerNames(requests)) add(ADS.has(name) ? 'ads' : 'analytics', name);
  for (const name of facts?.consentTools || []) add('consent', name);
  if ((home.links || []).some((l) => /^https?:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(l.href))) add('chat', 'WhatsApp link');
  // The versions some systems tell everyone.
  const told = (name, text, pattern) => { const tool = found.find((t) => t.name === name); const number = cleanVersion(pattern.exec(text || '')?.[1]); if (tool && number && !tool.version) tool.version = number; };
  told('WordPress', page.generator, /WordPress (\d[\d.]*)/i);
  told('Drupal', page.generator.replace(/Drupal (\d+)\b(?!\.)/i, 'Drupal $1.0'), /Drupal (\d[\d.]*)/i);
  told('Astro', page.generator, /Astro v?(\d[\d.]*)/i);
  told('PHP', home.headers['x-powered-by'], /PHP\/(\d+\.\d+(\.\d+)?)/i);
  for (const name of ['nginx', 'Apache']) told(name, home.headers.server, new RegExp(`${name}/(\\d[\\d.]*)`, 'i'));
  if (found.some((t) => t.name === 'WordPress')) {
    for (const slug of partsOf(files, 'plugins').slice(0, 12)) { const name = nameOf(slug, ADDON_NAMES); if (!found.some((t) => t.name.toLowerCase() === name.toLowerCase()) && !/^(elementor|woocommerce)$/i.test(slug)) add('addons', name); }
    const theme = partsOf(files, 'themes').map((slug) => slug.replace(/[-_]child(-theme)?$/i, ''))[0];
    if (theme && theme.toLowerCase() !== 'divi') found.push({ group: 'theme', name: nameOf(theme) });
  }
  add('server', known(HOSTING, servers));
  const keeper = known(DOMAINS, names);
  if (keeper) found.push({ group: 'dns', name: keeper });
  add('email', mailProvider(mx));
  const order = Object.keys(GROUPS);
  return found.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}

// ---------- The technical check ----------

// state: good, bad, or unknown when we could not look. text is what we saw.
const SAFETY = [['strict-transport-security', 'HSTS'], ['content-security-policy', 'Content-Security-Policy'], ['x-content-type-options', 'X-Content-Type-Options'], ['x-frame-options', 'X-Frame-Options'], ['referrer-policy', 'Referrer-Policy']];
// True when robots.txt keeps every search engine off the whole website.
export function blocksAll(text) {
  let agents = [];
  let listing = false;
  let blocked = false;
  for (const line of String(text).split(/\r?\n/)) {
    const [, key, value] = /^\s*(user-agent|disallow|allow)\s*:\s*([^#]*)/i.exec(line) || [];
    if (!key) continue;
    if (/user-agent/i.test(key)) { agents = listing ? [...agents, value.trim()] : [value.trim()]; listing = true; continue; }
    listing = false;
    if (!agents.includes('*')) continue;
    if (/^disallow$/i.test(key) && value.trim() === '/') blocked = true;
    if (/^allow$/i.test(key) && value.trim()) return false;
  }
  return blocked;
}
// Old software that its makers no longer repair, or with holes that are publicly known. Checked in December 2026.
const below = (version, limit) => { const [a, b] = [version, limit].map((v) => v.split('.').map(Number)); for (let i = 0; i < b.length; i += 1) if ((a[i] || 0) !== b[i]) return (a[i] || 0) < b[i]; return false; };
const OLD = { jQuery: '3.5', PHP: '8.2', Bootstrap: '5', AngularJS: '99', Drupal: '8' };
export const oldTools = (tools) => tools.filter((t) => t.version && OLD[t.name] && below(t.version, OLD[t.name])).map((t) => `${t.name} ${t.version}`);
const DAY = 86_400_000;
function newChecks({ home, tools, certificate, mail, now }) {
  const check = (id, name, state, text) => ({ id, name, state, text });
  const old = oldTools(tools);
  const seen = tools.some((t) => t.version && OLD[t.name]);
  const until = Number(certificate?.validTo) * 1000;
  const days = Math.floor((until - now) / DAY);
  const day = until ? new Date(until).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
  const size = /\b(gzip|br|zstd|deflate)\b/i.test(home.headers['content-encoding'] || '');
  return [
    check('old', 'Software is up to date', old.length ? 'bad' : seen ? 'good' : 'unknown', old.length ? `${old.map((name) => `${name} ${/^jQuery/.test(name) ? 'has weak points that are publicly known' : 'no longer gets security updates'}`).join('. ')}.` : seen ? 'The versions we could see still get security updates.' : 'The website does not show its versions, so we could not check this.'),
    // Many certificates last 90 days and are renewed about a month before the end.
    ...(home.url.startsWith('https:') ? [check('certificate', 'Security certificate', !until ? 'unknown' : days < 14 ? 'bad' : 'good', !until ? 'We could not check this.' : `The certificate behind the padlock is valid until ${day}.`)] : []),
    check('spoof', 'Protection against fake emails', !mail ? 'unknown' : mail.spf && mail.blocks ? 'good' : 'bad', !mail ? 'We could not check this.' : mail.spf && mail.blocks ? 'Fake emails in your company’s name are stopped or marked as spam.' : mail.spf && mail.dmarc ? 'The setting against fake emails (DMARC) is there, but it only watches and does not stop them.' : `Missing: ${[!mail.spf && 'SPF', !mail.dmarc && 'DMARC'].filter(Boolean).join(' and ')}. Others can more easily send fake emails in your company’s name.`),
    check('compressed', 'Pages are sent small', size ? 'good' : 'bad', size ? 'The server packs the page before it sends it, so it arrives faster.' : 'The server sends the page unpacked, so it takes longer to arrive.'),
  ];
}
function checksOf({ page, home, robots, sitemap }) {
  const missing = SAFETY.filter(([header]) => !home.headers[header] && !(header === 'x-frame-options' && /frame-ancestors/i.test(home.headers['content-security-policy'] || ''))).map(([, name]) => name);
  const title = String(home.title || '').trim();
  const about = page.description;
  const shown = [home.headers.server, home.headers['x-powered-by'], home.headers['x-aspnet-version'] && `ASP.NET ${home.headers['x-aspnet-version']}`, ...page.generator.split(' | ')]
    .map((text) => /^[A-Za-z][\w .+-]{0,24}[ /]v?\d+(\.\d+)+/.exec(String(text || '').trim())?.[0]).filter(Boolean);
  const check = (id, name, state, text) => ({ id, name, state, text });
  const hidden = /noindex|\bnone\b/i.test(`${page.robots} ${home.headers['x-robots-tag'] || ''}`);
  return [
    check('https', 'Secure connection (HTTPS)', home.url.startsWith('https:') ? 'good' : 'bad', home.url.startsWith('https:') ? 'The website opens on a secure connection.' : 'The website does not open on a secure connection.'),
    check('headers', 'Browser safety settings', missing.length ? 'bad' : 'good', missing.length ? `${SAFETY.length - missing.length} of ${SAFETY.length} are set. Missing: ${missing.join(', ')}.` : `All ${SAFETY.length} settings we look for are in place.`),
    check('versions', 'Software versions kept private', shown.length ? 'bad' : 'good', shown.length ? `Anyone can see: ${[...new Set(shown)].slice(0, 3).join(', ')}.` : 'The website does not show the versions of its software.'),
    check('title', 'Page title', !title ? 'bad' : title.length > 65 ? 'bad' : 'good', !title ? 'The home page has no title.' : title.length > 65 ? `The title has ${title.length} letters, so Google may cut it short.` : `The title has ${title.length} letters.`),
    check('description', 'Page description', about ? (about.length > 170 ? 'bad' : 'good') : 'bad', !about ? 'The home page has no description for search results.' : about.length > 170 ? 'The description is long, so Google may cut it short.' : 'The home page has a description for search results.'),
    check('mobile', 'Set up for mobile screens', /width\s*=\s*device-width/i.test(page.viewport) ? 'good' : 'bad', /width\s*=\s*device-width/i.test(page.viewport) ? 'The page fits itself to the screen of a phone.' : 'The page does not say it should fit a phone screen.'),
    hidden ? check('search', 'Open to search engines', 'bad', 'The home page asks search engines not to list it.')
      : robots?.found && blocksAll(robots.text) ? check('search', 'Open to search engines', 'bad', 'The robots.txt file asks search engines to stay away.')
        : check('search', 'Open to search engines', robots ? 'good' : 'unknown', robots ? 'Nothing on the home page keeps search engines away.' : 'We could not check this.'),
    check('robots', 'robots.txt file', !robots ? 'unknown' : robots.found ? 'good' : 'bad', !robots ? 'We could not check this.' : robots.found ? 'The file that guides search engines is there.' : 'The file that guides search engines is missing.'),
    check('sitemap', 'Sitemap', !sitemap ? 'unknown' : sitemap.found ? 'good' : 'bad', !sitemap ? 'We could not check this.' : sitemap.found ? 'Search engines can find a list of the pages.' : 'We found no list of pages for search engines.'),
  ];
}

// Everything together. Pure: no network. page comes from collectTech, side from lookAround.
export function techOf({ page, home, requests, cookies, facts, side = {} }) {
  const tools = toolsOf({ page, home, requests, cookies, facts, mx: side.mx, servers: side.servers, names: side.names });
  const [https, headers, versions, ...others] = checksOf({ page, home, ...side });
  const [old, ...more] = newChecks({ home, tools, certificate: home.certificate, mail: side.mail, now: Date.now() });
  return { version: 2, tools, checks: [https, headers, versions, old, ...more, ...others] };
}

// ---------- The few extra looks ----------

const within = (task, ms) => {
  let timer;
  return Promise.race([task, new Promise((resolve) => { timer = setTimeout(resolve, ms, null); })]).catch(() => null).finally(() => clearTimeout(timer));
};
// Opens a small text file in the same guarded browser as the check, so lib/netguard.js covers it.
// Returns null when it could not be read: that is not proof that the file is missing.
async function readFile(context, url) {
  const page = await context.newPage();
  try {
    const response = await page.goto(url, { waitUntil: 'commit', timeout: 12_000 });
    const status = response?.status() ?? 0;
    if (status === 404 || status === 410) return { found: false, text: '' };
    if (status !== 200) return null;
    const text = (await response.text()).slice(0, 200_000);
    // Some websites answer every address with a normal page.
    return { found: !/^\s*(<!doctype html|<html)/i.test(text), text };
  } finally { await page.close().catch(() => {}); }
}
export async function lookAround(context, homeUrl) {
  const { origin, hostname } = new URL(homeUrl);
  const files = async () => {
    const robots = await within(readFile(context, `${origin}/robots.txt`), 12_000);
    const listed = /^\s*sitemap\s*:\s*(https?:\/\/\S+)/im.exec(robots?.found ? robots.text : '')?.[1];
    const sitemap = await within(readFile(context, listed || `${origin}/sitemap.xml`), 12_000);
    return { robots, sitemap: sitemap && { found: sitemap.found && /<(urlset|sitemapindex)\b|^https?:\/\//im.test(sitemap.text) } };
  };
  const records = async () => {
    if (net.isIP(hostname) || !hostname.includes('.')) return [];
    const ask = (name) => dns.resolveMx(name).catch(() => []);
    const own = await ask(hostname.replace(/^www\./, ''));
    return own.length ? own : ask(siteOf(hostname));
  };
  // Who runs the server and the domain, and whether fake emails are kept out. All asked at the same time as the rest.
  const bare = hostname.replace(/^www\./, '');
  const real = !net.isIP(hostname) && hostname.includes('.');
  const none = (error) => { if (['ENODATA', 'ENOTFOUND'].includes(error.code)) return []; throw error; };
  const servers = async () => {
    if (!real) return [];
    const [alias, addresses] = await Promise.all([dns.resolveCname(hostname).catch(() => []), dns.resolve4(hostname).catch(() => [])]);
    const back = await Promise.all(addresses.slice(0, 2).map((ip) => dns.reverse(ip).catch(() => [])));
    return [...alias, ...back.flat()];
  };
  const nameServers = async () => { if (!real) return []; const own = await dns.resolveNs(bare).catch(() => []); return own.length ? own : dns.resolveNs(siteOf(hostname)).catch(() => []); };
  const mail = async () => {
    if (!real) return null;
    const domain = siteOf(hostname);
    const [spf, dmarc] = await Promise.all([dns.resolveTxt(domain).catch(none), dns.resolveTxt(`_dmarc.${domain}`).catch(none)]);
    const says = (records, pattern) => records.some((parts) => pattern.test(parts.join('')));
    return { spf: says(spf, /^v=spf1\b/i), dmarc: says(dmarc, /^v=DMARC1\b/i), blocks: says(dmarc, /^v=DMARC1\b.*;\s*p\s*=\s*(quarantine|reject)/i) };
  };
  const [found, mx, server, names, safe] = await Promise.all([files(), within(records(), 8000), within(servers(), 6000), within(nameServers(), 6000), within(mail(), 6000)]);
  return { ...found, mx, servers: server, names, mail: safe };
}

// ---------- For the reports and the messages ----------

export const byGroup = (tech) => Object.entries(GROUPS).map(([id, label]) => ({ id, label, about: MEANING[id], people: SEES_PEOPLE.has(id), names: (tech?.tools || []).filter((t) => t.group === id).map((t) => (t.version ? `${t.name} ${t.version}` : t.name)) })).filter((g) => g.names.length);
// The few names a visitor of a meeting would know, for one short line.
export function mainTools(tech, most = 3) {
  const names = (...groups) => (tech?.tools || []).filter((t) => groups.includes(t.group)).map((t) => t.name);
  const base = [...names('site'), ...names('shop')];
  const code = names('code').filter((n) => !['jQuery', 'Bootstrap', 'PHP', 'GSAP', 'Swiper', 'Alpine.js', 'Lenis', 'Slick slider', 'Owl Carousel', 'AOS'].includes(n));
  return [...(base.length ? base : code.slice(0, 1)), ...names('analytics', 'ads')].slice(0, most);
}
