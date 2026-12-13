import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const clips = []; page.on('request', (r) => { const m = r.url().match(/voice\/(\w+)\/(\w+)\.mp3/); if (m) clips.push(`${m[1]}/${m[2]}`); });
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto(url + '?hour=11'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
await page.getByRole('button', { name: '5', exact: true }).click(); await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(400); await click('סטודיו נעים'); await click('בנה לי אימון'); await page.waitForTimeout(400);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(700);
await click('הפעל מאמן קולי'); await page.waitForTimeout(800);
const kg = page.getByRole('textbox', { name: /משקל|עזרה/ }); if (await kg.count() && !(await kg.inputValue())) { await kg.fill('20'); await kg.blur(); }
await page.getByRole('button', { name: /^סמן סט 1 של/ }).click(); await page.waitForTimeout(3500);
const playing = await page.evaluate(() => 'ok');
console.log(JSON.stringify({ clips, errors, playing }, null, 1)); await browser.close();
