// סט נעים — food photo analysis. The Gemini key lives only here (env GEMINI_API_KEY), never in the app.
import { bump, ipKey, rpc, sbReady } from '../lib/sb.js';
import { MENU_PROMPT, MENU_SCHEMA, cleanMenu, mergeMenus, nameKey, urlKey, orderPrompt, openMenu } from '../lib/menu.js';

const ORIGINS = new Set(['https://dvir1998.github.io', 'http://localhost:4173', 'http://localhost:5173']);
const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_B64 = 1_600_000; // ~1.2 MB image; the app sends ~150 KB
// the key was first saved in Vercel as GEMINI_API_KE (a typo, and secret names are locked) — accept both
const API_KEY = () => process.env.GEMINI_API_KEY || process.env.GEMINI_API_KE;
const PER_IP_HOUR = Number(process.env.PER_IP_HOUR || 40);
// durable daily ceilings (Supabase counters): whole app, and per network. Generous per IP because a gym's Wi-Fi
// or a mobile carrier puts many people behind one address.
const AI_DAY = Number(process.env.AI_DAY_CAP || 1500);
const IP_DAY = Number(process.env.PER_IP_DAY || 120);

const hits = new Map(); // best effort per warm instance; the hard ceiling is the Google project quota
function limited(ip) {
  const now = Date.now(), hour = 3600_000;
  const list = (hits.get(ip) || []).filter((t) => now - t < hour);
  if (list.length >= PER_IP_HOUR) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

const PROMPT = `You are a registered dietitian estimating the nutrition of ONE meal photo for an Israeli fitness app.
Return JSON only, in the given schema. All user-facing text in natural, short Hebrew.
1. If the photo shows no food or drink, set not_food=true and return empty items/questions.
2. List each visible component separately (e.g. "אורז לבן", "חזה עוף בגריל", "סלט ירקות", "טחינה"). Recognise Israeli/Middle-Eastern dishes (שקשוקה, שניצל, חומוס, פתיתים, סביח, מג'דרה, בורקס…). Max 10 items.
3. Estimate grams from visual cues: a dinner plate is ~26 cm, a fork ~19 cm, a pita ~60–80 g. Use standard nutrition values for the cooked food as shown. Include typical cooking oil in the item when it is clearly fried or glossy.
4. Ask up to 3 multiple-choice questions, only the ones that change the calorie total the most (hidden oil, portion size, sauce/dressing, type of milk/bread, sugar in drink). Skip a question if the photo already answers it. Each question has 2–4 options. Each option says how to adjust: "scale" multiplies the grams of item indexes (0-based), and/or extra_* adds a hidden component (e.g. 1 tbsp oil = 120 kcal, 14 g fat). Use factor 1 and extras 0 for "no change". The first option should be your best guess.
5. note_he: one short practical sentence (e.g. a protein tip), or empty.
6. For each item give up to 2 "alternatives": other foods it could plausibly be, judging only by the photo (e.g. אורז לבן → פתיתים, קינואה; חזה עוף → הודו, טופו), each with nutrition for the SAME grams. Empty when the item is unmistakable.
Be honest: if portion is hard to judge, say confidence "low".
If a "User note" is given, it is what the person says is really on the plate: follow it over what you see (names, amounts, cooking), and adjust the items to match.`;

const NUM = { type: 'NUMBER' };
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    not_food: { type: 'BOOLEAN' },
    dish_he: { type: 'STRING' },
    items: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      name_he: { type: 'STRING' }, grams: NUM, kcal: NUM, protein: NUM, carbs: NUM, fat: NUM,
      confidence: { type: 'STRING', enum: ['low', 'medium', 'high'] },
      alternatives: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name_he: { type: 'STRING' }, kcal: NUM, protein: NUM, carbs: NUM, fat: NUM }, required: ['name_he', 'kcal', 'protein', 'carbs', 'fat'] } },
    }, required: ['name_he', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'confidence'] } },
    questions: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      question_he: { type: 'STRING' },
      options: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        label_he: { type: 'STRING' },
        scale: { type: 'ARRAY', items: { type: 'OBJECT', properties: { item: { type: 'INTEGER' }, factor: NUM }, required: ['item', 'factor'] } },
        extra_name_he: { type: 'STRING' }, extra_kcal: NUM, extra_protein: NUM, extra_carbs: NUM, extra_fat: NUM,
      }, required: ['label_he', 'scale', 'extra_kcal', 'extra_protein', 'extra_carbs', 'extra_fat'] } },
    }, required: ['question_he', 'options'] } },
    note_he: { type: 'STRING' },
  },
  required: ['not_food', 'dish_he', 'items', 'questions', 'note_he'],
};

