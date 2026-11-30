import type { Macros } from '../engine/nutrition';
import { portion, sum } from '../engine/nutrition';
import { FOOD_BY_ID } from './foods';

/** High-protein meal ideas built from foods in the database — one tap adds every item. */
export interface MealIdea { id: string; he: string; icon: string; when: 'breakfast' | 'main' | 'snack'; items: [string, number][] }

export const MEAL_IDEAS: MealIdea[] = [
  { id: 'omelette', he: 'חביתה 3 ביצים, גבינה לבנה ולחם מלא', icon: '🍳', when: 'breakfast', items: [['egg', 150], ['whiteCheese5', 100], ['breadWhole', 60], ['chopSalad', 150]] },
  { id: 'shakshuka', he: 'שקשוקה עם קוטג׳ ולחם מלא', icon: '🍅', when: 'breakfast', items: [['shakshuka', 250], ['cottage5', 125], ['breadWhole', 60]] },
  { id: 'yogurtBowl', he: 'יוגורט חלבון, גרנולה ובננה', icon: '🥣', when: 'breakfast', items: [['proYogurt', 200], ['granola', 30], ['banana', 120]] },
  { id: 'shake', he: 'שייק חלבון בננה וחמאת בוטנים', icon: '🥤', when: 'snack', items: [['whey', 30], ['milk1', 300], ['banana', 120], ['peanutButter', 15]] },
  { id: 'cottageSnack', he: 'קוטג׳ עם פריכיות וירקות', icon: '🥒', when: 'snack', items: [['cottage5', 250], ['riceCakes', 20], ['cucumber', 100]] },
  { id: 'pudding', he: 'פודינג חלבון ותותים', icon: '🍓', when: 'snack', items: [['proteinPudding', 200], ['strawberries', 150]] },
  { id: 'chickenRice', he: 'חזה עוף, אורז וסלט', icon: '🍗', when: 'main', items: [['chickenBreast', 150], ['riceWhite', 200], ['chopSalad', 150], ['oliveOil', 5]] },
  { id: 'tunaPita', he: 'פיתה טונה עם ירקות', icon: '🥙', when: 'main', items: [['pita', 90], ['tunaWater', 112], ['tomato', 80], ['cucumber', 80], ['tahiniSauce', 15]] },
  { id: 'schnitzelPuree', he: 'שניצל, פירה וסלט', icon: '🍽️', when: 'main', items: [['schnitzel', 150], ['mashedPotato', 200], ['chopSalad', 150]] },
  { id: 'salmon', he: 'סלמון, בטטה וברוקולי', icon: '🐟', when: 'main', items: [['salmon', 150], ['sweetPotato', 200], ['broccoli', 150]] },
  { id: 'bolognese', he: 'פסטה עם בשר טחון', icon: '🍝', when: 'main', items: [['groundBeef', 120], ['pasta', 200], ['tomato', 100]] },
  { id: 'shawarmaPlate', he: 'צלחת שווארמה הודו, אורז וטחינה', icon: '🥗', when: 'main', items: [['shawarmaTurkey', 150], ['riceWhite', 150], ['chopSalad', 150], ['tahiniSauce', 20]] },
  { id: 'steak', he: 'סטייק, תפוח אדמה וסלט', icon: '🥩', when: 'main', items: [['steak', 200], ['potato', 200], ['chopSalad', 150]] },
  { id: 'turkeySandwich', he: 'כריך פסטרמה הודו וגבינה צהובה 9%', icon: '🥪', when: 'snack', items: [['breadWhole', 70], ['turkeySlices', 60], ['yellowCheese9', 40], ['tomato', 80]] },
];

export function ideaMacros(m: MealIdea): Macros {
  return sum(m.items.map(([id, g]) => portion(FOOD_BY_ID[id].per100, g)));
}
