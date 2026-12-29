import type { Macros } from '../engine/nutrition';

import { MORE_FOODS, PATCH } from './foodsMore';

export type FoodCat = 'protein' | 'dairy' | 'grains' | 'legumes' | 'veg' | 'fruit' | 'fats' | 'snacks' | 'drinks' | 'alcohol' | 'dishes';

export interface FoodItem {
  id: string;
  he: string;
  cat: FoodCat;
  /** Values per 100 g (or 100 ml). */
  per100: Macros;
  /** A common serving, e.g. 1 pita = 90 g. */
  unit?: { he: string; g: number };
  /** More servings to pick from (a beer: bottle 330 / half a liter 500). */
  units?: { he: string; g: number }[];
  /** Grams of alcohol per 100 ml — 7 kcal each, included in kcal. */
  alc?: number;
  /** Other names people type for it ("הפוך" for cappuccino). */
  aliases?: string[];
  /** usda = USDA FoodData Central typical values; label = typical Israeli label; custom/off = user / Open Food Facts. */
  src: 'usda' | 'label' | 'custom' | 'off' | 'community';
  barcode?: string;
  /** Weight of one unit inside the package, when somebody counted or weighed it. Otherwise worked out by lib/pieces. */
  piece?: import('../lib/pieces').Piece;
}

export const CAT_HE: Record<FoodCat, string> = {
  protein: '🍗 חלבונים', dairy: '🥛 חלב וגבינות', grains: '🍞 דגנים ופחמימות', legumes: '🫘 קטניות',
  veg: '🥗 ירקות', fruit: '🍎 פירות', fats: '🥑 שומנים ואגוזים', snacks: '🍫 חטיפים ומתוקים', drinks: '🥤 משקאות', alcohol: '🍺 בירה, יין ואלכוהול', dishes: '🍲 מנות',
};

function f(id: string, he: string, cat: FoodCat, kcal: number, p: number, c: number, fat: number, unit?: [string, number], src: FoodItem['src'] = 'usda'): FoodItem {
  return { id, he, cat, per100: { kcal, p, c, f: fat }, unit: unit ? { he: unit[0], g: unit[1] } : undefined, src };
}

