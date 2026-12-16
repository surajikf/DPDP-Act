// Finds a company's general phone numbers and email addresses on its own website, so the team
// does not have to search for them. It opens the home page and the contact page and nothing
// else. Nothing is saved here: a person checks what was found and saves it.
import { newContext } from './browser.js';
import { normaliseUrl, resolvePublic } from './netguard.js';
import { validPhone } from './phone.js';

const LIMIT_MS = 40_000; // the admin page must answer within a minute
const PAGE_MS = 15_000;

// Only shared mailboxes. An address with a person's name in it is never shown.
const SHARED = ['sales', 'info', 'contact', 'contactus', 'contact-us', 'enquiry', 'enquiries', 'inquiry', 'inquiries', 'hello', 'business', 'marketing', 'office', 'connect', 'reachus', 'mail', 'email', 'admin', 'support', 'help', 'care', 'customercare', 'customersupport', 'helpdesk', 'service'];
export function sharedEmail(text) {
  const email = String(text || '').trim().toLowerCase();
  if (!/^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email) || email.length > 100) return '';
  if (/@(example|domain|yourdomain|email|sentry|wixpress)\.|\.(png|jpe?g|gif|svg|webp)$/.test(email)) return '';
  return SHARED.includes(email.split('@')[0]) ? email : '';
}

