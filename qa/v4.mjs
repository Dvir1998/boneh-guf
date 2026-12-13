// QA round 4: home equipment, other gym machines, home page order, meal ideas per meal.
import { chromium, devices } from 'playwright';
import fs from 'node:fs';
const url = process.argv[2] || 'http://localhost:4173/';
fs.mkdirSync('shots/v4', { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' });
const page = await ctx.newPage();
const out = { errors: [], fails: [] };
page.on('pageerror', (e) => out.errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') out.errors.push('console: ' + m.text().slice(0, 200)); });
const shot = (n) => page.screenshot({ path: `shots/v4/${n}.png`, fullPage: true });
const btn = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).click();
async function step(name, fn) { try { await fn(); } catch (e) { out.fails.push(`${name}: ${e.message.split('\n')[0]}`); } }

await page.goto(url); await page.waitForTimeout(900);
await step('onb', async () => {
  await page.getByPlaceholder('השם שלך').fill('דביר'); await btn('המשך').click();
  await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await btn('המשך').click();
  for (const q of ['ספסל', 'גומיות התנגדות', 'קטלבל', 'TRX / רצועות תלייה', 'חבל קפיצה']) await btn(q, { exact: true }).click();
  for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
  await shot('01-home-equip');
  out.homeChips = await page.getByRole('group').first().getByRole('button').allInnerTexts();
  await btn('המשך').click();
  await btn('חדר כושר אחר').click();
  out.genericNote = await page.getByText(/בחדר כושר אחר מניחים/).count();
  await shot('02-gym');
  await btn('המשך').click(); await btn('יאללה, מתחילים').click();
});
await page.waitForTimeout(600);
await shot('03-today');
out.order = await page.evaluate(() => [...document.querySelectorAll('main > div > header, main > div > section, main section .section-title')].map((e) => (e.querySelector?.('.section-title')?.textContent || e.textContent || '').trim().slice(0, 24)));
out.sectionTitles = await page.locator('.section-title').allInnerTexts();
await step('home-plan', async () => { await btn('🏠 הציוד שלי בבית').click(); await btn('בנה לי אימון').click(); });
await page.waitForTimeout(300);
out.homePlan = (await page.locator('section[aria-live]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
await shot('04-home-plan');

await step('nutrition', async () => nav('תזונה'));
await page.waitForTimeout(300);
await step('add-breakfast', async () => page.getByRole('button', { name: 'הוסף לבוקר' }).click());
await page.waitForTimeout(300);
out.breakfastIdeas = (await page.locator('[role=dialog] li .font-bold').allInnerTexts()).slice(0, 6);
await shot('05-add-breakfast');
await step('add-idea', async () => page.locator('[role=dialog] li button[aria-label^="הוסף"]').first().click());
await page.waitForTimeout(400);
out.breakfastEntries = await page.locator('section').filter({ hasText: '☀️ בוקר' }).first().locator('li').count();
await step('ideas-sheet', async () => { await btn(/רעיונות לארוחות/).click(); await btn('🌙 ערב').click(); await btn('🍴 בחוץ').click(); });
await page.waitForTimeout(300);
out.dinnerOut = (await page.locator('[role=dialog] li .font-bold').allInnerTexts()).slice(0, 8);
await shot('06-ideas-dinner-out');
await step('close', async () => page.getByRole('button', { name: 'סגור' }).last().click());

await step('settings', async () => { await nav('היום'); await page.getByRole('button', { name: 'הגדרות', exact: true }).first().click(); });
await page.waitForTimeout(300);
out.machineToggles = await page.locator('button.chip[aria-pressed]').filter({ hasText: /מכונת|פולי|האק/ }).count();
await shot('07-settings');
console.log(JSON.stringify(out, null, 1));
await browser.close();
