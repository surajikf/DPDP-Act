// Visits a site and collects evidence. It only loads pages: it never fills in or
// submits forms, clicks consent buttons or tries to get past a block.
import { newContext } from './browser.js';
import { homeUrl, resolvePublic } from './netguard.js';
import { visitorError } from './errors.js';
import { evaluate, trackerNames as namesOf, isTracker, LINK_PATTERNS, trackingCookies } from './checks.js';
import { collectTech, lookAround, techOf } from './tech.js';

// Some sites take 20 seconds or more to answer, so the limits are generous.
const SCAN_LIMIT_MS = 170_000;
const HOME_TIMEOUT_MS = 60_000;
const PAGE_TIMEOUT_MS = 40_000;
const MAX_EXTRA_PAGES = 4;

// Runs inside the page.
function collectPage() {
  const text = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const links = [...document.querySelectorAll('a[href]')]
    .map((a) => ({ href: a.href, text: text(a).slice(0, 120) }))
    .filter((a) => /^https?:/.test(a.href))
    .slice(0, 600);

  const forms = [...document.querySelectorAll('form')].map((form) => {
    const fields = [...form.querySelectorAll('input, textarea, select')];
    const describe = (f) => `${f.type} ${f.name} ${f.id} ${f.placeholder || ''} ${f.autocomplete || ''} ${f.getAttribute('aria-label') || ''}`;
    const personal = fields.filter((f) => !['hidden', 'submit', 'button', 'search', 'password', 'checkbox', 'radio'].includes(f.type)
      && /email|e-mail|phone|mobile|(?<![a-z])tel\b|name|address|dob|birth|pan\b|aadhaar/i.test(describe(f)));
    const boxes = fields.filter((f) => f.type === 'checkbox');
    const all = fields.map(describe).join(' ');
    const sensitive = [['Aadhaar number', /aadh?aar|uidai/i], ['PAN', /\bpan\b|pan_?(no|number|card)/i],
      ['date of birth', /\bdob\b|birth|bday/i], ['bank details', /ifsc|account.?(no|number)|bank/i],
      ['passport number', /passport/i], ['card number', /card.?(no|number)|\bcc-number\b/i]]
      .filter(([, pattern]) => pattern.test(all)).map(([label]) => label);
    // The same for every copy of one form, whatever page it is on.
    const key = [...fields.filter((f) => f.type !== 'hidden').map((f) => `${f.type}:${f.name.replace(/\d+/g, '')}:${f.placeholder || ''}`), text(form).slice(0, 300)].join('|');
    return {
      key,
      personalFields: personal.length,
      sensitive,
      checkboxes: boxes.length,
      preChecked: boxes.filter((b) => b.defaultChecked).length,
      privacyMention: /privacy|consent|data protection/i.test(text(form)),
    };
  }).filter((f) => f.personalFields > 0);

  const languageNames = /हिन्दी|हिंदी|मराठी|தமிழ்|తెలుగు|ಕನ್ನಡ|বাংলা|ગુજરાતી|ਪੰਜਾਬੀ|മലയാളം|ଓଡ଼ିଆ|اردو|\b(hindi|marathi|tamil|telugu|kannada|bengali|bangla|gujarati|punjabi|malayalam|odia|urdu|assamese)\b/i;
  const languages = [
    ...[...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.hreflang)
      .filter((code) => /^(hi|mr|ta|te|kn|bn|gu|pa|ml|or|ur|as)(-|$)/i.test(code)),
    ...links.map((l) => l.text).filter((t) => t.length < 30 && languageNames.test(t)),
  ];
  const frames = [...document.querySelectorAll('iframe[src], script[src]')].map((f) => f.src).filter(Boolean).slice(0, 200);

  return {
    title: document.title,
    languages,
    frames,
    text: text(document.body).slice(0, 80_000),
    ready: document.readyState !== 'loading',
    links,
    forms,
  };
}

