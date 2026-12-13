// v5: welcome line by the cat, equipment per weekday, Gravitron/belt on pull-ups, new focus screens.
import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
const out = {};
await page.goto(url + '?hour=11'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
await page.getByRole('button', { name: '5', exact: true }).click(); await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(500); await click('סטודיו נעים'); await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/v5-home-day.png' });
out.chooserTitle = await page.getByText('עם מה מתאמנים היום?').count();
out.welcome = await page.getByText('של סטודיו נעים').count();
// plan today as a gym day in Settings
await click('הגדרות'); await page.waitForTimeout(300);
const wd = new Date().getDay(); const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
await page.getByRole('group', { name: 'ימי אימון' }).getByRole('button', { name: DAYS[wd], exact: true }).click();
await page.getByRole('group', { name: `ציוד ביום ${DAYS[wd]}` }).getByRole('button', { name: '🏋️ חדר כושר' }).click();
const save = page.getByRole('button', { name: /שמור/ }); if (await save.count()) await save.first().click();
await page.waitForTimeout(300);
await page.locator('.card', { hasText: 'עם איזה ציוד' }).first().screenshot({ path: 'shots/v5-settings-days.png' }).catch(() => {});
await page.getByRole('navigation').getByRole('button', { name: 'היום' }).click(); await page.waitForTimeout(500);
out.plannedLine = await page.getByText('לפי מה שקבעת בהגדרות').count();
out.chooserHidden = (await page.getByText('עם מה מתאמנים היום?').count()) === 0;
await page.locator('section.card', { hasText: 'לפי מה שקבעת' }).first().screenshot({ path: 'shots/v5-planned.png' }).catch(() => {});
await click('לשנות להיום'); out.chooserBack = await page.getByText('עם מה מתאמנים היום?').count();
// build, swap the first exercise to pull-ups
await click('בנה לי אימון'); await page.waitForTimeout(400);
let swapped = (await page.getByRole('button', { name: 'החלף את מתח' }).count()) > 0;
out.swappedToPullup = swapped;
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(800);
// walk to the pull-up in focus mode via the list
if (swapped) {
  for (let k = 0; k < 10; k++) { if (await page.getByText(/^(מתח|מתח בעזרה \(מכונה\))$/).count()) break; const kg = page.getByRole('textbox', { name: 'משקל (ק״ג)' }); if (await kg.count() && !(await kg.inputValue())) { await kg.fill('20'); await kg.blur(); } const sk = page.getByRole('button', { name: /^סמן סט \d+ של/ }); await sk.click(); await page.waitForTimeout(2600); const d = page.getByRole('button', { name: 'דלג', exact: true }); if (await d.count()) await d.click(); await page.waitForTimeout(300); }
  await page.screenshot({ path: 'shots/v5-dbg.png' });
  const wf = page.getByRole('textbox', { name: /משקל נוסף|עזרה במכונה/ });
  out.loadField = await wf.count();
  if (out.loadField) {
    await click('הורד משקל'); await click('הורד משקל'); out.afterTwoDown = await wf.inputValue();
    await wf.fill('-20'); await wf.blur(); out.typed = await wf.inputValue();
    await page.screenshot({ path: 'shots/v5-pullup-gravitron.png' });
  }
}
await page.goto(url + '?hour=21'); await page.waitForTimeout(800);
await page.getByRole('button', { name: 'חזרה למסך הבית (האימון נשאר פתוח)' }).click().catch(() => {});
await page.waitForTimeout(400); await page.screenshot({ path: 'shots/v5-home-night.png' });
out.errors = errors;
console.log(JSON.stringify(out, null, 1)); await browser.close();
