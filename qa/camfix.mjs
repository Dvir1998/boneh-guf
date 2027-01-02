// The live camera coach on a fake feed of our own 3D person: node qa/camfix.mjs <url> <feed.mjpeg> <exercise name> <out prefix>
import { chromium, devices } from 'playwright';
const [, , url, feed, name, out] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${feed}`] });
const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'he-IL', permissions: ['camera'] }); await ctx.route(/\/api\/hit/, (r) => r.abort()); const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { window.__coach = []; window.__said = []; const A = window.Audio; window.Audio = function (s) { window.__said.push(s); return new A(s); }; });
await p.goto(url); await p.waitForTimeout(1500); const B = (t, exact = false) => p.getByRole('button', { name: t, exact }).first();
await B('בוא נתחיל').click(); await p.getByPlaceholder('השם שלך').fill('בדיקה'); await B('המשך').click(); await p.getByLabel('גיל').fill('30'); await B('גבר', true).click(); await B('רוב היום בישיבה', true).click(); await B('המשך').click();
for (const w of ['5', '10']) await B(w, true).click(); await B('המשך').click(); await B('המשך').click(); await B('יאללה, מתחילים').click(); await p.waitForTimeout(800);
await p.getByRole('navigation').getByRole('button', { name: 'תרגילים' }).click(); await p.getByLabel('חיפוש תרגיל').fill(name); await p.waitForTimeout(500); await p.locator('ul.grid button').first().click(); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}-page.png` });
await B('תרגל עם מאמן מצלמה').click(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}-intro.png` }); await B('הפעל מצלמה').click();
const t0 = Date.now(); let n = 0, guide = 0, sum = false, won = false; const seen = new Set();
while (Date.now() - t0 < 110000) {
  const s = await p.evaluate(() => { const d = document.querySelector('[role=dialog][aria-label*="מצלמה"]'); const l = window.__coach.at(-1); return { txt: d?.innerText ?? '', l, g: window.__guide }; });
  if (s.g && guide < 6 && n % 3 === 0) { await p.screenshot({ path: `${out}-guide${guide++}.png` }); } if (s.txt.includes('תיקנת!') && !won) { won = true; await p.screenshot({ path: `${out}-won.png` }); }
  if (s.txt.includes('סט הושלם')) { sum = true; await p.waitForTimeout(400); await p.screenshot({ path: `${out}-sum.png` }); const L = B('תראה לי'); if (await L.count()) { await L.click(); await p.waitForTimeout(9000); await p.screenshot({ path: `${out}-lesson.png` }); } break; }
  n++; await p.waitForTimeout(150);
}
console.log({ guide, won, sum, errs, frames: await p.evaluate(() => window.__coach.length), last: await p.evaluate(() => window.__coach.at(-1)), said: [...new Set(await p.evaluate(() => window.__said))].map((x) => x.split('/').pop()).join(' '), mem: await p.evaluate(() => localStorage.getItem('sn-fixes')) });
await b.close();