/** Approximate typical values. Packaged products vary — the app lets you edit or scan the real label. */
const BASE_FOODS: FoodItem[] = [
  // חלבונים
  f('chickenBreast', 'חזה עוף צלוי/מבושל', 'protein', 165, 31, 0, 3.6, ['נתח', 150]),
  f('chickenBreastRaw', 'חזה עוף נא (לשקילה לפני בישול)', 'protein', 120, 22.5, 0, 2.6, ['נתח', 200]),
  f('chickenThigh', 'פרגית צלויה', 'protein', 177, 24, 0, 8.2, ['פרגית', 100]),
  f('schnitzel', 'שניצל עוף מטוגן', 'protein', 260, 22, 13, 13, ['שניצל', 120], 'label'),
  f('turkeySlices', 'פסטרמה הודו', 'protein', 104, 17.5, 4, 2, ['פרוסה', 10], 'label'),
  f('groundBeef', 'בשר בקר טחון מבושל (15%)', 'protein', 250, 26, 0, 15, ['מנה', 120]),
  f('steak', 'סטייק בקר צלוי', 'protein', 210, 30, 0, 9.6, ['סטייק', 200]),
  f('meatballs', 'קציצות בקר ברוטב', 'protein', 230, 17, 8, 15, ['קציצה', 50], 'label'),
  f('salmon', 'סלמון אפוי', 'protein', 206, 22, 0, 12.4, ['נתח', 150]),
  f('tunaWater', 'טונה במים (מסוננת)', 'protein', 116, 26, 0, 1, ['קופסה', 112], 'label'),
  f('tunaOil', 'טונה בשמן (מסוננת)', 'protein', 198, 29, 0, 8, ['קופסה', 112], 'label'),
  f('egg', 'ביצה', 'protein', 143, 12.6, 0.7, 9.5, ['ביצה', 50]),
  f('eggWhite', 'חלבון ביצה', 'protein', 52, 11, 0.7, 0.2, ['חלבון', 33]),
  f('tofu', 'טופו', 'protein', 76, 8, 1.9, 4.8, ['מנה', 100]),
  f('whey', 'אבקת חלבון (Whey)', 'protein', 380, 75, 8, 5, ['סקופ', 30], 'label'),

  // חלב וגבינות
  f('cottage5', 'קוטג׳ 5%', 'dairy', 100, 11, 3.5, 5, ['גביע', 250], 'label'),
  f('cottage3', 'קוטג׳ 3%', 'dairy', 80, 11, 3, 3, ['גביע', 250], 'label'),
  f('whiteCheese5', 'גבינה לבנה 5%', 'dairy', 95, 9, 3.5, 5, ['כף', 20], 'label'),
  f('yellowCheese', 'גבינה צהובה 28%', 'dairy', 350, 27, 1, 26, ['פרוסה', 20], 'label'),
  f('greekYogurt0', 'יוגורט יווני 0%', 'dairy', 59, 10, 3.6, 0.4, ['גביע', 150]),
  f('proYogurt', 'יוגורט חלבון (PRO)', 'dairy', 70, 10, 5, 1, ['גביע', 200], 'label'),
  f('milk3', 'חלב 3%', 'dairy', 60, 3.3, 4.8, 3, ['כוס', 240], 'label'),
  f('milk1', 'חלב 1%', 'dairy', 42, 3.4, 5, 1, ['כוס', 240], 'label'),
  f('shoko', 'שוקו', 'dairy', 85, 3.2, 11, 2.8, ['כוס', 240], 'label'),

  // דגנים ופחמימות
  f('riceWhite', 'אורז לבן מבושל', 'grains', 130, 2.7, 28, 0.3, ['כוס', 160]),
  f('riceBrown', 'אורז מלא מבושל', 'grains', 123, 2.7, 25.6, 1, ['כוס', 160]),
  f('pasta', 'פסטה מבושלת', 'grains', 158, 5.8, 31, 0.9, ['כוס', 140]),
  f('ptitim', 'פתיתים מבושלים', 'grains', 150, 5, 30, 1, ['כוס', 160], 'label'),
  f('couscous', 'קוסקוס מבושל', 'grains', 112, 3.8, 23, 0.2, ['כוס', 160]),
  f('bulgur', 'בורגול מבושל', 'grains', 83, 3, 19, 0.2, ['כוס', 180]),
  f('pita', 'פיתה', 'grains', 275, 9, 55, 1.2, ['פיתה', 90], 'label'),
  f('breadWhite', 'לחם לבן', 'grains', 265, 9, 49, 3.2, ['פרוסה', 30]),
  f('breadWhole', 'לחם מלא', 'grains', 250, 12, 43, 3.5, ['פרוסה', 33], 'label'),
  f('tortilla', 'טורטייה', 'grains', 300, 8, 50, 7.5, ['טורטייה', 60], 'label'),
  f('oats', 'שיבולת שועל', 'grains', 380, 13, 67, 7, ['חצי כוס', 40]),
  f('cornflakes', 'קורנפלקס', 'grains', 375, 7, 84, 0.4, ['כוס', 30], 'label'),
  f('granola', 'גרנולה', 'grains', 470, 10, 64, 20, ['חצי כוס', 50], 'label'),
  f('riceCakes', 'פריכיות אורז', 'grains', 390, 8, 82, 3, ['פריכית', 9], 'label'),
  f('potato', 'תפוח אדמה מבושל', 'grains', 87, 1.9, 20, 0.1, ['בינוני', 170]),
  f('sweetPotato', 'בטטה אפויה', 'grains', 90, 2, 21, 0.2, ['בינונית', 150]),
  f('bourekas', 'בורקס גבינה', 'grains', 360, 9, 33, 22, ['בורקס', 90], 'label'),

  // קטניות
  f('hummus', 'חומוס (ממרח)', 'legumes', 250, 7, 13, 19, ['כף', 30], 'label'),
  f('chickpeas', 'גרגירי חומוס מבושלים', 'legumes', 164, 8.9, 27, 2.6, ['כוס', 160]),
  f('lentils', 'עדשים מבושלות', 'legumes', 116, 9, 20, 0.4, ['כוס', 200]),
  f('beans', 'שעועית לבנה מבושלת', 'legumes', 127, 8.7, 22.8, 0.5, ['כוס', 180]),
  f('falafel', 'פלאפל', 'legumes', 333, 13, 32, 18, ['כדור', 17]),
  f('tahini', 'טחינה גולמית', 'legumes', 595, 17, 21, 54, ['כף', 15]),

  // ירקות
  f('chopSalad', 'סלט ירקות קצוץ (בלי שמן)', 'veg', 20, 0.8, 4, 0.2, ['קערה', 200]),
  f('cucumber', 'מלפפון', 'veg', 15, 0.7, 3.6, 0.1, ['מלפפון', 100]),
  f('tomato', 'עגבנייה', 'veg', 18, 0.9, 3.9, 0.2, ['עגבנייה', 120]),
  f('pepper', 'פלפל אדום', 'veg', 31, 1, 6, 0.3, ['פלפל', 150]),
  f('carrot', 'גזר', 'veg', 41, 0.9, 9.6, 0.2, ['גזר', 70]),
  f('broccoli', 'ברוקולי מבושל', 'veg', 35, 2.4, 7.2, 0.4, ['כוס', 150]),
  f('lettuce', 'חסה', 'veg', 15, 1.4, 2.9, 0.2, ['קערה', 50]),

  // פירות
  f('banana', 'בננה', 'fruit', 89, 1.1, 22.8, 0.3, ['בננה', 120]),
  f('apple', 'תפוח', 'fruit', 52, 0.3, 13.8, 0.2, ['תפוח', 180]),
  f('orange', 'תפוז', 'fruit', 47, 0.9, 11.8, 0.1, ['תפוז', 150]),
  f('dates', 'תמר מג׳הול', 'fruit', 277, 1.8, 75, 0.2, ['תמר', 24]),
  f('grapes', 'ענבים', 'fruit', 69, 0.7, 18, 0.2, ['כוס', 150]),
  f('watermelon', 'אבטיח', 'fruit', 30, 0.6, 7.6, 0.2, ['פלח', 300]),
  f('strawberries', 'תותים', 'fruit', 32, 0.7, 7.7, 0.3, ['כוס', 150]),

  // שומנים ואגוזים
  f('oliveOil', 'שמן זית', 'fats', 884, 0, 0, 100, ['כף', 14]),
  f('almonds', 'שקדים', 'fats', 579, 21, 22, 50, ['חופן', 30]),
  f('walnuts', 'אגוזי מלך', 'fats', 654, 15, 14, 65, ['חופן', 30]),
  f('peanutButter', 'חמאת בוטנים', 'fats', 588, 25, 20, 50, ['כף', 16]),
  f('avocado', 'אבוקדו', 'fats', 160, 2, 8.5, 14.7, ['חצי אבוקדו', 100]),

  // חטיפים ומתוקים
  f('bamba', 'במבה', 'snacks', 534, 15, 38, 35, ['שקית קטנה', 25], 'label'),
  f('proteinBar', 'חטיף חלבון', 'snacks', 360, 30, 35, 12, ['חטיף', 60], 'label'),
  f('darkChoc', 'שוקולד מריר 70%', 'snacks', 598, 7.8, 46, 43, ['קובייה', 10]),
  f('milkChoc', 'שוקולד חלב', 'snacks', 535, 7.6, 59, 30, ['קובייה', 10]),
  f('iceCream', 'גלידה', 'snacks', 207, 3.5, 24, 11, ['כדור', 70]),
  f('honey', 'דבש', 'snacks', 304, 0.3, 82, 0, ['כפית', 7]),
  f('sugar', 'סוכר', 'snacks', 387, 0, 100, 0, ['כפית', 4]),

  // משקאות
  f('cola', 'קולה (רגילה)', 'drinks', 42, 0, 10.6, 0, ['פחית', 330]),
  f('oj', 'מיץ תפוזים', 'drinks', 45, 0.7, 10.4, 0.2, ['כוס', 240]),
  f('cappuccino', 'קפה הפוך (חלב 3%)', 'drinks', 40, 2.2, 3.3, 2, ['כוס', 240], 'label'),

  // מנות
  f('shakshuka', 'שקשוקה', 'dishes', 100, 6, 5, 6.5, ['מנה (2 ביצים)', 250], 'label'),
  f('pizza', 'פיצה', 'dishes', 266, 11, 33, 10, ['משולש', 110]),
  f('sushi', 'סושי (מאקי)', 'dishes', 140, 5, 28, 1, ['יחידה', 25], 'label'),

  // חלבונים — עוד
  f('turkeyBreast', 'חזה הודו צלוי', 'protein', 147, 30, 0, 2, ['נתח', 150]),
  f('turkeyGround', 'הודו טחון מבושל', 'protein', 203, 27, 0, 10.4, ['מנה', 120]),
  f('chickenWings', 'כנפיים עוף צלויות', 'protein', 254, 24, 0, 17, ['כנף', 35]),
  f('chickenDrumstick', 'שוק עוף צלוי (בלי עור)', 'protein', 172, 28, 0, 5.7, ['שוק', 100]),
  f('chickenLiver', 'כבד עוף מוקפץ', 'protein', 167, 24.5, 0.9, 6.5, ['מנה', 100]),
  f('shawarmaChicken', 'שווארמה עוף (בשר בלבד)', 'protein', 210, 24, 2, 12, ['מנה', 150], 'label'),
  f('shawarmaTurkey', 'שווארמה הודו (בשר בלבד)', 'protein', 190, 25, 2, 9, ['מנה', 150], 'label'),
  f('kebab', 'קבב בקר', 'protein', 260, 18, 4, 19, ['שיפוד', 80], 'label'),
  f('burgerPatty', 'קציצת המבורגר בקר', 'protein', 250, 26, 0, 16, ['קציצה', 200]),
  f('entrecote', 'אנטריקוט צלוי', 'protein', 290, 24, 0, 21.5, ['סטייק', 250]),
  f('lambChop', 'צלעות טלה', 'protein', 294, 25, 0, 21, ['צלע', 80]),
  f('hotdog', 'נקניקייה', 'protein', 230, 12, 4, 18.5, ['נקניקייה', 50], 'label'),
  f('salami', 'סלמי', 'protein', 400, 22, 2, 34, ['פרוסה', 10], 'label'),
  f('nuggets', 'נאגטס עוף', 'protein', 280, 15, 17, 17, ['יחידה', 18], 'label'),
  f('tilapia', 'אמנון/מושט צלוי', 'protein', 128, 26, 0, 2.7, ['פילה', 150]),
  f('denis', 'דניס צלוי (נטו)', 'protein', 140, 24, 0, 4.8, ['דג נטו', 200]),
  f('cod', 'בקלה/הייק אפוי', 'protein', 105, 23, 0, 0.9, ['פילה', 150]),
  f('sardines', 'סרדינים בשמן (מסוננים)', 'protein', 208, 24.6, 0, 11.5, ['קופסה', 90]),
  f('shrimp', 'שרימפס מבושל', 'protein', 99, 24, 0.2, 0.3, ['מנה', 100]),
  f('omelette', 'חביתה (2 ביצים בשמן)', 'protein', 190, 13, 1, 15, ['חביתה', 120]),
  f('tempeh', 'טמפה', 'protein', 192, 20, 7.6, 10.8, ['מנה', 100]),
  f('soyChunks', 'גרגירי סויה (יבש)', 'protein', 345, 52, 30, 1, ['כף', 10]),
  f('edamame', 'אדממה', 'protein', 121, 12, 9, 5, ['כוס', 155]),
  f('casein', 'אבקת חלבון קזאין', 'protein', 360, 80, 6, 2, ['סקופ', 30], 'label'),
  f('veganProtein', 'אבקת חלבון צמחי', 'protein', 380, 75, 8, 6, ['סקופ', 30], 'label'),
  f('jerky', 'ג׳רקי בקר', 'protein', 280, 45, 10, 6, ['שקית', 30], 'label'),
  f('veganBurger', 'המבורגר צמחי', 'protein', 230, 17, 8, 14.5, ['קציצה', 113], 'label'),

  // חלב וגבינות — עוד
  f('cottage1', 'קוטג׳ 1%', 'dairy', 70, 11, 3.5, 1, ['גביע', 250], 'label'),
  f('whiteCheese3', 'גבינה לבנה 3%', 'dairy', 82, 9, 4, 3, ['כף', 30], 'label'),
  f('whiteCheese9', 'גבינה לבנה 9%', 'dairy', 130, 8, 3.5, 9, ['כף', 30], 'label'),
  f('labaneh', 'לבנה 5%', 'dairy', 95, 6.5, 4.5, 5, ['כף', 30], 'label'),
  f('bulgarianCheese', 'גבינה בולגרית 5%', 'dairy', 106, 15, 1.5, 4.5, ['קובייה', 30], 'label'),
  f('feta', 'פטה / בולגרית 24%', 'dairy', 264, 14, 4, 21, ['קובייה', 30]),
  f('mozzarella', 'מוצרלה', 'dairy', 280, 22, 2.2, 20, ['כדור', 125]),
  f('parmesan', 'פרמזן', 'dairy', 392, 36, 3, 26, ['כף מגורר', 5]),
  f('tzfatit', 'גבינת צפתית 5%', 'dairy', 110, 17, 1.5, 4.5, ['פרוסה', 30], 'label'),
  f('yellowCheese9', 'גבינה צהובה 9%', 'dairy', 220, 32, 1, 9, ['פרוסה', 20], 'label'),
  f('creamCheese', 'גבינת שמנת 30%', 'dairy', 300, 6, 3.5, 30, ['כף', 20], 'label'),
  f('yogurt3', 'יוגורט 3%', 'dairy', 61, 3.5, 4.7, 3, ['גביע', 200]),
  f('greekYogurt5', 'יוגורט יווני 5%', 'dairy', 95, 8, 4, 5, ['גביע', 150], 'label'),
  f('skyr', 'סקיר / יוגורט חלבון בטעמים', 'dairy', 70, 9, 6, 0.5, ['גביע', 150], 'label'),
  f('milky', 'מילקי', 'dairy', 140, 3, 19, 6, ['גביע', 100], 'label'),
  f('proteinPudding', 'פודינג חלבון', 'dairy', 75, 10, 6, 1.2, ['גביע', 200], 'label'),
  f('kefir', 'קפיר', 'dairy', 60, 3.5, 4.5, 3, ['כוס', 240]),
  f('leben', 'לבן / אשל 3%', 'dairy', 56, 3.3, 4.5, 3, ['גביע', 200], 'label'),
  f('soyMilk', 'משקה סויה', 'dairy', 40, 3.3, 2.5, 1.8, ['כוס', 240], 'label'),
  f('almondMilk', 'משקה שקדים לא ממותק', 'dairy', 15, 0.5, 0.3, 1.2, ['כוס', 240], 'label'),
  f('oatMilk', 'משקה שיבולת שועל', 'dairy', 45, 0.8, 7, 1.5, ['כוס', 240], 'label'),
  f('sourCream', 'שמנת חמוצה 15%', 'dairy', 160, 3, 4, 15, ['כף', 15], 'label'),
  f('cookingCream', 'שמנת מתוקה 32%', 'dairy', 300, 2.3, 3, 32, ['כף', 15], 'label'),
  f('proteinShake', 'משקה חלבון מוכן', 'drinks', 60, 10, 4, 0.5, ['בקבוק', 350], 'label'),

  // דגנים ופחמימות — עוד
  f('roll', 'לחמנייה', 'grains', 270, 9, 50, 3.5, ['לחמנייה', 80]),
  f('baguette', 'באגט', 'grains', 270, 9, 55, 1.5, ['פרוסה עבה', 40]),
  f('challah', 'חלה', 'grains', 290, 8.5, 52, 5.5, ['פרוסה', 40]),
  f('ryeBread', 'לחם שיפון', 'grains', 259, 8.5, 48, 3.3, ['פרוסה', 30]),
  f('speltBread', 'לחם כוסמין', 'grains', 250, 10, 45, 3, ['פרוסה', 35], 'label'),
  f('lightBread', 'לחם קל', 'grains', 200, 11, 33, 2.5, ['פרוסה', 22], 'label'),
  f('laffa', 'לאפה', 'grains', 270, 8.5, 54, 2, ['לאפה', 130], 'label'),
  f('pitaWhole', 'פיתה מלאה', 'grains', 250, 9.5, 48, 2.2, ['פיתה', 90], 'label'),
  f('tortillaWhole', 'טורטייה מלאה', 'grains', 300, 9, 48, 8, ['טורטייה', 60], 'label'),
  f('bagel', 'בייגלה ירושלמי', 'grains', 290, 10, 55, 3.5, ['בייגלה', 120], 'label'),
  f('croissant', 'קרואסון חמאה', 'grains', 406, 8.2, 45.8, 21, ['קרואסון', 60]),
  f('crackers', 'קרקר מלוח', 'grains', 430, 9, 70, 12, ['קרקר', 5], 'label'),
  f('matza', 'מצה', 'grains', 395, 10, 84, 1.5, ['מצה', 30]),
  f('quinoa', 'קינואה מבושלת', 'grains', 120, 4.4, 21.3, 1.9, ['כוס', 185]),
  f('buckwheat', 'כוסמת מבושלת', 'grains', 92, 3.4, 20, 0.6, ['כוס', 170]),
  f('pastaWhole', 'פסטה מלאה מבושלת', 'grains', 149, 6, 30, 1.7, ['כוס', 140]),
  f('eggNoodles', 'אטריות ביצים מבושלות', 'grains', 138, 4.5, 25, 2, ['כוס', 160]),
  f('riceNoodles', 'אטריות אורז מבושלות', 'grains', 108, 1.8, 24, 0.2, ['כוס', 175]),
  f('ravioli', 'רביולי', 'grains', 175, 7.5, 25, 5, ['מנה', 200], 'label'),
  f('gnocchi', 'ניוקי', 'grains', 150, 3.5, 32, 0.8, ['מנה', 200], 'label'),
  f('riceDry', 'אורז לבן (יבש, לפני בישול)', 'grains', 365, 7.1, 80, 0.7, ['כוס', 185]),
  f('pastaDry', 'פסטה (יבשה, לפני בישול)', 'grains', 371, 13, 75, 1.5, ['מנה', 80]),
  f('corn', 'תירס (קלח / גרגרים)', 'grains', 96, 3.4, 19, 1.5, ['קלח', 150]),
  f('mashedPotato', 'פירה', 'grains', 113, 2, 16, 4.5, ['כוס', 200]),
  f('fries', 'צ׳יפס', 'grains', 312, 3.4, 41, 15, ['מנה', 150]),
  f('ovenPotatoes', 'תפוחי אדמה בתנור עם שמן', 'grains', 150, 2.5, 22, 6, ['מנה', 200], 'label'),
  f('muesli', 'מוזלי', 'grains', 370, 10, 66, 6, ['חצי כוס', 45], 'label'),
  f('cheerios', 'דגני בוקר מלאים (טבעות)', 'grains', 380, 11, 72, 6.5, ['כוס', 30], 'label'),
  f('pancake', 'פנקייק', 'grains', 227, 6.4, 28, 10, ['פנקייק', 40]),
  f('proteinPancake', 'פנקייק חלבון', 'grains', 200, 18, 20, 5, ['פנקייק', 50], 'label'),
  f('oatmealMilk', 'דייסת שיבולת שועל בחלב', 'grains', 105, 4.5, 15, 3, ['קערה', 250], 'label'),
  f('burekasPotato', 'בורקס תפוחי אדמה', 'grains', 300, 5.5, 32, 16.5, ['בורקס', 100], 'label'),

  // קטניות — עוד
  f('blackBeans', 'שעועית שחורה מבושלת', 'legumes', 132, 8.9, 23.7, 0.5, ['כוס', 170]),
  f('peas', 'אפונה ירוקה מבושלת', 'legumes', 84, 5.4, 15.6, 0.2, ['כוס', 160]),
  f('lentilsDry', 'עדשים (יבש, לפני בישול)', 'legumes', 352, 24.6, 63, 1.1, ['כף', 15]),
  f('ful', 'פול מדמס', 'legumes', 110, 7.5, 15, 2.5, ['מנה', 200], 'label'),
  f('masabacha', 'מסבחה', 'legumes', 210, 8.5, 16, 12.5, ['מנה', 200], 'label'),

  // ירקות — עוד
  f('onion', 'בצל', 'veg', 40, 1.1, 9.3, 0.1, ['בצל', 110]),
  f('zucchini', 'קישוא', 'veg', 17, 1.2, 3.1, 0.3, ['קישוא', 200]),
  f('eggplant', 'חציל קלוי (בלי שמן)', 'veg', 35, 0.8, 8.7, 0.2, ['חצי חציל', 150]),
  f('friedEggplant', 'חציל מטוגן', 'veg', 230, 1.5, 9, 21, ['פרוסה', 40], 'label'),
  f('cabbage', 'כרוב', 'veg', 25, 1.3, 5.8, 0.1, ['כוס', 90]),
  f('cauliflower', 'כרובית מבושלת', 'veg', 23, 1.8, 4.1, 0.5, ['כוס', 125]),
  f('spinach', 'תרד', 'veg', 23, 2.9, 3.6, 0.4, ['כוס', 30]),
  f('mushrooms', 'פטריות', 'veg', 22, 3.1, 3.3, 0.3, ['כוס', 70]),
  f('beet', 'סלק מבושל', 'veg', 44, 1.7, 10, 0.2, ['סלק', 80]),
  f('radish', 'צנון', 'veg', 16, 0.7, 3.4, 0.1, ['צנון', 10]),
  f('greenPepper', 'פלפל ירוק', 'veg', 20, 0.9, 4.6, 0.2, ['פלפל', 120]),
  f('greenBeans', 'שעועית ירוקה מבושלת', 'veg', 35, 1.9, 7.9, 0.3, ['כוס', 125]),
  f('pickles', 'מלפפון חמוץ', 'veg', 12, 0.5, 2.3, 0.2, ['מלפפון', 35]),
  f('olives', 'זיתים', 'veg', 115, 0.8, 6, 10.7, ['זית', 4]),
  f('matbucha', 'מטבוחה', 'veg', 90, 1.5, 9, 5.5, ['כף', 30], 'label'),
  f('coleslaw', 'סלט כרוב במיונז', 'veg', 150, 1, 9, 12.5, ['כף', 30], 'label'),
  f('eggplantMayo', 'סלט חצילים במיונז', 'veg', 200, 1, 6, 19.5, ['כף', 30], 'label'),
  f('babaGanoush', 'חציל בטחינה', 'veg', 150, 3.5, 7, 12, ['כף', 30], 'label'),
  f('carrotSalad', 'סלט גזר מרוקאי', 'veg', 80, 1, 9, 4.5, ['כף', 30], 'label'),
  f('saladOil', 'סלט ירקות עם שמן זית ולימון', 'veg', 70, 1, 4.5, 5.5, ['קערה', 200], 'label'),

  // פירות — עוד
  f('pear', 'אגס', 'fruit', 57, 0.4, 15, 0.1, ['אגס', 180]),
  f('peach', 'אפרסק', 'fruit', 39, 0.9, 9.5, 0.3, ['אפרסק', 150]),
  f('plum', 'שזיף', 'fruit', 46, 0.7, 11.4, 0.3, ['שזיף', 65]),
  f('mango', 'מנגו', 'fruit', 60, 0.8, 15, 0.4, ['מנגו (נטו)', 300]),
  f('pineapple', 'אננס', 'fruit', 50, 0.5, 13, 0.1, ['פרוסה', 85]),
  f('kiwi', 'קיווי', 'fruit', 61, 1.1, 14.7, 0.5, ['קיווי', 75]),
  f('clementine', 'קלמנטינה', 'fruit', 53, 0.8, 13.3, 0.3, ['קלמנטינה', 75]),
  f('grapefruit', 'אשכולית', 'fruit', 42, 0.8, 10.7, 0.1, ['חצי אשכולית', 125]),
  f('pomegranate', 'רימון (גרגרים)', 'fruit', 83, 1.7, 18.7, 1.2, ['כוס', 175]),
  f('melon', 'מלון', 'fruit', 34, 0.8, 8.2, 0.2, ['פלח', 150]),
  f('cherries', 'דובדבנים', 'fruit', 63, 1.1, 16, 0.2, ['כוס', 140]),
  f('blueberries', 'אוכמניות', 'fruit', 57, 0.7, 14.5, 0.3, ['כוס', 150]),
  f('figs', 'תאנה טרייה', 'fruit', 74, 0.8, 19.2, 0.3, ['תאנה', 50]),
  f('persimmon', 'אפרסמון', 'fruit', 70, 0.6, 18.6, 0.2, ['אפרסמון', 170]),
  f('guava', 'גויאבה', 'fruit', 68, 2.6, 14.3, 1, ['גויאבה', 55]),
  f('driedApricot', 'משמש מיובש', 'fruit', 241, 3.4, 62.6, 0.5, ['יחידה', 8]),
  f('raisins', 'צימוקים', 'fruit', 299, 3.1, 79, 0.5, ['כף', 10]),
  f('datesDeglet', 'תמר דקל נור', 'fruit', 282, 2.5, 75, 0.4, ['תמר', 8]),
  f('prunes', 'שזיפים מיובשים', 'fruit', 240, 2.2, 64, 0.4, ['יחידה', 10]),

  // שומנים, אגוזים ורטבים — עוד
  f('cashew', 'קשיו', 'fats', 553, 18, 30, 44, ['חופן', 30]),
  f('pistachio', 'פיסטוקים (קלופים)', 'fats', 560, 20, 28, 45, ['חופן', 30]),
  f('peanuts', 'בוטנים קלויים', 'fats', 585, 24, 21, 50, ['חופן', 30]),
  f('sunflowerSeeds', 'גרעיני חמניות (קלופים)', 'fats', 582, 19, 24, 50, ['חופן', 30]),
  f('pumpkinSeeds', 'גרעיני דלעת (קלופים)', 'fats', 559, 30, 11, 49, ['חופן', 30]),
  f('hazelnuts', 'אגוזי לוז', 'fats', 628, 15, 17, 61, ['חופן', 30]),
  f('chia', 'זרעי צ׳יה', 'fats', 486, 17, 42, 31, ['כף', 12]),
  f('flax', 'זרעי פשתן טחונים', 'fats', 534, 18, 29, 42, ['כף', 7]),
  f('almondButter', 'חמאת שקדים', 'fats', 614, 21, 19, 55.5, ['כף', 16]),
  f('butter', 'חמאה', 'fats', 717, 0.9, 0.1, 81, ['כפית', 5]),
  f('mayo', 'מיונז', 'fats', 680, 1, 1, 75, ['כף', 14], 'label'),
  f('mayoLight', 'מיונז לייט', 'fats', 300, 0.5, 8, 30, ['כף', 14], 'label'),
  f('canolaOil', 'שמן קנולה / צמחי', 'fats', 884, 0, 0, 100, ['כף', 13]),
  f('tahiniSauce', 'טחינה מוכנה (מדוללת)', 'fats', 290, 8.5, 6, 26, ['כף', 20], 'label'),
  f('ketchup', 'קטשופ', 'fats', 101, 1, 25, 0.1, ['כף', 17]),
  f('schug', 'סחוג', 'fats', 120, 2, 8, 9, ['כפית', 8], 'label'),
  f('amba', 'עמבה', 'fats', 80, 0.5, 15, 2, ['כף', 20], 'label'),

  // חטיפים ומתוקים — עוד
  f('bissli', 'ביסלי', 'snacks', 490, 9, 63, 22.5, ['שקית', 70], 'label'),
  f('chips', 'תפוצ׳יפס', 'snacks', 536, 7, 53, 34, ['שקית', 50]),
  f('tortillaChips', 'טורטייה צ׳יפס / דוריטוס', 'snacks', 500, 7, 63, 24, ['שקית', 70], 'label'),
  f('pretzels', 'בייגלה קטנים מלוחים', 'snacks', 380, 10, 79, 3, ['חופן', 30]),
  f('popcorn', 'פופקורן (אוויר)', 'snacks', 387, 13, 78, 4.5, ['כוס', 8]),
  f('cookies', 'עוגיות פתי בר', 'snacks', 430, 7.5, 76, 11, ['עוגייה', 6], 'label'),
  f('oreo', 'עוגיות אוראו', 'snacks', 480, 5, 69, 20, ['עוגייה', 11], 'label'),
  f('wafer', 'ופל', 'snacks', 520, 5.5, 63, 27.5, ['אצבע', 20], 'label'),
  f('krembo', 'קרמבו', 'snacks', 400, 3.5, 66, 13.5, ['קרמבו', 25], 'label'),
  f('rugelach', 'רוגלך שוקולד', 'snacks', 430, 6, 52, 22, ['יחידה', 25], 'label'),
  f('cake', 'עוגת שמרים / עוגה ביתית', 'snacks', 380, 6, 50, 17.5, ['פרוסה', 60], 'label'),
  f('cheesecake', 'עוגת גבינה', 'snacks', 320, 6, 25, 22, ['פרוסה', 100], 'label'),
  f('sufganiya', 'סופגנייה', 'snacks', 400, 6, 45, 22, ['סופגנייה', 80], 'label'),
  f('granolaBar', 'חטיף דגנים', 'snacks', 420, 6, 68, 14, ['חטיף', 25], 'label'),
  f('proteinCookie', 'עוגיית חלבון', 'snacks', 400, 25, 45, 13, ['עוגייה', 60], 'label'),
  f('gummies', 'סוכריות גומי', 'snacks', 340, 6, 80, 0, ['חופן', 30]),
  f('frozenYogurt', 'פרוזן יוגורט', 'snacks', 130, 3.5, 24, 2, ['כוס', 150], 'label'),
  f('popsicle', 'ארטיק קרח', 'snacks', 80, 0, 20, 0, ['ארטיק', 70], 'label'),
  f('nutella', 'ממרח שוקולד-אגוזים', 'snacks', 539, 6.3, 57.5, 30.9, ['כף', 20]),
  f('halva', 'חלבה', 'snacks', 520, 12, 50, 30, ['פרוסה', 30], 'label'),
  f('silan', 'סילאן', 'snacks', 290, 1.5, 70, 0, ['כף', 20], 'label'),
  f('jam', 'ריבה', 'snacks', 250, 0.4, 62, 0.1, ['כף', 20]),

  // משקאות — עוד
  f('colaZero', 'קולה זירו / דיאט', 'drinks', 0.3, 0, 0, 0, ['פחית', 330], 'label'),
  f('soda', 'משקה מוגז מתוק (ספרייט/פאנטה)', 'drinks', 40, 0, 10, 0, ['פחית', 330], 'label'),
  f('iceTea', 'תה קר ממותק', 'drinks', 30, 0, 7.5, 0, ['בקבוק', 500], 'label'),
  f('appleJuice', 'מיץ תפוחים', 'drinks', 46, 0.1, 11.3, 0.1, ['כוס', 240]),
  f('lemonade', 'לימונדה', 'drinks', 40, 0, 10, 0, ['כוס', 240], 'label'),
  f('energyDrink', 'משקה אנרגיה', 'drinks', 45, 0, 11, 0, ['פחית', 250], 'label'),
  f('sportsDrink', 'משקה ספורט (איזוטוני)', 'drinks', 25, 0, 6, 0, ['בקבוק', 500], 'label'),
  f('blackCoffee', 'קפה שחור / אספרסו', 'drinks', 2, 0.1, 0, 0, ['כוס', 200]),
  f('teaSugar', 'תה עם כפית סוכר', 'drinks', 8, 0, 2, 0, ['כוס', 240]),
  f('icedCoffee', 'אייס קפה', 'drinks', 70, 2, 13, 1, ['כוס', 300], 'label'),
  f('smoothie', 'שייק פירות', 'drinks', 55, 0.8, 13, 0.2, ['כוס', 300], 'label'),
  f('coconutWater', 'מי קוקוס', 'drinks', 19, 0.7, 3.7, 0.2, ['כוס', 240]),

  // מנות — אוכל רחוב ובית
  f('shawarmaPita', 'שווארמה בפיתה (מנה מלאה)', 'dishes', 230, 12, 22, 10.5, ['מנה', 350], 'label'),
  f('shawarmaLaffa', 'שווארמה בלאפה', 'dishes', 235, 12, 23, 10.5, ['מנה', 450], 'label'),
  f('falafelPita', 'פלאפל בפיתה (מנה מלאה)', 'dishes', 220, 6.5, 26, 10, ['מנה', 350], 'label'),
  f('sabich', 'סביח בפיתה', 'dishes', 215, 7, 22, 11, ['מנה', 350], 'label'),
  f('schnitzelPita', 'שניצל בפיתה (עם סלט)', 'dishes', 245, 12.5, 24, 11, ['מנה', 350], 'label'),
  f('jerusalemMix', 'מעורב ירושלמי בפיתה', 'dishes', 230, 14, 18, 11.5, ['מנה', 350], 'label'),
  f('burgerBun', 'המבורגר בלחמנייה', 'dishes', 255, 13, 24, 12, ['מנה', 250], 'label'),
  f('hummusPlate', 'צלחת חומוס במסעדה', 'dishes', 230, 8, 15, 15.5, ['צלחת', 300], 'label'),
  f('mujadara', 'מג׳דרה', 'dishes', 165, 5.5, 26, 4.5, ['מנה', 250], 'label'),
  f('jachnun', 'ג׳חנון', 'dishes', 380, 6, 45, 19.5, ['ג׳חנון', 150], 'label'),
  f('malawach', 'מלאווח', 'dishes', 340, 6, 38, 18, ['מלאווח', 140], 'label'),
  f('kubbeFried', 'קובה מטוגנת', 'dishes', 290, 11, 28, 15, ['קובה', 80], 'label'),
  f('kubbeSoup', 'מרק קובה', 'dishes', 70, 4, 8, 2.5, ['קערה', 400], 'label'),
  f('lentilSoup', 'מרק עדשים', 'dishes', 70, 4.5, 10, 1.5, ['קערה', 350], 'label'),
  f('vegSoup', 'מרק ירקות', 'dishes', 35, 1.2, 6, 0.8, ['קערה', 350], 'label'),
  f('chickenSoup', 'מרק עוף (עם עוף וירקות)', 'dishes', 55, 5.5, 3, 2.3, ['קערה', 350], 'label'),
  f('chickenRice', 'עוף ואורז (צלחת)', 'dishes', 160, 12, 18, 4.5, ['צלחת', 400], 'label'),
  f('schnitzelPuree', 'שניצל ופירה (צלחת)', 'dishes', 190, 10, 18, 8.5, ['צלחת', 400], 'label'),
  f('couscousStew', 'קוסקוס עם מרק ירקות ועוף', 'dishes', 120, 7, 16, 3, ['צלחת', 450], 'label'),
  f('cholent', 'חמין / צ׳ולנט', 'dishes', 160, 9, 16, 6.5, ['צלחת', 350], 'label'),
  f('stuffedPeppers', 'פלפל ממולא (בשר ואורז)', 'dishes', 120, 6.5, 12, 5, ['פלפל', 200], 'label'),
  f('beefStew', 'תבשיל בקר (גולש)', 'dishes', 150, 15, 6, 7.5, ['מנה', 250], 'label'),
  f('pastaBolognese', 'פסטה בולונז', 'dishes', 150, 7.5, 18, 5.5, ['צלחת', 350], 'label'),
  f('pastaCream', 'פסטה ברוטב שמנת', 'dishes', 190, 5.5, 20, 10, ['צלחת', 350], 'label'),
  f('pastaTomato', 'פסטה ברוטב עגבניות', 'dishes', 130, 4.5, 23, 2.5, ['צלחת', 350], 'label'),
  f('lasagna', 'לזניה', 'dishes', 160, 9, 14, 7.5, ['ריבוע', 250], 'label'),
  f('quiche', 'קיש', 'dishes', 260, 8, 17, 18, ['פרוסה', 120], 'label'),
  f('friedRice', 'אורז מוקפץ', 'dishes', 170, 5, 24, 6, ['צלחת', 350], 'label'),
  f('wokNoodles', 'נודלס מוקפצים עם עוף', 'dishes', 160, 8, 20, 5, ['צלחת', 400], 'label'),
  f('sushiRoll', 'סושי אינסייד-אאוט סלמון', 'dishes', 170, 6.5, 26, 4.5, ['יחידה', 30], 'label'),
  f('springRoll', 'אגרול', 'dishes', 250, 6, 28, 12.5, ['אגרול', 80], 'label'),
  f('burrito', 'בוריטו עוף', 'dishes', 200, 10, 22, 7.5, ['בוריטו', 300], 'label'),
  f('toast', 'טוסט גבינה צהובה', 'dishes', 290, 13, 30, 12.5, ['טוסט', 150], 'label'),
  f('eggSalad', 'סלט ביצים', 'dishes', 210, 9, 2, 18.5, ['כף', 30], 'label'),
  f('tunaSalad', 'סלט טונה במיונז', 'dishes', 220, 15, 2, 17, ['כף', 30], 'label'),
  f('caesarSalad', 'סלט קיסר עם עוף', 'dishes', 150, 10, 6, 9.5, ['קערה', 300], 'label'),
  f('greekSalad', 'סלט יווני', 'dishes', 110, 4, 4.5, 8.5, ['קערה', 300], 'label'),
  f('tabouleh', 'טבולה', 'dishes', 120, 2.5, 13, 7, ['מנה', 150], 'label'),
  f('vegSchnitzel', 'שניצל צמחוני / תירס', 'dishes', 230, 4, 25, 12.5, ['שניצל', 100], 'label'),

  // מוצרי חלבון מהסופר — ערכים מתוויות המוצרים (Open Food Facts). מותגים משנים מתכונים: התווית שבידך קובעת.
  f('proPita', 'פיתה חלבון PRO 21', 'grains', 178, 21.4, 15, 1.7, ['פיתה', 80], 'label'),
  f('speltPita', 'פיתה כוסמין', 'grains', 199, 11.9, 39.4, 1.4, ['פיתה', 90], 'label'),
  f('angelProBread', 'לחם PRO אנג׳ל (חלבון)', 'grains', 220, 28.2, 25.2, 3.4, ['פרוסה', 30], 'label'),
  f('agamiProBread', 'לחם PRO אגמי (חלבון)', 'grains', 245, 28.2, 8.6, 8.2, ['פרוסה', 22], 'label'),
  f('dganitProBread', 'לחם PRO דגנית מלא (חלבון)', 'grains', 220, 24, 20, 2.9, ['פרוסה', 22], 'label'),
  f('branflakesProtein', 'ברנפלקס אקסטרה חלבון (תלמה)', 'grains', 348, 20, 62.3, 2.4, ['מנה', 50], 'label'),
  f('proteinGranola', 'גרנולה חלבון (תלמה)', 'grains', 431, 23.7, 51.3, 12.7, ['מנה', 30], 'label'),
  f('danoneProNatural', 'דנונה PRO טבעי', 'dairy', 88, 11.6, 4.1, 2, ['גביע', 215], 'label'),
  f('danoneProFlavor', 'דנונה PRO בטעמים 0%', 'dairy', 57, 10, 3.75, 0, ['גביע', 200], 'label'),
  f('yoplaitGo', 'יופלה GO יוגורט חלבון', 'dairy', 68, 10, 3, 1.8, ['גביע', 200], 'label'),
  f('tnuvaGoCup', 'תנובה GO גביע חלבון', 'dairy', 95, 10, 6, 3, ['גביע', 200], 'label'),
  f('tnuvaGoPudding', 'תנובה GO מעדן חלבון', 'dairy', 108, 10, 12, 2, ['גביע', 150], 'label'),
  f('mullerProPudding', 'מולר מעדן חלבון', 'dairy', 94, 10, 8.7, 1.6, ['גביע', 200], 'label'),
  f('greekProteinYogurt', 'יוגורט יווני חלבון (גד)', 'dairy', 117, 10, 4.5, 6.5, ['גביע', 150], 'label'),
  f('proteinMilk', 'חלב מועשר בחלבון (טרה)', 'dairy', 64, 6.5, 4.9, 2, ['כוס', 250], 'label'),
  f('mullerProteinDrink', 'משקה חלבון מולר', 'drinks', 40, 7.2, 2.9, 0, ['בקבוק', 350], 'label'),
  f('proteinCoffeeDrink', 'משקה קפה חלבון (יטבתה)', 'drinks', 37, 7.2, 2.1, 0, ['בקבוק', 350], 'label'),
  f('tnuvaGoDrink', 'משקה חלבון תנובה GO', 'drinks', 67, 7.4, 5, 1.9, ['בקבוק', 340], 'label'),
  f('joePro', 'משקה חלבון JoePro', 'drinks', 56, 10, 3.7, 0, ['בקבוק', 330], 'label'),
  f('proteinIceCream', 'גלידת חלבון (Pro Cream)', 'snacks', 244, 15.2, 28.7, 8.8, ['גביע', 110], 'label'),
  f('proteinBarAllin', 'חטיף חלבון All In', 'snacks', 348, 28.3, 28.2, 13.7, ['חטיף', 45], 'label'),
  f('proteinBarMaxx', 'חטיף חלבון Maxx', 'snacks', 348, 34, 31, 11, ['חטיף', 50], 'label'),
  f('proteinBarWin', 'חטיף חלבון Win', 'snacks', 355, 31.2, 35.9, 13.1, ['חטיף', 40], 'label'),
  f('proteinBarProud', 'חטיף חלבון Proud', 'snacks', 372, 31, 35.6, 15.8, ['חטיף', 55], 'label'),
  f('proteinBarStrauss', 'חטיף חלבון שטראוס', 'snacks', 338, 33.3, 28.3, 12, ['חטיף', 40], 'label'),
  f('proteinChips', 'צ׳יפס חלבון', 'snacks', 449, 28, 52, 14, ['שקית', 35], 'label'),
  f('proteinWafer', 'ופל חלבון', 'snacks', 538, 32.5, 20.8, 37.5, ['ופל', 40], 'label'),
  f('proBurger', 'המבורגר PRO רזה', 'protein', 115, 18.6, 2, 3.4, ['קציצה', 125], 'label'),
];

