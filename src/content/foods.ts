import type { Macros } from '../engine/nutrition';

export type FoodCat = 'protein' | 'dairy' | 'grains' | 'legumes' | 'veg' | 'fruit' | 'fats' | 'snacks' | 'drinks' | 'dishes';

export interface FoodItem {
  id: string;
  he: string;
  cat: FoodCat;
  /** Values per 100 g (or 100 ml). */
  per100: Macros;
  /** A common serving, e.g. 1 pita = 90 g. */
  unit?: { he: string; g: number };
  /** usda = USDA FoodData Central typical values; label = typical Israeli label; custom/off = user / Open Food Facts. */
  src: 'usda' | 'label' | 'custom' | 'off';
  barcode?: string;
}

export const CAT_HE: Record<FoodCat, string> = {
  protein: '🍗 חלבונים', dairy: '🥛 חלב וגבינות', grains: '🍞 דגנים ופחמימות', legumes: '🫘 קטניות',
  veg: '🥗 ירקות', fruit: '🍎 פירות', fats: '🥑 שומנים ואגוזים', snacks: '🍫 חטיפים ומתוקים', drinks: '🥤 משקאות', dishes: '🍲 מנות',
};

function f(id: string, he: string, cat: FoodCat, kcal: number, p: number, c: number, fat: number, unit?: [string, number], src: FoodItem['src'] = 'usda'): FoodItem {
  return { id, he, cat, per100: { kcal, p, c, f: fat }, unit: unit ? { he: unit[0], g: unit[1] } : undefined, src };
}

/** Approximate typical values. Packaged products vary — the app lets you edit or scan the real label. */
export const FOODS: FoodItem[] = [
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
];

export const FOOD_BY_ID: Record<string, FoodItem> = Object.fromEntries(FOODS.map((x) => [x.id, x]));
