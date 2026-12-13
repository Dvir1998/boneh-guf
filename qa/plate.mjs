import { chromium, devices } from 'playwright';
const O = '/home/claude/qa_plate/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' });
let sent = null;
await ctx.route('**/boneh-guf-server.vercel.app/**', async (r) => {
  sent = r.request().postDataJSON();
  await new Promise((ok) => setTimeout(ok, 800));
  r.fulfill({ json: { notFood: false, dish: 'שניצל עם אורז וסלט', model: 'test', note: 'חסרים לך עוד 60 ג׳ חלבון היום — יוגורט חלבון אחרי האימון יסגור את זה.',
    items: [
      { name: 'שניצל עוף', grams: 160, kcal: 420, p: 32, c: 22, f: 22, confidence: 'medium' },
      { name: 'אורז לבן', grams: 180, kcal: 234, p: 4.3, c: 51, f: 0.5, confidence: 'low' },
      { name: 'סלט ירקות', grams: 120, kcal: 30, p: 1.2, c: 6, f: 0.2, confidence: 'high' },
    ],
    questions: [
      { q: 'איך השניצל טוגן?', options: [{ label: 'שמן עמוק', scale: [], extra: null }, { label: 'במחבת', scale: [{ item: 0, factor: 0.85 }], extra: null }, { label: 'באייר פרייר', scale: [{ item: 0, factor: 0.7 }], extra: null }] },
      { q: 'היה רוטב לסלט?', options: [{ label: 'בלי', scale: [], extra: null }, { label: 'לימון ושמן זית', scale: [], extra: { name: 'שמן זית', kcal: 120, p: 0, c: 0, f: 14 } }, { label: 'טחינה', scale: [], extra: { name: 'טחינה', kcal: 90, p: 2.5, c: 2, f: 8 } }] },
    ] } });
});
await ctx.route('**/boneh-guf-server.vercel.app/**', (r, req) => r.request().method() === 'GET' ? r.fulfill({ json: { ready: true, paid: false }, headers: { 'access-control-allow-origin': '*' } }) : r.fallback());
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto('http://localhost:4173/?hour=13'); await page.waitForTimeout(1000);
await page.getByPlaceholder('השם שלך').fill('דביר');
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(800);
await page.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await page.waitForTimeout(600);
await page.screenshot({ path: O + '1-nutrition.png' });
await click('צלם את המנה'); await page.waitForTimeout(400);
await page.screenshot({ path: O + '2-consent.png' });
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('הבנתי, צלם')]);
await chooser.setFiles('/home/claude/qa_scan/frame.png');
await page.waitForTimeout(300); await page.screenshot({ path: O + '3-busy.png' });
await page.getByText('מה זיהיתי').waitFor({ timeout: 10000 });
console.log('sent image KB:', Math.round(sent.image.length * 0.75 / 1024), 'mime', sent.mime);
await page.screenshot({ path: O + '4-result.png' });
const btn = () => page.getByRole('button', { name: /הוסף ליומן/ });
console.log('before answers:', await btn().textContent());
await page.getByRole('button', { name: 'באייר פרייר' }).click();
await page.getByRole('button', { name: 'לימון ושמן זית' }).click();
await page.getByRole('button', { name: 'יותר אורז לבן' }).click();
console.log('after answers:', await btn().textContent());
await page.screenshot({ path: O + '5-answered.png', fullPage: true });
await btn().click(); await page.waitForTimeout(1500);
console.log('logged rows:', await page.getByText(/^📸 /).count());
await page.screenshot({ path: O + '6-logged.png' });
// second photo opens camera directly (consent remembered)
const second = await Promise.race([page.waitForEvent('filechooser', { timeout: 3000 }).then(() => 'camera'), click('צלם את המנה').then(() => new Promise((ok) => setTimeout(() => ok('none'), 3500)))]);
console.log('second tap opens:', second, 'errors:', errs);
await browser.close();