const LABEL_PROMPT = `You read photos of packaged foods and drinks for an Israeli fitness app (labels are usually in Hebrew).
Return JSON only, in the given schema.
1. If the photo shows no packaged product and no nutrition table, set not_product=true.
2. If a nutrition table is visible, copy the values PER 100 g or PER 100 ml exactly as printed (Hebrew: "ב-100 גרם" / "ב-100 מ״ל"; אנרגיה (קלוריות) = kcal, חלבונים = protein, פחמימות = carbs, שומנים = fat). If the table only shows per serving, convert to per 100. Set source="label".
3. If no table is visible but you recognise the exact product (brand + flavour), give its usual label values per 100 and set source="known". Otherwise give the typical values for that kind of product and set source="guess".
4. name_he: the product name as a shopper would say it, brand first (e.g. "שוופס מוגז עדין אפרסק", "במבה אסם"). Max 40 characters.
5. liquid=true for drinks. package_size: the net quantity in g or ml printed on the pack (e.g. 330 for a can), or 0 if not visible. barcode: the digits under the barcode if readable, else empty.
6. If the pack holds separate units (cookies, balls, burgers, slices): piece_g = grams of ONE unit, only if printed (e.g. "משקל יחידה 12.5 ג'", or a serving given as a number of units); piece_count = number of units in the pack, only if printed or clearly countable. Otherwise 0. Never estimate these two.`;

const NAME_PROMPT = `You know the packaged foods and drinks sold in Israel. Given a product name (Hebrew or English, maybe with brand and size) and its barcode, return the values printed on its label PER 100 g or PER 100 ml, in the given schema.
If you know this exact product, set source="known". If you only know the kind of product, give typical values for it and set source="guess". Never invent precision you don't have.
name_he: a clean Hebrew product name, brand first, max 40 characters. liquid=true for drinks. package_size from the name if present, else 0. barcode: repeat the given barcode. not_product=true only if the name is clearly not food or drink.`;

const LABEL_SCHEMA = {
  type: 'OBJECT',
  properties: {
    not_product: { type: 'BOOLEAN' }, name_he: { type: 'STRING' },
    source: { type: 'STRING', enum: ['label', 'known', 'guess'] }, liquid: { type: 'BOOLEAN' },
    kcal: NUM, protein: NUM, carbs: NUM, fat: NUM, package_size: NUM, barcode: { type: 'STRING' }, piece_g: NUM, piece_count: NUM,
  },
  required: ['not_product', 'name_he', 'source', 'liquid', 'kcal', 'protein', 'carbs', 'fat', 'package_size', 'barcode'],
};

const num = (v, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 10) / 10)) : 0; };
const str = (v, max = 80) => (typeof v === 'string' ? v.replace(/[<>]/g, '').trim().slice(0, max) : '');

/** Never trust model output: clamp numbers, drop broken references, cap counts. */
const PROGRAM_PROMPT = `This image is a gym training program (a table, a list, a screenshot or a handwritten page), most likely in Hebrew.
Transcribe it exactly: every training day in order, and for each exercise its name as written, the number of sets and the rep range.
Keep exercise names in the original language and wording. If reps are a single number, repLo = repHi = that number. If sets are missing, use 3.
Ignore warm-ups, notes and everything that is not an exercise line. Do not invent exercises. If the image is not a training program, return notProgram=true.`;
const PROGRAM_SCHEMA = {
  type: 'OBJECT',
  properties: {
    notProgram: { type: 'BOOLEAN' },
    days: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      name: { type: 'STRING' },
      items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, sets: { type: 'NUMBER' }, repLo: { type: 'NUMBER' }, repHi: { type: 'NUMBER' } }, required: ['name', 'sets', 'repLo', 'repHi'] } },
    }, required: ['name', 'items'] } },
  },
  required: ['notProgram', 'days'],
};
/** Bounded, plain numbers and short strings only. */
export function cleanProgram(r) {
  const n = (v, lo, hi, d) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  const days = (Array.isArray(r?.days) ? r.days : []).slice(0, 7).map((d) => ({
    name: String(d?.name ?? '').slice(0, 30),
    items: (Array.isArray(d?.items) ? d.items : []).slice(0, 15).map((i) => {
      const lo = n(i?.repLo, 1, 50, 10), hi = n(i?.repHi, 1, 50, lo);
      return { name: String(i?.name ?? '').slice(0, 60), sets: n(i?.sets, 1, 10, 3), repLo: Math.min(lo, hi), repHi: Math.max(lo, hi) };
    }).filter((i) => i.name),
  })).filter((d) => d.items.length);
  return { notProgram: !!r?.notProgram || !days.length, days };
}

