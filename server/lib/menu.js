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
    for (const p of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|table|t$|step$|locale$)/i.test(p)) x.searchParams.delete(p);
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

export async function safeUrl(raw) {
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

/** How much a text looks like a menu: the number of prices in it. */
export function menuSignals(text) {
  const t = String(text || '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ');
  const marked = (t.match(/(?:₪|NIS|ILS)\s?\d{1,4}|\d{1,3}(?:[.,]\d{1,2})?\s?(?:₪|ש[״"'׳]{0,2}ח(?![א-ת])|שקל|NIS|ILS)|"price"\s*:\s*"?\d/gi) || []).length;
  // menus that print bare numbers: a line that is only a price, or a dish that ends with one
  const bare = (t.match(/^(?:\/\/\s*)?\d{2,3}(?:\s*[\/|]\s*\d{2,3})?$|[א-ת"')]\s*(?:\/\/|\||[-–—])\s*\d{2,3}$/gm) || []).length;
  return Math.max(marked, bare);
}

/** Dishes inside a page's embedded data (delivery sites ship the whole menu this way, deep in a large blob): "name — description — ₪price". */
export function dishLines(blocks) {
  const found = new Map();
  let steps = 0;
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 30 || ++steps > 400_000 || found.size >= 300) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
    const name = [o.name, o.title, o.item_name].find((x) => typeof x === 'string' && x.trim());
    let price = [o.price, o.base_price, o.baseprice, o.basePrice, o.unit_price, o.offers?.price, Array.isArray(o.offers) ? o.offers[0]?.price : null].find((x) => x !== null && x !== undefined && x !== '');
    if (price && typeof price === 'object') price = price.amount ?? price.value;
    price = Number(price);
    if (name && name.length < 90 && price > 0) {
      const key = name.trim();
      if (!found.has(key)) found.set(key, { price, desc: typeof o.description === 'string' ? o.description.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110) : '' });
    }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !/option|modifier|topping|extra|variant|tax|deliver|discount|image/i.test(k)) walk(v, depth + 1);
  };
  for (const b of blocks) { if (b.length > 6_000_000) continue; try { walk(JSON.parse(b), 0); } catch { /* not plain JSON */ } }
  const list = [...found];
  const cents = list.length > 2 && list.every(([, d]) => Number.isInteger(d.price)) && list.filter(([, d]) => d.price >= 500).length > list.length * 0.7; // prices kept in agorot
  return list.map(([n, d]) => `${n}${d.desc ? ` — ${d.desc}` : ''} — ₪${Math.round(cents ? d.price / 100 : d.price)}`);
}

/** Visible text of a page, plus the data blocks many menu sites embed (JSON-LD, Next.js data). */
export function pageText(html) {
  const blocks = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/(?:ld\+)?json["'][^>]*>([\s\S]*?)<\/script>/gi)) blocks.push(m[1]);
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  const og = (html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i) || [])[1] || '';
  const text = html.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|td|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;|&gt;/g, ' ')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const dishes = dishLines(blocks);
  if (dishes.length >= 5) return { title: `${og} ${title}`.replace(/\s+/g, ' ').trim().slice(0, 120), text: text.slice(0, 6000), data: dishes.join('\n').slice(0, 40000) };
  const data = blocks.join('\n').replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\s+/g, ' ');
  return { title: `${og} ${title}`.replace(/\s+/g, ' ').trim().slice(0, 120), text: text.slice(0, 30000), data: data.slice(0, 30000) };
}

// says who it is, in the plain fetch and in the browser alike: no posing as an iPhone. A site that still refuses stays closed
export const WHO = 'compatible; SetNaim/1.0; menu reader opened by a diner; +https://dvir1998.github.io/boneh-guf/';
export const UA = `Mozilla/5.0 (${WHO})`;

