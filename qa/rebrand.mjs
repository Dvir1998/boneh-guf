import { chromium } from 'playwright';
const url = 'http://localhost:4173/';
const O = '/home/claude/qa_rebrand/';
const browser = await chromium.launch();
for (const [hour, tag] of [[10, 'day'], [22, 'night']]) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
  await page.goto(url + '?hour=' + hour); await page.waitForTimeout(1200);
  await page.screenshot({ path: O + tag + '-1-onboarding.png' });
  await page.getByPlaceholder('השם שלך').fill('דביר');
  await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
  for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
  await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(900);
  await page.screenshot({ path: O + tag + '-2-home.png' });
  await click('סטודיו נעים'); await click('בנה לי אימון'); await page.waitForTimeout(500);
  await page.screenshot({ path: O + tag + '-3-plan.png' });
  await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(1200);
  const kg = page.getByRole('textbox', { name: /משקל/ }); if (await kg.count()) { await kg.fill('40'); await kg.blur(); }
  const reps = page.getByRole('textbox', { name: /חזרות/ }); if (await reps.count()) { await reps.fill('8'); await reps.blur(); }
  const done = page.getByRole('button', { name: /סיימתי|בוצע|סמן/ }).first();
  if (await done.count()) { await done.click(); await page.waitForTimeout(700); }
  await page.screenshot({ path: O + tag + '-4-setdone.png' });
  console.log(tag, 'errors:', errs.length ? errs : 'none', 'stamp:', await page.locator('.set-stamp, .set-toast').count());
  await ctx.close();
}
await browser.close();