const patched = (x: FoodItem): FoodItem => {
  const p = PATCH[x.id];
  return p ? { ...x, aliases: p.aliases ?? x.aliases, units: [...(x.units ?? []), ...(p.units ?? []).map(([he, g]) => ({ he, g }))] } : x;
};
export const FOODS: FoodItem[] = [...BASE_FOODS.map(patched), ...MORE_FOODS];

/** All the servings of a food, the main one first. */
export function servings(x: FoodItem): { he: string; g: number }[] {
  return [...(x.unit ? [x.unit] : []), ...(x.units ?? [])];
}

/** Liquids are measured in ml. */
export const isLiquid = (x: FoodItem) => x.cat === 'drinks' || x.cat === 'alcohol';

export const FOOD_BY_ID: Record<string, FoodItem> = Object.fromEntries(FOODS.map((x) => [x.id, x]));

/** Edible grams of one egg by the size printed on Israeli cartons (S 43–53, M 53–63, L 63–73, XL 73+ g with shell). */
const EGG_G: Record<string, number> = { S: 42, M: 51, L: 60, XL: 68 };
export function eggSize(name: string): keyof typeof EGG_G | null {
  if (!/ביצ|egg/i.test(name)) return null;
  if (/איטרי|אטרי|נודלס|פסטה|לוקשן|noodle|pasta/i.test(name)) return null; // egg noodles are not egg cartons
  const m = name.toUpperCase().match(/(?:^|[^A-Z])(XL|L|M|S)(?![A-Z])/);
  if (m) return m[1] as keyof typeof EGG_G;
  // shelf names in Hebrew, sometimes cut short: "גדול", "גדו", "בינוני", "בינו", "גדול מאוד" / "ענק"
  if (/גדול(?:ות|ים)?\s+מאוד|ענק/.test(name)) return 'XL';
  if (/(?:^|\s)גדו(?:ל|לות|לים)?(?:\s|$|['"׳])/.test(name)) return 'L';
  if (/(?:^|\s)בינו(?:ני|ניות|נים)?(?:\s|$|['"׳])/.test(name)) return 'M';
  if (/(?:^|\s)קטנ?(?:ות|ים)?(?:\s|$)/.test(name)) return 'S';
  return null;
}
/** A scanned egg carton is counted per egg of the right size, never as a whole carton or the wrong size. */
export function withEggUnit<T extends Partial<FoodItem>>(f: T): T & Pick<FoodItem, 'unit' | 'units'> {
  const size = eggSize(f.he ?? '');
  if (!size) return f;
  const egg = { he: `ביצה ${size}`, g: EGG_G[size] };
  const rest = [f.unit, ...(f.units ?? [])].filter((u): u is { he: string; g: number } => !!u && !/ביצה/.test(u.he));
  return { ...f, unit: egg, units: rest.length ? rest : undefined };
}
