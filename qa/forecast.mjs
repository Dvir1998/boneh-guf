// Goal forecast: no target → set target → needs data → seeded weigh-ins give a date; flat add buttons on nutrition.
import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const theme = process.argv[3] || 'light';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL', colorScheme: theme });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).or(page.getByRole('navigation').getByRole('link', { name: t })).first().click();
await page.goto(url + '?hour=11'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(300);
const out = {};
await nav('התקדמות'); await page.waitForTimeout(500);
const card = page.getByRole('region', { name: 'תחזית יעד' }).first();
out.noTarget = (await card.innerText()).replace(/\n/g, ' ');
await card.getByLabel('משקל יעד בק״ג').fill('70');
await card.getByRole('button', { name: 'קבע יעד' }).click(); await page.waitForTimeout(400);
out.needData = (await card.innerText()).replace(/\n/g, ' ');
await card.screenshot({ path: `shots/fc-need-${theme}.png` });
// seed 4 weeks of weigh-ins: +0.25 kg/week with daily noise
await page.evaluate(async () => {
  const req = indexedDB.open('boneh-guf');
  const dbh = await new Promise((r) => { req.onsuccess = () => r(req.result); });
  const tx = dbh.transaction('weights', 'readwrite'); const st = tx.objectStore('weights');
  const now = Date.now();
  for (let d = 27; d >= 0; d -= 2) {
    const t = new Date(now - d * 864e5); const key = t.toLocaleDateString('en-CA');
    st.put({ date: key, kg: +(65 + (0.25 / 7) * (27 - d) + (d % 4 ? 0.3 : -0.3)).toFixed(1) });
  }
  await new Promise((r) => { tx.oncomplete = r; });
});
await page.reload(); await page.waitForTimeout(900); await nav('התקדמות'); await page.waitForTimeout(700);
out.ok = (await card.innerText()).replace(/\n/g, ' ');
await card.screenshot({ path: `shots/fc-ok-${theme}.png` });
await nav('תזונה'); await page.waitForTimeout(700);
out.compact = (await page.getByRole('region', { name: 'תחזית יעד' }).first().innerText()).replace(/\n/g, ' ');
out.addPills = await page.locator('.add-pill').count();
out.fab = await page.locator('.nutri-fab').count();
await page.locator('.add-pill').first().scrollIntoViewIfNeeded();
await page.screenshot({ path: `shots/nutri-pills-${theme}.png` });
await page.locator('.add-pill').first().click(); await page.waitForTimeout(400);
out.addOpens = await page.getByRole('dialog').count();
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
await browser.close();
