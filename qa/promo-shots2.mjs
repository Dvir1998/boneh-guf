import { chromium } from 'playwright';
const url = process.argv[2] || 'https://dvir1998.github.io/boneh-guf/';
const O = '/home/claude/promo/shots/';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'he-IL', colorScheme: 'light' });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).first().click();
const shot = async (n, w = 700) => { await page.waitForTimeout(w); await page.screenshot({ path: O + n + '.png' }); };
await page.goto(url + '?hour=10'); await page.waitForTimeout(1200);
await page.getByPlaceholder('השם שלך').fill('דביר');
await page.getByRole('group', { name: 'בחירת מאמן' }).getByRole('button', { name: /צביקה/ }).first().click();
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(600);
await click('סטודיו נעים'); await click('בנה לי אימון'); await page.waitForTimeout(400);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(800);
await click('תצוגת רשימה'); await page.waitForTimeout(400);
await shot('list', 300);
for (const inp of await page.getByRole('spinbutton', { name: /משקל סט/ }).all()) { if (!(await inp.inputValue())) await inp.fill('30'); }
for (let i = 0; i < 40; i++) { const b = page.getByRole('button', { name: /^סמן סט \d+ כבוצע$/ }).first(); if (!(await b.count())) break; await b.click(); await page.waitForTimeout(40); const sk = page.getByRole('button', { name: 'דלג' }); if (await sk.count()) await sk.first().click(); }
await page.getByRole('button', { name: 'סיים', exact: true }).first().click(); await page.waitForTimeout(900);
await shot('finish', 300);
const ok = page.getByRole('button', { name: 'מעולה! 💪' }); if (await ok.count()) await ok.click();
await page.goto(url + '?hour=10'); await page.waitForTimeout(1500);
const map = page.getByRole('region', { name: 'השרירים שלך עכשיו' });
await map.scrollIntoViewIfNeeded(); await shot('bodymap', 1200);
await map.screenshot({ path: O + 'bodymap-crop.png' });
await page.evaluate(async () => {
  const req = indexedDB.open('boneh-guf'); const dbh = await new Promise((r) => { req.onsuccess = () => r(req.result); });
  const tx = dbh.transaction('weights', 'readwrite'); const st = tx.objectStore('weights'); const now = Date.now();
  for (let d = 27; d >= 0; d -= 2) { const t = new Date(now - d * 864e5); st.put({ date: t.toLocaleDateString('en-CA'), kg: +(65 + (0.25 / 7) * (27 - d) + (d % 4 ? 0.25 : -0.25)).toFixed(1) }); }
  await new Promise((r) => { tx.oncomplete = r; });
});
await page.reload(); await page.waitForTimeout(1200); await nav('התקדמות'); await page.waitForTimeout(600);
const card = page.getByRole('region', { name: 'תחזית יעד' }).first();
await card.getByLabel('משקל יעד בק״ג').fill('70'); await card.getByRole('button', { name: 'קבע יעד' }).click();
await shot('progress', 1200); await card.screenshot({ path: O + 'forecast-crop.png' });
await page.mouse.wheel(0, 900); await shot('progress2', 800);
await nav('תרגילים'); await shot('library', 1200);
console.log(JSON.stringify({ errors }, null, 1)); await browser.close();
