import { webkit, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.route('**/world.openfoodfacts.org/**', (r) => r.fulfill({ json: { status: 0 } })); // prove it comes from our shared DB
const click = (t) => page.getByRole('button', { name: t }).first().click();
await page.goto(url); await page.waitForTimeout(700);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(400);
await page.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await page.waitForTimeout(400);
await click('הוסף לערב'); await page.getByRole('button', { name: '📷 ברקוד' }).click(); await page.waitForTimeout(300);
const t0 = Date.now();
await page.getByLabel('מספר ברקוד').fill('7290000066318'); await page.getByRole('button', { name: 'חפש', exact: true }).click();
page.on('response', (r) => { if (r.url().includes('/api/products')) console.log('RESP', r.status(), r.url()); }); await page.waitForTimeout(8000); await page.screenshot({ path: 'shots/shared.png' }); console.log('STATUS', await page.getByRole('status').allInnerTexts()); await page.getByRole('group', { name: 'איך למדוד' }).waitFor({ timeout: 3000 });
console.log(JSON.stringify({ ms: Date.now() - t0, name: await page.locator('.text-xl.font-extrabold').first().innerText(), servings: await page.getByRole('group', { name: 'איך למדוד' }).getByRole('button').allInnerTexts(), errors }));
await browser.close();
