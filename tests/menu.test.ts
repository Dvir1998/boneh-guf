// @ts-expect-error — plain JS server module
import { cleanMenu, mergeMenus, nameKey, urlKey, pageText, orderPrompt, fetchMenu } from '../server/lib/menu.js';
import { describe, expect, it } from 'vitest';
import { menuLinkFrom, quickItems, toMenu, viewDishes, type Dish } from '../src/lib/menu';

const dish = (o: Partial<Dish>): Dish => ({ name: 'x', section: '', desc: '', price: 0, grams: 0, kcal: 500, p: 20, c: 50, f: 20, stated: false, inc: [], ...o });

describe('server: menu reading', () => {
  it('cleans model output: dedupes, clamps, fixes macros that cannot add up', () => {
    const m = cleanMenu({ restaurant_he: 'בורגר <b>', cuisine_he: 'המבורגרים', dishes: [
      { name_he: 'המבורגר', section_he: 'עיקריות', desc_he: 'עם צ׳יפס', price: 68, grams: 250, kcal: 900, protein: 45, carbs: 80, fat: 45, kcal_stated: false, includes_he: ["צ'יפס"] },
      { name_he: 'המבורגר', section_he: 'עיקריות', desc_he: '', price: 1, grams: 0, kcal: 1, protein: 1, carbs: 1, fat: 1, kcal_stated: false },
      { name_he: 'סלט', section_he: 'סלטים', desc_he: '', price: -5, grams: 0, kcal: 100, protein: 50, carbs: 50, fat: 50, kcal_stated: true },
      { name_he: '', kcal: 5 },
    ] });
    expect(m.name).toBe('בורגר b');
    expect(m.dishes.map((d: Dish) => d.name)).toEqual(['המבורגר', 'סלט']);
    expect(m.dishes[1].price).toBe(0);
    expect(m.dishes[1].p * 4 + m.dishes[1].c * 4 + m.dishes[1].f * 9).toBeLessThanOrEqual(101);
    expect(m.dishes[1].stated).toBe(true);
    expect(cleanMenu({ not_menu: true, dishes: [] }).notMenu).toBe(true);
  });
  it('merges pages of the same menu by dish name', () => {
    const a = { name: 'א', cuisine: '', dishes: [dish({ name: 'שניצל', kcal: 700 }), dish({ name: 'סלט' })] };
    const b = { name: '', cuisine: 'ישראלי', dishes: [dish({ name: 'שניצל', kcal: 800 }), dish({ name: 'קולה' })] };
    const m = mergeMenus(a, b);
    expect(m.name).toBe('א');
    expect(m.dishes.map((d: Dish) => d.name)).toEqual(['שניצל', 'סלט', 'קולה']);
    expect(m.dishes[0].kcal).toBe(800);
  });
  it('keys: Hebrew names stay readable, tracking junk is ignored in links', () => {
    expect(nameKey('מוזס  "בורגר"')).toBe('name:מוזס-בורגר');
    expect(nameKey('a')).toBe('');
    expect(urlKey('https://www.menu.co.il/rest/1?utm_source=qr&table=7')).toBe(urlKey('https://menu.co.il/rest/1/'));
    expect(urlKey('not a url')).toBe('');
  });
  it('reads page text and embedded menu data', () => {
    const p = pageText('<html><head><title>תפריט</title><script>var x=1</script><script type="application/ld+json">{"name":"\\u05e9\\u05e0\\u05d9\\u05e6\\u05dc"}</script></head><body><h2>עיקריות</h2><p>שניצל&nbsp;68</p></body></html>');
    expect(p.title).toBe('תפריט');
    expect(p.text).toContain('שניצל 68');
    expect(p.text).not.toContain('var x');
    expect(p.data).toContain('שניצל');
  });
  it('refuses links into private networks (QR codes are untrusted)', async () => {
    for (const u of ['http://localhost/x', 'http://127.0.0.1/', 'http://169.254.169.254/latest', 'http://10.0.0.5/', 'ftp://a.com/x', 'https://a.com:8443/x', 'https://user:pw@a.com/']) {
      expect((await fetchMenu(u)).error).toBe('url');
    }
  });
  it('order prompt carries the picks, the words and the photo hint', () => {
    const t = orderPrompt({ restaurant: 'מוזס', dishes: [{ name: 'המבורגר', desc: 'עם צ׳יפס', grams: 250, kcal: 900, stated: false, qty: 2 }], note: 'קולה זירו', hasPhoto: true });
    expect(t).toContain('2 × המבורגר');
    expect(t).toContain('קולה זירו');
    expect(t).toContain('photo shows');
  });
});

