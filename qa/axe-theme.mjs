// Contrast / a11y of the redesign: home in light + dark, settings in light, focus mode.
import { chromium, devices } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL', reducedMotion: 'reduce' })).newPage();
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto(url); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(300); await click('סטודיו נעים');
const out = {};
const scan = async (name) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  out[name] = r.violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '').slice(0, 90)).join(' | ')}`);
};
for (const h of [10, 22]) { await page.goto(`${url}?hour=${h}`); await page.waitForTimeout(1200); await scan(`home-${h}`); }
await page.goto(`${url}?hour=10`); await page.waitForTimeout(800);
await click('הגדרות'); await page.waitForTimeout(500); await scan('settings-light');
await page.goto(`${url}?hour=10`); await page.waitForTimeout(800);
await click('בנה לי אימון'); await page.waitForTimeout(300); await scan('plan-light');
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(900); await scan('focus');
await click('תצוגת רשימה'); await page.waitForTimeout(400); await scan('list-light');
await page.goto(`${url}?hour=10`); await page.waitForTimeout(800);
await page.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await page.waitForTimeout(500); await scan('nutrition-light');
await page.getByRole('navigation').getByRole('button', { name: 'התקדמות' }).click(); await page.waitForTimeout(500); await scan('progress-light');
await page.getByRole('navigation').getByRole('button', { name: 'תרגילים' }).click(); await page.waitForTimeout(500); await scan('library-light');
console.log(JSON.stringify(out, null, 1)); await browser.close();
