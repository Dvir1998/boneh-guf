import { chromium } from 'playwright';
const url = 'https://dvir1998.github.io/boneh-guf/';
const O = '/home/claude/promo/shots/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'he-IL', colorScheme: 'light' });
const page = await ctx.newPage();
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto(url + '?hour=10'); await page.waitForTimeout(1200);
await page.getByPlaceholder('השם שלך').fill('דביר');
await page.getByRole('group', { name: 'בחירת מאמן' }).getByRole('button', { name: /צביקה/ }).first().click();
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(600);
await click('סטודיו נעים'); await click('בנה לי אימון'); await page.waitForTimeout(500);
const out = {};
async function swapAny(name) {
  const n = await page.getByRole('button', { name: /^החלף את / }).count();
  for (let i = 0; i < n; i++) {
    await page.getByRole('button', { name: /^החלף את / }).nth(i).click(); await page.waitForTimeout(350);
    const m = page.locator('[role=dialog] li button', { hasText: name }).first();
    if (await m.count()) { await m.click(); await page.waitForTimeout(350); out[name] = i; return i; }
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  out[name] = 'none';
}
await swapAny('לחיצת חזה במכונה'); await swapAny('סמית');
await page.screenshot({ path: O + 'naim-plan.png' });
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(1300);
await page.screenshot({ path: O + 'naim-chest.png' });
const kg = page.getByRole('textbox', { name: /משקל/ }); if (await kg.count()) { await kg.fill('40'); await kg.blur(); }
const reps = page.getByRole('textbox', { name: /חזרות/ }); if (await reps.count()) { await reps.fill('8'); await reps.blur(); }
await page.waitForTimeout(400); await page.screenshot({ path: O + 'naim-chest-filled.png' });
// jump through the list view to the exercises we swapped in
await page.getByRole('button', { name: /תצוגת רשימה|רשימה/ }).first().click(); await page.waitForTimeout(500);
await page.screenshot({ path: O + 'naim-list.png' });
console.log(JSON.stringify(out, null, 1)); await browser.close();
