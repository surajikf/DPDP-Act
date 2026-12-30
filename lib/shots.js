// Pictures of the client's own website for the reports: their logo, and the places where a problem can
// be seen, with the spot marked. Taken in a visit of its own, so the check itself is not slowed or changed.
// Like the check, it only opens pages: it never fills in a form or presses a button.
// Every picture is looked at again while it is taken: a problem that is no longer there gets no picture.
import { COOKIE_SETTINGS, LINK_PATTERNS, NEW_LAW, OLD_LAW, SAY_NO } from './checks.js';
import { getShots, saveShots, siteKey } from './db.js';
import { beforeRules, complaintIn, dateText, policyDateLine, rightsIn, withdrawIn } from './policy-text.js';

const SIZE = { width: 1280, height: 800 };
const LIMIT = 35_000; // for the whole visit. Someone waits for the PDF, and it must be there within a minute. What is ready by then is used.
const TRY_AGAIN = 10 * 60_000; // after a visit that gave nothing
const IMAGE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const LARGEST = 700_000;
const FORMS = 1; // different forms to show: the reports have one picture
const EXTRA = 18_000; // no more pages are opened for further forms after this time
const VERSION = 3; // goes up when the pictures are taken in a better way, so that kept ones are taken again

const failed = (result, ...ids) => (result.findings || []).some((f) => ids.includes(f.id) && f.status === 'fail');

const LACKS = [
  ['policy-rights', rightsIn, /\b(correct|rectif|updat|amend|delet|eras|remov)\w*[^.]{0,80}\b(data|information|details)\b|\b(your|user'?s?|individual) rights\b/i],
  ['policy-grievance', complaintIn, /complain|grievance|redress/i],
  ['policy-withdraw', withdrawIn, /withdr[ae]w|revoke|opt[ -]?out|unsubscribe|stop receiving/i],
];

// ---------- Inside the page ----------

// The logo in the top part of the page, and where its picture comes from.
function findLogo() {
  const near = (el) => { let text = ''; for (let i = 0, x = el; x && i < 4; i += 1, x = x.parentElement) text += ` ${x.id} ${typeof x.className === 'string' ? x.className : ''}`; return text; };
  const home = (el) => { const a = el.closest('a[href]'); try { const u = new URL(a.href); return u.host.replace(/^www\./, '') === location.host.replace(/^www\./, '') && /^\/(index\.\w+|home\/?)?$/i.test(u.pathname); } catch { return false; } };
  let best = null;
  for (const el of document.querySelectorAll('img, svg, a[class*="logo" i], div[class*="logo" i], span[class*="logo" i], i[class*="logo" i], header a[href], nav a[href], [class*="header" i] a[href]')) {
    const box = el.getBoundingClientRect();
    if (box.width < 36 || box.height < 16 || box.width > 480 || box.height > 220 || box.top > 260 || box.top < -4 || box.left < 0 || box.right > innerWidth) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || Number(style.opacity) < 0.1) continue;
    const image = el.tagName === 'IMG';
    if (image && el.naturalWidth < 24) continue;
    // Some logos are drawn behind an empty link to the home page.
    const empty = !(el.innerText || '').trim() && !el.querySelector?.('img, svg');
    const behind = [null, '::before', '::after'].some((part) => getComputedStyle(el, part).backgroundImage.includes('url('));
    const link = el.tagName === 'A' && home(el);
    if (!image && el.tagName !== 'svg' && !(empty ? behind || link : behind && link)) continue;
    const own = `${el.getAttribute('alt') || ''} ${image ? (el.currentSrc || el.src).slice(0, 300) : ''} ${el.id} ${typeof el.className === 'string' ? el.className : ''}`;
    if (/whats-?app|phone|menu|search|flag|award|badge|partner|client|cart|facebook|instagram|linkedin|youtube/i.test(own)) continue;
    const score = (/logo|brand/i.test(own) ? 5 : /logo|brand/i.test(near(el)) ? 4 : 0) + (home(el) ? 4 : 0) + (el.closest('header, nav, [class*="header" i], [id*="header" i]') ? 2 : 0) + (box.left < innerWidth / 2 ? 1 : 0) + (image ? 1 : 0);
    if (score >= 6 && (!best || score > best.score)) best = { score, src: image ? el.currentSrc || el.src : '', box: { x: box.x, y: Math.max(0, box.y), width: box.width, height: box.height } };
  }
  return best;
}

// Makes a small PNG of a logo and says if it is a light one, which needs a dark background.
async function drawLogo(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const scale = Math.min(520 / (image.naturalWidth || 260), 200 / (image.naturalHeight || 100), 3);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((image.naturalWidth || 260) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || 100) * scale));
  const pen = canvas.getContext('2d');
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  let seen = 0; let light = 0;
  for (let i = 0; i < data.length; i += 16) if (data[i + 3] > 100) { seen += 1; if (0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2] > 200) light += 1; }
  const all = data.length / 16;
  if (seen < all * 0.01) return null; // an empty picture
  return { src: canvas.toDataURL('image/png'), dark: light / seen > 0.6 && seen < all * 0.9 };
}

