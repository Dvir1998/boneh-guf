// סט נעים — food photo analysis. The Gemini key lives only here (env GEMINI_API_KEY), never in the app.
const ORIGINS = new Set(['https://dvir1998.github.io', 'http://localhost:4173', 'http://localhost:5173']);
const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_B64 = 1_600_000; // ~1.2 MB image; the app sends ~150 KB
// the key was first saved in Vercel as GEMINI_API_KE (a typo, and secret names are locked) — accept both
const API_KEY = () => process.env.GEMINI_API_KEY || process.env.GEMINI_API_KE;
const PER_IP_HOUR = Number(process.env.PER_IP_HOUR || 40);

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
Be honest: if portion is hard to judge, say confidence "low".`;

const NUM = { type: 'NUMBER' };
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    not_food: { type: 'BOOLEAN' },
    dish_he: { type: 'STRING' },
    items: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      name_he: { type: 'STRING' }, grams: NUM, kcal: NUM, protein: NUM, carbs: NUM, fat: NUM,
      confidence: { type: 'STRING', enum: ['low', 'medium', 'high'] },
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

const num = (v, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 10) / 10)) : 0; };
const str = (v, max = 80) => (typeof v === 'string' ? v.replace(/[<>]/g, '').trim().slice(0, max) : '');

/** Never trust model output: clamp numbers, drop broken references, cap counts. */
export function clean(r) {
  const items = (Array.isArray(r?.items) ? r.items : []).slice(0, 10).map((x) => ({
    name: str(x.name_he, 40) || 'רכיב', grams: num(x.grams, 2000), kcal: num(x.kcal, 4000), p: num(x.protein, 300), c: num(x.carbs, 500), f: num(x.fat, 300),
    confidence: ['low', 'medium', 'high'].includes(x.confidence) ? x.confidence : 'medium',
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

async function callGemini(model, image, mime, hint) {
  const parts = [{ text: PROMPT + (hint ? `\nUser note: ${hint}` : '') }, { inline_data: { mime_type: mime, data: image } }];
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY() },
    body: JSON.stringify({ contents: [{ parts }], // low thinking: a plate needs looking, not long reasoning — ~5–10 s instead of ~35 s
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.2, thinkingConfig: { thinkingLevel: 'low' } } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 404 || (res.status === 400 && /model/i.test(body) && !/API key/i.test(body))) return { retry: true };
    // Google's reason code (e.g. API_KEY_INVALID, SERVICE_DISABLED) is not secret and makes setup problems visible
    const reason = (body.match(/"reason":\s*"([A-Z_]+)"/) || body.match(/"status":\s*"([A-Z_]+)"/) || [])[1] || '';
    return { error: res.status, reason };
  }
  const j = await res.json();
  const text = j?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return { data: JSON.parse(text) };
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
  if (req.method === 'GET') return res.status(200).json({ ready: !!API_KEY(), paid: process.env.GEMINI_PAID === '1' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!ORIGINS.has(origin)) return res.status(403).json({ error: 'origin' });
  if (!API_KEY()) return res.status(503).json({ error: 'not_configured' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (limited(ip)) return res.status(429).json({ error: 'rate' });

  const { image, mime = 'image/jpeg', hint = '' } = req.body || {};
  if (typeof image !== 'string' || image.length < 1000 || image.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200))) return res.status(400).json({ error: 'image' });
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return res.status(400).json({ error: 'mime' });

  // free-tier quotas and overloads are per model, so a busy or missing model falls through to the next one
  let last = { error: 'no_model' };
  for (const model of MODELS) {
    try {
      const r = await callGemini(model, image, mime, str(hint, 200));
      if (r.retry) continue;
      if (r.error) {
        last = { error: r.error === 429 ? 'quota' : 'upstream', status: r.error, reason: r.reason };
        if ([429, 500, 503, 504].includes(r.error)) continue;
        return res.status(r.error === 429 ? 429 : 502).json(last);
      }
      return res.status(200).json({ ...clean(r.data), model });
    } catch (e) {
      last = { error: e?.name === 'TimeoutError' ? 'timeout' : 'upstream' };
    }
  }
  return res.status(last.error === 'quota' ? 429 : 502).json(last);
}
