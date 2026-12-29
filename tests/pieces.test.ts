import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { countInName, countText, pieceOf, pieceSizes, teachPiece, weightInName } from '../src/lib/pieces';
import { portion } from '../src/engine/nutrition';
import { fromCatalog, fromShared } from '../src/lib/products';
import type { FoodCat } from '../src/content/foods';

/** "כדור 12.5 brand" for a real shelf name, package size and category. */
const say = (he: string, size = 0, cat: FoodCat = 'snacks') => { const p = pieceOf({ he, cat, unit: size ? { he: cat === 'drinks' ? 'בקבוק' : 'אריזה', g: size } : undefined }); return p ? `${p.he} ${p.g} ${p.src}` : null; };

describe('one unit of a scanned product (real shelf names)', () => {
  it.each([
    // the products Dvir named
    ['בונבוניירה פררו רושה 300 גרם', 300, 'snacks', 'כדור 12.5 brand'],
    ['פררו רושה', 0, 'snacks', 'כדור 12.5 brand'],
    ['עוגיות שוקוציפס שירה', 0, 'snacks', 'עוגייה 16 est'],
    ['עוגיות כתר שירה 600', 0, 'snacks', 'עוגייה 13 est'],
    ["המבורגר מסעדות קצבייה 4 יח'-480 ג'", 480, 'protein', 'בורגר 120 name'],
    ["המבורגר בלדי 400 ג' 4 יח'", 400, 'protein', 'בורגר 100 name'],
    ['המבורגר ריב אנטריקוט זוג 2 360 גרם', 360, 'protein', 'בורגר 180 name'],
    ['מיני המבורגר ריב אנטריקוט רביעייה 4 320 גרם', 320, 'protein', 'מיני בורגר 80 name'],
    ['המבורגר 100% 400 ג\' טיבון ויל', 400, 'protein', 'בורגר 110 est'],
    // buns, not burgers; a sauce and a gummy are neither
    ['לחמניות המבורגר 6 יחידות 400 גרם', 400, 'grains', 'לחמנייה 67 name'],
    ['הלמנס רוטב בורגר בקבוק לחיץ 420 גרם', 420, 'fats', null],
    // counts and weights written every which way
    ['ביסקוויט בטעם קרמל 25 יח 156 גר', 156, 'snacks', 'ביסקוויט 6.2 name'],
    ['פיתות 5 100 גרם דוידוביץ', 100, 'grains', 'פיתה 100 name'],
    ["מארז קרמבו וניל שטראוס 8 יח'", 25, 'snacks', 'קרמבו 25 name'],
    ["קבב רומני 400 ג'-8 יח'", 400, 'protein', 'קבב 50 name'],
    ['מארז חטיף מרציפן נטו ל.ס 30גרם 6 יח', 30, 'snacks', 'חטיף 30 name'],
    ['קינדר בואנו חטיף מארז שלישייה 129ג\'', 129, 'snacks', 'אצבע 21.5 brand'],
    ['טונה סטארקיסט שמן קנולה רביעיות 4 160 גר', 160, 'protein', 'יחידה 160 name'],
    ['רביעיית מוגז זירו בטעם מנגו נענע 250 מ"ל נורדיק מיסט', 250, 'drinks', 'יחידה 250 name'],
    ["רביעיית משקה מוגז למון ליים 1.5 ל' שוופס", 1500, 'drinks', 'יחידה 1500 name'],
    // the thing after "flavour of" / "filled with" is not what is in the box
    ['גלידת וניל עם שברי עוגיות אוראו 480 ג\' נסטלה', 480, 'snacks', null],
    ['ממרח עוגיות שברי עוגיות קרמל לוטוס 380 ג', 380, 'snacks', null],
    ['חטיף חלבון בטעם עוגיות שוקוציפס 85 גרם', 85, 'snacks', null],
    ['קמח לעוגיות 1 ק"ג', 1000, 'grains', null],
    // eaten by weight, or already one thing
    ['קמח לבן 1 ק"ג', 1000, 'grains', null], ['קוטג\' 5% 250 גרם', 250, 'dairy', null], ['קוקה קולה 1.5 ליטר', 1500, 'drinks', null],
    ['טבלת שוקולד חלב עם קרם אגוזי לוז וקקאו 90 ג\' פררו רושר', 1, 'snacks', 'קובייה 5 est'],
    ['קטשופ בטעם שישיליק 270 גרם', 270, 'veg', null],
  ] as [string, number, FoodCat, string | null][])('%s', (he, size, cat, want) => { expect(say(he, size, cat)).toBe(want); });

  it('3 Ferrero Rocher = 37.5 g ≈ 226 kcal; 3 white-chip cookies ≈ 230, not three 600 g packs', () => {
    const roche = { kcal: 603, p: 8.2, c: 44.4, f: 42.7 };
    expect(portion(roche, 3 * pieceOf({ he: 'בונבוניירה פררו רושה 300 גרם', cat: 'snacks', unit: { he: 'אריזה', g: 300 } })!.g).kcal).toBe(226);
    const shira = { kcal: 480, p: 5, c: 62, f: 23 };
    expect(portion(shira, 3 * pieceOf({ he: "עוגיות שוקוצ'יפס לבן שירה 600 גרם", cat: 'snacks', unit: { he: 'אריזה', g: 600 } })!.g).kcal).toBe(230);
  });
  it('an egg carton keeps its own egg sizes', () => expect(pieceOf({ he: 'ביצים L 12 יח', cat: 'protein', unit: { he: 'ביצה L', g: 60 } })).toBeNull());
  it('a counted product keeps the right word (a Rocher is a ball, not a bonbon)', () => {
    const f = fromShared({ code: '8000500009673', name: 'בונבוניירה פררו רושה 300 גרם', cat: 'snacks', per100: { kcal: 603, p: 8.2, c: 44.4, f: 42.7 }, size: 300, source: 'guess', pieceG: 12.5 });
    expect(pieceOf(f)).toMatchObject({ he: 'כדור', pl: 'כדורים', g: 12.5 });
  });
  it('what people counted beats every rule', () => {
    const f = fromShared({ code: '7290017884264', name: 'עוגיות שוקוציפס שירה', cat: 'snacks', per100: { kcal: 480, p: 5, c: 62, f: 23 }, size: 0, source: 'guess', pieceG: 20 });
    expect(pieceOf(f)).toEqual({ he: 'עוגייה', pl: 'עוגיות', g: 20, src: 'taught' });
    expect(pieceOf(fromCatalog({ code: '1', name: 'פררו רושה', per100: { kcal: 603, p: 8, c: 44, f: 42 }, cat: 'snacks', pieceG: null })!)!.src).toBe('brand');
  });
});

