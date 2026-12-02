import type { Macros } from '../engine/nutrition';
import { portion, sum } from '../engine/nutrition';
import { FOOD_BY_ID } from './foods';

export type IdeaMeal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

/**
 * Real meals people in Israel make at home or eat out — built from foods in the database with
 * realistic gram weights, so calories and macros are computed, not guessed. One tap adds every item.
 */
export interface MealIdea { id: string; he: string; icon: string; when: IdeaMeal[]; out?: boolean; items: [string, number][] }

const B: IdeaMeal[] = ['breakfast'];
const L: IdeaMeal[] = ['lunch'];
const D: IdeaMeal[] = ['dinner'];
const LD: IdeaMeal[] = ['lunch', 'dinner'];
const BD: IdeaMeal[] = ['breakfast', 'dinner'];
const S: IdeaMeal[] = ['snack'];

const m = (id: string, he: string, icon: string, when: IdeaMeal[], items: [string, number][], out = false): MealIdea => ({ id, he, icon, when, items, out });

export const MEAL_IDEAS: MealIdea[] = [
  // ───── בוקר (וגם ערב קל)
  m('omelette', 'חביתה, גבינה לבנה, לחם מלא וסלט', '🍳', BD, [['omelette', 110], ['whiteCheese5', 50], ['breadWhole', 60], ['chopSalad', 150]]),
  m('israeliBreakfast', 'ארוחת בוקר ישראלית: 2 ביצים, גבינות, סלט ולחם', '🥗', B, [['egg', 100], ['whiteCheese5', 50], ['bulgarianCheese', 30], ['breadWhole', 60], ['chopSalad', 200], ['olives', 20]]),
  m('shakshuka', 'שקשוקה עם קוטג׳ ולחם מלא', '🍅', BD, [['shakshuka', 250], ['cottage5', 125], ['breadWhole', 60]]),
  m('toastBreakfast', 'טוסט גבינה צהובה וירקות', '🥪', BD, [['toast', 150], ['chopSalad', 100]]),
  m('yogurtBowl', 'יוגורט חלבון, גרנולה ובננה', '🥣', B, [['proYogurt', 200], ['granola', 30], ['banana', 120]]),
  m('oatmeal', 'דייסת שיבולת שועל בחלב, בננה וחמאת בוטנים', '🥣', B, [['oatmealMilk', 300], ['banana', 100], ['peanutButter', 15]]),
  m('proteinPancakes', 'פנקייק חלבון עם יוגורט ואוכמניות', '🥞', B, [['proteinPancake', 150], ['greekYogurt0', 100], ['blueberries', 80]]),
  m('cottageSandwich', 'כריך קוטג׳ וירקות בלחם מלא', '🥒', BD, [['breadWhole', 70], ['cottage5', 100], ['cucumber', 60], ['tomato', 60]]),
  m('cornflakes', 'קורנפלקס בחלב עם בננה', '🥛', B, [['cornflakes', 40], ['milk1', 250], ['banana', 100]]),
  m('avocadoToast', 'טוסט אבוקדו עם 2 ביצים', '🥑', B, [['breadWhole', 60], ['avocado', 50], ['egg', 100]]),
  m('proBreadSandwich', 'לחם חלבון עם פסטרמה הודו וגבינה', '🍞', BD, [['angelProBread', 60], ['turkeySlices', 40], ['whiteCheese5', 50], ['cucumber', 80]]),
  m('proPitaOmelette', 'פיתה חלבון עם חביתה וסלט', '🫓', BD, [['proPita', 80], ['omelette', 110], ['chopSalad', 100]]),
  m('breakfastShake', 'שייק בוקר: חלבון, חלב, בננה ושיבולת שועל', '🥤', B, [['whey', 30], ['milk1', 300], ['banana', 120], ['oats', 30]]),
  m('bagelOmelette', 'בייגלה ירושלמי עם חביתה', '🥯', B, [['bagel', 120], ['omelette', 110], ['chopSalad', 100]], true),
  m('malawach', 'מלאווח עם ביצה קשה ורסק', '🫓', B, [['malawach', 150], ['egg', 50], ['tomato', 50]], true),
  m('jachnun', 'ג׳חנון עם ביצה וסחוג', '🥐', B, [['jachnun', 200], ['egg', 50], ['schug', 10]], true),
  m('croissantCoffee', 'קרואסון וקפה הפוך בבית קפה', '☕', B, [['croissant', 70], ['cappuccino', 250]], true),
  m('bourekasBreakfast', 'בורקס גבינה, ביצה ולבן', '🥧', B, [['bourekas', 150], ['egg', 50], ['leben', 200]], true),
  m('cafeBreakfast', 'ארוחת בוקר בבית קפה (חביתה, לחם, ממרחים וסלט)', '🍽️', B, [['omelette', 110], ['roll', 80], ['whiteCheese9', 40], ['labaneh', 30], ['tunaSalad', 40], ['saladOil', 200], ['oj', 200]], true),

  // ───── צהריים / ערב — בבית
  m('chickenRice', 'חזה עוף, אורז וסלט', '🍗', LD, [['chickenBreast', 150], ['riceWhite', 200], ['chopSalad', 150], ['oliveOil', 5]]),
  m('schnitzelPuree', 'שניצל, פירה וסלט', '🍽️', LD, [['schnitzel', 150], ['mashedPotato', 200], ['chopSalad', 150]]),
  m('pargitBulgur', 'פרגית בתנור, בורגול וסלט', '🍗', LD, [['chickenThigh', 180], ['bulgur', 200], ['saladOil', 150]]),
  m('meatballsRice', 'קציצות בקר ברוטב עם אורז', '🍝', LD, [['meatballs', 200], ['riceWhite', 180], ['chopSalad', 100]]),
  m('salmon', 'סלמון, בטטה וברוקולי', '🐟', LD, [['salmon', 150], ['sweetPotato', 200], ['broccoli', 150]]),
  m('bolognese', 'פסטה בולונז', '🍝', LD, [['pastaBolognese', 350], ['parmesan', 10]]),
  m('steak', 'סטייק, תפוח אדמה וסלט', '🥩', LD, [['steak', 200], ['potato', 200], ['chopSalad', 150]]),
  m('turkeyQuinoa', 'חזה הודו, קינואה וירקות', '🦃', LD, [['turkeyBreast', 150], ['quinoa', 180], ['zucchini', 100], ['carrot', 60]]),
  m('fishCouscous', 'דג אמנון, קוסקוס וסלט', '🐠', LD, [['tilapia', 180], ['couscous', 180], ['saladOil', 150]]),
  m('beefStewRice', 'גולש בקר עם אורז', '🍲', LD, [['beefStew', 300], ['riceWhite', 150]]),
  m('cholent', 'חמין עם ביצה (צהריים של שבת)', '🫕', L, [['cholent', 400], ['egg', 50]]),
  m('couscousStew', 'קוסקוס עם מרק ירקות ועוף', '🍲', L, [['couscousStew', 450]]),
  m('stuffedPeppers', 'פלפלים ממולאים בשר ואורז', '🫑', LD, [['stuffedPeppers', 350], ['yogurt3', 100]]),
  m('lasagna', 'לזניה וסלט ירוק', '🧀', LD, [['lasagna', 300], ['saladOil', 150]]),
  m('mujadara', 'מג׳דרה עם יוגורט וסלט', '🍛', LD, [['mujadara', 300], ['greekYogurt5', 150], ['chopSalad', 150]]),
  m('chickenStirFry', 'נודלס מוקפצים עם עוף (בבית)', '🥢', LD, [['wokNoodles', 350], ['chickenBreast', 50]]),
  m('tofuRice', 'טופו מוקפץ עם אורז מלא וירקות', '🥦', LD, [['tofu', 200], ['riceBrown', 180], ['broccoli', 100], ['pepper', 80], ['canolaOil', 10]]),
  m('turkeyPastaWhole', 'פסטה מלאה עם הודו טחון ברוטב עגבניות', '🍝', LD, [['turkeyGround', 150], ['pastaWhole', 200], ['tomato', 120], ['oliveOil', 5]]),
  m('chickenSoup', 'מרק עוף עם לחם', '🍜', D, [['chickenSoup', 450], ['challah', 50]]),
  m('lentilSoupDinner', 'מרק עדשים, לחם מלא וגבינה', '🥣', D, [['lentilSoup', 400], ['breadWhole', 60], ['whiteCheese5', 60]]),
  m('tunaPita', 'פיתה טונה עם ירקות', '🥙', LD, [['pita', 90], ['tunaWater', 112], ['tomato', 80], ['cucumber', 80], ['tahiniSauce', 15]]),
  m('eggSaladDinner', 'סלט ביצים, לחם וירקות', '🥚', D, [['eggSalad', 120], ['breadWhole', 60], ['chopSalad', 150]]),
  m('cottageDinner', 'ארוחת ערב חלבית: קוטג׳, ביצה, לחם וסלט', '🧀', D, [['cottage5', 125], ['egg', 50], ['breadWhole', 60], ['chopSalad', 200]]),

  // ───── צהריים / ערב — בחוץ
  m('shawarmaPita', 'שווארמה בפיתה', '🥙', LD, [['shawarmaPita', 400]], true),
  m('shawarmaLaffa', 'שווארמה בלאפה', '🌯', LD, [['shawarmaLaffa', 500]], true),
  m('shawarmaPlate', 'צלחת שווארמה הודו, אורז וטחינה', '🥗', LD, [['shawarmaTurkey', 150], ['riceWhite', 150], ['chopSalad', 150], ['tahiniSauce', 20]], true),
  m('falafelPita', 'פלאפל בפיתה', '🧆', LD, [['falafelPita', 380]], true),
  m('sabich', 'סביח בפיתה', '🍆', LD, [['sabich', 400]], true),
  m('schnitzelPita', 'שניצל בפיתה עם סלט', '🥙', LD, [['schnitzelPita', 400]], true),
  m('jerusalemMix', 'מעורב ירושלמי בפיתה', '🥙', LD, [['jerusalemMix', 400]], true),
  m('hummusPlate', 'צלחת חומוס עם פיתה (חומוסייה)', '🫘', L, [['hummusPlate', 350], ['pita', 90], ['pickles', 40]], true),
  m('burgerFries', 'המבורגר בלחמנייה וצ׳יפס', '🍔', LD, [['burgerBun', 300], ['fries', 150]], true),
  m('pizza', '2 משולשי פיצה', '🍕', LD, [['pizza', 250]], true),
  m('sushi', 'סושי — 2 רולים (16 יח׳)', '🍣', LD, [['sushiRoll', 220], ['sushi', 120]], true),
  m('caesar', 'סלט קיסר עם עוף', '🥗', LD, [['caesarSalad', 380], ['baguette', 40]], true),
  m('greekSaladOut', 'סלט יווני עם לחם', '🥗', LD, [['greekSalad', 350], ['roll', 80]], true),
  m('burrito', 'בוריטו עוף', '🌯', LD, [['burrito', 350]], true),
  m('wokOut', 'נודלס מוקפצים עם עוף (מסעדה אסייתית)', '🥢', LD, [['wokNoodles', 450]], true),
  m('friedRiceOut', 'אורז מוקפץ ואגרול', '🍚', LD, [['friedRice', 350], ['springRoll', 80]], true),
  m('steakhouse', 'אנטריקוט עם צ׳יפס (מסעדת בשרים)', '🥩', LD, [['entrecote', 300], ['fries', 150], ['chopSalad', 100]], true),
  m('kebabPlate', 'קבב, אורז וסלטים (שיפודייה)', '🍢', LD, [['kebab', 200], ['riceWhite', 150], ['hummus', 50], ['chopSalad', 150], ['laffa', 60]], true),
  m('kubbeSoup', 'מרק קובה', '🍲', L, [['kubbeSoup', 500]], true),

  // ───── נשנושים
  m('shake', 'שייק חלבון בננה וחמאת בוטנים', '🥤', S, [['whey', 30], ['milk1', 300], ['banana', 120], ['peanutButter', 15]]),
  m('cottageSnack', 'קוטג׳ עם פריכיות וירקות', '🥒', S, [['cottage5', 250], ['riceCakes', 20], ['cucumber', 100]]),
  m('pudding', 'פודינג חלבון ותותים', '🍓', S, [['proteinPudding', 200], ['strawberries', 150]]),
  m('turkeySandwich', 'כריך פסטרמה הודו וגבינה צהובה 9%', '🥪', S, [['breadWhole', 70], ['turkeySlices', 60], ['yellowCheese9', 40], ['tomato', 80]]),
  m('barApple', 'חטיף חלבון ותפוח', '🍎', S, [['proteinBar', 60], ['apple', 150]]),
  m('yogurtHoney', 'יוגורט יווני עם דבש ואגוזי מלך', '🍯', S, [['greekYogurt5', 200], ['honey', 10], ['walnuts', 15]]),
  m('tunaCrackers', 'טונה על קרקרים', '🐟', S, [['tunaWater', 112], ['crackers', 30], ['mayoLight', 10]]),
  m('goDrink', 'משקה חלבון ובננה', '🧃', S, [['tnuvaGoDrink', 350], ['banana', 120]]),
  m('edamame', 'אדממה', '🫛', S, [['edamame', 150]]),
  m('hummusVeg', 'חומוס עם גזר ומלפפון', '🥕', S, [['hummus', 80], ['carrot', 100], ['cucumber', 100]]),
  m('datesNuts', 'תמרים ושקדים (לפני אימון)', '🌴', S, [['dates', 45], ['almonds', 20]]),
  m('eggsSnack', '2 ביצים קשות ומלפפון', '🥚', S, [['egg', 100], ['cucumber', 100]]),
  m('proIceCream', 'גלידת חלבון', '🍦', S, [['proteinIceCream', 150]]),
  m('cerealSnack', 'ברנפלקס חלבון בחלב', '🥣', S, [['branflakesProtein', 40], ['milk1', 200]]),
];

export function ideaMacros(x: MealIdea): Macros {
  return sum(x.items.map(([id, g]) => portion(FOOD_BY_ID[id].per100, g)));
}

/** App meal slot → which ideas fit it. */
export const IDEA_FOR: Record<'breakfast' | 'lunch' | 'dinner' | 'snacks', IdeaMeal> = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snacks: 'snack' };
export const ideasFor = (slot: IdeaMeal) => MEAL_IDEAS.filter((x) => x.when.includes(slot));