// Scrolls to a place that shows a problem and returns where it is on the screen, or null.
async function findPlace({ kind, privacy, line, seen = [] }) {
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const text = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const box = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const visible = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 20 && b.height > 6 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.1; };
  const centre = async (el) => { el.scrollIntoView({ block: 'center', behavior: 'instant' }); await wait(700); };
  // Nothing lies over it, such as a pop-up.
  const clear = (el, within) => { const b = el.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return Boolean(top) && (within.contains(top) || top.contains(el)); };
  // A heading is often as wide as the page: the mark goes round its words only.
  const words = (el) => { const range = document.createRange(); range.selectNodeContents(el); const b = range.getBoundingClientRect(); return b.width > 20 && b.height > 6 ? { x: b.x, y: b.y, w: b.width, h: b.height } : box(el); };
  // Remembered, so that it can be looked up again after the picture is taken.
  const spot = (el, within, measure = box) => { globalThis.ikfSpot = () => ({ ...measure(el), clear: el.isConnected && visible(el) && clear(el, within) }); return measure(el); };
  globalThis.ikfSpot = null;
  const privacyLink = new RegExp(privacy, 'i');
  // Many websites put "you agree to our privacy policy" beside the form, not in it. The picture would then
  // show the very line it says is missing.
  const saidNear = (form) => {
    const f = form.getBoundingClientRect();
    return [...document.querySelectorAll('a, p, span, small, label, div, li')].some((el) => {
      if (form.contains(el) || el.contains(form) || (el.innerText || '').length > 600 || !/privacy|consent|data protection/i.test(text(el)) || !visible(el)) return false;
      const b = el.getBoundingClientRect();
      return b.bottom > f.top - 120 && b.top < f.bottom + 120 && b.right > f.left - 40 && b.left < f.right + 40;
    });
  };
  if (kind === 'form' || kind === 'ticked') {
    for (const form of document.querySelectorAll('form')) {
      const fields = [...form.querySelectorAll('input, textarea, select')];
      const personal = fields.filter((f) => !['hidden', 'submit', 'button', 'search', 'password', 'checkbox', 'radio'].includes(f.type) && visible(f)
        && /email|e-mail|phone|mobile|(?<![a-z])tel\b|name|address|dob|birth/i.test(`${f.type} ${f.name} ${f.id} ${f.placeholder || ''} ${f.getAttribute('aria-label') || ''}`));
      if (!personal.length || !visible(form)) continue;
      // The same form often stands on every page.
      const sort = personal.map((f) => f.name || f.placeholder || f.type).join('|').slice(0, 300);
      if (seen.includes(sort)) continue;
      if (kind === 'ticked') {
        const tick = fields.find((f) => f.type === 'checkbox' && f.defaultChecked && f.checked);
        const shown = tick && (tick.closest('label') || tick.parentElement);
        if (!shown || !visible(shown)) continue;
        await centre(shown);
        if (clear(shown, form)) return { mark: spot(shown, form), area: box(form) };
        continue;
      }
      if (/privacy|consent|data protection/i.test(text(form)) || saidNear(form)) continue;
      const name = (b) => `${text(b)} ${b.value || ''} ${b.getAttribute('aria-label') || ''}`;
      const buttons = [...form.querySelectorAll('button, input[type="submit"], input[type="button"], input[type="image"], [role="button"]')]
        .filter((b) => visible(b) && b.type !== 'reset' && !/\b(reset|clear|cancel|close|back|previous|upload|browse|choose file|resend|otp|refresh)\b/i.test(name(b)));
      const sends = /\b(submit|send|enquir|inquir|book|get|request|subscribe|sign ?up|register|join|contact|apply|continue|next|download|call|quote|start)/i;
      const button = buttons.reverse().find((b) => sends.test(name(b))) || buttons.find((b) => b.type === 'submit') || personal.at(-1);
      // The mark goes on the button: next to it is where the reason should be. It stands low on the screen,
      // so that the boxes to fill in are seen above it.
      await centre(button);
      scrollBy({ top: button.getBoundingClientRect().y - innerHeight * 0.68, behavior: 'instant' });
      await wait(500);
      const at = spot(button, form);
      const whole = box(form);
      if (clear(button, form)) {
        // The boxes above the button, and room below it for the words.
        const top = Math.max(whole.y, at.y - 230);
        return { sort, mark: at, area: { x: whole.x, w: whole.w, y: top, h: at.y + at.h + 80 - top } };
      }
    }
    return null;
  }
  if (kind === 'footer') {
    if (document.scrollingElement.scrollHeight < 500) return null;
    const link = [...document.querySelectorAll('a[href]')].filter((a) => privacyLink.test(`${text(a)} ${a.href}`));
    const shown = link.filter(visible).at(-1);
    if (link.length && !shown) return null;
    for (let y = 0; y < document.scrollingElement.scrollHeight && y < 20_000; y += 900) { scrollTo({ top: y, behavior: 'instant' }); await wait(60); }
    if (shown) { await centre(shown); return clear(shown, shown) ? { link: true, mark: spot(shown, shown), area: { x: box(shown).x - 200, y: box(shown).y - 170, w: box(shown).w + 400, h: 270 } } : null; }
    scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' });
    await wait(900);
    const foot = [...document.querySelectorAll('footer, [id*="footer" i], [class*="footer" i]')].filter(visible).filter((el) => { const b = box(el); return b.w > innerWidth * 0.6 && b.h > 60 && b.y < innerHeight - 40; }).sort((a, b) => box(b).h - box(a).h)[0];
    const top = foot ? Math.max(0, box(foot).y) : innerHeight - 420;
    const from = Math.max(0, Math.min(top, innerHeight - 260) - 150); // with room above it for the words
    return { link: false, mark: foot ? spot(foot, document.body) : null, area: { x: 0, y: from, w: innerWidth, h: innerHeight - from } };
  }
  if (kind === 'policy') {
    const all = text(document.body);
    if (all.length < 400 || !privacyLink.test(`${document.title} ${all.slice(0, 3000)}`)) return null;
    // The heading of the policy. Some websites do not make it a real heading, so large words count too. A link is never one.
    const heading = (el) => visible(el) && text(el).length < 90 && privacyLink.test(text(el)) && !el.closest('a, nav, button, footer, [class*="breadcrumb" i]') && !el.querySelector('a');
    const title = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].find(heading)
      || [...document.querySelectorAll('div, p, span, strong, b, td')].find((el) => heading(el) && parseFloat(getComputedStyle(el).fontSize) >= 18);
    if (!title) return null; // nothing to point at
    scrollTo({ top: Math.max(0, title.getBoundingClientRect().y + scrollY - 190), behavior: 'instant' });
    await wait(700);
    if (!clear(title, title)) return null;
    const at = spot(title, title, words);
    const middle = Math.abs(at.x + at.w / 2 - innerWidth / 2) < 120;
    const w = Math.max(700, at.w);
    return { mark: at, area: { x: middle ? at.x + at.w / 2 - w / 2 : at.x - 20, w, y: at.y - 100, h: 330 } };
  }
  if (kind === 'end') {
    // The last lines of the policy: the end of the part that holds most of its paragraphs. When that
    // part holds more than the policy, its end cannot be told for sure, and there is no picture.
    const lines = [...document.querySelectorAll('p, li, h2, h3, h4, h5')].filter((el) => visible(el) && text(el).length > 15 && !el.closest('footer, nav, header, form, [class*="footer" i], [id*="footer" i]') && !el.querySelector('p, li'));
    const amount = (list) => list.reduce((sum, el) => sum + text(el).length, 0);
    const all = amount(lines);
    if (all < 1200) return null;
    // The smallest part of the page that holds nearly all of it.
    const size = new Map();
    for (const el of lines) { const at = /^(UL|OL)$/.test(el.parentElement.tagName) ? el.parentElement.parentElement : el.parentElement; size.set(at, (size.get(at) || 0) + text(el).length); }
    const [main, most] = [...size].sort((a, b) => b[1] - a[1])[0];
    let body = most > all * 0.75 ? main : lines[0].parentElement;
    while (body !== main && body !== document.body && amount(lines.filter((el) => body.contains(el))) < all * 0.85) body = body.parentElement;
    const last = lines.filter((el) => body.contains(el)).at(-1);
    if (body === document.body || body.querySelector('form') || text(last).length < 25) return null;
    if (text(last).length > 900) return null;
    last.scrollIntoView({ block: 'center', behavior: 'instant' });
    await wait(900);
    if (!clear(last, last) || box(last).h > 260) return null;
    const at = spot(last, last, words);
    return { mark: at, area: { x: at.x - 30, w: Math.max(at.w + 60, 600), y: at.y - 200, h: at.h + 290 } };
  }
  if (kind === 'line') {
    // The smallest part of the page that holds these words, and then the words themselves.
    const wanted = new RegExp(line, 'i');
    const holds = (el) => wanted.test(el.textContent || '');
    const el = [...document.body.querySelectorAll('*')].filter((x) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(x.tagName) && holds(x) && visible(x) && ![...x.children].some(holds)).find((x) => !x.closest('nav, footer'));
    if (!el) return null;
    const found = wanted.exec(el.textContent);
    const range = document.createRange();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let passed = 0; let begun = false; let done = false;
    for (let node = walk.nextNode(); node && !done; node = walk.nextNode()) {
      const end = passed + node.length;
      if (!begun && found.index < end) { range.setStart(node, found.index - passed); begun = true; }
      if (begun && found.index + found[0].length <= end) { range.setEnd(node, found.index + found[0].length - passed); done = true; }
      passed = end;
    }
    if (!done) return null;
    const measure = () => { const b = range.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    scrollTo({ top: Math.max(0, measure().y + scrollY - 300), behavior: 'instant' });
    await wait(700);
    const at = measure();
    const top = document.elementFromPoint(at.x + Math.min(at.w / 2, 40), at.y + Math.min(at.h / 2, 10));
    if (at.w < 20 || at.h < 6 || at.h > 200 || !top || !(el.contains(top) || top.contains(el))) return null;
    globalThis.ikfSpot = () => ({ ...measure(), clear: el.isConnected && visible(el) });
    return { mark: at, area: { x: at.x - 30, w: Math.max(at.w + 60, 480), y: at.y - 130, h: at.h + 200 } };
  }
  return null;
}

