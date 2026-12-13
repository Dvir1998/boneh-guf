import { chromium, devices } from 'playwright';
const O = '/home/claude/qa_scan/';
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${O}frame.y4m`] });
const ctx = await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL', permissions: ['camera'] });
await ctx.addInitScript(() => { delete window.BarcodeDetector; }); // like Safari: no native detector
await ctx.route('**/world.openfoodfacts.org/**', (r) => r.fulfill({ json: { status: 1, product: { product_name: 'Nutella', product_name_he: 'נוטלה', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 }, serving_quantity: 15 } } }));
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const wasm = []; page.on('request', (r) => { if (r.url().endsWith('.wasm')) wasm.push(r.url()); });
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto('http://localhost:4173/?hour=10'); await page.waitForTimeout(1200);
await page.getByPlaceholder('השם שלך').fill('דביר');
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(1000);
console.log('home has builder button:', await page.getByRole('button', { name: 'בנה לי אימון' }).count());
await page.screenshot({ path: O + '1-home.png', fullPage: true });
// "recommended today" card → workout tab with the plan built
await page.getByRole('button', { name: /מומלץ להיום/ }).first().click(); await page.waitForTimeout(1200);
console.log('workout tab: title', await page.getByRole('heading', { name: 'בונים אימון' }).count(), 'plan start btn', await page.getByRole('button', { name: /יאללה, מתחילים!/ }).count());
await page.screenshot({ path: O + '2-workout-tab.png' });
// nutrition: live scan
await page.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await page.waitForTimeout(800);
await page.screenshot({ path: O + '3-nutrition.png' });
await click('סרוק ברקוד של מוצר');
const t0 = Date.now();
await page.getByText('נוטלה').first().waitFor({ timeout: 20000 }).then(() => console.log('live scan → product in', Date.now() - t0, 'ms')).catch(async () => { console.log('live scan: no product'); });
await page.screenshot({ path: O + '4-scanned.png' });
// photo path: a phone where the live camera can't open (denied) — the photo button must still read the code
const ctx2 = await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' });
await ctx2.addInitScript(() => { delete window.BarcodeDetector; navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
await ctx2.route('**/world.openfoodfacts.org/**', (r) => r.fulfill({ json: { status: 1, product: { product_name_he: 'נוטלה', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } } }));
const p2 = await ctx2.newPage(); p2.on('pageerror', (e) => errs.push('p2 ' + e.message)); p2.on('request', (r) => { if (r.url().endsWith('.wasm')) wasm.push(r.url()); });
await p2.goto('http://localhost:4173/?hour=10'); await p2.waitForTimeout(1000);
await p2.getByPlaceholder('השם שלך').fill('דביר');
const c2 = (t) => p2.getByRole('button', { name: t }).first().click();
await c2('המשך'); await p2.getByLabel('גיל').fill('28'); await c2('המשך'); for (const w of ['5', '10']) await p2.getByRole('button', { name: w, exact: true }).click(); await c2('המשך'); await c2('המשך'); await c2('יאללה, מתחילים'); await p2.waitForTimeout(800);
await p2.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await p2.waitForTimeout(500);
await c2('סרוק ברקוד של מוצר'); await p2.waitForTimeout(500);
console.log('denied msg:', await p2.getByRole('alert').first().textContent());
await p2.screenshot({ path: O + '5-denied.png' });
await p2.locator('input[type=file][capture]').setInputFiles(O + 'frame.png');
await p2.getByText('נוטלה').first().waitFor({ timeout: 20000 }).then(() => console.log('photo scan → product ok')).catch(() => console.log('photo scan: no product'));
console.log('wasm from:', [...new Set(wasm.map((u) => new URL(u).host))], 'errors:', errs);
await browser.close();