// The number as it can be saved and called, or nothing.
export function companyPhone(text) {
  let phone = String(text || '').replace(/\(0\)/g, ' ').replace(/[^\d+()\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  const digits = phone.replace(/\D/g, '');
  if (/^(91|0)?[6-9]\d{9}$/.test(digits)) phone = `+91 ${digits.slice(-10, -5)} ${digits.slice(-5)}`;
  if (/(\d)\1{6}|1234567/.test(digits)) return ''; // a placeholder
  return phone.length <= 20 && validPhone(phone) ? phone : '';
}

// Numbers written in the text: an Indian mobile number, or a landline with its area code.
const IN_TEXT = /(?<![\d.+-])(?:(?:\+?91[\s-]*|0)?[6-9]\d{4}[\s-]?\d{5}|(?:\+91[\s-]*\(?0?|\(?0)\d{2,4}\)?[\s-]+\d{3,4}[\s-]?\d{4})(?![\d-])/g;

// Puts together what the pages showed. The first of each kind is the best one.
export function contactsFrom(pages, host) {
  const phones = new Map();
  const emails = new Map();
  const add = (map, key, value, rank, url) => { if (value && !(map.get(key)?.rank <= rank)) map.set(key, { value, rank, url }); };
  for (const { url, tels, mails, text } of pages) {
    const phone = (raw, rank) => { const p = companyPhone(raw); add(phones, p.replace(/\D/g, '').slice(-10), p, rank, url); };
    const email = (raw) => {
      const m = sharedEmail(raw);
      add(emails, m, m, SHARED.indexOf(m.split('@')[0]) + (host.endsWith(m.split('@')[1]) ? 0 : 100), url);
    };
    tels.forEach((t) => phone(t, 0));
    for (const [found] of text.matchAll(IN_TEXT)) phone(found, 1);
    mails.forEach(email);
    for (const [found] of text.matchAll(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) email(found);
  }
  const best = (map) => [...map.values()].sort((a, b) => a.rank - b.rank).slice(0, 3).map(({ value, url }) => ({ value, url }));
  return { phones: best(phones), emails: best(emails) };
}

// The company's main website, for an address such as shop.company.com. Not for addresses
// that belong to a website builder, where the main website is another company's.
export function mainSite(host) {
  if (/^[\d.]+$/.test(host) || /\.(vercel\.app|netlify\.app|github\.io|pages\.dev|web\.app|herokuapp\.com|blogspot\.com|wordpress\.com|wixsite\.com|myshopify\.com|webflow\.io|godaddysites\.com|business\.site|zohosites\.(com|in))$/.test(host)) return host;
  const parts = host.split('.');
  const two = /^(co|com|org|net|ac|edu|gov|gen|firm|ind|res|nic)$/.test(parts.at(-2)) && parts.at(-1).length === 2;
  return parts.slice(two ? -3 : -2).join('.');
}

// Runs inside the page.
function collect() {
  const after = (a) => { try { return decodeURIComponent(a.getAttribute('href').replace(/^[a-z]+:/i, '').split('?')[0]); } catch { return ''; } };
  const tels = [...document.querySelectorAll('a[href^="tel:" i]')].map(after);
  const mails = [...document.querySelectorAll('a[href^="mailto:" i]')].map(after);
  for (const a of document.querySelectorAll('a[href*="wa.me/"], a[href*="api.whatsapp.com/"]')) {
    const number = a.href.match(/(?:wa\.me\/|phone=)\+?(\d{10,15})/);
    if (number) tels.push(`+${number[1]}`);
  }
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    for (const [, key, value] of script.textContent.matchAll(/"(telephone|email)"\s*:\s*"([^"]{5,100})"/g)) (key === 'email' ? mails : tels).push(value.replace(/^mailto:/i, ''));
  }
  const links = [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, text: (a.textContent || '').trim().slice(0, 60) }));
  const contact = links.filter((l) => /^https?:/.test(l.href) && (/contact|reach us|get in touch/i.test(l.text) || /contact|reach-?us/i.test(new URL(l.href).pathname))).map((l) => l.href);
  return { tels: tels.slice(0, 40), mails: mails.slice(0, 40), text: (document.body?.innerText || '').slice(0, 60_000), contact: contact.slice(0, 20) };
}

async function look(context, url, ends) {
  const left = () => Math.max(1, Math.min(PAGE_MS, ends - Date.now()));
  const page = await context.newPage();
  try {
    const answer = await page.goto(url, { waitUntil: 'commit', timeout: left() });
    if (!answer || answer.status() >= 400) return null;
    await page.waitForLoadState('domcontentloaded', { timeout: left() }).catch(() => {});
    await page.waitForTimeout(Math.min(1500, left()));
    return { ...await page.evaluate(collect), url: page.url() };
  } catch {
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}

// Returns { opened, phones, emails }. opened is false when the website did not let us in.
export async function findContacts(address) {
  const ends = Date.now() + LIMIT_MS;
  const first = normaliseUrl(address);
  const main = mainSite(first.hostname);
  const places = [first.href, ...(main === first.hostname.replace(/^www\./, '') ? [] : [`https://${main}/`])];
  const pages = [];
  let context;
  const timer = setTimeout(() => context?.close().catch(() => {}), LIMIT_MS + 2000);
  try {
    for (const place of places) {
      const { hostname, port, protocol } = new URL(place);
      if (!await resolvePublic(hostname, Number(port || (protocol === 'https:' ? 443 : 80))).catch(() => null)) continue;
      context ||= await newContext({ acceptDownloads: false, serviceWorkers: 'block', locale: 'en-IN' });
      if (!pages.length) await context.route('**/*', (route) => (['image', 'media', 'font'].includes(route.request().resourceType()) ? route.abort() : route.continue())).catch(() => {});
      const home = await look(context, place, ends) || (protocol === 'https:' ? await look(context, place.replace('https:', 'http:'), ends) : null);
      if (!home) continue;
      pages.push(home);
      // Their contact page, which must be on the same company's website.
      const same = home.contact.find((href) => mainSite(new URL(href).hostname) === mainSite(new URL(home.url).hostname) && href.split('#')[0] !== home.url.split('#')[0]);
      const contact = await look(context, same || new URL('/contact-us', home.url).href, ends);
      if (contact) pages.push(contact);
      const found = contactsFrom(pages, main);
      if ((found.phones.length && found.emails.length) || Date.now() > ends) break;
    }
    return { opened: pages.length > 0, ...contactsFrom(pages, main) };
  } finally {
    clearTimeout(timer);
    await context?.close().catch(() => {});
  }
}