// All words inside one part of the screen, also those in the closed-off parts that consent tools draw.
function wordsIn(box) {
  const out = [];
  const roots = [document];
  for (let i = 0; i < roots.length && roots.length < 300; i += 1) {
    for (const el of roots[i].querySelectorAll('*')) {
      if (el.shadowRoot) roots.push(el.shadowRoot);
      const b = el.getBoundingClientRect();
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      if (b.width < 2 || x < box.x || x > box.x + box.w || y < box.y || y > box.y + box.h || /^(SCRIPT|STYLE|IFRAME)$/.test(el.tagName)) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ');
      out.push(own, el.getAttribute('aria-label') || '', el.getAttribute('title') || '', typeof el.value === 'string' ? el.value : '');
    }
  }
  return out.filter((t) => t.trim()).join(' | ').slice(0, 20_000);
}

// ---------- The visit ----------

const ORDER = ['home', 'cookie', 'ticked', 'form', 'footer', 'policy', 'date', 'oldlaw', 'end'];

const kept = (part) => Math.round(part * 10_000) / 100;
// The part of the screen worth showing: the place itself with some of the page around it, always one shape.
function frame(area) {
  const width = Math.min(SIZE.width, Math.max(600, area.w + 80, (area.h + 40) * 1.75));
  const height = Math.min(SIZE.height, width / 1.75);
  const at = (start, size, frameSize, most) => Math.max(0, Math.min(most - frameSize, start + size / 2 - frameSize / 2));
  return { x: at(area.x, area.w, width, SIZE.width), y: at(area.y, area.h, height, SIZE.height), width, height };
}
function marked(mark, clip) {
  if (!mark) return null;
  const left = Math.max(clip.x, mark.x - 8); const top = Math.max(clip.y, mark.y - 8);
  const right = Math.min(clip.x + clip.width, mark.x + mark.w + 8); const bottom = Math.min(clip.y + clip.height, mark.y + mark.h + 8);
  if (right - left < 10 || bottom - top < 8) return null;
  return { x: kept((left - clip.x) / clip.width), y: kept((top - clip.y) / clip.height), w: kept((right - left) / clip.width), h: kept((bottom - top) / clip.height) };
}
// Waits until the pictures on the screen are there, so that no empty places are shown to the client.
const drawn = (page) => page.waitForFunction(() => [...document.images, ...document.querySelectorAll('video')].every((image) => {
  const b = image.getBoundingClientRect();
  return b.width < 60 || b.height < 30 || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth || (image.tagName === 'VIDEO' ? image.readyState > 1 || image.error || image.poster || (!image.currentSrc && !image.src) : image.complete);
}), null, { timeout: 5000, polling: 300 }).catch(() => {});
const same = (a, b) => Boolean(a) === Boolean(b) && (!a || ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 3));
// Finds the place, takes the picture, and finds the place again. A page can move in between (a slider, a box
// that slides in, a late picture above it), and then the mark would point at the wrong spot. So it is tried
// again, and a place that never keeps still gets no picture.
async function steady(page, id, find, again) {
  for (let i = 0; i < 4; i += 1) {
    if (i) await page.waitForTimeout(900);
    const found = await find();
    if (!found) return null;
    const shot = await picture(page, id, found.clip || frame(found.area), found);
    const now = await again();
    if (shot && now?.clear !== false && same(found.mark, now)) return shot;
  }
  return null;
}
async function picture(page, id, clip, { mark, area, clip: whole, sort, ...facts }) {
  for (const quality of [68, 45]) {
    const shot = await page.screenshot({ type: 'jpeg', quality, clip, timeout: 8000, animations: 'disabled' });
    if (shot.length < LARGEST) return { id, src: `data:image/jpeg;base64,${shot.toString('base64')}`, mark: marked(mark, clip), shape: Math.round((clip.width / clip.height) * 100) / 100, url: page.url().slice(0, 500), ...facts };
  }
  return null;
}

