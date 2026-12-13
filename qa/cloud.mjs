import { webkit, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await webkit.launch();
const out = {};
const onboard = async (page, name) => {
  const click = (t) => page.getByRole('button', { name: t }).first().click();
  await page.goto(url); await page.waitForTimeout(700);
  await page.getByPlaceholder('השם שלך').fill(name); await click('המשך');
  await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
  for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
  await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(500);
};
// phone A: log a weight, turn on cloud backup, read the code
const A = await (await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' })).newPage();
const errs = []; A.on('pageerror', (e) => errs.push(e.message));
await onboard(A, 'דביר-ישן');
await A.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await A.waitForTimeout(300);
await A.getByLabel('משקל היום בק״ג').fill('71.3'); await A.getByRole('button', { name: 'שמור', exact: true }).click(); await A.waitForTimeout(300);
await A.getByRole('button', { name: 'הגדרות', exact: true }).first().click().catch(async () => { await A.getByRole('navigation').getByRole('button', { name: 'היום' }).click(); await A.getByRole('button', { name: 'הגדרות', exact: true }).click(); });
await A.waitForTimeout(400);
out.aiLine = (await A.getByText(/צילומי AI היום/).first().innerText().catch(() => '')).slice(0, 60);
await A.getByRole('button', { name: 'הפעל גיבוי אוטומטי' }).click();
await A.getByText('שמור את קוד השחזור עכשיו').waitFor({ timeout: 60000 });
const code = (await A.locator('code').first().innerText()).trim();
out.codeFormat = /^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){4}$/.test(code);
out.lastLine = await A.getByText(/גיבוי אחרון לענן/).first().innerText();
await A.screenshot({ path: 'shots/cloud-A.png', fullPage: false });
// phone B: brand-new phone, restore with the code
const B = await (await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' })).newPage();
B.on('pageerror', (e) => errs.push(e.message));
await B.goto(url); await B.waitForTimeout(700);
await B.getByRole('button', { name: /עוברים מטלפון אחר/ }).click();
await B.getByPlaceholder('XXXX-XXXX-XXXX-XXXX-XXXX').fill(code.toLowerCase().replace(/-/g, ' '));
await B.screenshot({ path: 'shots/cloud-B1.png' });
await B.getByRole('button', { name: 'שחזר מהענן' }).click();
await B.waitForTimeout(8000);
const txt = await B.locator('body').innerText();
out.restoredName = txt.includes('דביר-ישן');
await B.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click().catch(() => {}); await B.waitForTimeout(500);
out.restoredWeight = (await B.locator('body').innerText()).includes('71.3');
out.dbWeights = await B.evaluate(() => new Promise((res) => { const r = indexedDB.open('boneh-guf'); r.onsuccess = () => { try { const t = r.result.transaction('weights').objectStore('weights').getAll(); t.onsuccess = () => res(JSON.stringify(t.result)); t.onerror = () => res('err'); } catch (e) { res('noStore ' + r.result.objectStoreNames.length + ' ' + Array.from(r.result.objectStoreNames).join(',')); } }; r.onerror = () => res('openErr'); }));
out.dbWeightsA = await A.evaluate(() => new Promise((res) => { const r = indexedDB.open('boneh-guf'); r.onsuccess = () => { try { const t = r.result.transaction('weights').objectStore('weights').getAll(); t.onsuccess = () => res(JSON.stringify(t.result)); } catch (e) { res('noStore'); } }; }));
// wrong code
const C = await (await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' })).newPage();
await C.goto(url); await C.waitForTimeout(500);
await C.getByRole('button', { name: /עוברים מטלפון אחר/ }).click();
await C.getByPlaceholder('XXXX-XXXX-XXXX-XXXX-XXXX').fill('AAAA-BBBB-CCCC-DDDD-EEEE');
await C.getByRole('button', { name: 'שחזר מהענן' }).click(); await C.waitForTimeout(4000);
out.wrongCode = (await C.getByRole('status').last().innerText().catch(() => '')).slice(0, 60);
// cleanup: delete the test backup from the cloud
await A.getByRole('button', { name: 'מחק מהענן' }).click(); await A.getByRole('button', { name: 'כן, מחק' }).click(); await A.waitForTimeout(4000);
out.deleteMsg = (await A.getByRole('status').last().innerText().catch(() => '')).slice(0, 50);
out.errors = errs;
console.log(JSON.stringify(out, null, 1)); await browser.close();
