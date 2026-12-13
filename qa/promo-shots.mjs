// Crisp phone screenshots of the live app for the promo video.
import { chromium } from 'playwright';
const url = process.argv[2] || 'https://dvir1998.github.io/boneh-guf/';
const O = '/home/claude/promo/shots/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'he-IL', colorScheme: 'light' });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).or(page.getByRole('navigation').getByRole('link', { name: t })).first().click();
const shot = async (n, w = 700) => { await page.waitForTimeout(w); await page.screenshot({ path: O + n + '.png' }); };
await page.goto(url + '?hour=10'); await page.waitForTimeout(1200);
await page.getByPlaceholder('השם שלך').fill('דביר');
const tz = page.getByRole('group', { name: 'בחירת מאמן' }).getByRole('button', { name: /צביקה/ });
if (await tz.count()) await tz.first().click();
await shot('onboard-coach', 500);
await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(600);
await shot('home', 1500);
await click('סטודיו נעים'); await click('בנה לי אימון'); await page.waitForTimeout(600);
// first exercise: a Na'im pin machine with its name sign
await page.getByRole('button', { name: /^החלף את / }).first().click(); await page.waitForTimeout(400);
const m = page.locator('[role=dialog] li button', { hasText: 'לחיצת חזה במכונה' }).first();
if (await m.count()) await m.click(); else await page.keyboard.press('Escape');
await shot('plan', 700);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(1200);
await shot('set-machine', 600);
if (await page.getByRole('group', { name: 'מה להציג' }).count()) { await click('🎬 התנועה'); await shot('set-move', 500); await click('📍 המכשיר'); }
const kg = page.getByRole('textbox', { name: /משקל/ }); if (await kg.count()) { await kg.fill('35'); await kg.blur(); }
const reps = page.getByRole('textbox', { name: /חזרות/ }); if (await reps.count()) { await reps.fill('10'); await reps.blur(); }
await shot('set-filled', 400);
await page.getByRole('button', { name: /^סמן סט 1 של/ }).click(); await page.waitForTimeout(400);
await shot('cheer', 300);
await page.waitForTimeout(2600); await shot('rest', 200);
await page.getByRole('button', { name: 'דלג', exact: true }).click();
await page.goto(url + '?hour=10&tab=today'); await page.waitForTimeout(1500);
const map = page.getByRole('region', { name: 'השרירים שלך עכשיו' });
if (await map.count()) { await map.scrollIntoViewIfNeeded(); await shot('bodymap', 900); }
// forecast with 4 weeks of weigh-ins
await page.evaluate(async () => {
  const req = indexedDB.open('boneh-guf'); const dbh = await new Promise((r) => { req.onsuccess = () => r(req.result); });
  const tx = dbh.transaction('weights', 'readwrite'); const st = tx.objectStore('weights'); const now = Date.now();
  for (let d = 27; d >= 0; d -= 2) { const t = new Date(now - d * 864e5); st.put({ date: t.toLocaleDateString('en-CA'), kg: +(65 + (0.25 / 7) * (27 - d) + (d % 4 ? 0.25 : -0.25)).toFixed(1) }); }
  await new Promise((r) => { tx.oncomplete = r; });
});
await page.reload(); await page.waitForTimeout(1200); await nav('התקדמות'); await page.waitForTimeout(500);
const card = page.getByRole('region', { name: 'תחזית יעד' }).first();
await card.getByLabel('משקל יעד בק״ג').fill('70'); await card.getByRole('button', { name: 'קבע יעד' }).click();
await shot('progress', 1200);
await nav('תרגילים'); await shot('library', 1200);
console.log(JSON.stringify({ errors }, null, 1)); await browser.close();
