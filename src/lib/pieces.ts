/**
 * "אכלתי 3 עוגיות": how much one unit of a packaged product weighs, so a scan can be logged in cookies, balls or burgers.
 * A barcode gives the package weight, rarely the number of units, so the answer always says where it came from:
 *  taught — someone counted the units in this very package · brand — the maker's own per-piece weight
 *  name   — the shelf name states the count ("4 יח' 480 ג'") · est — the usual weight of such a thing, shown as an estimate
 * No regex lookbehind: older iPhones can't parse it.
 */
import type { FoodItem } from '../content/foods';

export type PieceSrc = 'taught' | 'brand' | 'name' | 'est';
export interface Piece { he: string; pl: string; g: number; src: PieceSrc }

interface Kind { rx: RegExp; he: string; pl: string; /** plausible grams of one: low, usual, high */ r: [number, number, number]; /** word when the name counts whole items (a cake box counts cakes, not slices) */ unit?: [string, string]; /** never estimate, use only with a stated count */ countOnly?: boolean; cat?: string }

const U: [string, string] = ['יחידה', 'יחידות'];
/** More specific kinds first; between different kinds the one mentioned first in the name wins ("לחמניות המבורגר" are buns). */
const KINDS: Kind[] = [
  { rx: /מיני (?:עוגי|קוקיס)|עוגיות מיני/, he: 'עוגייה', pl: 'עוגיות', r: [2, 5, 9] },
  { rx: /עוגי\S* שוקו|עוגי\S*[^|]*צ?['׳`]?יפס|קוקיס/, he: 'עוגייה', pl: 'עוגיות', r: [6, 16, 60] },
  { rx: /עוגיי?[הת]|עוגיות|עוגיו(?= |$)/, he: 'עוגייה', pl: 'עוגיות', r: [5, 13, 60] },
  { rx: /פתי ?בר|ביסקו?ו?ו?יט/, he: 'ביסקוויט', pl: 'ביסקוויטים', r: [3, 8, 25] },
  { rx: /וו?פל[^|]*בלגי/, he: 'ופל', pl: 'ופלים', r: [25, 50, 110] },
  { rx: /וו?פלים|וו?פל(?= |$)/, he: 'ופל', pl: 'ופלים', r: [4, 10, 50] },
  { rx: /קרקר/, he: 'קרקר', pl: 'קרקרים', r: [2, 5, 15] },
  { rx: /פריכי(?:ת|ות)/, he: 'פריכית', pl: 'פריכיות', r: [3, 8, 16] },
  { rx: /לאפ(?:ה|ות)/, he: 'לאפה', pl: 'לאפות', r: [90, 150, 220] },
  { rx: /מיני פית|פיתות? (?:מיני|ביס)/, he: 'פיתה', pl: 'פיתות', r: [20, 40, 70] },
  { rx: /פית(?:ה|ות)(?= |$)/, he: 'פיתה', pl: 'פיתות', r: [40, 95, 135] },
  { rx: /מיני לחמני|לחמני\S*[^|]*(?:ביס|מיני)/, he: 'לחמנייה', pl: 'לחמניות', r: [20, 40, 70] },
  { rx: /לחמני/, he: 'לחמנייה', pl: 'לחמניות', r: [25, 75, 135] },
  { rx: /טורטי(?!ליו|ליני)(?![^|]*צ?'?יפס)/, he: 'טורטייה', pl: 'טורטיות', r: [20, 50, 95] },
  { rx: /לחם|חלה(?= |$)/, he: 'פרוסה', pl: 'פרוסות', r: [15, 30, 50], unit: U },
  { rx: /מיני קרואסון|קרואסון\S*[^|]*מיני/, he: 'קרואסון', pl: 'קרואסונים', r: [10, 25, 45] },
  { rx: /קרואסון/, he: 'קרואסון', pl: 'קרואסונים', r: [20, 60, 120] },
  { rx: /רוג(?:ע)?לך/, he: 'רוגלך', pl: 'רוגלך', r: [8, 25, 60] },
  { rx: /מיני בורקס|בורקס\S*[^|]*(?:מיני|ביס|קוקטייל)/, he: 'בורקס', pl: 'בורקסים', r: [12, 30, 50] },
  { rx: /בורקס/, he: 'בורקס', pl: 'בורקסים', r: [25, 90, 220] },
  { rx: /מל(?:א)?ו?ואח/, he: 'מלוואח', pl: 'מלוואחים', r: [70, 130, 190] },
  { rx: /(?:ג['׳`]?)?ח?ג?חנון/, he: 'ג׳חנון', pl: 'ג׳חנונים', r: [80, 140, 220] },
  { rx: /סופגני|דונאט|דונט/, he: 'סופגנייה', pl: 'סופגניות', r: [25, 60, 120] },
  { rx: /בייגל(?= |$)|בייגלה? ירושלמי/, he: 'בייגל', pl: 'בייגלים', r: [35, 90, 180] },
  { rx: /קובה/, he: 'קובה', pl: 'קובות', r: [15, 40, 100] },
  { rx: /מאפין|מאפינס/, he: 'מאפין', pl: 'מאפינס', r: [25, 60, 140] },
  { rx: /עוג(?:ת|ה|ות)(?= |$)/, he: 'פרוסה', pl: 'פרוסות', r: [25, 50, 150], unit: U },
  { rx: /שניצלונ|מיני שניצל/, he: 'שניצלון', pl: 'שניצלונים', r: [15, 30, 60] },
  { rx: /שניצל/, he: 'שניצל', pl: 'שניצלים', r: [40, 100, 190] },
  { rx: /נאגט|נגיס/, he: 'נאגט', pl: 'נאגטס', r: [10, 20, 40] },
  { rx: /נקניקיות? (?:מיני|קוקטייל)|מיני נקניקי/, he: 'נקניקייה', pl: 'נקניקיות', r: [8, 15, 30] },
  { rx: /נקניקי/, he: 'נקניקייה', pl: 'נקניקיות', r: [20, 50, 130] },
  { rx: /קבב/, he: 'קבב', pl: 'קבבים', r: [25, 60, 130] },
  { rx: /מיני (?:ה?מבורגר|בורגר)/, he: 'מיני בורגר', pl: 'מיני בורגרים', r: [25, 60, 100] },
  { rx: /המבורגר|בורגר/, he: 'בורגר', pl: 'בורגרים', r: [50, 110, 260] },
  { rx: /פלאפל/, he: 'כדור פלאפל', pl: 'כדורי פלאפל', r: [8, 17, 40] },
  { rx: /קציצ/, he: 'קציצה', pl: 'קציצות', r: [12, 45, 130] },
  { rx: /אצבעות/, he: 'אצבע', pl: 'אצבעות', r: [6, 25, 50], countOnly: true },
  { rx: /סלמי|קבנוס/, he: 'פרוסה', pl: 'פרוסות', r: [2, 6, 20], unit: U },
  { rx: /נקניק|פסטרמה/, he: 'פרוסה', pl: 'פרוסות', r: [5, 15, 35], unit: U },
  { rx: /גבינה צהובה|(?:גאודה|גוש חלב|אמנטל|עמק|נעם|צ['׳`]?דר|אדם)[^|]*פרוס/, he: 'פרוסה', pl: 'פרוסות', r: [10, 25, 40], unit: U },
  { rx: /פרוס/, he: 'פרוסה', pl: 'פרוסות', r: [10, 25, 40], unit: U, cat: 'dairy' },
  { rx: /תמר\S*[^|]*(?:מג['׳`]?הול|מג['׳`]?דול|מדג['׳`]?ול)|(?:מג['׳`]?הול|מדג['׳`]?ול)/, he: 'תמר', pl: 'תמרים', r: [10, 20, 35] },
  { rx: /תמר(?:ים)?(?= |$)/, he: 'תמר', pl: 'תמרים', r: [4, 9, 30] },
  { rx: /קרמבו/, he: 'קרמבו', pl: 'קרמבואים', r: [17, 25, 50] },
  { rx: /כדור(?:י|ים)? שוקולד/, he: 'כדור', pl: 'כדורים', r: [2, 12, 45] },
  { rx: /בונבוני|פרלינ|טראפל|בונבון|(?:^| )בונ (?!ז)/, he: 'בונבון', pl: 'בונבונים', r: [5, 11, 22] },
  { rx: /טבל[תה] (?:של )?שוקולד|שוקולד (?:חלב|מריר|לבן|פרה)/, he: 'קובייה', pl: 'קוביות', r: [2, 5, 13], unit: ['טבלה', 'טבלאות'] },
  { rx: /לקקן|לקק(?:נים)/, he: 'לקקן', pl: 'לקקנים', r: [6, 12, 60] },
  { rx: /סוכרי(?:ות|ה)/, he: 'סוכרייה', pl: 'סוכריות', r: [1, 4, 15] },
  { rx: /ארטיק|שלגון|קסטה|גלידון|טילון|קורנטו|מאגדת/, he: 'גלידה', pl: 'גלידות', r: [25, 65, 140] },
  { rx: /חטיף|חטיפי/, he: 'חטיף', pl: 'חטיפים', r: [9, 25, 90], countOnly: true },
  { rx: /ביצים|ביצה/, he: 'ביצה', pl: 'ביצים', r: [38, 51, 75], cat: 'protein' },
];

/** The thing after these words is a flavour, an ingredient or another product, not what is in the package. */
const BLOCK = /רוטב|ממרח|תבלין|תערובת|קמח|גליד(?:ת|ה)|מעדן|קרם(?= )|מוס(?= )|(?:^| )יין|משקה|פי?רורי|אבקת|בסיס|בצק|טעם|ליקר|וודקה|שברי|סירופ|מילוי|ציפוי|בתוספת|דגני|קורנפלקס|קפסול|(?:^| )תה |קפה|גומי|חמאת|ביצ(?:ת|י) |יופלה|יוגורט|מילקי|דנונה|נייר|ל(?:המבורגר|שניצל|קבב|פלאפל|עוגות|עוגיות|נקניקי)|סילאן|גרנולה|מוזלי|פסטה|חלב(?= )|שוקו(?= )|קליק|פיצה|מרק|סלט|חליטה/;

/** Per-piece weights printed by the makers. */
const BRANDS: { rx: RegExp; not?: RegExp; he: string; pl: string; g: number }[] = [
  { rx: /(?:פררו|פפרו|ferrero).*(?:רושר|רושה|rocher)/i, not: /טבל|גליד|מוס|ממרח|עוג|ענק|גדול|ביצ|שלג|שפן|לוז פררו|שוקולד חלב|שוקולד מ|מצופה|bar/i, he: 'כדור', pl: 'כדורים', g: 12.5 },
  { rx: /רפאלו|raffaello/i, not: /ממרח|גליד|מאג|קשיו|חטיף|שוקולד|עוג/, he: 'כדור', pl: 'כדורים', g: 10 },
  { rx: /טופיפי|toffifee/i, he: 'יחידה', pl: 'יחידות', g: 8.3 },
  { rx: /בונבוני\S* .*מרסי|מרסי.*בונבוני/, he: 'שוקולד', pl: 'שוקולדים', g: 12.5 },
  { rx: /בונבוני\S* .*לינדור|לינדור.*בונבוני/, he: 'כדור', pl: 'כדורים', g: 12.5 },
  { rx: /קינדר.*אצבעות/, not: /מקסי/, he: 'אצבע', pl: 'אצבעות', g: 12.5 },
  { rx: /קינדר.*בואנו/, not: /מיני|גליד|ביצ|ממרח|ארטיק|יומן|שוקובונס/, he: 'אצבע', pl: 'אצבעות', g: 21.5 },
  { rx: /(?:^| )(?:עוגיות |מארז )*(?:אוראו|oreo)/i, not: /קאפקייק|דונאט|שלגון|ארטיק|פי?רורי|כריות|רול|פאי|פיי|קייק|ווסאבי|ענק|דק|פופקורן|נגיסי|מילקי|דיירי|(?:^| )פח |לב אוראו|מצופה|קאדבורי|קדבורי|קרמבו|באבל|ציפס|ויטביקס|מוס|בצק|טילון|קראנץ|ביצות|אישי|מארז|רביעי|משפחתי|מילקה|טבל|שוקולד אוראו|גליד|מאגדת|מיני|דאבל|פאדג|בראוניז|חטיף|וופל|ופל|קורנפלקס|דגני|מעדן|עוגת|ממרח|קרם אוראו|ציפוי|טין|סלים|בייטס/, he: 'עוגייה', pl: 'עוגיות', g: 11 },
  { rx: /לוטוס.*קרמל|קרמל.*לוטוס|biscoff/i, not: /ממרח|סנדוו?יץ|גליד|מאגדת|תירוש/, he: 'ביסקוויט', pl: 'ביסקוויטים', g: 7.8 },
  { rx: /(?:^| )(?:אסם|אוסם) .*עוגיות.*שוקו.*יפס|עוגיות.*שוקו.*יפס.* (?:אסם|אוסם)/, not: /מיני|ממול|קרם|מצופ/, he: 'עוגייה', pl: 'עוגיות', g: 16.7 },
];

const r1 = (n: number) => (n >= 20 ? Math.round(n) : Math.round(n * 10) / 10);
const clean = (s: string) => ` ${s.replace(/[״"]/g, '"').replace(/[׳`’]/g, "'").replace(/[-–/()[\],]/g, ' ').replace(/(\d)([א-ת])/g, '$1 $2').replace(/([א-ת])(\d)/g, '$1 $2').replace(/\s+/g, ' ').trim()} `;

/** Grams stated in the name itself. */
export function weightInName(name: string): number | null {
  const s = clean(name);
  const kg = s.match(/ (\d+(?:\.\d+)?) ק"?'?ג/);
  if (kg) return Math.round(Number(kg[1]) * 1000);
  const g = s.match(/ (\d+(?:\.\d+)?) (?:גרם|גר|ג)'?(?= )/);
  if (g) return Number(g[1]);
  const tail = s.match(/ (\d{3}) $/); // "עוגיות כתר שירה 600"
  return tail && Number(tail[1]) >= 100 ? Number(tail[1]) : null;
}

const GROUP: [RegExp, number][] = [[/ (?:זוג|זוגי|זוגות) /, 2], [/ שלישי(?:יה|ייה|ית|יית|ה|ת|יות)?(?= )/, 3], [/ רביעי(?:יה|ייה|ית|יית|ה|ת|יות|ות)?(?= )/, 4], [/ (?:חמישיי?ה|חמישיי?ת) /, 5], [/ שישי(?:יה|ייה|ית|יית|ה|ת|יות|ות)?(?= )/, 6], [/ שמיני(?:יה|ית|ה) /, 8]];
/** How many units the name says are in the package, and a per-unit weight if it is spelled out ("5X20.5", "6 75 גרם"). */
export function countInName(name: string, size: number | null): { n: number; each?: number; whole?: boolean; loose?: boolean } | null {
  const s = clean(name);
  const x = s.match(/ (\d+(?:\.\d+)?) ?[xX*×] ?(\d+(?:\.\d+)?) /);
  if (x) { const a = Number(x[1]), b = Number(x[2]); const [n, w] = Number.isInteger(a) && a <= 60 && (a < b || !Number.isInteger(b)) ? [a, b] : [b, a]; if (Number.isInteger(n) && n > 1 && n <= 60 && w >= 3) return { n, each: w }; }
  const u = s.match(/ (\d{1,3}) (?:יחידות|יחיד|יחי|יח)'?"?(?= )/) ?? s.match(/ (?:מארז|אריזת) (?:של )?(\d{1,2}) (?!גר|ג'|ק"?ג|מ"?ל|\d)/);
  if (u && Number(u[1]) > 1 && Number(u[1]) <= 100) return { n: Number(u[1]) };
  // "4 100 גרם": a count and a weight; the package size tells whether the weight is of one or of all
  const two = s.match(/ (\d{1,2}) (\d+(?:\.\d+)?) (?:גרם|גר|ג)'?(?= )/);
  if (two && size) {
    const n = Number(two[1]), w = Number(two[2]);
    if (n > 1 && Math.abs(size - n * w) <= n * w * 0.12) return { n, each: w };
    if (n > 1 && Math.abs(size - w) <= w * 0.05) return { n, whole: true };
  }
  const grp = GROUP.find(([rx]) => rx.test(s));
  return grp ? { n: grp[1], loose: true } : null;
}

function kindOf(name: string, cat?: string): Kind | null {
  const s = clean(name);
  const stop = s.search(BLOCK);
  let best: Kind | null = null, at = Infinity;
  for (const k of KINDS) {
    if (k.cat && k.cat !== cat) continue;
    const i = s.search(k.rx);
    if (i >= 0 && i < at - 1) { best = k; at = i; } // same spot: the earlier, more specific kind stays
  }
  return best && (stop < 0 || at <= stop) ? best : null;
}

const packOf = (f: Pick<FoodItem, 'he' | 'unit'>): number | null => {
  const size = f.unit && /אריזה|בקבוק|פחית/.test(f.unit.he) ? f.unit.g : null;
  return size && size >= 5 ? size : weightInName(f.he);
};

/** The unit to count this product in, or null when it is eaten by weight (flour, cheese) or is one thing anyway. */
export function pieceOf(f: Pick<FoodItem, 'he' | 'unit' | 'cat'> & { piece?: Piece }): Piece | null {
  if (f.piece && f.piece.g > 0) return f.piece;
  if (/^ביצה/.test(f.unit?.he ?? '')) return null; // an egg carton already counts in eggs of its size
  const pack = packOf(f);
  const drink = f.cat === 'drinks' || f.cat === 'alcohol';
  const brand = drink ? undefined : BRANDS.find((b) => b.rx.test(f.he) && !b.not?.test(f.he));
  if (brand && (!pack || pack >= brand.g * 0.8)) return { he: brand.he, pl: brand.pl, g: brand.g, src: 'brand' };
  const cnt = countInName(f.he, pack);
  if (drink) { // a six-pack is counted in cans; the size is almost always of one
    if (!cnt || !pack || /קפה|קפוצ|אספרסו|תה |חליט|אבקת|שוקולית/.test(` ${f.he} `)) return null;
    const v = f.he.match(/(\d+(?:\.\d+)?) ?(מ|ל)/), said = v ? Number(v[1]) * (v[2] === 'ל' ? 1000 : 1) : 0;
    const one = cnt.each && cnt.each >= 100 ? cnt.each : Math.abs(said - pack) < 1 || pack / cnt.n < 150 ? pack : pack / cnt.n;
    return one >= 100 && one <= 2500 ? { he: U[0], pl: U[1], g: Math.round(one), src: 'name' } : null;
  }
  const k = kindOf(f.he, f.cat);
  const [lo, usual, hi] = k?.r ?? [8, 0, 400];
  const words = k ? (cnt && k.unit ? k.unit : [k.he, k.pl]) : U;
  if (cnt && (pack || cnt.each)) {
    // whole breads or cakes in a box have no useful range of their own
    const ok = (g: number) => (cnt && k?.unit ? g >= 20 && g <= 900 : g >= lo && g <= hi);
    // tins and tubs sold in threes and fours state the weight of one ("רביעיית טונה 140 ג'")
    const tin = !k && !!pack && (cnt.whole || (!!cnt.loose && pack <= 220 && ['protein', 'legumes', 'veg'].includes(f.cat))
      || (pack <= 250 && pack / cnt.n < 60 && /יופלה|יוגורט|מעדן|דנונה|אקטימל|פודינג|מילקי/.test(f.he)));
    const g = [cnt.each, tin && pack, pack && pack / cnt.n, pack].find((x): x is number => !!x && ok(x));
    if (g) return { he: words[0], pl: words[1], g: r1(g), src: 'name' };
  }
  if (!k || k.countOnly) return null;
  if (pack && pack < usual * 1.6) return null; // a single wrapped one: the package is the unit
  return { he: k.he, pl: k.pl, g: usual, src: 'est' };
}

/** Small / regular / large, for a unit whose weight is only an estimate. */
export const pieceSizes = (p: Piece): { l: string; g: number }[] => [{ l: 'קטן', g: r1(p.g * 0.65) }, { l: 'רגיל', g: p.g }, { l: 'גדול', g: r1(p.g * 1.5) }];

/** "3 עוגיות", "עוגייה", "חצי עוגייה", "2.5 עוגיות". */
export function countText(n: number, p: Pick<Piece, 'he' | 'pl'>): string {
  if (n === 1) return p.he;
  if (n === 0.5) return `חצי ${p.he}`;
  if (n > 0 && n < 1) return `${n} ${p.he}`;
  return `${Math.round(n * 100) / 100} ${p.pl}`;
}

/** A unit weight the person worked out: pack ÷ count, or weighed. Null when it can't be right. */
export function teachPiece(p: Pick<Piece, 'he' | 'pl'>, o: { pack?: number; count?: number; one?: number }): Piece | null {
  const g = o.one ?? (o.pack && o.count ? o.pack / o.count : 0);
  if (!(g >= 0.5 && g <= 1500) || (o.count !== undefined && (o.count < 1 || o.count > 500))) return null;
  return { he: p.he, pl: p.pl, g: r1(g), src: 'taught' };
}
export const pieceWords = (f: Pick<FoodItem, 'he' | 'cat'>): [string, string] => {
  const k = BRANDS.find((b) => b.rx.test(f.he) && !b.not?.test(f.he)) ?? kindOf(f.he, f.cat);
  return k ? [k.he, k.pl] : U;
};
