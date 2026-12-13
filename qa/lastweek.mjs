import { webkit, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await webkit.launch();
const page = await (await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const click = (t) => page.getByRole('button', { name: t }).first().click();
await page.goto(url); await page.waitForTimeout(700);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(500);
// last week: 5 days of food, weigh-ins the week before and last week
await page.evaluate(() => new Promise((res) => {
  const key = (d) => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - x.getDay() - d); return x.toISOString().slice(0, 10).replace(/(\d+)-(\d+)-(\d+)/, (m) => { const y = new Date(x); return `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`; }); };
  const r = indexedDB.open('boneh-guf');
  r.onsuccess = () => {
    const db = r.result; const t = db.transaction(['food', 'weights'], 'readwrite');
    for (const d of [1, 2, 3, 4, 6]) t.objectStore('food').put({ id: `t${d}`, date: key(d), meal: 'lunch', name: 'ארוחה', grams: 0, macros: { kcal: 2500, p: 105, c: 300, f: 80 }, at: Date.now() });
    for (const [d, kg] of [[8, 65.0], [10, 65.2], [12, 64.9], [2, 65.25], [4, 65.3], [6, 65.2]]) t.objectStore('weights').put({ date: key(d), kg });
    t.oncomplete = () => res(1);
  };
}));
await page.reload(); await page.waitForTimeout(800);
const card = page.getByRole('region', { name: 'סיכום השבוע שעבר' });
const out = { text: (await card.innerText().catch(() => 'NO CARD')).replace(/\n+/g, ' | ') };
await card.screenshot({ path: 'shots/lastweek.png' }).catch(() => {});
await page.getByRole('button', { name: 'סגור את הסיכום' }).click(); await page.reload(); await page.waitForTimeout(600);
out.hiddenAfterClose = !(await card.isVisible().catch(() => false));
out.errors = errs;
console.log(JSON.stringify(out, null, 1)); await browser.close();
