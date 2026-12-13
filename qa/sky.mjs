// Screens of the new home at several hours, in auto / light / dark.
import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto(url); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(300); await click('סטודיו נעים'); await page.waitForTimeout(300);
const out = {};
for (const [h, mode] of [[10, 'auto'], [6.4, 'auto'], [18, 'auto'], [22, 'auto'], [13, 'dark'], [23, 'light']]) {
  await page.evaluate((m) => localStorage.setItem('bg-theme', m), mode);
  await page.goto(`${url}?hour=${h}`); await page.waitForTimeout(1800);
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  out[`${h}-${mode}`] = { theme, headline: await page.locator('h1').first().innerText() };
  await page.screenshot({ path: `shots/sky-${h}-${mode}.png` });
}
await page.evaluate(() => localStorage.setItem('bg-theme', 'auto'));
await page.goto(`${url}?hour=10`); await page.waitForTimeout(1500);
await page.screenshot({ path: 'shots/home-full-light.png', fullPage: true });
await click(/מתיחות ל/); await page.waitForTimeout(400);
out.stretchSheet = await page.getByRole('dialog').count();
await page.screenshot({ path: 'shots/stretch.png' });
await page.keyboard.press('Escape');
await click('+ כוס מים'); await page.waitForTimeout(300);
out.water = await page.getByText(/0\.25\//).count();
out.errors = errors;
console.log(JSON.stringify(out, null, 1)); await browser.close();