describe('app: menu', () => {
  const menu = [dish({ name: 'המבורגר', kcal: 900, p: 40, section: 'עיקריות' }), dish({ name: 'חזה עוף', kcal: 500, p: 50, section: 'עיקריות' }), dish({ name: 'קולה', kcal: 140, p: 0, section: 'שתייה' })];
  it('sorts by protein density and by lightness, filters by section and search', () => {
    expect(viewDishes(menu, '', '', 'protein')[0].name).toBe('חזה עוף');
    expect(viewDishes(menu, '', '', 'light')[0].name).toBe('קולה');
    expect(viewDishes(menu, '', 'שתייה', 'menu').map((d) => d.name)).toEqual(['קולה']);
    expect(viewDishes(menu, 'עוף', '', 'menu').map((d) => d.name)).toEqual(['חזה עוף']);
  });
  it('quick estimate multiplies by quantity', () => {
    const q = quickItems([{ dish: menu[0], qty: 2 }, { dish: menu[2], qty: 0 }]);
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ name: 'המבורגר ×2', kcal: 1800, p: 80 });
  });
  it('finds the link in a QR code', () => {
    expect(menuLinkFrom('https://qr.menu/abc?x=1')).toBe('https://qr.menu/abc?x=1');
    expect(menuLinkFrom('menu.co.il/rest')).toBe('https://menu.co.il/rest');
    expect(menuLinkFrom('WIFI:S:cafe;P:1234;;')).toBeNull();
    expect(menuLinkFrom('javascript:alert(1)')).toBeNull();
  });
  it('never trusts the server shape', () => {
    const m = toMenu({ name: 5, dishes: [{ name: 'א', kcal: 1e9, inc: [1, 'x'] }, { kcal: 3 }] });
    expect(m.name).toBe('');
    expect(m.dishes).toHaveLength(1);
    expect(m.dishes[0].kcal).toBe(4000);
    expect(m.dishes[0].inc).toEqual(['x']);
  });
});