export function clean(r) {
  const items = (Array.isArray(r?.items) ? r.items : []).slice(0, 10).map((x) => ({
    name: str(x.name_he, 40) || 'רכיב', grams: num(x.grams, 2000), kcal: num(x.kcal, 4000), p: num(x.protein, 300), c: num(x.carbs, 500), f: num(x.fat, 300),
    confidence: ['low', 'medium', 'high'].includes(x.confidence) ? x.confidence : 'medium',
    alts: (Array.isArray(x.alternatives) ? x.alternatives : []).slice(0, 6).map((a) => ({ name: str(a?.name_he, 40), kcal: num(a?.kcal, 4000), p: num(a?.protein, 300), c: num(a?.carbs, 500), f: num(a?.fat, 300) }))
      .filter((a) => a.name && a.name !== str(x.name_he, 40) && a.kcal > 0).slice(0, 2),
  })).filter((x) => x.grams > 0 || x.kcal > 0);
  const questions = (Array.isArray(r?.questions) ? r.questions : []).slice(0, 3).map((q) => ({
    q: str(q.question_he, 90),
    options: (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o) => ({
      label: str(o.label_he, 40),
      scale: (Array.isArray(o.scale) ? o.scale : []).filter((s) => Number.isInteger(s.item) && s.item >= 0 && s.item < items.length)
        .map((s) => ({ item: s.item, factor: Math.min(4, Math.max(0, Number(s.factor) || 1)) })),
      extra: num(o.extra_kcal, 1500) > 0 ? { name: str(o.extra_name_he, 40) || 'תוספת', kcal: num(o.extra_kcal, 1500), p: num(o.extra_protein, 150), c: num(o.extra_carbs, 300), f: num(o.extra_fat, 170) } : null,
    })).filter((o) => o.label),
  })).filter((q) => q.q && q.options.length >= 2);
  return { notFood: !!r?.not_food, dish: str(r?.dish_he, 60), items, questions, note: str(r?.note_he, 160) };
}

/** A label read: per-100 values, clamped to what food can physically be (fat ≤ 100 g per 100 g, energy ≤ 900 kcal). */
export function cleanLabel(r) {
  const code = String(r?.barcode ?? '').replace(/\D/g, '');
  return {
    notProduct: !!r?.not_product, name: str(r?.name_he, 40),
    source: ['label', 'known', 'guess'].includes(r?.source) ? r.source : 'guess', liquid: !!r?.liquid,
    per100: { kcal: num(r?.kcal, 900), p: num(r?.protein, 100), c: num(r?.carbs, 100), f: num(r?.fat, 100) },
    size: num(r?.package_size, 5000), pieceG: num(r?.piece_g, 1500), pieces: num(r?.piece_count, 500), barcode: code.length >= 8 && code.length <= 14 ? code : '',
  };
}

async function callGemini(model, image, mime, hint, kind = 'plate') {
  const label = kind === 'label' || kind === 'name';
  const parts = kind === 'name'
    ? [{ text: `${NAME_PROMPT}\nProduct: ${hint}` }]
    : [{ text: (kind === 'program' ? PROGRAM_PROMPT : label ? LABEL_PROMPT : PROMPT) + (hint ? `\nUser note: ${hint}` : '') }, { inline_data: { mime_type: mime, data: image } }];
  return gem(model, parts, kind === 'program' ? PROGRAM_SCHEMA : label ? LABEL_SCHEMA : SCHEMA, kind === 'name' ? 12_000 : kind === 'program' ? 40_000 : 20_000);
}

