import { describe, expect, it } from 'vitest';
import { validFoodCode } from '../src/lib/barcode';

describe('food barcode check digit', () => {
  it('accepts real EAN-13, EAN-8 and UPC-A codes', () => {
    expect(validFoodCode('4006381333931')).toBe(true);
    expect(validFoodCode('96385074')).toBe(true);
    expect(validFoodCode('036000291452')).toBe(true);
  });
  it('rejects half-read or wrong codes', () => {
    expect(validFoodCode('4006381333932')).toBe(false);
    expect(validFoodCode('400638133393')).toBe(false);
    expect(validFoodCode('abc')).toBe(false);
    expect(validFoodCode('')).toBe(false);
    expect(validFoodCode('https://x.com')).toBe(false);
  });
});