/** Fetch what a menu link points at: an image or PDF (read by the model as is), or a page (its text). */
export async function fetchMenu(raw) {
  let u = await safeUrl(raw);
  if (!u) return { error: 'url' };
  for (let hop = 0; hop < 4; hop++) {
    let r;
    try {
      r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(9000), headers: { 'User-Agent': UA, 'Accept-Language': 'he-IL,he;q=0.9,en;q=0.6' } });
    } catch { return { error: 'fetch' }; }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      u = await safeUrl(new URL(r.headers.get('location'), u).href);
      if (!u) return { error: 'url' };
      continue;
    }
    if (/challenge|captcha/i.test(`${r.headers.get('x-amzn-waf-action')} ${r.headers.get('cf-mitigated')}`)) return { error: 'blocked', status: r.status };
    if (!r.ok) return { error: [401, 403, 429].includes(r.status) ? 'blocked' : 'fetch', status: r.status };
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const len = Number(r.headers.get('content-length') || 0);
    if (len > 8_000_000) return { error: 'big' };
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 8_000_000) return { error: 'big' };
    if (type === 'application/pdf' || buf.subarray(0, 4).toString() === '%PDF') return { kind: 'pdf', mime: 'application/pdf', b64: buf.toString('base64'), url: u.href };
    if (/^image\/(jpeg|png|webp)$/.test(type)) return { kind: 'image', mime: type, b64: buf.toString('base64'), url: u.href };
    if (type.includes('html') || type.startsWith('text/') || !type) {
      const html = buf.toString('utf8');
      const page = pageText(html);
      return { kind: 'text', ...page, url: u.href, link: menuLink(html, u.href) };
    }
    return { error: 'type' };
  }
  return { error: 'fetch' };
}

/** The link that says "menu" on a restaurant's home page (a PDF first). */
export function menuLink(html, base) {
  const here = base.split('#')[0], out = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]{0,400}?)<\/a>/gi)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), base); } catch { continue; }
    const t = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/^https?:$/.test(u.protocol) || u.href.split('#')[0] === here || t.length > 40) continue;
    if (/תפריט|\bmenu\b/i.test(t) || /\/(menu|תפריט)(\/|$|[.?])/i.test(decodeURIComponentSafe(u.pathname))) out.push(u.href);
  }
  return out.find((x) => /\.pdf($|\?)/i.test(x)) || out[0] || '';
}
const decodeURIComponentSafe = (x) => { try { return decodeURIComponent(x); } catch { return x; } };

/** Open a menu link, whatever it is: a file, a ready page, a page that loads its dishes later, or a page whose menu is a picture. */
export async function openMenu(raw, render) {
  let first = await fetchMenu(raw);
  if (first.error && first.error !== 'fetch') return first;
  if (first.kind && first.kind !== 'text') return first;
  const score = (x) => (x?.kind === 'text' ? menuSignals(`${x.text}\n${x.data}`) : 0);
  // a handful of prices is often only the "most popular" strip of a longer menu: enough only when there are many
  if (score(first) >= 12) return first;
  if (first.link) { // a home page that links to its menu
    const next = await fetchMenu(first.link);
    if (next.kind && next.kind !== 'text') return next;
    if (next.kind === 'text') { if (score(next) >= 12) return next; if (score(next) >= score(first)) first = next; }
  }
  const hosts = new Map(); // one DNS check per host
  const allowed = (x) => { let h; try { h = new URL(x).host; } catch { return Promise.resolve(false); } if (!hosts.has(h)) hosts.set(h, safeUrl(x).then(Boolean, () => false)); return hosts.get(h); };
  let url = first.url || raw, r = null;
  for (let hop = 0; hop < 2; hop++) {
    try { r = await render(url, allowed); } catch (e) { console.warn('render', e?.message); r = null; break; }
    if (!r.follow) break;
    const next = await fetchMenu(r.follow);
    if (next.kind && next.kind !== 'text') return next;
    if (next.kind === 'text' && menuSignals(`${next.text}\n${next.data}`) >= 6) return next;
    if (next.error && next.error !== 'fetch') break;
    url = next.url || r.follow; r = null;
  }
  if (r?.text && !r.shots) { const got = { kind: 'text', title: r.title, text: r.text, data: '', url: r.url }; return score(first) > score(got) ? first : got; }
  if (score(first) >= 6) return first;
  if (r?.shots?.length) return { kind: 'shots', shots: r.shots, text: r.text, title: r.title, url: r.url };
  if (r?.error) return r;
  if (first.kind === 'text' && first.text.length + first.data.length >= 250) return first;
  return { error: first.error || 'spa', url, title: first.title || '' };
}