// Runs inside the page, or inside one of its frames. Finds a visible cookie or
// consent banner and the labels of its buttons. In strict mode (used for frames) every
// candidate must pass the strict test that generic dialogs always get.
function findBanner(strict = false) {
  const text = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  // Consent tools such as Usercentrics draw their banner inside a shadow root, which a
  // search of the document does not reach, so open shadow roots are searched too.
  const roots = [document];
  for (let i = 0; i < roots.length && roots.length < 300; i += 1) {
    for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
  }
  // Elements whose name says they are about cookies or consent, or that belong to a
  // known consent tool.
  const named = [
    '[id*="cookie" i]', '[class*="cookie" i]', '[id*="consent" i]', '[class*="consent" i]',
    '[id*="gdpr" i]', '[class*="gdpr" i]', '[aria-label*="cookie" i]', '[aria-label*="consent" i]',
    '[data-testid*="cookie" i]', '[data-testid*="consent" i]',
    '#usercentrics-root', '#uc-banner', '#didomi-host', '#qc-cmp2-ui', '#truste-consent-track',
    '.cc-window', '.osano-cm-dialog', '[id^="sp_message_container"]',
  ].join(', ');
  // Any dialog. Enquiry pop-ups ("I consent to be contacted") and slide-out menus with a
  // "Cookie policy" link are dialogs too, so these must talk about cookies and offer a
  // real choice button to count.
  const generic = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';
  const about = /cookie|consent|tracking|कुकी|कुकीज़|सहमति/i;
  const aboutCookies = /cookie|कुकी/i;
  const choice = /accept|agree|allow|reject|decline|deny|got it|^ok(ay)?$|necessary|essential|settings|preferences|manage|customi[sz]e|स्वीकार|अस्वीकार/i;
  const shown = (el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    // Off-canvas menus are moved fully off the side or top of the screen; banners below
    // the fold are still shown, so only those directions count as hidden.
    const offScreen = box.right <= 0 || box.left >= window.innerWidth || box.bottom <= 0;
    return box.width > 100 && box.height > 30 && style.visibility !== 'hidden' && style.display !== 'none'
      && Number(style.opacity) > 0.05 && !offScreen && !el.closest('[aria-hidden="true"], [inert]');
  };
  const buttonsOf = (el, selector) => [...el.querySelectorAll(selector)].map((b) => text(b) || b.value || '');
  const strictPass = (el) => aboutCookies.test(text(el))
    && buttonsOf(el, 'button, [role="button"], input[type="button"], input[type="submit"]').some((b) => choice.test(b.trim()));
  // A name such as "cookie-provider" can stand on the element around the whole page. That is not the banner:
  // its buttons are those of the menu. The banner is then looked for inside it.
  const wholePage = (el) => el === document.body || el === document.documentElement || el.getBoundingClientRect().height > innerHeight * 1.3;
  const floats = (el) => ['fixed', 'sticky', 'absolute'].includes(getComputedStyle(el).position);
  for (const root of roots) {
    const isBanner = (el) => shown(el) && about.test(text(el)) && (strict || !el.matches(named) ? strictPass(el) : true);
    const all = [...root.querySelectorAll(`${named}, ${generic}`)];
    let banner = all.find((el) => (strict || !wholePage(el)) && isBanner(el));
    const around = banner ? null : all.find((el) => wholePage(el) && isBanner(el));
    if (around) {
      const inside = [...around.querySelectorAll('*')].filter((el) => shown(el) && !wholePage(el) && !el.closest('footer') && strictPass(el));
      banner = inside.find(floats) || inside[0];
    }
    // Some boxes have no name that says what they are: then a clear answer button in a floating box about cookies tells.
    for (const button of banner ? [] : root.querySelectorAll('button, a, [role="button"], input[type="button"]')) {
      if (!/^(accept|reject|decline|deny|allow|agree|i agree|got it|only necessary|necessary only)\b/i.test(text(button) || button.value || '')) continue;
      let box = button.parentElement;
      while (box && !(floats(box) && aboutCookies.test(text(box)))) box = box.parentElement;
      if (box && box !== document.body && !wholePage(box) && shown(box) && text(box).length < 2000) { banner = box; break; }
    }
    // What was found can be a part of the banner, such as its settings button, or the see-through layer
    // behind it. The box is that of the banner itself: the outermost part that floats and does not fill the screen.
    const fills = (b) => b.width >= innerWidth * 0.9 && b.height >= innerHeight * 0.85;
    let whole = banner;
    for (let el = banner?.parentElement; el && el !== document.body; el = el.parentElement) {
      const b = el.getBoundingClientRect();
      if (fills(b) || b.height > innerHeight) break;
      if (floats(el) && b.width > 100 && b.height > 30) whole = el;
    }
    if (whole && fills(whole.getBoundingClientRect())) {
      whole = [...whole.querySelectorAll('*')].find((el) => { const b = el.getBoundingClientRect(); return shown(el) && !fills(b) && b.height > 60 && b.width > 200 && about.test(text(el)) && el.querySelector('button, a, [role="button"]'); }) || whole;
    }
    const at = whole?.getBoundingClientRect();
    // The buttons can stand beside the part that was found, so they are read from the whole box.
    // Some are plain text that can be clicked.
    if (banner) {
      const box = whole.contains(banner) ? whole : banner;
      const buttons = buttonsOf(box, 'button, a, [role="button"], input[type="button"], input[type="submit"]').slice(0, 20);
      const plain = [...box.querySelectorAll('span, div, p')].filter((el) => !el.children.length && text(el) && text(el).length < 40 && getComputedStyle(el).cursor === 'pointer').map(text);
      return { box: strict ? null : { x: at.x, y: at.y, w: at.width, h: at.height }, buttons: [...buttons, ...plain.filter((t) => !buttons.includes(t)).slice(0, 10)] };
    }
  }
  return null;
}

