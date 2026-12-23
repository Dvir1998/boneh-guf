import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DISHES, DISH_BY_ID, PARTS } from '../src/content/restaurant';
import { defaults, dishFor, draftItems, draftName, draftTotal, newDraft, readWords } from '../src/lib/builder';

const B = DISH_BY_ID.burger;
const ids = (p: Record<string, unknown>) => Object.keys(p).sort();

describe('restaurant parts', () => {
  it('every part is defined once, and every group and default points at a real part', () => {
    const src = readFileSync('src/content/restaurant.ts', 'utf8');
    expect(Object.keys(PARTS).length).toBe((src.match(/^p\('/gm) ?? []).length);
    for (const d of DISHES) {
      expect(new Set(d.groups.map((g) => g.id)).size, d.id).toBe(d.groups.length);
      for (const g of d.groups) { for (const id of g.parts) expect(PARTS[id], `${d.id}/${g.id}/${id}`).toBeTruthy(); expect(new Set(g.parts).size, `${d.id}/${g.id}`).toBe(g.parts.length); }
      for (const k of Object.keys(defaults(d))) { const [g, id] = k.split(':'); expect(d.groups.find((x) => x.id === g)?.parts, `${d.id} ${k}`).toContain(id); }
    }
  });
  it('no part is unreachable', () => {
    const used = new Set(DISHES.flatMap((d) => d.groups.flatMap((g) => g.parts)));
    expect(Object.keys(PARTS).filter((id) => !used.has(id))).toEqual([]);
  });
  it('calories agree with protein, carbs and fat (alcohol aside)', () => {
    const bad = Object.values(PARTS).filter((x) => !x.alc).filter((x) => {
      const e = x.per100.p * 4 + x.per100.c * 4 + x.per100.f * 9;
      return Math.abs(e - x.per100.kcal) > Math.max(8, x.per100.kcal * 0.12);
    }).map((x) => `${x.id} ${x.per100.kcal} vs ${Math.round(x.per100.p * 4 + x.per100.c * 4 + x.per100.f * 9)}`);
    expect(bad).toEqual([]);
  });
  it('a default of every dish lands in a believable range', () => {
    const k = Object.fromEntries(DISHES.map((d) => [d.id, Math.round(draftTotal(newDraft(d)).kcal)]));
    for (const [id, v] of Object.entries(k)) { expect(v, id).toBeGreaterThan(id === 'salad' ? 120 : 250); expect(v, id).toBeLessThan(1300); }
  });
});

describe('words → parts', () => {
  it('the meal that started this', () => {
    const { picks } = readWords(B, 'קציצה שהיה בה 240 גרם, והיה בה ריבת בצל, וגבינת צ\'דר מעושנת, צ\'יפס ופחית קולה');
    expect(ids(picks)).toEqual(['bread:bunBrioche', 'cheese:cheddarSmoked', 'drink:cola', 'patty:beefPatty', 'side:fries', 'veg:onionJam']);
    expect(picks['patty:beefPatty']).toEqual({ g: 240, n: 1 });
    const items = draftItems({ dish: 'burger', picks, extras: [] });
    expect(items.map((x) => x.name)).toEqual(['המבורגר 240 ג׳: צ׳דר מעושן, ריבת בצל', 'צ׳יפס', 'קולה']);
    const kcal = items.reduce((t, x) => t + x.kcal, 0);
    expect(kcal).toBeGreaterThan(1550); expect(kcal).toBeLessThan(1800);
  });
  it('a bare weight belongs to the patty, not to the cheese next to it', () => {
    const { picks } = readWords(B, '240 גרם, צ׳דר מעושנת, ריבת בצל, 300 גרם צ׳יפס ופחית קולה');
    expect(picks['patty:beefPatty'].g).toBe(240); expect(picks['cheese:cheddarSmoked'].g).toBe(PARTS.cheddarSmoked.g); expect(picks['side:fries'].g).toBe(300);
  });
  it('odd input never breaks it', () => {
    for (const d of DISHES) for (const t of ['', '   ', '((( 99999 גרם *+?', 'בלי כלום', 'בלי', '0 קולה', 'קולה '.repeat(60), 'hello 🍔 burger']) {
      const { picks } = readWords(d, t); for (const a of Object.values(picks)) { expect(a.g * a.n).toBeGreaterThan(0); expect(a.g).toBeLessThanOrEqual(2000); }
    }
  });
  it('sides and drinks alone keep the usual fillings; "without" removes them', () => {
    const a = readWords(B, 'המבורגר 200 גרם עם צ׳יפס וקולה זירו').picks;
    expect(ids(a)).toEqual(['bread:bunBrioche', 'drink:colaZero', 'patty:beefPatty', 'side:fries', 'veg:lettuce', 'veg:onion', 'veg:pickles', 'veg:tomato']);
    expect(a['patty:beefPatty'].g).toBe(200);
    const b = readWords(B, 'המבורגר בלי בצל ועגבנייה').picks;
    expect(ids(b)).toEqual(['bread:bunBrioche', 'patty:beefPatty', 'veg:lettuce', 'veg:pickles']);
  });
  it('a menu description lists exactly what is inside', () => {
    const x = readWords(B, 'קלאסי 250 גרם קציצת בקר, חסה, עגבנייה, בצל, רוטב הבית. מוגש עם צ\'יפס').picks;
    expect(ids(x)).toEqual(['bread:bunBrioche', 'patty:beefPatty', 'sauce:aioli', 'side:fries', 'veg:lettuce', 'veg:onion', 'veg:tomato']);
    expect(x['patty:beefPatty'].g).toBe(250);
  });
  it('special toppings, counts, doubles and mispronounced corned beef', () => {
    const x = readWords(B, 'דאבל צ׳יזבורגר עם ביצה, 3 רצועות בייקון, קורן פיף, 4 כדורי פירה וטבעות בצל').picks;
    expect(x['patty:beefPatty'].n).toBe(2);
    expect(x['cheese:cheddar']).toBeTruthy();
    expect(x['extra:egg']).toBeTruthy();
    expect(x['extra:bacon'].n).toBe(3);
    expect(x['extra:cornedBeef']).toBeTruthy();
    expect(Object.entries(x).find(([k]) => k.endsWith(':mashBall'))?.[1].n).toBe(4);
    expect(x['side:rings']).toBeTruthy();
  });
  it('a chicken burger is not a beef burger; asado on a burger is a topping', () => {
    expect(ids(readWords(B, 'בורגר עוף פריך').picks).filter((k) => k.startsWith('patty'))).toEqual(['patty:friedChicken']);
    const x = readWords(B, 'המבורגר עם אסאדו').picks;
    expect(x['patty:beefPatty']).toBeTruthy(); expect(x['extra:pulledTop']).toBeTruthy(); expect(x['patty:pulledBeef']).toBeFalsy();
  });
  it('shawarma: meat, bread, and fries go inside', () => {
    const x = readWords(DISH_BY_ID.shawarma, 'שוארמה עגל בלאפה עם חומוס, צ׳יפס, עמבה, בלי טחינה').picks;
    expect(ids(x)).toEqual(['bread:laffa', 'meat:shVeal', 'sauce:amba', 'sauce:hummus', 'veg:friesIn']);
    expect(ids(readWords(DISH_BY_ID.shawarma, 'שווארמה בפיתה בלי ירקות').picks)).toEqual(['bread:pita', 'meat:shTurkey', 'sauce:hummus', 'sauce:tahini']);
  });
  it('pizza slices, half litre, falafel balls', () => {
    const x = readWords(DISH_BY_ID.pizza, '3 משולשים עם זיתים ופטריות וקולה חצי ליטר').picks;
    expect(x['base:pizzaSlice']).toEqual({ g: 110, n: 3 }); expect(x['drink:cola'].g).toBe(500); expect(x['top:mushRaw']).toBeTruthy();
    expect(readWords(DISH_BY_ID.falafel, '8 כדורי פלאפל בלאפה').picks['main:falafelBall'].n).toBe(8);
  });
  it('knows which dish a menu line is', () => {
    const t = (n: string, s = '') => dishFor(n, s)?.id ?? null;
    expect([t('קלאסי 250 גרם', 'המבורגרים'), t('צ׳יפס', 'תוספות'), t('סלט חזה עוף', 'סלטים'), t('קבב בפיתה'), t('שוארמה בלאפה'), t('קריספי צ׳יקן בורגר'), t('קולה', 'שתייה'), t('אנטריקוט 300 גרם', 'עיקריות'), t('פסטה ברוטב רוזה'), t('כריך חביתה'), t('בירה')])
      .toEqual(['burger', null, 'salad', 'shawarma', 'shawarma', 'burger', null, 'grill', 'pasta', 'sandwich', null]);
  });
  it('names stay short, whatever is inside', () => {
    for (const d of DISHES) {
      const picks = Object.fromEntries(d.groups.flatMap((g) => g.parts.map((id) => [`${g.id}:${id}`, { g: PARTS[id].g, n: 1 }])));
      expect(draftName({ dish: d.id, picks, extras: [] }).length).toBeLessThanOrEqual(62);
    }
  });
});
