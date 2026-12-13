import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module from the server folder
import { cleanProduct, validCode } from '../server/lib/product.js';
import { parseOff } from '../src/lib/off';

describe('shared barcode database — validation', () => {
  it('accepts real barcodes only (GTIN checksum)', () => {
    expect(validCode('7290110113469')).toBe(true); // Coca-Cola Zero Israel
    expect(validCode('5449000312211')).toBe(true);
    expect(validCode('7290110113468')).toBe(false); // last digit wrong
    expect(validCode('123')).toBe(false);
    expect(validCode('abc0000000000')).toBe(false);
  });
  const ok = { code: '7290110113469', name: 'שוופס מוגז עדין אפרסק', cat: 'drinks', per100: { kcal: 20, p: 0, c: 4.9, f: 0 }, size: 330, source: 'label' };
  it('keeps a sane product', () => {
    const r = cleanProduct(ok);
    expect(r.error).toBeUndefined();
    expect(r.product.per100).toEqual({ kcal: 20, p: 0, c: 4.9, f: 0 });
    expect(r.product.source).toBe('label');
  });
  it('refuses values that cannot be food', () => {
    expect(cleanProduct({ ...ok, per100: { kcal: 20, p: 60, c: 60, f: 0 } }).error).toBe('values'); // > 100 g per 100 g
    expect(cleanProduct({ ...ok, per100: { kcal: 400, p: 0, c: 4.9, f: 0 } }).error).toBe('energy'); // energy doesn't add up
    expect(cleanProduct({ ...ok, name: 'x' }).error).toBe('name');
    expect(cleanProduct({ ...ok, name: '<script>alert(1)</script>' }).product.name).not.toContain('<');
  });
  it('alcohol may have energy the macros do not explain', () => {
    expect(cleanProduct({ ...ok, cat: 'alcohol', per100: { kcal: 43, p: 0.5, c: 3.6, f: 0 } }).error).toBeUndefined();
  });
});

describe('Open Food Facts parsing', () => {
  it('a drink with only energy + carbs filled is complete (protein/fat are 0)', () => {
    const r = parseOff('7290000000001', { status: 1, product: { product_name_he: 'משקה', quantity: '330 מ"ל', product_quantity: 330, categories_tags: ['en:beverages'], nutriments: { 'energy-kcal_100g': 42, carbohydrates_100g: 10.6 } } });
    expect(r?.complete).toBe(true);
    expect(r?.food.cat).toBe('drinks');
    expect(r?.food.per100).toEqual({ kcal: 42, p: 0, c: 10.6, f: 0 });
    expect(r?.food.unit).toEqual({ he: 'פחית / בקבוק קטן', g: 330 });
  });
  it('does not zero-fill when the numbers do not add up', () => {
    const r = parseOff('1', { status: 1, product: { product_name: 'X', nutriments: { 'energy-kcal_100g': 500, carbohydrates_100g: 50 } } });
    expect(r?.complete).toBe(false);
  });
  it('per-serving only → converted to per 100', () => {
    const r = parseOff('1', { status: 1, product: { product_name: 'Bar', serving_quantity: 40, nutriments: { 'energy-kcal_serving': 160, proteins_serving: 8, carbohydrates_serving: 20, fat_serving: 5.3 } } });
    expect(r?.complete).toBe(true);
    expect(r?.food.per100.kcal).toBe(400);
    expect(r?.food.per100.p).toBe(20);
  });
});
