// A sample eating day that actually adds up to the person's targets (the classic mistake: a menu that is 300 kcal short).
// Built from simple Israeli staples at times that fit the person's own day.
import { FOOD_BY_ID } from '../content/foods';
import { portion, type Macros } from './nutrition';
import { hhmm, toMin } from './timing';

type Role = 'p' | 'c' | 'f' | 'v';
interface Item { id: string; g: number; role: Role }
export interface SampleMeal { time: string; title: string; icon: string; items: { id: string; he: string; grams: number; unit?: string }[]; m: Macros }

const T = (id: string, g: number, role: Role): Item => ({ id, g, role });

const TEMPLATES = {
  breakfast: [T('egg', 100, 'p'), T('breadWhole', 66, 'c'), T('cottage5', 100, 'p'), T('avocado', 40, 'f'), T('chopSalad', 150, 'v')],
  lunch: [T('chickenBreast', 150, 'p'), T('riceWhite', 200, 'c'), T('tahini', 15, 'f'), T('chopSalad', 200, 'v'), T('oliveOil', 7, 'f')],
  shake: [T('milk3', 300, 'p'), T('banana', 120, 'c'), T('oats', 40, 'c'), T('peanutButter', 16, 'f'), T('dates', 24, 'c')],
  snack: [T('proYogurt', 200, 'p'), T('apple', 180, 'c')],
  dinner: [T('pita', 90, 'c'), T('tunaWater', 112, 'p'), T('hummus', 45, 'f'), T('chopSalad', 200, 'v'), T('oliveOil', 7, 'f')],
};

const sum = (items: Item[]): Macros => items.reduce((a, it) => {
  const m = portion(FOOD_BY_ID[it.id].per100, it.g);
  return { kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f };
}, { kcal: 0, p: 0, c: 0, f: 0 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Round grams to what people measure: eggs and pitas in whole units, the rest to 5 g. */
function roundG(id: string, g: number): number {
  const u = FOOD_BY_ID[id].unit;
  if (u && ['egg', 'banana', 'apple', 'dates', 'breadWhole'].includes(id)) return Math.max(id === 'egg' ? 2 : 1, Math.round(g / u.g)) * u.g; // whole eggs, slices, fruit
  if (u && ['pita', 'tunaWater'].includes(id)) return Math.max(1, Math.round(g / u.g * 2) / 2) * u.g;
  return Math.max(5, Math.round(g / 5) * 5);
}

/** Scale the protein foods to the protein target, then the carbs to the calories, then fats; three passes settle it. */
export function sampleDay(o: { targets: Macros; wake?: string; sleep?: string; shake: boolean }): { meals: SampleMeal[]; total: Macros } {
  const w = toMin(o.wake, 450);
  let s = toMin(o.sleep, 1410); if (s < 720) s += 1440;
  const bT = w + 75;
  const lT = clamp(w + 360, 750, 870);
  const dT = Math.max(lT + 270, Math.min(s - 180, 1260));
  const mT = Math.round((lT + dT) / 2 / 15) * 15;
  const plan: { key: keyof typeof TEMPLATES; time: number; title: string; icon: string }[] = [
    { key: 'breakfast', time: bT, title: 'ארוחת בוקר', icon: '🍳' },
    { key: 'lunch', time: lT, title: 'ארוחת צהריים', icon: '🍗' },
    { key: o.shake ? 'shake' : 'snack', time: mT, title: o.shake ? 'שייק מסה ביתי' : 'ביניים', icon: o.shake ? '🥤' : '🍎' },
    { key: 'dinner', time: dT, title: 'ארוחת ערב', icon: '🥙' },
  ];
  const meals = plan.map((p) => ({ ...p, items: TEMPLATES[p.key].map((x) => ({ ...x })) }));
  const all = () => meals.flatMap((m) => m.items);
  const scale = (role: Role, k: number, lo: number, hi: number) => all().filter((x) => x.role === role).forEach((x) => { x.g = x.g * clamp(k, lo, hi); });

  for (let pass = 0; pass < 4; pass++) {
    let t = sum(all());
    const pOf = all().filter((x) => x.role === 'p');
    const pFrom = sum(pOf).p;
    // protein once (a little extra protein is fine — no shrinking it pass after pass), then calories settle on carbs and fats
    if (pass === 0 && pFrom > 0) scale('p', 1 + (o.targets.p - t.p) / pFrom, 1, 1.6);
    t = sum(all());
    const cKcal = sum(all().filter((x) => x.role === 'c')).kcal;
    if (cKcal > 0) scale('c', 1 + (o.targets.kcal - t.kcal) / cKcal, 0.6, 1.8);
    t = sum(all());
    const fKcal = sum(all().filter((x) => x.role === 'f')).kcal;
    if (fKcal > 0 && Math.abs(o.targets.kcal - t.kcal) > o.targets.kcal * 0.03) scale('f', 1 + (o.targets.kcal - t.kcal) / fKcal, 0.6, 1.8);
  }
  all().forEach((x) => { x.g = roundG(x.id, x.g); });
  // whole units moved the total a little: settle the rest on the foods weighed freely (rice, oats)
  const free = all().filter((x) => x.id === 'riceWhite' || x.id === 'oats');
  const gap = o.targets.kcal - sum(all()).kcal;
  const perG = free.reduce((a, x) => a + FOOD_BY_ID[x.id].per100.kcal / 100, 0);
  if (free.length && Math.abs(gap) > 40) free.forEach((x) => { x.g = Math.max(20, Math.round((x.g + gap / perG) / 5) * 5); });

  const out: SampleMeal[] = meals.map((m) => ({
    time: hhmm(Math.round(m.time / 15) * 15),
    title: m.title,
    icon: m.icon,
    items: m.items.map((x) => {
      const f = FOOD_BY_ID[x.id];
      const units = f.unit ? x.g / f.unit.g : 0;
      const nice = f.unit && Math.abs(units * 2 - Math.round(units * 2)) < 0.01 && units <= 4 ? `${units === 0.5 ? 'חצי' : units} ${f.unit.he}` : undefined;
      return { id: x.id, he: f.he, grams: x.g, unit: nice ?? (x.id === 'milk3' ? `${x.g} מ״ל` : undefined) };
    }),
    m: (() => { const t = sum(m.items); return { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) }; })(),
  }));
  const total = out.reduce((a, m) => ({ kcal: a.kcal + m.m.kcal, p: a.p + m.m.p, c: a.c + m.m.c, f: a.f + m.m.f }), { kcal: 0, p: 0, c: 0, f: 0 });
  return { meals: out, total };
}
