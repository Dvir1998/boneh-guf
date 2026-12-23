// סט נעים — restaurant menus: read a menu (photos, a PDF, or the page behind a table's QR code), estimate each dish,
// and turn "what I ordered" into the same item list a plate photo gives. Prompts, schemas, validation and a safe fetch.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';

const NUM = { type: 'NUMBER' };

export const MENU_PROMPT = `You read restaurant menus for an Israeli fitness app (menus are usually in Hebrew, sometimes English).
Return JSON only, in the given schema. All user-facing text in short, natural Hebrew (keep a dish's own name as printed).
1. If this is not a food or drink menu, set not_menu=true and return no dishes.
2. restaurant_he: the restaurant's name if it appears, else empty. cuisine_he: 1–3 words (e.g. "המבורגרים", "איטלקי", "סושי").
3. List every dish, side and drink you can read, in menu order, max 120. For each: name_he as printed; section_he (the menu heading it is under, e.g. "עיקריות", "תוספות", "שתייה"); desc_he: what it contains, max 70 characters; price in shekels (0 if not shown); grams: the weight the menu states for it (e.g. "300 גרם"), else 0. If one line offers variants (e.g. "קולה / קולה זירו", "קטן / גדול"), list each variant as its own dish.
4. Estimate nutrition for ONE serving as an Israeli restaurant actually serves it: restaurant portions are bigger and use more oil, butter and sauce than home cooking. Include what the description says comes with the dish (e.g. a burger "with fries" includes the fries). Count only the dish itself for side and drink lines.
   Reference points for Israeli restaurants (use them, don't undershoot): a burger patty's menu weight is raw — 250 g raw beef ≈ 510 kcal once grilled (fat and water cook out); burger bun / brioche ≈ 250–300; side of fries 200 g ≈ 550; schnitzel 200 g ≈ 550 plus frying oil; Caesar dressing 2 tbsp ≈ 150; restaurant pasta plate ≈ 800–1100; tahini/aioli 2 tbsp ≈ 180; pint of beer 500 ml ≈ 210; regular cola 330 ml ≈ 140, zero ≈ 1.
5. kcal_stated=true only when the menu itself prints the calories of that dish; then use the printed number. Otherwise false.
6. includes_he: up to 3 short words for things served with it that change calories (e.g. "צ'יפס", "לחמנייה", "רוטב"). Empty if none.
Never invent dishes that are not on the menu. If a page is cut off, list only what is readable.`;

export const MENU_SCHEMA = {
  type: 'OBJECT',
  properties: {
    not_menu: { type: 'BOOLEAN' }, restaurant_he: { type: 'STRING' }, cuisine_he: { type: 'STRING' },
    dishes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      name_he: { type: 'STRING' }, section_he: { type: 'STRING' }, desc_he: { type: 'STRING' }, price: NUM, grams: NUM,
      kcal: NUM, protein: NUM, carbs: NUM, fat: NUM, kcal_stated: { type: 'BOOLEAN' },
      includes_he: { type: 'ARRAY', items: { type: 'STRING' } },
    }, required: ['name_he', 'section_he', 'desc_he', 'price', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'kcal_stated'] } },
  },
  required: ['not_menu', 'restaurant_he', 'cuisine_he', 'dishes'],
};

