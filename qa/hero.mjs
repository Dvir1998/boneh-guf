import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' });
const page = await ctx.newPage();
const click = (t) => page.getByRole('button', { name: t }).first().click();
await page.goto(url + '?hour=11'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
await page.getByRole('button', { name: '5', exact: true }).click(); await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
for (const h of [7, 11, 18.5, 21]) { await page.goto(url + '?hour=' + h); await page.waitForTimeout(900); await page.screenshot({ path: `shots/hero-${h}.png`, clip: { x: 0, y: 0, width: 412, height: 330 } }); }
await browser.close();
