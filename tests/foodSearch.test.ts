import { describe, expect, it } from 'vitest';
import { FOODS } from '../src/content/foods';
import { near, norm, searchFoods } from '../src/lib/foodSearch';

const top = (q: string, n = 3) => searchFoods(FOODS, q).slice(0, n).map((x) => x.id);

describe('normalizing', () => {
  it('ignores geresh, quotes, final letters and extra spaces', () => {
    expect(norm("קפוצ'ינו")).toBe(norm('קפוצ׳ינו'));
    expect(norm('  חומוס   ')).toBe('חומוס');
    expect(norm('מרק עדשים')).toBe('מרק עדשימ');
  });
  it('one letter off is near, two is not', () => {
    expect(near('שניצל', 'שנצל')).toBe(true);
    expect(near('שניצל', 'שינצל')).toBe(true);
    expect(near('שניצל', 'שבצגל')).toBe(false);
  });
});

describe('finding food the way people type', () => {
  it('other names', () => {
    expect(top('קפוצינו')).toContain('cappuccino');
    expect(top('הפוך')).toContain('cappuccino');
    expect(top('קוקה קולה')[0]).toBe('cola');
    expect(top('אמריקנו')).toContain('blackCoffee');
    expect(top('רד בול')).toContain('redBull');
  });
  it('"בירה" lists the beers, brands without the word too', () => {
    const r = searchFoods(FOODS, 'בירה');
    expect(r.filter((x) => x.cat === 'alcohol').length).toBeGreaterThanOrEqual(15);
    expect(top('גולדסטר')[0]).toBe('beerGoldstar');
    expect(top('הייניקן')[0]).toBe('beerHeineken');
    expect(top('יין אדום')[0]).toBe('wineRed');
  });
  it('word order and a typo', () => {
    expect(top('לאפה שווארמה')).toContain('shawarmaLaffa');
    expect(top('שנצל')).toContain('schnitzel');
    expect(top('סביך')).toContain('sabich');
  });
  it('what you eat most comes first', () => {
    const freq = new Map([['cottage3', 9]]);
    expect(searchFoods(FOODS, 'קוטג', { freq })[0].id).toBe('cottage3');
  });
  it('a nonsense word finds nothing', () => {
    expect(searchFoods(FOODS, 'קסקסקסקס')).toHaveLength(0);
  });
});

describe('ranking', () => {
  it('the everyday beer first, and no typo guesses when real matches exist', () => {
    expect(top('בירה', 1)[0]).toBe('beerGoldstar');
    expect(searchFoods(FOODS, 'קוקה קולה').map((x) => x.id)).not.toContain('kubbeSoup');
  });
});

describe('Israeli soft drinks', () => {
  it('finds the brands people actually buy', () => {
    expect(top('שוופס פירות מוגז עדין', 1)[0]).toBe('schweppesLight');
    expect(top('שוופס', 6)).toEqual(expect.arrayContaining(['schweppesLight', 'schweppesLemonade', 'schweppesTonic']));
    expect(top('פאנטה', 1)[0]).toBe('fanta');
    expect(top('ספרייט', 1)[0]).toBe('sprite');
    expect(top('פיוז טי', 1)[0]).toBe('fuzeTea');
    expect(top('פריגת', 3)).toContain('prigatGrape');
    expect(top('רד בול', 1)[0]).toBe('redBull');
    expect(top('נביעות', 1)[0]).toBe('neviotFlavored');
  });
});
