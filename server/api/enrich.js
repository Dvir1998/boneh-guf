// סט נעים — fills values for supermarket products known only by name (from the chains' public price files),
// so a scan is answered instantly from the shared database instead of waiting for AI at the shelf.
// Called every 2 minutes by a pg_cron job in the database (token kept in the database vault; the GitHub workflow is a backup); values are typical label values ("guess"),
// ranked below anything read from a real label or entered by hand, so a later label photo always replaces them.
import { rpc } from '../lib/sb.js';
import { cleanProduct } from '../lib/product.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';

// The scheduled GitHub workflow of this repository proves who it is with GitHub's own short-lived OIDC token — no stored secret.
const GH_JWKS = createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'));
async function fromOurWorkflow(req) {
  const m = String(req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!m) return false;
  try {
    const { payload } = await jwtVerify(m[1], GH_JWKS, { issuer: 'https://token.actions.githubusercontent.com', audience: 'boneh-guf-enrich' });
    return payload.repository === 'Dvir1998/boneh-guf' && payload.event_name !== 'pull_request';
  } catch { return false; }
}

const API_KEY = () => process.env.GEMINI_API_KEY || process.env.GEMINI_API_KE;
const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map((s) => s.trim()).filter(Boolean);
const ORDER = () => [...MODELS.filter((m) => /lite/.test(m)), ...MODELS.filter((m) => !/lite/.test(m))];
const CATS = ['protein', 'dairy', 'grains', 'legumes', 'veg', 'fruit', 'fats', 'snacks', 'drinks', 'alcohol', 'dishes'];

const PROMPT = `You know the packaged foods and drinks sold in Israeli supermarkets. For each numbered product name (Hebrew, as printed on the shelf label, sometimes cut short) return its nutrition values PER 100 g (or PER 100 ml for drinks) as printed on that product's label.
If you know the exact product, set source="known"; if only the kind of product, give typical values for that kind and set source="guess". Values must be consistent: kcal ≈ 4×protein + 4×carbs + 9×fat (plus 7×alcohol for alcoholic drinks).
not_food=true for anything that is not food or drink (cleaning, cosmetics, utensils, pet food, supplements, gifts). liquid=true for drinks. cat is one of: ${CATS.join(', ')}.
Answer one entry per input number "i", in the same order.`;

const NUM = { type: 'NUMBER' };
const SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: { i: { type: 'INTEGER' }, not_food: { type: 'BOOLEAN' }, source: { type: 'STRING', enum: ['known', 'guess'] }, liquid: { type: 'BOOLEAN' },
      cat: { type: 'STRING', enum: CATS }, kcal: NUM, protein: NUM, carbs: NUM, fat: NUM },
    required: ['i', 'not_food', 'source', 'liquid', 'cat', 'kcal', 'protein', 'carbs', 'fat'],
  },
};

async function ask(model, items) {
  const list = items.map((x, i) => `${i}. ${x.name}`).join('\n');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY() },
    body: JSON.stringify({ contents: [{ parts: [{ text: `${PROMPT}\n\n${list}` }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.1, thinkingConfig: { thinkingLevel: 'low' } } }),
    signal: AbortSignal.timeout(35_000),
  });
  if (!r.ok) { console.warn('enrich', model, r.status, (await r.text()).slice(0, 160)); return null; }
  const j = await r.json();
  const text = j?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  try { const a = JSON.parse(text); return Array.isArray(a) ? a : null; } catch { return null; }
}

export default async function handler(req, res) {
  if (req.method === 'GET') return res.status(200).json(await rpc('catalog_progress', {}).catch(() => ({})));
  if (req.method !== 'POST') return res.status(405).end();
  const { token, n = 40 } = req.body || {};
  const viaWorkflow = await fromOurWorkflow(req);
  const viaToken = !viaWorkflow && typeof token === 'string' && (await rpc('import_token_ok', { p_token: token }).catch(() => false));
  if (!viaWorkflow && !viaToken) return res.status(403).json({ error: 'denied' });
  if (!API_KEY()) return res.status(503).json({ error: 'not_configured' });
  const lim = Math.min(60, Math.max(1, Number(n) || 40));
  const todo = viaToken ? await rpc('catalog_todo', { p_token: token, p_limit: lim }) : await rpc('catalog_todo_open', { p_limit: lim });
  if (!Array.isArray(todo) || !todo.length) return res.status(200).json({ done: true, saved: 0 });
  // the light model takes a full batch; when it is busy, try it once more, then a stronger model on a smaller batch
  // (the rest stay unmarked and come back next run) so every call finishes well inside the function's time limit
  let out = null, used = '';
  const order = ORDER(); const lite = order.filter((m) => /lite/.test(m));
  // background work uses only the light model: the stronger models' free daily quota is kept for people photographing food
  const tries = [...lite, ...lite];
  for (let k = 0; k < tries.length && !out; k++) {
    const m = tries[k];
    if (k > 0 && tries[k - 1] === m) await new Promise((r) => setTimeout(r, 2000));
    out = await ask(m, /lite/.test(m) ? todo : todo.slice(0, 15)).catch(() => null);
    if (out) used = m;
  }
  if (!out) return res.status(503).json({ error: 'ai_busy' });
  const marked = [], nonfood = [], bad = [];
  let saved = 0;
  for (const a of out) {
    const x = todo[a?.i];
    if (!x) continue;
    marked.push(x.code);
    if (a.not_food) { nonfood.push(x.code); continue; }
    const { product, error } = cleanProduct({ code: x.code, name: x.name, cat: a.liquid && a.cat !== 'alcohol' ? 'drinks' : a.cat,
      per100: { kcal: a.kcal, p: a.protein, c: a.carbs, f: a.fat }, size: x.size || 0, source: 'guess' });
    if (error) { bad.push(x.code); continue; }
    const r = await rpc('product_save', { p: product }).catch(() => null);
    if (r?.saved) saved++;
  }
  await (viaToken ? rpc('catalog_mark', { p_token: token, p_codes: marked, p_nonfood: nonfood }) : rpc('catalog_mark_open', { p_codes: marked, p_nonfood: nonfood })).catch(() => {});
  return res.status(200).json({ asked: todo.length, answered: out.length, saved, nonfood: nonfood.length, rejected: bad.length, model: used });
}