describe('helpers', () => {
  it('weight in the name', () => {
    expect(weightInName('עוגיות כתר שירה 600')).toBe(600); expect(weightInName('שניצל תירס 1.25 ק"ג')).toBe(1250); expect(weightInName("המבורגר 500 ג' תומר")).toBe(500);
    expect(weightInName('פררו רושה')).toBeNull(); expect(weightInName('עוגיות 12')).toBeNull();
  });
  it('counts', () => {
    expect(countInName("שוקולד הפי היפו מארז 20.5X5ג'", 102)).toEqual({ n: 5, each: 20.5 });
    expect(countInName('עוגיות שירה', 600)).toBeNull();
  });
  it('count words', () => {
    const c = { he: 'עוגייה', pl: 'עוגיות' };
    expect([0.5, 1, 2, 2.5, 3].map((n) => countText(n, c))).toEqual(['חצי עוגייה', 'עוגייה', '2 עוגיות', '2.5 עוגיות', '3 עוגיות']);
  });
  it('teaching: pack ÷ count or a weighed one; nonsense refused', () => {
    const c = { he: 'עוגייה', pl: 'עוגיות' };
    expect(teachPiece(c, { pack: 600, count: 36 })?.g).toBe(16.7); expect(teachPiece(c, { one: 18 })?.g).toBe(18);
    for (const o of [{}, { pack: 600 }, { pack: 600, count: 0 }, { pack: 0, count: 5 }, { one: 9999 }, { pack: 10, count: 400 }]) expect(teachPiece(c, o)).toBeNull();
  });
  it('sizes bracket the estimate', () => { const s = pieceSizes({ he: '', pl: '', g: 16, src: 'est' }).map((x) => x.g); expect(s[0]).toBeLessThan(16); expect(s[2]).toBeGreaterThan(16); });
  it('no lookbehind (older iPhones)', () => expect(readFileSync('src/lib/pieces.ts', 'utf8')).not.toMatch(/\(\?<[=!]/));
});