/** One Gemini call with any parts and schema. {retry} = try the next model, {error} = upstream said no, {data} = parsed JSON. */
async function gem(model, parts, schema, timeout) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY() },
    body: JSON.stringify({ contents: [{ parts }], // low thinking: a plate needs looking, not long reasoning — ~5–10 s instead of ~35 s
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.1, thinkingConfig: { thinkingLevel: 'low' } } }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 404 || (res.status === 400 && /model/i.test(body) && !/API key/i.test(body))) return { retry: true };
    // Google's reason code (e.g. API_KEY_INVALID, SERVICE_DISABLED) is not secret and makes setup problems visible
    const reason = (body.match(/"reason":\s*"([A-Z_]+)"/) || body.match(/"status":\s*"([A-Z_]+)"/) || [])[1] || '';
    const message = (body.match(/"message":\s*"([^"]{0,160})/) || [])[1] || '';
    console.warn('gemini', model, res.status, reason, message);
    return { error: res.status, reason, message: message.replace(/AIza[0-9A-Za-z_-]+/g, '…') };
  }
  const j = await res.json();
  const text = j?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return { data: JSON.parse(text) };
}

/** Gemini's schema dialect (type: 'OBJECT') → JSON Schema (type: 'object') for the OpenAI-style gateway API. */
export function toJsonSchema(x) {
  if (Array.isArray(x)) return x.map(toJsonSchema);
  if (!x || typeof x !== 'object') return x;
  const o = {};
  for (const [k, v] of Object.entries(x)) {
    if (k === 'propertyOrdering') continue;
    o[k] = k === 'type' && typeof v === 'string' ? v.toLowerCase() : toJsonSchema(v);
  }
  return o;
}

// Second route to the same Gemini models: Vercel AI Gateway. It signs in with this deployment's own identity
// (OIDC), so there is no key to manage, and it keeps working when the Google account has a billing problem.
const GATEWAY_MODELS = (process.env.GATEWAY_MODELS || 'google/gemini-3-flash,google/gemini-2.5-flash').split(',').map((s) => s.trim()).filter(Boolean);
const gatewayToken = (req) => req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY || '';

async function callGateway(token, model, image, mime, hint, kind = 'plate') {
  const label = kind === 'label' || kind === 'name';
  const prompt = kind === 'name' ? `${NAME_PROMPT}\nProduct: ${hint}` : (label ? LABEL_PROMPT : PROMPT) + (hint ? `\nUser note: ${hint}` : '');
  return gwCall(token, model, prompt, kind === 'name' ? [] : [{ mime, b64: image }], label ? LABEL_SCHEMA : SCHEMA, label ? 'label' : 'plate');
}

