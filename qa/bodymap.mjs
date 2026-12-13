// Body map v2: flip, muscle sheet, 3D view + FPS under CPU throttling.
import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const throttle = Number(process.argv[3] || 4);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto(url + '?hour=11'); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(300); await click('סטודיו נעים');
// log a chest/back workout so the map has colour
await click('בנה לי אימון'); await page.waitForTimeout(300);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(700);
await click('תצוגת רשימה'); await page.waitForTimeout(300);
for (const inp of await page.getByRole('spinbutton', { name: /משקל סט/ }).all()) { if (!(await inp.inputValue())) await inp.fill('30'); }
for (let i = 0; i < 40; i++) { const b = page.getByRole('button', { name: /^סמן סט \d+ כבוצע$/ }).first(); if (!(await b.count())) break; await b.click(); await page.waitForTimeout(40); const sk = page.getByRole('button', { name: 'דלג' }); if (await sk.count()) await sk.first().click(); }
await page.getByRole('button', { name: 'סיים', exact: true }).first().click(); await page.waitForTimeout(600);
const ok = page.getByRole('button', { name: 'מעולה! 💪' }); if (await ok.count()) await ok.click();
await page.goto(url + '?hour=11&3d=1'); await page.waitForTimeout(1200);
const out = {};
const map = page.getByRole('region', { name: 'השרירים שלך עכשיו' });
await map.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
out.recovering = await map.locator('button.chip').allInnerTexts();
await map.screenshot({ path: 'shots/bm-front.png' });
await click('מאחור'); await page.waitForTimeout(1000);
await map.screenshot({ path: 'shots/bm-back.png' });
await click('מלפנים'); await page.waitForTimeout(900);
{ const g = page.getByRole('button', { name: /^חזה: \d+% התאוששות/ }).first(); await g.scrollIntoViewIfNeeded(); const b = await g.boundingBox(); await page.mouse.click(b.x + b.width * 0.25, b.y + b.height * 0.5); }
await page.waitForTimeout(500);
out.sheet = await page.getByRole('dialog').innerText().then((t) => t.slice(0, 160));
await page.screenshot({ path: 'shots/bm-sheet.png' });
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
// 3D
const cdp = await ctx.newCDPSession(page);
await click('תצוגת תלת־ממד');
await page.waitForSelector('canvas', { timeout: 15000 }); await page.waitForTimeout(2500);
await page.screenshot({ path: 'shots/bm-3d.png' });
await page.evaluate(() => { window.__fps = []; });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
await page.waitForTimeout(6000);
out.fpsThrottled = await page.evaluate(() => window.__fps);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
await page.evaluate(() => { window.__fps = []; }); await page.waitForTimeout(4000);
out.fpsNormal = await page.evaluate(() => window.__fps);
out.gl = await page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); const d = c?.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'n/a'; });
// tap the middle of the canvas → a muscle sheet
const box = await page.locator('canvas').boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.38); await page.waitForTimeout(500);
out.tap3d = await page.getByRole('dialog', { name: /./ }).last().getAttribute('aria-label');
await page.screenshot({ path: 'shots/bm-3d-tap.png' });
out.errors = errors;
console.log(JSON.stringify(out, null, 1)); await browser.close();
