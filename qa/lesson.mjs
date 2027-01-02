// The 3D lessons inside the app, on iPhone (WebKit) and Android sizes: node qa/lesson.mjs <url> <out prefix> [theme]
import { webkit, chromium, devices } from 'playwright';
const [, , url, out] = process.argv; let bad = 0;
for (const [eng, dev, tag, sex] of [[webkit, 'iPhone 15 Pro Max', 'iphone', 'אישה'], [chromium, 'Pixel 7', 'android', 'גבר']]) {
  const b = await eng.launch(tag === 'android' ? { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {}); const ctx = await b.newContext({ ...devices[dev], locale: 'he-IL' }); await ctx.route(/\/api\/hit/, (r) => r.abort()); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('requestfailed', (r) => /fig|voice/.test(r.url()) && errs.push(r.url() + r.failure()?.errorText)); await p.addInitScript(() => { window.__said = []; const A = window.Audio; window.Audio = function (s) { window.__said.push(s); return new A(s); }; });
  await p.goto(url); await p.waitForTimeout(1500); const B = (t, exact = false) => p.getByRole('button', { name: t, exact }).first();
  await B('בוא נתחיל').click(); await p.getByPlaceholder('השם שלך').fill('בדיקה'); await B('המשך').click(); await p.getByLabel('גיל').fill('30'); await B(sex, true).click(); await B('רוב היום בישיבה', true).click(); await B('המשך').click();
  for (const w of ['5', '10']) await B(w, true).click(); await B('המשך').click(); await B('המשך').click(); await B('יאללה, מתחילים').click(); await p.waitForTimeout(800);
  await p.getByRole('navigation').getByRole('button', { name: 'תרגילים' }).click(); await p.getByLabel('חיפוש תרגיל').fill('סקוואט'); await p.waitForTimeout(500); await p.locator('ul.grid button').first().click();
  await p.waitForFunction(() => { const c = document.querySelector('canvas'); return c && getComputedStyle(c).opacity === '1'; }, null, { timeout: 40000 }).catch(() => { bad++; console.log(tag, 'the 3D did not appear'); });
  await p.screenshot({ path: `${out}-${tag}-0.png` }); await B('הפעל את ההדגמה').click();
  const words = new Set(); for (let i = 1; i <= 5; i++) { await p.waitForTimeout(4000); words.add(await p.locator('section[aria-label*="מתקנים"] [role=status]').innerText()); await p.screenshot({ path: `${out}-${tag}-${i}.png` }); }
  await B('לא נעמדים').click(); await p.waitForTimeout(1500); const now = await p.locator('section[aria-label*="מתקנים"] [aria-live]').innerText();
  const said = [...new Set(await p.evaluate(() => window.__said))]; console.log(tag, [...words].join(' | '), '·', now, '· said', said.join(' '), '· errors', errs.length ? errs : 'none'); if (errs.length || !said.length || words.size < 2 || !now.includes('נעמדים')) bad++;
  await b.close();
}
console.log(bad ? `${bad} PROBLEMS` : 'LESSONS OK');