export async function takeShots(result) {
  const { newContext } = await import('./browser.js');
  const { bannerOf } = await import('./scanner.js');
  const context = await newContext({ acceptDownloads: false, serviceWorkers: 'block', locale: 'en-IN', viewport: SIZE, deviceScaleFactor: 1.5 });
  const timer = setTimeout(() => { out.cut = true; context.close().catch(() => {}); }, LIMIT);
  const out = { version: VERSION, taken: new Date().toISOString(), logo: null, shots: [] };
  const add = (shot) => { if (shot) out.shots.push(shot); };
  try {
    const page = await context.newPage();
    const pictures = new Map(); // address -> response, to read the logo file the page itself loaded
    page.on('response', (r) => { if (r.request().resourceType() === 'image' && pictures.size < 400) pictures.set(r.url(), r); });
    const openIn = async (page, url) => {
      const response = await page.goto(url, { waitUntil: 'commit', timeout: 15_000 });
      await page.waitForLoadState('load', { timeout: 6000 }).catch(() => {});
      // Pictures and sliders that come late would leave empty places.
      await Promise.all([page.waitForTimeout(2200), page.waitForLoadState('networkidle', { timeout: 3500 }).catch(() => {})]);
      const real = () => page.evaluate(() => (document.body?.innerText || '').trim().length > 40 && !/^(just a moment|attention required|robot challenge)/i.test(document.title));
      // Some pages load themselves again after a moment.
      if ((response?.status() ?? 0) >= 400) return false;
      // Some pages load themselves again after a moment, and slow ones are still empty.
      for (let i = 0; i < 4; i += 1) {
        if (await real().catch(() => false)) { await drawn(page); return true; }
        await page.waitForTimeout(2000);
      }
      return false;
    };
    const spotIn = (page) => () => page.evaluate(() => globalThis.ikfSpot?.() || null);
    const placeIn = (page) => (kind, more) => page.evaluate(findPlace, { kind, privacy: LINK_PATTERNS.privacy.source, ...more });
    const [open, spotNow, place] = [(url) => openIn(page, url), spotIn(page), placeIn(page)];
    const began = Date.now();
    const all = [...new Set(result.pagesChecked?.length ? result.pagesChecked : [result.finalUrl])];
    const aboutPrivacy = (url) => { try { return LINK_PATTERNS.privacy.test(decodeURIComponent(new URL(url).pathname).replace(/[-_]/g, ' ')); } catch { return false; } };
    const policy = !failed(result, 'policy-exists') && (result.findings || []).some((f) => /^policy-/.test(f.id) && f.status === 'fail');
    // The privacy policy is read in a second tab at the same time, so that nobody waits for one after the other.
    const reading = policy ? readPolicy(all.slice(1).filter(aboutPrivacy)).catch(() => {}) : null;
    if (!await open(result.finalUrl)) { await reading; return out; }

    const banner = () => bannerOf(page).catch(() => null);
    const onScreen = (seen) => Boolean(seen) && (!seen.box || (seen.box.y + Math.min(seen.box.h, 40) <= SIZE.height && seen.box.y + seen.box.h > 20));
    // The check saw a cookie box, and some come late or slide in from below.
    for (let i = 0; i < 12 && !failed(result, 'consent-banner') && !onScreen(await banner()); i += 1) await page.waitForTimeout(1000);
    const home = async () => { const seen = await banner(); if (seen && !onScreen(seen)) return null; return { clip: { x: 0, y: 0, ...SIZE }, mark: seen?.box || null, banner: Boolean(seen) }; };
    add(await steady(page, 'home', home, async () => (await home())?.mark || null).catch(() => null));
    // A closer look at a cookie box that has no way to say no.
    if (failed(result, 'consent-banner')) {
      const noWay = async () => {
        const seen = await banner();
        if (!seen?.box || !onScreen(seen)) return null;
        // Everything written in the box is read again: a box with any way to say no must never get this picture.
        const words = `${(seen.buttons || []).join(' | ')} | ${await page.evaluate(wordsIn, seen.box)}`;
        if (!/accept|agree|allow|got it|\bok(ay)?\b/i.test(words) || SAY_NO.test(words) || COOKIE_SETTINGS.test(words) || /necessary|essential|personali[sz]e|opt[ -]?out/i.test(words)) return null;
        const { x, y, w, h } = seen.box;
        return { mark: seen.box, area: { x, y: y - 90, w, h: h + 90 } };
      };
      add(await steady(page, 'cookie', noWay, async () => (await noWay())?.mark || null).catch(() => null));
    }
    const readIt = async () => {
      const logo = await page.evaluate(findLogo).catch(() => null);
      if (logo) out.logo = await readLogo({ context, page, logo, pictures }).catch(() => null);
    };
    await readIt();

    // Each problem is shown once, on the first page where it can be seen. Of the forms, a few different ones.
    const seen = [];
    const wanted = [failed(result, 'form-prechecked') && 'ticked', failed(result, 'form-notice') && 'form'].filter(Boolean);
    const forms = async () => {
      for (const kind of [...wanted]) {
        for (let more = true; more;) {
          let sort;
          const shot = await steady(page, kind, async () => { const at = await place(kind, { seen: kind === 'form' ? seen : [] }); sort = at?.sort; return at; }, spotNow).catch(() => null);
          if (shot) add(shot);
          if (kind === 'form' && sort) seen.push(sort);
          more = Boolean(kind === 'form' && sort) && out.shots.filter((s) => s.id === 'form').length < FORMS;
          if (shot && !more && (kind !== 'form' || out.shots.filter((s) => s.id === 'form').length >= FORMS)) wanted.splice(wanted.indexOf(kind), 1);
        }
      }
    };
    await forms();
    if (failed(result, 'policy-linked', 'policy-exists')) {
      // A link that is there only shows a problem when the policy behind it could not be read.
      const proves = (found) => (found && failed(result, found.link ? 'policy-exists' : 'policy-linked') ? found : null);
      add(await steady(page, 'footer', async () => proves(await place('footer')), spotNow).catch(() => null));
    }
    if (!out.logo) { // some logos come late
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })).catch(() => {});
      await page.waitForTimeout(1500);
      await readIt();
    }
    // For a further form, only a page where the check saw one without a notice is opened.
    const plain = (url) => String(url || '').replace(/[?#].*$/, '').replace(/\/$/, '');
    const shows = (url) => !Array.isArray(result.evidence?.forms) || result.evidence.forms.some((f) => !f.privacyMention && f.personalFields?.length && plain(f.page) === plain(url));
    for (const url of all.slice(1).filter((one) => !aboutPrivacy(one))) {
      if (!wanted.length) break;
      const had = out.shots.some((s) => s.id === 'form') && !wanted.includes('ticked');
      if (had && (Date.now() - began > EXTRA || !shows(url))) continue;
      if (await open(url).catch(() => false)) await forms();
    }
    await reading;

    async function readPolicy(urls) {
      const page = await context.newPage();
      const [spotNow, place] = [spotIn(page), placeIn(page)];
      for (const url of urls) {
        if (out.shots.some((s) => s.id === 'policy')) break;
        if (!await openIn(page, url).catch(() => false)) continue;
        const text = (await page.evaluate(() => document.body.innerText).catch(() => '')).replace(/\s+/g, ' ');
        const namesLaw = NEW_LAW.test(text);
        const heading = await steady(page, 'policy', async () => { const at = await place('policy'); return at && { ...at, namesLaw }; }, spotNow).catch(() => null);
        add(heading);
        // The exact words in it that show its age.
        const pattern = (words) => words.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*');
        const point = async (id, words, facts) => add(await steady(page, id, async () => { const at = await place('line', { line: pattern(words) }); return at && { ...at, ...facts }; }, spotNow).catch(() => null));
        const dated = heading && failed(result, 'policy-date') ? policyDateLine(text) : null;
        if (dated && beforeRules(dated.date)) await point('date', dated.line, { date: dateText(dated.date) });
        const old = heading && !namesLaw && failed(result, 'policy-dpdp') ? OLD_LAW.exec(text) : null;
        if (old) await point('oldlaw', old[0], {});
        // What it never says, shown at its last lines. The text is read again here, so that this is still true.
        // A policy with any words close to the subject gets no such picture: the client could point at them.
        const silent = LACKS.filter(([gap]) => failed(result, gap));
        const lacks = silent.every(([, read, near]) => read(text) === 'fail' && !near.test(text)) ? silent[0]?.[0] : null;
        if (heading && lacks) add(await steady(page, 'end', async () => { const at = await place('end'); return at && { ...at, lacks }; }, spotNow).catch(() => null));
      }
    }
  } catch (error) {
    // Whatever was taken before the problem is still good.
    console.error('Screenshots:', error.message.split('\n')[0]);
  } finally {
    clearTimeout(timer);
    out.shots.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    await context.close().catch(() => {});
  }
  return out;
}

