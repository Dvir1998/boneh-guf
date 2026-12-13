import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const out = {};
for (const h of [10, 19, 23]) {
  const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL' })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?hour=${h}`); await page.waitForTimeout(1200);
  await page.screenshot({ path: `shots/ob-${h}.png` });
  if (h === 10) {
    await page.getByPlaceholder('השם שלך').fill('נועם');
    await page.getByRole('button', { name: /^נועה/ }).click();
    await page.getByRole('button', { name: /תמונת פרופיל/ }).click(); await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'אווטאר b3' }).click(); await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'המשך' }).click(); await page.waitForTimeout(400);
    await page.screenshot({ path: 'shots/ob-step2.png' });
    await page.getByLabel('גיל').fill('30'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await page.getByRole('button', { name: 'המשך' }).click();
    for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
    await page.getByRole('button', { name: 'המשך' }).click(); await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: /יאללה, מתחילים/ }).click(); await page.waitForTimeout(800);
    out.homeAvatarSvg = await page.locator('.avatar-btn svg').count();
    out.coachSaved = await page.evaluate(async () => new Promise((res) => { const r = indexedDB.open('boneh-guf'); r.onsuccess = () => { try { const t = r.result.transaction('kv').objectStore('kv').get('profile'); t.onsuccess = () => res(t.result?.value?.coach ?? t.result?.coach ?? JSON.stringify(t.result).slice(0, 80)); } catch (e) { res('err ' + e.message); } }; }));
  }
  out[`errors${h}`] = errors;
}
console.log(JSON.stringify(out, null, 1)); await browser.close();