const num = (v, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 10) / 10)) : 0; };
const str = (v, max = 80) => (typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Never trust model output: bounded numbers, short strings, no duplicates, macros that add up. */
export function cleanMenu(r) {
  const seen = new Set();
  const dishes = [];
  for (const d of Array.isArray(r?.dishes) ? r.dishes : []) {
    const name = str(d?.name_he, 60);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    let p = num(d?.protein, 250), c = num(d?.carbs, 400), f = num(d?.fat, 250);
    let kcal = num(d?.kcal, 4000);
    const fromMacros = p * 4 + c * 4 + f * 9;
    if (!kcal && fromMacros) kcal = Math.round(fromMacros);
    if (kcal && fromMacros > kcal * 1.6) { const k = kcal / fromMacros; p = num(p * k, 250); c = num(c * k, 400); f = num(f * k, 250); }
    dishes.push({
      name, section: str(d?.section_he, 30), desc: str(d?.desc_he, 90), price: num(d?.price, 2000), grams: num(d?.grams, 3000),
      kcal: Math.round(kcal), p, c, f, stated: !!d?.kcal_stated,
      inc: (Array.isArray(d?.includes_he) ? d.includes_he : []).map((x) => str(x, 20)).filter(Boolean).slice(0, 3),
    });
    if (dishes.length >= 150) break;
  }
  return { notMenu: !!r?.not_menu || !dishes.length, name: str(r?.restaurant_he, 50), cuisine: str(r?.cuisine_he, 30), dishes };
}

/** Two reads of the same menu (different pages, different people) become one: by dish name, the newer read wins. */
export function mergeMenus(old, add) {
  if (!old?.dishes?.length) return add;
  const by = new Map(old.dishes.map((d) => [d.name.toLowerCase(), d]));
  for (const d of add.dishes) by.set(d.name.toLowerCase(), d);
  return { ...old, ...add, name: add.name || old.name, cuisine: add.cuisine || old.cuisine, dishes: [...by.values()].slice(0, 200) };
}

/** Stable keys for the shared menu cache: a menu link, or a restaurant name. Hebrew letters stay readable. */
export function nameKey(name) {
  const s = String(name || '').toLowerCase().replace(/["'׳״`]/g, '').replace(/[^a-z0-9\u0590-\u05ff]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return s.length >= 2 ? `name:${s}` : '';
}
export function urlKey(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    for (const p of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|table|t$)/i.test(p)) x.searchParams.delete(p);
    return `url:${createHash('sha256').update(x.host.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search).digest('hex').slice(0, 32)}`;
  } catch { return ''; }
}

/** The meal: what the person ordered, the menu lines it refers to, and (optionally) a photo of what arrived. */
export function orderPrompt({ restaurant, dishes, note, hasPhoto }) {
  const lines = (dishes || []).slice(0, 12).map((d) => `- ${d.qty > 1 ? `${d.qty} × ` : ''}${d.name}${d.desc ? ` — ${d.desc}` : ''}${d.grams ? ` (${d.grams} g per menu)` : ''}${d.kcal ? ` [menu-read estimate ${d.kcal} kcal per serving${d.stated ? ', printed on the menu' : ''}]` : ''}`).join('\n');
  return `You are a registered dietitian logging ONE restaurant meal for an Israeli fitness app. Return JSON only, in the given schema. All user-facing text in short, natural Hebrew.
${restaurant ? `Restaurant: ${restaurant}\n` : ''}${lines ? `Dishes the person picked from the menu:\n${lines}\n` : ''}${note ? `What the person says they had (follow it: sides, drinks, sizes, changes, how much they ate): ${note}\n` : ''}${hasPhoto ? 'The photo shows the food that actually arrived: use it to judge the amounts.\n' : ''}
Rules:
1. Split the meal into its components as the person would log them: each dish, each side (fries, rice, bread), each sauce that matters, each drink. Max 10 items. Quantities ("2 × ") mean separate servings: one item with the total grams.
2. Estimate grams and nutrition as Israeli restaurants serve it: bigger portions and more oil, butter and sauce than at home. A printed calorie number on the menu wins over your estimate. Fries side ~180–250 g; a can of soda 330 ml; a "large" drink ~500 ml; diet/zero drinks ~0 kcal. Reference points for Israeli restaurants (use them, don't undershoot): a burger patty's menu weight is raw — 250 g raw beef ≈ 510 kcal once grilled (fat and water cook out); burger bun / brioche ≈ 250–300; side of fries 200 g ≈ 550; schnitzel 200 g ≈ 550 plus frying oil; Caesar dressing 2 tbsp ≈ 150; restaurant pasta plate ≈ 800–1100; tahini/aioli 2 tbsp ≈ 180; pint of beer 500 ml ≈ 210; regular cola 330 ml ≈ 140, zero ≈ 1.
3. If the person ate only part ("חצי", "השארתי"), scale it down.
4. Ask up to 3 multiple-choice questions, only the ones that change the total the most and that their words don't already answer (portion size, regular vs zero drink, sauce, bread, sharing). Each option adjusts: "scale" multiplies item indexes (0-based), and/or extra_* adds a component. The first option is your best guess; use factor 1 and extras 0 for "no change".
5. For each item give up to 2 alternatives it could plausibly be instead, with nutrition for the SAME grams (e.g. צ'יפס → בטטה צ'יפס). Empty when certain.
6. dish_he: a short title for the meal (e.g. "המבורגר עם צ'יפס"). note_he: one short practical sentence, or empty. not_food=true only if nothing here is food or drink.
Set confidence "low" where the amount is a real guess.`;
}

// ---------- reading a menu link safely (the link comes from a QR code anyone could print) ----------

function privateIp(ip) {
  if (isIP(ip) === 6) {
    const s = ip.toLowerCase();
    if (s === '::1' || s === '::' || s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe80')) return true;
    const m = s.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateIp(m[1]) : false;
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function safeUrl(raw) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !['80', '443'].includes(u.port)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!host.includes('.') && isIP(host) === 0) return null;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  return u;
}

/** Visible text of a page, plus the data blocks many menu sites embed (JSON-LD, Next.js data). */
export function pageText(html) {
  const blocks = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/(?:ld\+)?json["'][^>]*>([\s\S]*?)<\/script>/gi)) blocks.push(m[1]);
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  const og = (html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i) || [])[1] || '';
  const text = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|td|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;|&gt;/g, ' ')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const data = blocks.join('\n').replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\s+/g, ' ');
  return { title: `${og} ${title}`.replace(/\s+/g, ' ').trim().slice(0, 120), text: text.slice(0, 30000), data: data.slice(0, 30000) };
}

/** Fetch what a menu link points at: an image or PDF (read by the model as is), or a page (its text). */
export async function fetchMenu(raw) {
  let u = await safeUrl(raw);
  if (!u) return { error: 'url' };
  for (let hop = 0; hop < 4; hop++) {
    let r;
    try {
      r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Accept-Language': 'he-IL,he;q=0.9,en;q=0.6' } });
    } catch { return { error: 'fetch' }; }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      u = await safeUrl(new URL(r.headers.get('location'), u).href);
      if (!u) return { error: 'url' };
      continue;
    }
    if (!r.ok) return { error: 'fetch', status: r.status };
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const len = Number(r.headers.get('content-length') || 0);
    if (len > 8_000_000) return { error: 'big' };
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 8_000_000) return { error: 'big' };
    if (type === 'application/pdf' || buf.subarray(0, 4).toString() === '%PDF') return { kind: 'pdf', mime: 'application/pdf', b64: buf.toString('base64'), url: u.href };
    if (/^image\/(jpeg|png|webp)$/.test(type)) return { kind: 'image', mime: type, b64: buf.toString('base64'), url: u.href };
    if (type.includes('html') || type.startsWith('text/') || !type) {
      const page = pageText(buf.toString('utf8'));
      if (page.text.length + page.data.length < 250) return { error: 'spa', url: u.href, title: page.title };
      return { kind: 'text', ...page, url: u.href };
    }
    return { error: 'type' };
  }
  return { error: 'fetch' };
}
