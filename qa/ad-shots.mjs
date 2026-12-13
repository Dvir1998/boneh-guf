import { chromium } from 'playwright';
const O = '/home/claude/promo/ads3/shots/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' });
const page = await ctx.newPage();
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto('http://localhost:4173/?hour=10'); await page.waitForTimeout(1200);
await page.getByPlaceholder('השם שלך').fill('דביר');
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(900);
for (const [tab, name] of [['תזונה', 'nutrition'], ['התקדמות', 'progress'], ['תרגילים', 'library']]) {
  await page.getByRole('button', { name: tab }).last().click().catch(async () => { await page.getByText(tab).last().click(); });
  await page.waitForTimeout(900); await page.screenshot({ path: O + name + '.png' });
}
await browser.close();
