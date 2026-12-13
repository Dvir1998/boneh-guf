import { webkit, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const posts = [];
// OFF: one product known by name only (Israeli entries often look like this), the other missing entirely
await page.route('**/world.openfoodfacts.org/**', (r) => {
  const u = r.request().url();
  if (u.includes('7290000066318')) return r.fulfill({ json: { status: 1, product: { product_name_he: 'במבה', brands: 'אסם', product_quantity: 80, nutriments: {} } } });
  return r.fulfill({ json: { status: 0 } });
});
await page.route('**/api/products**', (r) => { if (r.request().method() === 'POST') { posts.push(r.request().postDataJSON()); return r.fulfill({ json: { saved: true } }); } return r.fulfill({ status: 404, json: { error: 'not_found' } }); });
const click = (t) => page.getByRole('button', { name: t }).first().click();
const out = {};
await page.goto(url); await page.waitForTimeout(700);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(400);
await page.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await page.waitForTimeout(400);
await click('הוסף לערב'); await page.getByRole('button', { name: '📷 ברקוד' }).click(); await page.waitForTimeout(300);
await page.getByLabel('מספר ברקוד').fill('7290000066318'); await page.getByRole('button', { name: 'חפש', exact: true }).click();
await page.getByText(/זיהיתי:|מצאתי:/).first().waitFor({ timeout: 60000 });
out.byNameMsg = await page.getByRole('status').first().innerText();
out.name = await page.getByLabel('שם המזון').inputValue();
out.kcal = await page.getByRole('spinbutton', { name: 'קלוריות' }).inputValue();
await page.screenshot({ path: 'shots/bc2-1.png' });
await click('שמור והמשך'); await page.waitForTimeout(800);
out.sharedPost = posts[0] && { code: posts[0].code, source: posts[0].source, kcal: posts[0].per100?.kcal };
await click('הוסף ✓'); await page.waitForTimeout(400);
// second: unknown everywhere
await click('הוסף לערב'); await page.getByRole('button', { name: '📷 ברקוד' }).click(); await page.waitForTimeout(300);
await page.getByLabel('מספר ברקוד').fill('7290110113469'); await page.getByRole('button', { name: 'חפש', exact: true }).click();
await page.getByText(/עוד לא מוכר/).first().waitFor({ timeout: 20000 });
out.unknownMsg = await page.getByRole('status').first().innerText();
// third: the first product again → recognised instantly from the phone
await click('סגור').catch(() => page.keyboard.press('Escape'));
out.errors = errors;
console.log(JSON.stringify(out, null, 1)); await browser.close();