// Some consent tools (Sourcepoint, TrustArc and others) show their banner inside an
// embedded frame from another site, so frames are searched when the page has none.
// Frames also hold forms (HubSpot and others) whose consent wording looks like a banner,
// so frames are searched in strict mode.
export async function bannerOf(page) {
  const inFrame = (frame, strict) => Promise.race([
    frame.evaluate(findBanner, strict).catch(() => null),
    new Promise((resolve) => { setTimeout(resolve, 3000, null); }),
  ]);
  const own = await inFrame(page.mainFrame(), false);
  if (own) return own; // box is only right for a banner in the page itself, not in a frame
  const frames = page.frames().filter((f) => f !== page.mainFrame()).slice(0, 20);
  const found = await Promise.all(frames.map((frame) => inFrame(frame, true)));
  return found.find(Boolean) || null;
}

function pickLinks(links, origin) {
  const picked = {};
  for (const [kind, pattern] of Object.entries(LINK_PATTERNS)) {
    const match = links.find((l) => pattern.test(l.text)) || links.find((l) => {
      try { return pattern.test(new URL(l.href).pathname.replace(/[-_]/g, ' ')); } catch { return false; }
    });
    // Contact pages must be on the same site. Policies are sometimes hosted elsewhere.
    if (match && (kind !== 'contact' || new URL(match.href).origin === origin)) picked[kind] = match.href;
  }
  return picked;
}

// A small screenshot of what the site showed, for the "what we saw" panel when it errors.
async function snapshot(page) {
  try {
    const shot = await page.screenshot({ type: 'jpeg', quality: 45, timeout: 5000 });
    return shot.length < 400_000 ? `data:image/jpeg;base64,${shot.toString('base64')}` : '';
  } catch {
    return '';
  }
}

// Some websites first show an almost empty page that checks for robots. It is not their home page, so it
// must never be scored. Their normal pages can carry the same scripts, so only a page with next to nothing on it counts.
const ROBOT_CHECK = /\/_Incapsula_Resource\?|\/\/challenges\.cloudflare\.com\/|\/cdn-cgi\/challenge-platform\/|captcha-delivery\.com\/|\/\.well-known\/sgcaptcha\/|\/\/captcha\.px-cdn\.net\//i;
const ROBOT_TITLE = /^(just a moment|attention required|robot challenge screen|one moment, please|checking your browser|are you a robot|verifying you are human)/i;
export const isRobotCheck = (page) => page.text.length < 600 && page.links.length <= 3
  && (ROBOT_TITLE.test(page.title.trim()) || [page.url, ...page.frames].some((src) => ROBOT_CHECK.test(src)));
