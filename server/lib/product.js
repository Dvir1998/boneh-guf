// Pure product validation — shared by the products API and the unit tests.
export const RANK = { guess: 0, known: 1, manual: 2, label: 3 };
export const CATS = new Set(['drinks', 'alcohol', 'snacks', 'dishes', 'dairy', 'grains', 'protein', 'fruit', 'veg', 'fats', 'legumes']);

/** A real GTIN (EAN-8/12/13/14) — the last digit is a checksum, so typos and junk are refused. */
export function validCode(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const d = code.split('').map(Number), check = d.pop();
  const sum = d.reverse().reduce((s, x, i) => s + x * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 10) / 10 : null; };

/** Validate a product before it is shared: physical limits and the energy has to add up (unless it has alcohol). */
export function cleanProduct(b) {
  const code = String(b?.code ?? '');
  if (!validCode(code)) return { error: 'code' };
  const name = String(b?.name ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (name.length < 2) return { error: 'name' };
  const kcal = num(b?.per100?.kcal, 900), p = num(b?.per100?.p, 100), c = num(b?.per100?.c, 100), f = num(b?.per100?.f, 100);
  if ([kcal, p, c, f].some((x) => x === null) || p + c + f > 100.5) return { error: 'values' };
  const cat = CATS.has(b?.cat) ? b.cat : 'snacks';
  const calc = 4 * p + 4 * c + 9 * f;
  if (cat !== 'alcohol' && Math.abs(calc - kcal) > Math.max(25, kcal * 0.25)) return { error: 'energy' };
  const source = b?.source in RANK ? b.source : 'manual';
  const size = num(b?.size, 5000);
  const unitName = String(b?.unitName ?? '').replace(/[<>]/g, '').trim().slice(0, 30);
  return { product: { code, name, cat, per100: { kcal, p, c, f }, size: size || 0, unitName, source, at: new Date().toISOString() } };
}

