import { chromium, devices } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL', reducedMotion: 'reduce' })).newPage();
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).click();
await page.goto(url + '?hour=11'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(300); await click('סטודיו נעים');
await click('הגדרות'); await page.waitForTimeout(400);
await page.locator('input[type=file]').setInputFiles('/tmp/seed/backup.json'); await page.waitForTimeout(800);
const out = {};
const scan = async (n) => { const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze(); out[n] = r.violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join(' | ')}`); };
for (const h of [11, 22]) {
  await page.goto(`${url}?hour=${h}`); await page.waitForTimeout(900);
  await scan(`home-${h}`);
  await nav('התקדמות'); await page.waitForTimeout(700); await scan(`progress-${h}`);
  await nav('תזונה'); await page.waitForTimeout(600); await scan(`nutrition-${h}`);
}
await nav('היום'); await page.waitForTimeout(500);
{ const g = page.getByRole('button', { name: /^חזה: \d+% התאוששות/ }).first(); await g.scrollIntoViewIfNeeded(); const b = await g.boundingBox(); await page.mouse.click(b.x + b.width * 0.25, b.y + b.height * 0.5); }
await page.waitForTimeout(500); await scan('muscle-sheet');
console.log(JSON.stringify(out, null, 1)); await browser.close();