async function gwCall(token, model, prompt, images, schema, name) {
  const content = images.length ? [{ type: 'text', text: prompt }, ...images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.b64}` } }))] : prompt;
  const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      model, temperature: 0.2, messages: [{ role: 'user', content }],
      response_format: { type: 'json_schema', json_schema: { name, schema: toJsonSchema(schema) } },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    const body = await res.text();
    console.warn('gateway', model, res.status, body.slice(0, 200));
    return { error: res.status, reason: 'GATEWAY', message: body.slice(0, 160) };
  }
  const j = await res.json();
  const text = String(j?.choices?.[0]?.message?.content ?? '').replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { data: JSON.parse(text) };
}

/** Try each Gemini model, then the gateway (images and text only). Returns {data, model} or {fail}. */
async function runModels(req, parts, schema, timeout, gw) {
  let last = { error: 'no_model' };
  // a 503 "high demand" from the light model usually clears within a second or two, so it gets a second try at the end
  const order = [...MODELS, ...MODELS.filter((m) => /lite/.test(m))];
  for (const [k, model] of (API_KEY() ? order : []).entries()) {
    if (k >= MODELS.length) await new Promise((r) => setTimeout(r, 1500));
    try {
      const r = await gem(model, parts, schema, timeout);
      if (r.retry) continue;
      if (r.error) { last = { error: r.error === 429 ? 'quota' : 'upstream', status: r.error, reason: r.reason, model }; if ([403, 429, 500, 503, 504].includes(r.error)) continue; return { fail: last }; }
      return { data: r.data, model };
    } catch (e) { last = { error: e?.name === 'TimeoutError' ? 'timeout' : 'upstream', model }; }
  }
  const token = gatewayToken(req);
  for (const model of token && gw ? GATEWAY_MODELS : []) {
    try {
      const r = await gwCall(token, model, gw.prompt, gw.images, schema, gw.name);
      if (r.error) { last = { error: r.error === 429 ? 'quota' : 'upstream', status: r.error, model }; continue; }
      return { data: r.data, model, via: 'gateway' };
    } catch (e) { last = { error: e?.name === 'TimeoutError' ? 'timeout' : 'upstream', model }; }
  }
  return { fail: last };
}

const okB64 = (x) => typeof x === 'string' && x.length >= 1000 && x.length <= MAX_B64 && /^[A-Za-z0-9+/=]+$/.test(x.slice(0, 200));
const MENU_ERR = { url: 'url', fetch: 'menu_fetch', big: 'menu_big', type: 'menu_type', spa: 'menu_spa', blocked: 'menu_blocked', closed: 'menu_closed' };
let renderer; // the browser is heavy: loaded only when a link needs it
const render = async (...a) => (await (renderer ??= import('../lib/render.js'))).renderMenu(...a);

async function cacheGet(k) { if (!k || !sbReady()) return null; try { return await rpc('menu_get', { p_k: k }); } catch { return null; } }
async function cachePut(k, menu) {
  if (!k || !sbReady() || !menu?.dishes?.length) return;
  const name = menu.name || 'מסעדה';
  try { await rpc('menu_put', { p_k: k, p_name: name.slice(0, 60).padEnd(2, ' '), p_data: menu }); } catch { /* the cache is a bonus */ }
}

/** Read a menu: photos (1–3), or a link (QR code). Shared cache first — a menu someone already read costs nothing. */
async function readMenu(req, res, body) {
  const { url = '', images = [], pdf = '', restaurant = '' } = body;
  const typed = str(restaurant, 50);
  let parts, gw, uk = '';
  if (url) {
    uk = urlKey(url);
    if (!uk) return res.status(400).json({ error: 'url' });
    const hit = await cacheGet(uk);
    if (hit?.dishes?.length >= 8) return res.status(200).json({ ...hit, key: uk, cached: true }); // a very short one may be a partial read: try again
    const got = await openMenu(url, render);
    if (got.error) return res.status(422).json({ error: MENU_ERR[got.error] || 'menu_fetch', title: got.title || '', detail: got.detail || '' });
    if (got.kind === 'text') {
      const txt = `${MENU_PROMPT}\nThe menu below was read from the restaurant's web page (${got.url}). Page title: ${got.title}\n--- visible text ---\n${got.text}\n--- embedded data ---\n${got.data}`;
      parts = [{ text: txt }];
      gw = { prompt: txt, images: [], name: 'menu' };
    } else if (got.kind === 'shots') {
      const txt = `${MENU_PROMPT}\nThese are screenshots of the restaurant's web page (${got.url}), title: ${got.title}. If the page shows no dishes, set not_menu.\n--- text on the page ---\n${got.text}`;
      parts = [{ text: txt }, ...got.shots.map((b) => ({ inline_data: { mime_type: 'image/jpeg', data: b } }))];
      gw = { prompt: txt, images: got.shots.map((b) => ({ mime: 'image/jpeg', b64: b })), name: 'menu' };
    } else {
      parts = [{ text: MENU_PROMPT }, { inline_data: { mime_type: got.mime, data: got.b64 } }];
      gw = got.kind === 'image' ? { prompt: MENU_PROMPT, images: [{ mime: got.mime, b64: got.b64 }], name: 'menu' } : null;
    }
  } else if (pdf) { // an iPhone "full page" capture is saved as a PDF
    if (typeof pdf !== 'string' || pdf.length < 1000 || pdf.length > 4_000_000 || !/^[A-Za-z0-9+/=]+$/.test(pdf.slice(0, 200)) || !Buffer.from(pdf.slice(0, 8), 'base64').toString('latin1').startsWith('%PDF')) return res.status(400).json({ error: 'image' });
    parts = [{ text: MENU_PROMPT + (typed ? `\nThe person says the restaurant is: ${typed}` : '') }, { inline_data: { mime_type: 'application/pdf', data: pdf } }];
    gw = null;
  } else {
    const imgs = (Array.isArray(images) ? images : []).slice(0, 3);
    if (!imgs.length || !imgs.every(okB64)) return res.status(400).json({ error: 'image' });
    const prompt = MENU_PROMPT + (typed ? `\nThe person says the restaurant is: ${typed}` : '') + (imgs.length > 1 ? `\nThese ${imgs.length} photos are pages of the same menu.` : '');
    parts = [{ text: prompt }, ...imgs.map((b) => ({ inline_data: { mime_type: 'image/jpeg', data: b } }))];
    gw = { prompt, images: imgs.map((b) => ({ mime: 'image/jpeg', b64: b })), name: 'menu' };
  }
  const r = await runModels(req, parts, MENU_SCHEMA, 80_000, gw);
  if (r.fail) return res.status(r.fail.error === 'quota' ? 429 : 502).json(r.fail);
  let menu = cleanMenu(r.data);
  if (menu.notMenu) return res.status(200).json({ notMenu: true, dishes: [] });
  if (typed) menu.name = typed;
  const nk = nameKey(menu.name);
  if (!url && nk) menu = mergeMenus(await cacheGet(nk), menu); // another page of a menu someone already started
  const { notMenu, ...stored } = menu;
  await Promise.all([cachePut(uk, stored), cachePut(nk, stored)]);
  return res.status(200).json({ ...stored, key: uk || nk, model: r.model });
}

