import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto(url + '?hour=10'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(300); await click('סטודיו נעים');
const out = {};
// quick workout
for (const m of [5, 10, 15]) {
  await click('אימון בית מהיר'); await page.waitForTimeout(300);
  if (m === 5) await page.screenshot({ path: 'shots/quick-sheet.png' });
  await click(`אימון של ${m} דקות`); await page.waitForTimeout(600);
  const plan = page.locator('#plan');
  out[`q${m}`] = { items: await plan.locator('ol > li').count(), time: await plan.getByText(/⏱/).innerText() };
  if (m === 10) await plan.screenshot({ path: 'shots/quick-plan.png' });
}
// avatar: built-in
await click('תמונת פרופיל — לחץ להחלפה'); await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/avatar-sheet.png' });
await click('אלון המאמן'); await page.waitForTimeout(400);
out.avatarImg = await page.locator('.avatar-btn img').first().getAttribute('src');
// photo upload
await click('תמונת פרופיל — לחץ להחלפה'); await page.waitForTimeout(300);
await page.getByLabel('בחר תמונה').setInputFiles('/tmp/coach/raw/man-count.jpg'); await page.waitForTimeout(900);
out.photo = (await page.locator('.avatar-btn img').first().getAttribute('src')).slice(0, 30);
out.photoKB = Math.round((await page.locator('.avatar-btn img').first().getAttribute('src')).length / 1024);
await page.screenshot({ path: 'shots/avatar-home.png' });
// remove
await click('תמונת פרופיל — לחץ להחלפה'); await page.waitForTimeout(300); await click('הסר תמונה וחזור לאות'); await page.waitForTimeout(300);
out.removed = await page.locator('.avatar-btn img').count();
// settings path + drawn avatar
await click('הגדרות'); await page.waitForTimeout(400);
await click('החלף תמונת פרופיל'); await page.waitForTimeout(300); await click('אווטאר b7'); await page.waitForTimeout(300);
out.settingsSvg = await page.locator('.avatar-btn svg').count();
out.dirtyButton = await page.getByRole('button', { name: 'שמור שינויים' }).count();
await page.reload(); await page.waitForTimeout(800);
out.persisted = await page.locator('.avatar-btn svg').count();
out.errors = errors;
console.log(JSON.stringify(out, null, 1)); await browser.close();
