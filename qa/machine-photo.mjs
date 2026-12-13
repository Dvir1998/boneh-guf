import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto(url + '?hour=11'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
await page.getByRole('button', { name: '5', exact: true }).click(); await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(400); await click('סטודיו נעים'); await click('בנה לי אימון'); await page.waitForTimeout(400);
// make the first exercise the Smith squat (full photo)
await page.getByRole('button', { name: /^החלף את / }).first().click(); await page.waitForTimeout(300);
const smith = page.locator('[role=dialog] li button', { hasText: 'סמית׳' }).first();
const out = { smithOption: await smith.count() };
if (out.smithOption) await smith.click(); else await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(900);
out.toggle = await page.getByRole('group', { name: 'מה להציג' }).count();
out.machineImg = await page.locator('img[alt$="בסטודיו נעים"]').getAttribute('src').catch(() => null);
await page.screenshot({ path: 'shots/mp-set1.png' });
if (out.toggle) { await click('🎬 התנועה'); await page.waitForTimeout(300); }
out.afterToggle = await page.locator('img[alt$="בסטודיו נעים"]').count();
const kg = page.getByRole('textbox', { name: /משקל|עזרה/ }); if (await kg.count() && !(await kg.inputValue())) { await kg.fill('20'); await kg.blur(); }
await page.getByRole('button', { name: /^סמן סט 1 של/ }).click(); await page.waitForTimeout(2700);
await page.screenshot({ path: 'shots/mp-rest.png' });
await page.getByRole('button', { name: 'דלג', exact: true }).click(); await page.waitForTimeout(300);
out.set2Default = (await page.locator('img[alt$="בסטודיו נעים"]').count()) === 0 ? 'move' : 'machine';
out.errors = errors; console.log(JSON.stringify(out, null, 1)); await browser.close();