/** "What I ordered" (+ the menu lines and maybe a photo of what arrived) → the same item list a plate photo gives. */
async function readOrder(req, res, body) {
  const dishes = (Array.isArray(body.dishes) ? body.dishes : []).slice(0, 12).map((d) => ({
    name: str(d?.name, 60), desc: str(d?.desc, 90), grams: Number(d?.grams) > 0 ? Math.min(3000, Math.round(d.grams)) : 0,
    kcal: Number(d?.kcal) > 0 ? Math.min(4000, Math.round(d.kcal)) : 0, stated: !!d?.stated, qty: Math.min(6, Math.max(1, Math.round(Number(d?.qty) || 1))),
  })).filter((d) => d.name);
  const note = str(body.note, 300);
  if (!dishes.length && note.length < 3) return res.status(400).json({ error: 'order' });
  const image = okB64(body.image) ? body.image : '';
  const prompt = orderPrompt({ restaurant: str(body.restaurant, 50), dishes, note, hasPhoto: !!image });
  const parts = [{ text: prompt }, ...(image ? [{ inline_data: { mime_type: 'image/jpeg', data: image } }] : [])];
  const r = await runModels(req, parts, SCHEMA, 30_000, { prompt, images: image ? [{ mime: 'image/jpeg', b64: image }] : [], name: 'plate' });
  if (r.fail) return res.status(r.fail.error === 'quota' ? 429 : 502).json(r.fail);
  return res.status(200).json({ ...clean(r.data), model: r.model });
}

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(ORIGINS.has(origin) ? 204 : 403).end();
  // GEMINI_PAID=1 once the key's Google project has billing on: then Google does not use the photos to improve its models
  if (req.method === 'GET' && (req.query?.find || req.query?.menu)) {
    if (!ORIGINS.has(origin)) return res.status(403).json({ error: 'origin' });
    res.setHeader('Cache-Control', 'no-store');
    if (req.query.find) { try { return res.status(200).json({ results: await rpc('menu_find', { p_q: String(req.query.find).slice(0, 40) }) }); } catch { return res.status(200).json({ results: [] }); } }
    const k = String(req.query.menu).slice(0, 90);
    const m = /^(url|name):/.test(k) ? await cacheGet(k) : null;
    return m ? res.status(200).json({ ...m, key: k, cached: true }) : res.status(404).json({ error: 'menu' });
  }
  if (req.method === 'GET') return res.status(200).json({ ready: !!API_KEY() || !!gatewayToken(req), paid: process.env.GEMINI_PAID === '1', gateway: !!gatewayToken(req) });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!ORIGINS.has(origin)) return res.status(403).json({ error: 'origin' });
  if (!API_KEY() && !gatewayToken(req)) return res.status(503).json({ error: 'not_configured' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (limited(ip)) return res.status(429).json({ error: 'rate' });

  const { image, mime = 'image/jpeg', hint = '', kind = 'plate' } = req.body || {};
  if (kind === 'menu' || kind === 'order') {
    const [mine, all] = await Promise.all([bump(ipKey(ip, 'ai')), bump('ai:all'), bump(`ai:${kind}`)]);
    if (mine > IP_DAY) return res.status(429).json({ error: 'daily' });
    if (all > AI_DAY) return res.status(429).json({ error: 'quota', reason: 'DAY_CAP' });
    try { return await (kind === 'menu' ? readMenu(req, res, req.body) : readOrder(req, res, req.body)); }
    catch (e) { console.warn(kind, e?.message); return res.status(502).json({ error: 'upstream' }); }
  }
  const byName = kind === 'name';
  const program = kind === 'program';
  const label = kind === 'label' || byName;
  if (byName ? (typeof hint !== 'string' || hint.trim().length < 2) : false) return res.status(400).json({ error: 'name' });
  if (!byName && (typeof image !== 'string' || image.length < 1000 || image.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200)))) return res.status(400).json({ error: 'image' });
  if (!byName && !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return res.status(400).json({ error: 'mime' });

  const kindKey = byName ? 'name' : program ? 'program' : label ? 'label' : 'plate';
  const [mine, all] = await Promise.all([bump(ipKey(ip, 'ai')), bump('ai:all'), bump(`ai:${kindKey}`)]);
  if (mine > IP_DAY) return res.status(429).json({ error: 'daily' });
  if (all > AI_DAY) return res.status(429).json({ error: 'quota', reason: 'DAY_CAP' });

  // free-tier quotas and overloads are per model, so a busy or missing model falls through to the next one
  let last = { error: 'no_model' };
  // a name lookup is text only: the light model answers in a few seconds, so it goes first (the user is waiting at the scanner)
  // a 503 "high demand" from the free tier usually clears within a second or two, so the light model gets a second try
  const lite = MODELS.filter((m) => /lite/.test(m));
  // reading a program photo is transcription, not judgement — the light model does it in seconds
  const order = byName || program ? [...lite, ...lite, ...MODELS.filter((m) => !/lite/.test(m))] : MODELS;
  for (const [k, model] of (API_KEY() ? order : []).entries()) {
    if ((byName || program) && k > 0 && order[k - 1] === model) await new Promise((r) => setTimeout(r, 1500));
    try {
      const r = await callGemini(model, image, mime, str(hint, 200), kindKey);
      if (r.retry) continue;
      if (r.error) {
        last = { error: r.error === 429 ? 'quota' : 'upstream', status: r.error, reason: r.reason, message: r.message, model };
        if ([403, 429, 500, 503, 504].includes(r.error)) continue; // 403: this model isn't open to the key — try the next
        return res.status(r.error === 429 ? 429 : 502).json(last);
      }
      return res.status(200).json({ ...(program ? cleanProgram(r.data) : label ? cleanLabel(r.data) : clean(r.data)), model });
    } catch (e) {
      last = { error: e?.name === 'TimeoutError' ? 'timeout' : 'upstream' };
    }
  }
  // Google directly didn't work (billing problem, quota, outage) → the same family of models through the gateway
  const token = gatewayToken(req);
  for (const model of token && !program ? GATEWAY_MODELS : []) {
    try {
      const r = await callGateway(token, model, image, mime, str(hint, 200), byName ? 'name' : label ? 'label' : 'plate');
      if (r.error) { last = { error: r.error === 429 ? 'quota' : 'upstream', status: r.error, reason: r.reason, message: r.message, model }; continue; }
      return res.status(200).json({ ...(label ? cleanLabel(r.data) : clean(r.data)), model, via: 'gateway' });
    } catch (e) {
      last = { error: e?.name === 'TimeoutError' ? 'timeout' : 'upstream', model };
    }
  }
  return res.status(last.error === 'quota' ? 429 : 502).json(last);
}
