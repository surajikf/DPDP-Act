// Pictures of the client's own website for the reports: their logo, and the places where a problem can
// be seen, with the spot marked. Taken in a visit of its own, so the check itself is not slowed or changed.
// Like the check, it only opens pages: it never fills in a form or presses a button.
// Every picture is looked at again while it is taken: a problem that is no longer there gets no picture.
import { LINK_PATTERNS } from './checks.js';
import { getShots, saveShots, siteKey } from './db.js';

const SIZE = { width: 1280, height: 800 };
const LIMIT = 40_000; // for the whole visit
const TRY_AGAIN = 10 * 60_000; // after a visit that gave nothing
const IMAGE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const LARGEST = 700_000;

const failed = (result, ...ids) => (result.findings || []).some((f) => ids.includes(f.id) && f.status === 'fail');

// ---------- Inside the page ----------

// The logo in the top part of the page, and where its picture comes from.
function findLogo() {
  const near = (el) => { let text = ''; for (let i = 0, x = el; x && i < 4; i += 1, x = x.parentElement) text += ` ${x.id} ${typeof x.className === 'string' ? x.className : ''}`; return text; };
  const home = (el) => { const a = el.closest('a[href]'); try { const u = new URL(a.href); return u.host.replace(/^www\./, '') === location.host.replace(/^www\./, '') && /^\/(index\.\w+|home\/?)?$/i.test(u.pathname); } catch { return false; } };
  let best = null;
  for (const el of document.querySelectorAll('img, svg, a[class*="logo" i], div[class*="logo" i], span[class*="logo" i]')) {
    const box = el.getBoundingClientRect();
    if (box.width < 36 || box.height < 16 || box.width > 480 || box.height > 220 || box.top > 260 || box.top < -4 || box.left < 0 || box.right > innerWidth) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || Number(style.opacity) < 0.1) continue;
    const image = el.tagName === 'IMG';
    if (image && el.naturalWidth < 24) continue;
    if (!image && el.tagName !== 'svg' && style.backgroundImage === 'none') continue;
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
async function findPlace({ kind, privacy }) {
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const text = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const box = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const visible = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 20 && b.height > 6 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.1; };
  const centre = async (el) => { el.scrollIntoView({ block: 'center', behavior: 'instant' }); await wait(700); };
  // Nothing lies over it, such as a pop-up.
  const clear = (el, within) => { const b = el.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return Boolean(top) && (within.contains(top) || top.contains(el)); };
  const privacyLink = new RegExp(privacy, 'i');
  if (kind === 'form' || kind === 'ticked') {
    for (const form of document.querySelectorAll('form')) {
      const fields = [...form.querySelectorAll('input, textarea, select')];
      const personal = fields.filter((f) => !['hidden', 'submit', 'button', 'search', 'password', 'checkbox', 'radio'].includes(f.type) && visible(f)
        && /email|e-mail|phone|mobile|(?<![a-z])tel\b|name|address|dob|birth/i.test(`${f.type} ${f.name} ${f.id} ${f.placeholder || ''} ${f.getAttribute('aria-label') || ''}`));
      if (!personal.length || !visible(form)) continue;
      if (kind === 'ticked') {
        const tick = fields.find((f) => f.type === 'checkbox' && f.defaultChecked && f.checked);
        const shown = tick && (tick.closest('label') || tick.parentElement);
        if (!shown || !visible(shown)) continue;
        await centre(shown);
        if (clear(shown, form)) return { mark: box(shown), area: box(form) };
        continue;
      }
      if (/privacy|consent|data protection/i.test(text(form))) continue;
      const button = [...form.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')].reverse().find(visible) || personal.at(-1);
      // The mark goes on the button: next to it is where the reason should be.
      await centre(button);
      const at = box(button);
      const whole = box(form);
      if (clear(button, form)) return { mark: at, area: { x: whole.x, w: whole.w, y: Math.max(whole.y, at.y - 300), h: Math.min(whole.y + whole.h, at.y + at.h + 40) - Math.max(whole.y, at.y - 300) } };
    }
    return null;
  }
  if (kind === 'footer') {
    if (document.scrollingElement.scrollHeight < 500) return null;
    const link = [...document.querySelectorAll('a[href]')].filter((a) => privacyLink.test(`${text(a)} ${a.href}`));
    const shown = link.filter(visible).at(-1);
    if (link.length && !shown) return null;
    for (let y = 0; y < document.scrollingElement.scrollHeight && y < 20_000; y += 900) { scrollTo({ top: y, behavior: 'instant' }); await wait(60); }
    if (shown) { await centre(shown); return clear(shown, shown) ? { link: true, mark: box(shown), area: { x: 0, y: Math.max(0, box(shown).y - 300), w: innerWidth, h: 500 } } : null; }
    scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' });
    await wait(900);
    const foot = [...document.querySelectorAll('footer, [id*="footer" i], [class*="footer" i]')].filter(visible).map(box).filter((b) => b.w > innerWidth * 0.6 && b.h > 60).sort((a, b) => b.h - a.h)[0];
    const top = foot ? Math.max(0, foot.y) : innerHeight - 420;
    return { link: false, mark: null, area: { x: 0, y: Math.min(top, innerHeight - 260), w: innerWidth, h: innerHeight - Math.min(top, innerHeight - 260) } };
  }
  if (kind === 'policy') {
    const all = text(document.body);
    if (all.length < 400 || !privacyLink.test(`${document.title} ${all.slice(0, 3000)}`)) return null;
    const title = [...document.querySelectorAll('h1, h2')].find((h) => visible(h) && privacyLink.test(text(h)));
    if (title) { scrollTo({ top: Math.max(0, title.getBoundingClientRect().y + scrollY - 190), behavior: 'instant' }); await wait(700); }
    return { mark: title ? box(title) : null, namesLaw: /\bDPDP|digital personal data/i.test(all), area: { x: 0, y: 0, w: innerWidth, h: innerHeight } };
  }
  return null;
}

// ---------- The visit ----------

const kept = (part) => Math.round(part * 10_000) / 100;
// The part of the screen worth showing: the place itself with some of the page around it, always one shape.
function frame(area) {
  const width = Math.min(SIZE.width, Math.max(820, area.w + 220, (area.h + 100) * 1.75));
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
async function picture(page, id, clip, { mark, ...facts }) {
  for (const quality of [68, 45]) {
    const shot = await page.screenshot({ type: 'jpeg', quality, clip, timeout: 8000, animations: 'disabled' });
    if (shot.length < LARGEST) return { id, src: `data:image/jpeg;base64,${shot.toString('base64')}`, mark: marked(mark, clip), ...facts };
  }
  return null;
}

export async function takeShots(result) {
  const { newContext } = await import('./browser.js');
  const { bannerOf } = await import('./scanner.js');
  const context = await newContext({ acceptDownloads: false, serviceWorkers: 'block', locale: 'en-IN', viewport: SIZE });
  const timer = setTimeout(() => context.close().catch(() => {}), LIMIT);
  const out = { taken: new Date().toISOString(), logo: null, shots: [] };
  const add = (shot) => { if (shot) out.shots.push(shot); };
  try {
    const page = await context.newPage();
    const pictures = new Map(); // address -> response, to read the logo file the page itself loaded
    page.on('response', (r) => { if (r.request().resourceType() === 'image' && pictures.size < 400) pictures.set(r.url(), r); });
    const open = async (url) => {
      const response = await page.goto(url, { waitUntil: 'commit', timeout: 15_000 });
      await page.waitForLoadState('load', { timeout: 9000 }).catch(() => {});
      await page.waitForTimeout(2200);
      return (response?.status() ?? 0) < 400 && await page.evaluate(() => (document.body?.innerText || '').trim().length > 40 && !/^(just a moment|attention required|robot challenge)/i.test(document.title));
    };
    const place = (kind) => page.evaluate(findPlace, { kind, privacy: LINK_PATTERNS.privacy.source });
    const all = [...new Set(result.pagesChecked?.length ? result.pagesChecked : [result.finalUrl])];
    if (!await open(result.finalUrl)) return out;

    const logo = await page.evaluate(findLogo).catch(() => null);
    const banner = await bannerOf(page).catch(() => null);
    add(await picture(page, 'home', { x: 0, y: 0, ...SIZE }, { mark: banner?.box, banner: Boolean(banner) }).catch(() => null));
    if (logo) out.logo = await readLogo({ context, page, logo, pictures }).catch(() => null);

    // Each problem is shown once, on the first page where it can be seen.
    const wanted = [failed(result, 'form-prechecked') && 'ticked', failed(result, 'form-notice') && 'form'].filter(Boolean);
    const forms = async () => {
      for (const kind of [...wanted]) {
        const found = await place(kind).catch(() => null);
        if (!found) continue;
        add(await picture(page, kind, frame(found.area), found).catch(() => null));
        wanted.splice(wanted.indexOf(kind), 1);
      }
    };
    await forms();
    if (failed(result, 'policy-linked', 'policy-exists')) {
      const found = await place('footer').catch(() => null);
      // A link that is there only shows a problem when the policy behind it could not be read.
      if (found && (found.link ? failed(result, 'policy-exists') : failed(result, 'policy-linked'))) add(await picture(page, 'footer', frame(found.area), found).catch(() => null));
    }
    const policy = !failed(result, 'policy-exists') && (result.findings || []).some((f) => /^policy-/.test(f.id) && f.status === 'fail');
    for (const url of all.slice(1)) {
      const isPolicy = LINK_PATTERNS.privacy.test(decodeURIComponent(new URL(url).pathname).replace(/[-_]/g, ' '));
      const forPolicy = policy && isPolicy && !out.shots.some((s) => s.id === 'policy');
      if (!forPolicy && (!wanted.length || isPolicy)) continue;
      if (!await open(url).catch(() => false)) continue;
      if (forPolicy) {
        const found = await place('policy').catch(() => null);
        if (found) add(await picture(page, 'policy', frame(found.area), found).catch(() => null));
      } else await forms();
    }
  } catch (error) {
    // Whatever was taken before the problem is still good.
    console.error('Screenshots:', error.message.split('\n')[0]);
  } finally {
    clearTimeout(timer);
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
    const before = await getShots(host);
    const age = Date.now() - Date.parse(before?.taken);
    const good = before?.shots?.length > 0;
    if (before && (good ? !(Date.parse(result.scannedAt) > Date.parse(before.taken)) : age < TRY_AGAIN)) return before;
    if (!take) return null;
    if (!running.has(host)) {
      running.set(host, takeShots(result).then(async (made) => { await saveShots(host, made); return made; }).finally(() => running.delete(host)));
    }
    return await running.get(host);
  } catch (error) {
    console.error('Screenshots:', error.message.split('\n')[0]);
    return null;
  }
}

export const safeImage = (src) => (IMAGE.test(src || '') ? src : '');