// The security service that stopped us, only when the page or its answer clearly says so.
export function guardOf({ headers = {}, title = '', url = '', frames = [], robotCheck = false }) {
  if (headers['cf-mitigated'] || /^attention required! \| cloudflare/i.test(title.trim())) return 'Cloudflare';
  if (!robotCheck) return '';
  const from = [url, ...frames].join(' ');
  if (/\/\/challenges\.cloudflare\.com\/|\/cdn-cgi\/challenge-platform\//i.test(from)) return 'Cloudflare';
  return /\/_Incapsula_Resource\?/i.test(from) ? 'Imperva' : '';
}
const ROBOT_WAIT_MS = 15_000;
const AGAIN_AFTER_MS = 5000;
const LATE_WAIT_MS = 8000;
const LATE_BANNER_MS = 16_000; // some cookie boxes come 10 seconds after the page

async function visit(context, url, { timeout, loadWait, settle, shotOnError = false, withTech = false, seen = null, stay = false }) {
  const page = await context.newPage();
  let left = null;
  try {
    // Wait only for the server to answer, then read the page once its HTML is
    // parsed or the wait runs out. Slow sites still give us their text this way.
    let response = await page.goto(url, { waitUntil: 'commit', timeout });
    await page.waitForLoadState('domcontentloaded', { timeout: loadWait }).catch(() => {});
    await page.waitForLoadState('load', { timeout: settle * 2 }).catch(() => {});
    await page.waitForTimeout(settle);
    const read = async () => ({ ...await page.evaluate(collectPage), url: page.url() });
    let data = await read();
    // Most of these checks let a normal browser through by themselves after a few seconds, and then load
    // the real page. We only wait for that: nothing is clicked or answered.
    if (isRobotCheck(data)) {
      page.on('response', (r) => { if (r.request().isNavigationRequest() && r.frame() === page.mainFrame()) response = r; });
      for (const until = Date.now() + ROBOT_WAIT_MS; isRobotCheck(data) && Date.now() < until;) {
        await page.waitForTimeout(1500);
        data = await read().catch(() => data);
      }
      if (!isRobotCheck(data)) {
        await page.waitForLoadState('load', { timeout: settle * 2 }).catch(() => {});
        await page.waitForTimeout(settle);
        data = await read();
      }
    }
    data.robotCheck = isRobotCheck(data);
    // Some tools start only after a few seconds, or when the visitor first moves or scrolls. "No tracking" is
    // said only after a longer look, in which we move like a visitor. Nothing is clicked.
    if (seen && !data.robotCheck && !seen()) {
      await page.mouse.move(200, 200).then(() => page.mouse.move(320, 260)).then(() => page.mouse.wheel(0, 400)).catch(() => {});
    }
    if (seen && !data.robotCheck) for (const until = Date.now() + LATE_WAIT_MS; !seen() && Date.now() < until;) await page.waitForTimeout(500);
    data.banner = await bannerOf(page);
    // Extra, so a problem with it never stops the check.
    if (withTech) data.tech = await page.evaluate(collectTech).catch(() => null);
    const status = response?.status() ?? 0;
    // Only when something is wrong: a screenshot costs time and is not needed otherwise.
    const shot = shotOnError && (status >= 400 || !data.text || data.robotCheck) ? await snapshot(page) : '';
    if (stay && !data.banner && status < 400 && data.text && !data.robotCheck) left = page;
    return {
      left,
      url: page.url(),
      status,
      shot,
      headers: response ? await response.allHeaders() : {},
      certificate: withTech && response ? await response.securityDetails().catch(() => null) : null,
      contentType: response?.headers()['content-type'] || '',
      ...data,
    };
  } finally {
    if (!left) await page.close().catch(() => {});
  }
}

// Keeps looking for a cookie box on a page that is still open. "No cookie box" is said only after this.
async function lateBanner(page) {
  try {
    for (const until = Date.now() + LATE_BANNER_MS; Date.now() < until;) {
      await page.waitForTimeout(700);
      const banner = await bannerOf(page);
      if (banner) return banner;
    }
  } catch { /* the page was closed */ } finally { await page.close().catch(() => {}); }
  return null;
}

// Some websites answer a wrong address with a normal page that only says so.
const isErrorPage = (page) => /\b404\b|(page|file) (was )?(not|cannot be|can't be) found|^not found/i.test(page.title)
  || /(^|\/)(404|not-?found|page-?not-?found)(\.\w{2,5})?\/?$/i.test(new URL(page.url).pathname);

export async function scan(input, progress = () => {}) {
  const scanStarted = Date.now();
  const url = homeUrl(input);
  await resolvePublic(url.hostname, Number(url.port || (url.protocol === 'https:' ? 443 : 80)));

  const context = await newContext({ acceptDownloads: false, serviceWorkers: 'block', locale: 'en-IN' });
  const timer = setTimeout(() => context.close().catch(() => {}), SCAN_LIMIT_MS);
  try {
    // Skip images, video and fonts: they are slow and tell us nothing. Tracking
    // pixels are images, so tracker addresses are still let through.
    await context.route('**/*', (route) => {
      const request = route.request();
      const heavy = ['image', 'media', 'font'].includes(request.resourceType());
      return heavy && !isTracker(request.url()) ? route.abort() : route.continue();
    });

    const requests = [];
    const record = (request) => requests.push(request.url());
    context.on('request', record);

    progress('step', 'Opening the website');
    let home;
    // Flaky sites often fail fast (dropped connection, handshake error), so one quick
    // retry rescues many scans without risking the overall time limit.
    for (let attempt = 1; !home; attempt += 1) {
      const tried = Date.now();
      try {
        home = await visit(context, url.href, { timeout: HOME_TIMEOUT_MS, loadWait: 30_000, settle: 4000, shotOnError: true, withTech: true, seen: () => requests.some(isTracker), stay: true });
        // Security services judge every visit anew, and often let the next one in. So one more visit is made,
        // with the same name and from the same place: nothing is hidden and no question is answered.
        if (home.robotCheck || home.headers['cf-mitigated'] || [403, 429].includes(home.status)) {
          console.error(`Turned away by ${url.hostname} (visit ${attempt}): status ${home.status}, ${guardOf(home) || 'no name'}, ${home.headers['cf-mitigated'] || 'no reason'}, ray ${home.headers['cf-ray'] || '-'}`);
          if (attempt === 1 && Date.now() - tried < 35_000) {
            home = undefined;
            progress('step', 'The website turned us away, trying once more');
            await context.clearCookies();
            requests.length = 0;
            await new Promise((resolve) => { setTimeout(resolve, AGAIN_AFTER_MS); });
            continue;
          }
        }
        // Most robot checks answer with an error number (403), so this comes before the errors below.
        if ((home.robotCheck && home.status < 500) || home.headers['cf-mitigated'] === 'challenge') {
          throw visitorError('That website asks visitors to prove they are not a robot, so we cannot score it automatically.',
            { review: true, reason: 'site shows a robot check', kind: 'robot', status: home.status, guard: guardOf(home), preview: home.shot });
        }
        if (!home.text && home.status < 400) {
          throw visitorError('That website opened but showed no readable content, so we cannot score it automatically.',
            { review: true, reason: 'page had no readable content', kind: 'empty', preview: home.shot });
        }
      } catch (error) {
        if (error.visitor) throw error;
        home = undefined;
        console.error(`Scan attempt ${attempt} failed:`, error.message.split('\n')[0]);
        const network = /net::ERR_|Timeout/i.test(error.message);
        if (attempt === 1 && network && Date.now() - tried < 35_000) {
          progress('step', 'The website did not answer, trying once more');
          continue;
        }
        throw visitorError(network
          ? 'That website is not responding right now. It may be slow or blocking automated visits. Please try again in a few minutes.'
          : 'We could not open that website. Check the address and try again.',
        { review: true, reason: network ? 'site not responding' : 'site would not open', kind: network ? 'timeout' : 'unreachable' });
      }
    }
    if (home.status >= 400) {
      const s = home.status;
      const [message, reason] = s === 404 || s === 410
        ? [`That website has no home page (error ${s}). Check the address.`, `page not found (HTTP ${s})`]
        : s >= 500
          ? [`That website has a server problem right now (error ${s}), so we cannot score it. Please try again later.`, `server error (HTTP ${s})`]
          : [`That website blocked our check (error ${s}), so we cannot score it automatically.`, `site blocked automated check (HTTP ${s})`];
      throw visitorError(message, { review: true, reason, kind: 'http', status: s, guard: guardOf(home), preview: home.shot });
    }

    progress('step', 'Watching what loads before the visitor agrees to anything');
    // Snapshot before visiting other pages: this is what loads with no consent given.
    context.off('request', record);
    const firstLoad = [...requests];
    const cookies = await context.cookies();

    const trackerNames = [...new Set(firstLoad.filter(isTracker).map((r) => new URL(r).hostname))];
    const cookieNames = trackingCookies(cookies);
    progress('found', home.url.startsWith('https:') ? 'Connection is secured with HTTPS' : 'The site does not use HTTPS', home.url.startsWith('https:') ? 'good' : 'bad');
    const named = namesOf(firstLoad);
    if (named.length) progress('found', `${named.slice(0, 3).join(', ')}${named.length > 3 ? ` and ${named.length - 3} more` : ''} loaded before consent`, 'bad');
    else if (trackerNames.length) progress('found', `${trackerNames.length} tracking services loaded before consent`, 'bad');
    if (cookieNames.length) progress('found', `${cookieNames.length} tracking cookie${cookieNames.length === 1 ? '' : 's'} set before consent (${cookieNames.slice(0, 3).join(', ')})`, 'bad');
    if (!trackerNames.length && !cookieNames.length) progress('found', 'No common trackers on first load', 'good');
    const tracked = trackerNames.length || cookieNames.length;
    if (home.banner) progress('found', 'A cookie banner is shown', 'good');
    // Watched while the other pages are read, so that it costs little time. What counts as "before consent"
    // was noted above and does not change.
    const late = tracked && home.left ? lateBanner(home.left) : home.left?.close().catch(() => {});
    const personalForms = home.forms.length;
    if (personalForms) progress('found', `${personalForms} form${personalForms === 1 ? '' : 's'} collect${personalForms === 1 ? 's' : ''} personal data`, 'info');
    if (home.forms.some((f) => f.sensitive?.length)) progress('found', 'A form asks for sensitive data (ID, bank or birth date)', 'bad');

    const origin = new URL(home.url).origin;
    const targets = pickLinks(home.links, origin);
    const guessed = !targets.privacy;
    if (guessed) {
      progress('found', 'No privacy policy link on the home page', 'bad');
      targets.privacy = `${origin}/privacy-policy`;
    }

    progress('step', 'Reading the privacy policy, contact and request pages');
    const around = lookAround(context, home.url).catch(() => ({}));
    const LABELS = { privacy: 'privacy policy', contact: 'contact page', cookies: 'cookie policy', rights: 'data request page' };
    const started = Date.now();
    const pages = {};
    let pending = Object.entries(targets).slice(0, MAX_EXTRA_PAGES);
    // Load the other pages together, and give slow ones a second chance while time allows.
    for (let attempt = 1; attempt <= 2 && pending.length; attempt += 1) {
      if (attempt === 2) progress('step', 'Some pages were slow, trying them again');
      const failed = [];
      await Promise.all(pending.map(async ([kind, href]) => {
        try {
          const result = await visit(context, href, { timeout: PAGE_TIMEOUT_MS, loadWait: PAGE_TIMEOUT_MS, settle: 1000 });
          // Not there is an answer. Refused, or a server problem, is not: the page may well exist.
          if ([404, 410].includes(result.status) || (result.status < 400 && isErrorPage(result))) return;
          if (result.status >= 400) { if (kind !== 'privacy' || !guessed) failed.push([kind, href]); return; }
          // A short page is fine. A page whose HTML never finished arriving is not.
          if (result.robotCheck || (!result.ready && result.text.length < 200)) failed.push([kind, href]);
          else {
            pages[kind] = result;
            progress('found', `Read the ${LABELS[kind]} (${result.text.split(/\s+/).length.toLocaleString('en-IN')} words)`, 'good');
          }
        } catch {
          failed.push([kind, href]);
        }
      }));
      pending = failed;
      if (Date.now() - started > PAGE_TIMEOUT_MS * 1.5) break;
    }
    const unloaded = pending.map(([kind]) => kind);
    delete home.left;
    if (tracked && !home.banner) {
      home.banner = await late || null;
      progress('found', home.banner ? 'A cookie banner is shown, some seconds after the page opens' : 'No cookie banner seen, yet tracking runs', home.banner ? 'info' : 'bad');
    }
    progress('step', 'Scoring against the DPDP Act and Rules');

    const result = evaluate({ requestedUrl: url.href, home, pages, unloaded, requests: firstLoad, cookies });
    try {
      if (home.tech) result.tech = techOf({ page: home.tech, home, requests: firstLoad, cookies, facts: result.facts, side: await around });
    } catch (error) { console.error('Technology scan:', error.message.split('\n')[0]); }
    result.durationSec = Math.round((Date.now() - scanStarted) / 1000);
    return result;
  } finally {
    clearTimeout(timer);
    await context.close().catch(() => {});
  }
}
