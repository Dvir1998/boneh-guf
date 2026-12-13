import { chromium } from 'playwright';
const O = '/home/claude/qa_music/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto('http://localhost:4173/?hour=10'); await page.waitForTimeout(1200);
await page.getByPlaceholder('השם שלך').fill('דביר');
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(900);
await click('הציוד שלי בבית').catch(() => {});
await click('בנה לי אימון'); await page.waitForTimeout(500);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(1200);
// find an exercise with a weight card; skip via list if needed
for (let i = 0; i < 30; i++) {
  const go = page.getByRole('button', { name: /להתחיל|הבא|דלג/ }).first();
  if (await go.count()) { await go.click().catch(() => {}); await page.waitForTimeout(300); }
  if (await page.getByRole('group', { name: 'המשקולות שלך' }).count()) break;

  const tick = page.getByRole('button', { name: /סמן סט/ }).first();
  if (!(await tick.count())) break;
  await page.getByRole('button', { name: 'הוסף חזרות' }).first().click();
  await tick.click(); await page.waitForTimeout(400);
  const cont = page.getByRole('button', { name: /המשך|דלג/ }).first(); if (await cont.count()) await cont.click().catch(() => {});
  await page.waitForTimeout(300);
}
const up = page.getByRole('button', { name: 'הוסף משקל' });
const val = page.getByLabel('משקל (ק״ג)');
const seq = [];
if (await up.count()) {
  for (let i = 0; i < 4; i++) { await up.click(); seq.push(await val.inputValue()); }
  for (let i = 0; i < 6; i++) { await page.getByRole('button', { name: 'הורד משקל' }).click(); seq.push(await val.inputValue()); }
  await page.getByRole('button', { name: 'משקל 10 ק״ג' }).click(); seq.push('chip→' + await val.inputValue());
}
console.log('weights:', seq.join(' '));
await page.screenshot({ path: O + '1-weights.png' });
await page.getByRole('button', { name: 'מוזיקה' }).click(); await page.waitForTimeout(400);
await page.screenshot({ path: O + '2-music-empty.png' });
await page.getByLabel('קישור לפלייליסט').fill('https://open.spotify.com/playlist/abc'); await page.getByRole('button', { name: 'נגן', exact: true }).click(); await page.waitForTimeout(300);
console.log('spotify err:', await page.getByRole('alert').textContent());
await page.getByLabel('קישור לפלייליסט').fill('https://music.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG'); await page.getByRole('button', { name: 'נגן', exact: true }).click(); await page.waitForTimeout(2500);
await page.screenshot({ path: O + '3-music-player.png' });
console.log('controls:', await page.getByRole('button', { name: 'השיר הבא' }).count(), 'errors:', errs);
await browser.close();
