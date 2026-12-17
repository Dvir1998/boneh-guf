import { describe, expect, it } from 'vitest';
import { eggSize } from '../src/content/foods';

describe('eggSize from supermarket shelf names', () => {
  it.each([
    ['ביצים L תבנית 12יח\' גליקסמן', 'L'], ['ביצים רגילות 12 יח M', 'M'], ['ביצים ארוזות XL 12יחידות', 'XL'],
    ['ביצים 18 יח גדול לסר', 'L'], ['ביצים חופש 12 יח גדו', 'L'], ['ביצים 18 יח בינוני ל', 'M'],
    ['ביצים גדולות מאוד 12 יח', 'XL'], ['ביצים גדול L 12 יח\'', 'L'],
  ])('%s → %s', (name, size) => expect(eggSize(name)).toBe(size));
  it.each(['איטריות ביצים 500 גרם Bechtle', 'ביצים דק 200 גר\' 24X( נודלס).אט', 'סלט ביצים 200 גרם', 'חלב 3% 1 ליטר'])('%s → none', (name) => expect(eggSize(name)).toBeNull());
});
