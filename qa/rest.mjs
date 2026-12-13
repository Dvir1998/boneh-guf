import { chromium, devices } from 'playwright';
const O = '/home/claude/qa_rest/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' });
await ctx.addInitScript(() => { if (location.search.includes('jokes')) Math.random = () => 0.1; });
const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto('http://localhost:4173/?hour=13&jokes'); await page.waitForTimeout(1000);
await page.getByPlaceholder('השם שלך').fill('דביר');
await page.getByRole('button', { name: /מוטי/ }).first().click().catch(() => console.log('no moti button'));
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(800);
await page.getByRole('button', { name: /הגדרות/ }).first().click(); await page.waitForTimeout(400);
await page.locator('button[aria-pressed]').filter({ hasText: 'מוטי' }).first().click(); await page.waitForTimeout(300);
await page.getByRole('navigation').getByRole('button', { name: 'אימון' }).click(); await page.waitForTimeout(500);
console.log('at workout tab'); await page.screenshot({ path: O + 'w.png' });
await click('בנה לי אימון'); await page.waitForTimeout(500);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(1200);
for (let i = 0; i < 5; i++) { const go = page.getByRole('button', { name: /להתחיל/ }).first(); if (await go.count()) { await go.click().catch(() => {}); await page.waitForTimeout(300); } }
await page.getByRole('button', { name: 'הוסף משקל' }).first().click().catch(() => {}); await page.getByRole('button', { name: 'הוסף משקל' }).first().click().catch(() => {});
await page.getByRole('button', { name: /סמן סט/ }).first().click();
const t0 = Date.now();
const shots = [1.5, 5, 8, 10, 14, 17, 19, 23, 26, 28, 32, 35, 37, 41, 44, 46, 50];
for (const [i, s] of shots.entries()) {
  const wait = s * 1000 - (Date.now() - t0); if (wait > 0) await page.waitForTimeout(wait);
  const bubble = await page.locator('.stage-bubble').first().innerText({ timeout: 500 }).catch(() => '-');
  const cls = await page.locator('.coach-img').first().getAttribute('class', { timeout: 500 }).catch(() => '-');
  const src = await page.locator('.coach-img').first().getAttribute('src', { timeout: 500 }).catch(() => '-');
  console.log(`${s}s`, src?.split('/').pop(), (cls || '').split(' ').filter((c) => c.startsWith('c-')).join(','), '|', bubble.replace(/\n/g, ' ⏎ '));
  if ([3, 5].includes(i)) await page.screenshot({ path: `${O}${i}.png` });
}
console.log('errors', errs);
await browser.close();