// @ts-expect-error — plain JS server module
import { menuSignals, menuLink, openMenu, dishLines } from '../server/lib/menu.js';
import { afterEach, vi } from 'vitest';
describe('server: opening menu links', () => {
  afterEach(() => vi.unstubAllGlobals());
  const page = (html: string, status = 200, headers: Record<string, string> = {}) => new Response(html, { status, headers: { 'content-type': 'text/html', ...headers } });
  const web = (routes: Record<string, () => Response>) => vi.stubGlobal('fetch', async (u: URL | string) => (routes[String(u)] ?? (() => page('', 404)))());
  const MENU = `<html><body>${'<p>המבורגר 68 ₪</p>'.repeat(14)}</body></html>`;

  it('counts prices, however they are printed', () => {
    expect(menuSignals('\u200f75.00 \u200f₪\nקולה 14 ש"ח\n₪61 בורגר')).toBe(3);
    expect(menuSignals('שניצל // 54\nסלט – 48\n72\nהוקמה ב 1998')).toBe(3);
    expect(menuSignals('ברוכים הבאים למסעדה שלנו, טלפון 03-5551234')).toBe(0);
  });
  it('digs dishes out of embedded data, without toppings, and reads prices kept in agorot', () => {
    const items = ['קבב', 'פרגית', 'שניצל', 'סלט', 'קולה'].map((name, i) => ({ name, description: 'עם 2 תוספות', price: 5000 + i * 100, options: [{ name: 'תוספת שיפוד', price: 1200 }] }));
    const lines = dishLines([JSON.stringify({ a: { queries: [{ state: { data: { items } } }] } }), 'not json']);
    expect(lines).toHaveLength(5); expect(lines[0]).toBe('קבב — עם 2 תוספות — ₪50'); expect(lines.join()).not.toContain('שיפוד');
    expect(dishLines([JSON.stringify([{ name: 'פיתה', price: '8.00' }, { name: 'טוסט', offers: { price: 25 } }])])).toEqual(['פיתה — ₪8', 'טוסט — ₪25']);
  });
  it('finds the menu link on a home page, PDF first', () => {
    expect(menuLink('<a href="/about">עלינו</a><a href="/food"><b>לתפריט</b></a><a href="/m.pdf">תפריט ערב</a>', 'https://1.1.1.1/')).toBe('https://1.1.1.1/m.pdf');
    expect(menuLink('<a href="#menu">תפריט</a><a href="javascript:x()">menu</a>', 'https://1.1.1.1/')).toBe('');
  });
  it('a ready page never starts the browser; a home page is followed to its menu', async () => {
    const render = vi.fn();
    web({ 'https://1.1.1.1/': () => page('<a href="/menu">תפריט</a>'), 'https://1.1.1.1/menu': () => page(MENU) });
    expect((await openMenu('https://1.1.1.1/', render)).url).toBe('https://1.1.1.1/menu');
    expect(render).not.toHaveBeenCalled();
  });
  it('a short "popular" strip is compared with the full page, and the longer one wins', async () => {
    const few = `<body>${'<p>פיצה 23 ₪</p>'.repeat(7)}</body>`;
    web({ 'https://1.1.1.1/w': () => page(few) });
    expect((await openMenu('https://1.1.1.1/w', async () => ({ text: 'טוסט 25 ₪\n'.repeat(40), title: '', url: 'full' }))).url).toBe('full');
    expect((await openMenu('https://1.1.1.1/w', async () => { throw new Error('x'); })).text).toContain('פיצה');
  });
  it('an empty page is opened in the browser, and its requests cannot reach private networks', async () => {
    web({ 'https://1.1.1.1/app': () => page('<div id="root"></div>') });
    const render = vi.fn(async (_u: string, allowed: (x: string) => Promise<boolean>) => {
      expect(await allowed('http://169.254.169.254/latest')).toBe(false); expect(await allowed('http://127.0.0.1:9001/')).toBe(false); expect(await allowed('https://8.8.8.8/x')).toBe(true);
      return { text: 'בורגר 68 ₪', title: 't', url: 'https://1.1.1.1/app' };
    });
    expect(await openMenu('https://1.1.1.1/app', render)).toMatchObject({ kind: 'text', text: 'בורגר 68 ₪' });
  });
  it('a site that refuses visitors stays closed: no second way in', async () => {
    const render = vi.fn();
    web({ 'https://1.1.1.1/a': () => page('', 403), 'https://1.1.1.1/b': () => page('', 202, { 'x-amzn-waf-action': 'challenge' }) });
    expect((await openMenu('https://1.1.1.1/a', render)).error).toBe('blocked');
    expect((await openMenu('https://1.1.1.1/b', render)).error).toBe('blocked');
    expect(render).not.toHaveBeenCalled();
  });
  it('says when the restaurant is closed, and survives a browser crash', async () => {
    web({ 'https://1.1.1.1/app': () => page('') });
    expect(await openMenu('https://1.1.1.1/app', async () => ({ error: 'closed', detail: 'x' }))).toMatchObject({ error: 'closed' });
    expect(await openMenu('https://1.1.1.1/app', async () => { throw new Error('crash'); })).toMatchObject({ error: 'spa' });
  });
});
