// סט נעים — open a menu the way a phone does. Many menu sites (Tabit and most QR menus) send an empty page and load the
// dishes afterwards, so reading the raw page finds nothing. This opens it in a real browser, waits, scrolls and reads.
// Only what any visitor sees: no logins, no accounts, no stealth. A site that refuses visitors stays closed.
import { menuSignals, WHO } from './menu.js';

const MENU_WORD = /תפריט|menu/i;
const CLOSED = /(אנחנו|המסעדה|הסניף) סגור(ים|ה)?|סגורים כרגע|we are (currently )?closed/i;
let lib;

async function launch() {
  lib ??= Promise.all([import('puppeteer-core'), process.env.CHROME_PATH ? null : import('@sparticuz/chromium')]);
  const [{ default: puppeteer }, chromium] = await lib;
  const c = chromium?.default;
  if (c) c.setGraphicsMode = false;
  const extra = ['--lang=he-IL', '--disable-dev-shm-usage'];
  const env = Object.fromEntries(['PATH', 'HOME', 'LD_LIBRARY_PATH', 'FONTCONFIG_PATH', 'TMPDIR'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  const executablePath = c ? await c.executablePath() : process.env.CHROME_PATH; // sets the library path, so it comes before env is read
  if (process.env.LD_LIBRARY_PATH) env.LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH;
  if (process.env.FONTCONFIG_PATH) env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH;
  return puppeteer.launch({
    args: c ? await puppeteer.defaultArgs({ args: [...c.args, ...extra], headless: 'shell' }) : ['--no-sandbox', ...extra],
    executablePath, headless: 'shell', env, // the browser never sees the server's keys
    defaultViewport: { width: 412, height: 900, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true },
  });
}

const readLines = async (page) => {
  const out = [];
  for (const f of page.frames().filter((x) => !/recaptcha|google|facebook|youtube/.test(x.url())).slice(0, 6)) {
    let t = '';
    try { t = await f.evaluate(() => document.body?.innerText || ''); } catch { continue; } // the frame went away
    out.push(...t.split('\n').map((x) => x.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()).filter((x) => x && x.length < 600 && !/function\s*\(|=>\s*\{/.test(x)));
  }
  return out;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Wait until the page shows prices and stops changing, or the time is up. */
async function settle(page, ms, net) {
  const end = Date.now() + ms;
  let last = -1, still = 0, lines = [];
  while (Date.now() < end) {
    lines = await readLines(page);
    const n = lines.join('').length;
    still = n === last ? still + 1 : 0;
    last = n;
    const quiet = net.open <= 0 && Date.now() - net.at > 1500; // nothing is still loading
    const enough = menuSignals(lines.join('\n')) >= 6;
    if (still >= 2 && (enough || (quiet && still >= (n > 600 ? 5 : 9)))) break;
    await sleep(400);
  }
  return lines;
}

/** Scroll to the end, collecting text on the way: long menus load (and unload) dishes as you scroll. */
async function scrollRead(page, first, ms) {
  const seen = new Map(first.map((l, i) => [l, i]));
  const all = [...first];
  const end = Date.now() + ms;
  for (let i = 0; i < 40 && Date.now() < end; i++) {
    const done = await page.evaluate(() => {
      const els = [document.scrollingElement, ...document.querySelectorAll('main,section,div,ion-content,ul')].filter((e) => e && e.scrollHeight > e.clientHeight + 200 && e.clientHeight > 300 && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY)));
      const el = els.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
      if (!el) return true;
      const before = el.scrollTop;
      el.scrollTop = before + el.clientHeight * 0.7;
      return el.scrollTop <= before + 2;
    }).catch(() => true);
    await sleep(done ? 500 : 220);
    let fresh = 0;
    for (const l of await readLines(page)) if (!seen.has(l)) { seen.set(l, all.length); all.push(l); fresh++; }
    if (done && !fresh) break;
  }
  return all;
}

/** Runs in the page: where a person looking for the menu would tap next (by finger position: icons often listen on a parent). */
function findTap(tapped) {
  const NEVER = /תשלום|לתשלום|שלם|הוסף|הוספה|שלח|התחבר|הרשמה|כניסה|נגישות|פתיחת|סגירת|סגור|pay|checkout|cart|add|login|sign|register|close|toggle/i;
  const picker = /בחירת (מסעדה|סניף)|בחרו (מסעדה|סניף)|בחר (מסעדה|סניף)|(choose|select) (a )?(branch|restaurant|location)/i;
  const head = [...document.querySelectorAll('h1,h2,h3,div,span,p')].find((e) => e.getClientRects().length && picker.test(e.innerText || '') && (e.innerText || '').length < 40);
  const headY = head ? head.getBoundingClientRect().bottom : 0;
  let best = null;
  for (const e of document.querySelectorAll('button,[role=button],[aria-label],[onclick],a,img,div,span,p,h2,h3,h4')) {
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ');
    const t = [e.getAttribute('aria-label'), e.getAttribute('alt'), own].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 45 || tapped.includes(t) || NEVER.test(t)) continue;
    const r = e.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (r.width < 8 || r.height < 8 || x < 0 || x > innerWidth || y < 0 || y > innerHeight || getComputedStyle(e).visibility === 'hidden') continue;
    const top = document.elementFromPoint(x, y);
    if (!top || !(top === e || e.contains(top) || top.contains(e))) continue; // covered by a dialog
    let score = 0;
    if (/תפריט|\bmenu\b/i.test(t)) score = (/צפי|צפה|לתפריט|view|see|our/i.test(t) ? 9 : 7) - (t.toLowerCase() === 'menu' ? 6 : 0);
    else if (head && y > headY && /[א-תa-z]{3}/i.test(t) && !/חיפוש|search|phone|טלפון|^בחי?ר/i.test(t)) score = 8 - y / 1000;
    else if (/ישיבה במקום|במסעדה|eat ?in|dine ?in/i.test(t)) score = 6;
    else if (/איסוף עצמי|איסוף|take ?-?away|pick ?-?up/i.test(t)) score = 5;
    else if (/הזמן ושב|להזמנה|הזמינו|הזמנה אונליין|order (now|online)/i.test(t)) score = 3;
    else if (/^(אישור|הבנתי|המשך|ok|continue|got it)$/i.test(t)) score = 2;
    if (score && e.matches('button,[role=button],a')) score += 0.5;
    if (score > 0 && (!best || score > best.score)) best = { score, x, y, t };
  }
  return best;
}

/**
 * Open the page and read it. `allowed(url)` says whether a request may go out (no private networks).
 * Returns { text, title, url } — or { follow } (a link to the menu itself), or { shots } when the menu is a picture.
 */
export async function renderMenu(raw, allowed) {
  const t0 = Date.now();
  const browser = await launch();
  try {
    const page = await browser.newPage();
    // the real engine and version (menu apps choose their layout by it), followed by who we are — the way search engines sign
    const ver = (await browser.version()).match(/\d+/)?.[0] || '150';
    await page.setUserAgent({ userAgent: `Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${ver}.0.0.0 Mobile Safari/537.36 (${WHO})` });
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'he-IL,he;q=0.9,en;q=0.6' });
    const net = { open: 0, at: Date.now() };
    const wait = (r) => /^(document|script|xhr|fetch|stylesheet)$/.test(r.resourceType());
    page.on('request', (r) => { if (wait(r)) { net.open++; net.at = Date.now(); } });
    for (const e of ['requestfinished', 'requestfailed']) page.on(e, (r) => { if (wait(r)) { net.open--; net.at = Date.now(); } });
    await page.setRequestInterception(true);
    page.on('request', async (r) => {
      try {
        if (r.resourceType() === 'media' || /mixpanel|googletagmanager|google-analytics|doubleclick|googleadservices|facebook\.net|hotjar|clarity\.ms|nagich/.test(r.url())) return await r.abort();
        if (/^(data|blob):/.test(r.url())) return await r.continue();
        return (await allowed(r.url())) ? await r.continue() : await r.abort();
      } catch { /* the page moved on */ }
    });
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    let popup = '';
    page.on('popup', async (p) => { popup = p?.url() || ''; await p?.close().catch(() => {}); });
    const res = await page.goto(raw, { waitUntil: 'domcontentloaded', timeout: 20_000 });
    if (res && (/challenge|captcha/i.test(`${res.headers()['x-amzn-waf-action']} ${res.headers()['cf-mitigated']}`) || [401, 403, 429].includes(res.status()))) return { error: 'blocked', status: res.status() };
    let lines = await settle(page, 14_000, net);

    if (menuSignals(lines.join('\n')) < 6) {
      // a home page or a welcome screen: a link or a button that says "menu"
      const link = await page.evaluate((src) => {
        const re = new RegExp(src, 'i');
        const as = [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, t: `${a.innerText || ''} ${a.getAttribute('aria-label') || ''} ${a.querySelector('img')?.alt || ''}`.trim() }));
        const here = location.href.split('#')[0];
        const ok = as.filter((a) => /^https?:/.test(a.href) && a.href.split('#')[0] !== here && a.t.length < 40 && (re.test(a.t) || /\/(menu|תפריט|%D7%AA%D7%A4%D7%A8%D7%99%D7%98)/i.test(a.href)));
        return (ok.find((a) => /\.pdf($|\?)/i.test(a.href)) || ok[0])?.href || '';
      }, MENU_WORD.source).catch(() => '');
      if (link) return { follow: link };
      // welcome screens: "view the menu", or "pickup" / "choose a branch" on the way to it. Tapping these only opens the
      // list of dishes; anything that orders, pays, adds to a cart or signs in is never tapped.
      const tapped = [];
      while (tapped.length < 4 && Date.now() - t0 < 40_000 && menuSignals(lines.join('\n')) < 6) {
        const spot = await page.evaluate(findTap, tapped).catch(() => null);
        if (!spot) break;
        tapped.push(spot.t);
        const before = page.url();
        await page.mouse.click(spot.x, spot.y).catch(() => {});
        await sleep(700);
        if (popup) return { follow: popup };
        lines = await settle(page, page.url() === before ? 8000 : 12_000, net);
      }
    }

    lines = await scrollRead(page, lines, 12_000);
    const text = lines.join('\n');
    const title = await page.title().catch(() => '');
    if (menuSignals(text) >= 4) return { text: text.slice(0, 40_000), title, url: page.url() };

    const closed = lines.find((l) => CLOSED.test(l));
    if (closed && text.length < 1500) return { error: 'closed', title, detail: closed.slice(0, 120) };

    // no prices in the text: the menu is probably a picture, so look at the page the way a person does
    await page.evaluate(() => scrollTo(0, 0)).catch(() => {});
    const h = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => 900);
    const shots = [];
    for (let y = 0; y < Math.min(h, 7200) && shots.length < 3; y += 2400) {
      shots.push(await page.screenshot({ type: 'jpeg', quality: 72, encoding: 'base64', captureBeyondViewport: true, clip: { x: 0, y, width: 412, height: Math.min(2400, h - y) } }));
    }
    return { shots, text: text.slice(0, 8000), title, url: page.url() };
  } finally { await browser.close().catch(() => {}); }
}
