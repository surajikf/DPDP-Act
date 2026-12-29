// Which company an internet address belongs to, so that six Google addresses count as one company.
const COMPANIES = {
  Google: ['google.com', 'google.co.in', 'google-analytics.com', 'googletagmanager.com', 'googletagservices.com', 'googleapis.com', 'gstatic.com', 'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'googleusercontent.com', 'googlevideo.com', 'adtrafficquality.google', 'youtube.com', 'youtube-nocookie.com', 'ytimg.com', 'ggpht.com', 'recaptcha.net', 'firebaseio.com', 'firebaseapp.com', 'withgoogle.com'],
  'Meta (Facebook)': ['facebook.com', 'facebook.net', 'fbcdn.net', 'instagram.com', 'cdninstagram.com', 'whatsapp.com', 'whatsapp.net', 'wa.me'],
  Microsoft: ['microsoft.com', 'bing.com', 'clarity.ms', 'bing.net', 'live.com', 'office.com', 'msecnd.net', 'azureedge.net'],
  LinkedIn: ['linkedin.com', 'licdn.com'],
  'X (Twitter)': ['twitter.com', 'x.com', 'twimg.com', 'ads-twitter.com', 't.co'],
  TikTok: ['tiktok.com', 'tiktokcdn.com', 'ttwstatic.com'],
  Amazon: ['amazonaws.com', 'cloudfront.net', 'amazon-adsystem.com', 'media-amazon.com'],
  Cloudflare: ['cloudflare.com', 'cloudflareinsights.com'],
  HubSpot: ['hubspot.com', 'hubapi.com', 'hs-scripts.com', 'hs-analytics.net', 'hs-banner.com', 'hsforms.com', 'hsforms.net', 'hscollectedforms.net', 'hsadspixel.net', 'hsappstatic.net', 'hubspotusercontent.com', 'usemessages.com'],
  Hotjar: ['hotjar.com', 'hotjar.io'],
  Zoho: ['zoho.com', 'zoho.in', 'zohopublic.com', 'zohopublic.in', 'zohocdn.com', 'zohostatic.com', 'zohostatic.in', 'pagesense.io'],
  Adobe: ['adobe.com', 'typekit.net', 'adobedtm.com', 'demdex.net', 'omtrdc.net'],
  Shopify: ['shopify.com', 'shopifycdn.com', 'shopifysvc.com', 'shopifycdn.net', 'myshopify.com', 'shop.app'],
  Automattic: ['wp.com', 'wordpress.com', 'gravatar.com', 'w.org'],
  Wix: ['wix.com', 'wixstatic.com', 'parastorage.com', 'wixapps.net'],
  Zendesk: ['zendesk.com', 'zdassets.com', 'zopim.com'],
  Intercom: ['intercom.io', 'intercom.com', 'intercomcdn.com'],
  'Font Awesome': ['fontawesome.com'],
  CleverTap: ['clevertap.com', 'wzrkt.com'],
  Mixpanel: ['mixpanel.com', 'mxpnl.com'],
};
const OWNER = new Map(Object.entries(COMPANIES).flatMap(([name, sites]) => sites.map((site) => [site, name])));
// site is the short address, such as gstatic.com. One we do not know stands for its own company.
export const companyOf = (site) => OWNER.get(site) || site;
