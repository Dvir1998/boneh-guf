import { beforeEach, describe, expect, it } from 'vitest';
import { applyAnswers, totals, swapItem, swapToAlt, per100Of, fixFor, rememberFix, forgetFix, type PlateResult, type PlateItem } from '../src/lib/foodAI';
// @ts-expect-error plain JS server module
import { clean } from '../server/api/analyze.js';

const plate: PlateResult = {
  notFood: false, dish: 'שניצל עם אורז', note: '',
  items: [
    { name: 'שניצל', grams: 150, kcal: 400, p: 30, c: 20, f: 22 },
    { name: 'אורז לבן', grams: 200, kcal: 260, p: 5, c: 57, f: 0.6 },
  ],
  questions: [
    { q: 'כמה אורז?', options: [
      { label: 'כמו בתמונה', scale: [{ item: 1, factor: 1 }], extra: null },
      { label: 'כפול', scale: [{ item: 1, factor: 2 }], extra: null },
    ] },
    { q: 'טוגן בשמן עמוק?', options: [
      { label: 'כן', scale: [], extra: null },
      { label: 'במחבת עם כף שמן', scale: [], extra: { name: 'שמן', kcal: 120, p: 0, c: 0, f: 14 } },
    ] },
  ],
};

describe('plate answers', () => {
  it('unanswered questions use the best guess (first option)', () => {
    expect(totals(applyAnswers(plate, [-1, -1])).kcal).toBe(660);
  });
  it('scales the right item and adds hidden extras', () => {
    const items = applyAnswers(plate, [1, 1]);
    expect(items[1].grams).toBe(400);
    expect(items[1].kcal).toBe(520);
    expect(items[2]).toMatchObject({ name: 'שמן', kcal: 120, f: 14 });
    expect(totals(items).kcal).toBe(1040);
  });
  it('ignores answers that point at missing options or items', () => {
    const bad: PlateResult = { ...plate, questions: [{ q: 'x', options: [{ label: 'a', scale: [{ item: 9, factor: 3 }], extra: null }, { label: 'b', scale: [], extra: null }] }] };
    expect(totals(applyAnswers(bad, [5])).kcal).toBe(660);
  });
});

// node has no localStorage: a tiny in-memory one is enough for the learned fixes
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(), key: () => null, length: 0,
} as Storage;

describe('fixing what the photo got wrong', () => {
  const rice: PlateItem = { name: 'אורז לבן', grams: 150, kcal: 195, p: 4, c: 42, f: 0.5, confidence: 'medium', alts: [{ name: 'קינואה', kcal: 180, p: 6.6, c: 32, f: 2.9 }] };
  beforeEach(() => mem.clear());

  it('swapping to a food keeps the amount and takes that food\'s values', () => {
    const q = swapItem(rice, 'קינואה מבושלת', { kcal: 120, p: 4.4, c: 21.3, f: 1.9 }, 'quinoa');
    expect(q).toMatchObject({ name: 'קינואה מבושלת', grams: 150, kcal: 180, p: 6.6, foodId: 'quinoa', confidence: 'high' });
    expect(q.alts).toBeUndefined();
  });

  it('swapping to one of the AI\'s alternatives uses its values as they are', () => {
    expect(swapToAlt(rice, rice.alts![0])).toMatchObject({ name: 'קינואה', grams: 150, kcal: 180, f: 2.9 });
  });

  it('per-100 values scale back from a portion, and an item with no weight has none', () => {
    expect(per100Of(rice)).toEqual({ kcal: 130, p: 2.7, c: 28, f: 0.3 });
    expect(per100Of({ grams: 0, kcal: 120, p: 0, c: 0, f: 14 })).toBeNull();
  });

  it('a fix is remembered under the AI\'s name and offered next time, at the new portion', () => {
    expect(fixFor('אורז לבן')).toBeNull();
    rememberFix('אורז לבן', { name: 'קינואה', per100: { kcal: 120, p: 4.4, c: 21.3, f: 1.9 } });
    const f = fixFor('  אורז  לבן ')!;
    expect(f.name).toBe('קינואה');
    expect(swapItem({ ...rice, grams: 200 }, f.name, f.per100).kcal).toBe(240);
    forgetFix('אורז לבן');
    expect(fixFor('אורז לבן')).toBeNull();
  });

  it('a "fix" to the same name is not offered back', () => {
    rememberFix('אורז לבן', { name: 'אורז לבן', per100: { kcal: 130, p: 2.7, c: 28, f: 0.3 } });
    expect(fixFor('אורז לבן')).toBeNull();
  });

  it('broken storage never breaks the photo screen', () => {
    mem.set('sn-plate-fix', '{not json');
    expect(fixFor('אורז לבן')).toBeNull();
    expect(() => rememberFix('אורז לבן', { name: 'קינואה', per100: { kcal: 120, p: 4, c: 21, f: 2 } })).not.toThrow();
  });
});

describe('server: alternatives per item', () => {
  it('keeps at most 2 real alternatives, drops a copy of the item and junk', () => {
    const r = clean({ not_food: false, dish_he: 'צלחת', note_he: '', questions: [], items: [{
      name_he: 'אורז לבן', grams: 150, kcal: 195, protein: 4, carbs: 42, fat: 0.5, confidence: 'medium',
      alternatives: [{ name_he: 'אורז לבן', kcal: 1, protein: 0, carbs: 0, fat: 0 }, { name_he: '', kcal: 9 }, { name_he: 'קינואה', kcal: 180, protein: 6.6, carbs: 32, fat: 2.8 }, { name_he: 'פתיתים', kcal: 225, protein: 7, carbs: 45, fat: 1 }],
    }] });
    expect(r.items[0].alts.map((a: { name: string }) => a.name)).toEqual(['קינואה', 'פתיתים']);
  });
  it('an item with no alternatives field still works', () => {
    const r = clean({ items: [{ name_he: 'ביצה', grams: 50, kcal: 70, protein: 6, carbs: 0, fat: 5, confidence: 'high' }] });
    expect(r.items[0].alts).toEqual([]);
  });
});