async function readLogo({ context, page, logo, pictures }) {
  const response = pictures.get(logo.src);
  const type = (response?.headers()['content-type'] || '').split(';')[0];
  let src = /^data:image\//.test(logo.src) ? logo.src : '';
  if (response && /^image\//.test(type)) { const body = await response.body().catch(() => null); if (body && body.length < 3_000_000) src = `data:${type};base64,${body.toString('base64')}`; }
  if (src) {
    const blank = await context.newPage();
    try {
      const drawn = await blank.evaluate(drawLogo, src);
      if (drawn && IMAGE.test(drawn.src) && drawn.src.length < 400_000) return drawn;
    } catch { /* the picture of the page below still works */ } finally { await blank.close().catch(() => {}); }
  }
  const shot = await page.screenshot({ type: 'png', clip: logo.box, timeout: 5000 });
  return { src: `data:image/png;base64,${shot.toString('base64')}`, dark: false };
}

// ---------- Kept per website ----------

const running = new Map();
// The pictures for one check. They are taken again after a newer check of the website. Never throws:
// a report without pictures is still a report.
export async function shotsFor(result, { take = true } = {}) {
  const host = siteKey(result?.finalUrl);
  if (!host || !Array.isArray(result.findings)) return null;
  try {
    const saved = await getShots(host);
    const before = saved?.version === VERSION ? saved : null;
    const age = Date.now() - Date.parse(before?.taken);
    const good = before?.shots?.length > 0 && !before.cut; // cut short by a slow website: worth another try
    if (before && (good ? !(Date.parse(result.scannedAt) > Date.parse(before.taken)) : age < TRY_AGAIN)) return before;
    if (!take) return null;
    if (!running.has(host)) {
      running.set(host, takeShots(result).then(async (made) => {
        // A slow website gets one more try, not one for every PDF. The better of the two visits stays.
        if (made.cut && before?.cut) {
          made.cut = false;
          if (!(Date.parse(result.scannedAt) > Date.parse(before.taken)) && before.shots.length > made.shots.length) Object.assign(made, { shots: before.shots, logo: made.logo || before.logo });
        }
        await saveShots(host, made); return made; }).finally(() => running.delete(host)));
    }
    return await running.get(host);
  } catch (error) {
    console.error('Screenshots:', error.message.split('\n')[0]);
    return null;
  }
}

export const safeImage = (src) => (IMAGE.test(src || '') ? src : '');
