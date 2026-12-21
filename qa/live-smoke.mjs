// Full smoke test of every screen and main action, on iPhone (WebKit) and Android (Chromium) sizes.
// Usage: node qa/live-smoke.mjs [url]   — blocks the anonymous counter so tests never pollute the numbers.
import { webkit, chromium, devices } from 'playwright';

const url = process.argv[2] || 'https://dvir1998.github.io/boneh-guf/';
const results = [];

async function run(engine, device, tag) {
  const browser = await engine.launch();
  const ctx = await browser.newContext({ ...devices[device], locale: 'he-IL' });
  await ctx.route(/\/api\/hit|goatcounter/, (r) => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/api\/hit|goatcounter|ERR_FAILED|access control checks/.test(m.text())) errs.push(`console: ${m.text().slice(0, 160)}`); });
  const step = async (name, fn) => {
    try { await fn(); results.push([tag, name, 'ok']); }
    catch (e) { results.push([tag, name, `FAIL: ${String(e.message).split('\n')[0].slice(0, 140)}`]); await page.screenshot({ path: `/tmp/smoke-${tag}-${name.replace(/\W+/g, '_')}.png` }).catch(() => {}); }
  };
  const btn = (t, exact = false) => page.getByRole('button', { name: t, exact }).first();
  const closeSheets = async () => { for (let i = 0; i < 3; i++) { const c = page.getByRole('button', { name: 'סגור', exact: true }).last(); if (await c.isVisible().catch(() => false)) { await c.click().catch(() => {}); await page.waitForTimeout(300); } } };
  const nav = async (t) => { await closeSheets(); await page.getByRole('navigation').getByRole('button', { name: t }).click(); };

  await step('explainer video is the first screen', async () => {
    await page.goto(url); await page.waitForTimeout(1200);
    const v = page.locator('video[aria-label="סרטון הסבר על האפליקציה"]');
    if (!(await v.isVisible())) throw new Error('no video on the first screen');
    const d = await v.evaluate((el) => new Promise((res) => { if (el.readyState >= 1) return res(el.duration); el.addEventListener('loadedmetadata', () => res(el.duration)); el.addEventListener('error', () => res(-1)); el.load(); setTimeout(() => res(-2), 9000); }));
    if (!(d > 100)) throw new Error('video did not load: ' + d);
    await btn('בוא נתחיל').click(); await page.waitForTimeout(500);
  });
  await step('onboarding', async () => {
    await page.getByPlaceholder('השם שלך').fill('בדיקה'); await btn('המשך').click();
    await page.getByLabel('גיל').fill('30'); await btn('גבר', true).click(); await btn('רוב היום בישיבה', true).click(); await btn('המשך').click();
    for (const w of ['5', '10']) await btn(w, true).click();
    await btn('המשך').click(); await btn('המשך').click(); await btn('יאללה, מתחילים').click(); await page.waitForTimeout(800);
    await page.getByRole('navigation').waitFor({ timeout: 5000 });
  });
  await step('no popup after signup, home card offers the video', async () => {
    if (await page.getByRole('dialog', { name: 'סרטון הסבר על האפליקציה' }).isVisible()) throw new Error('popup appeared');
    if (!(await page.getByText('סרטון הסבר של 2 דקות').isVisible())) throw new Error('no home card for someone who skipped');
  });
  await step('home: weekly sets at a glance, week moved to progress', async () => {
    if (!(await page.getByText(/מתוך 15 שרירים ביעד השבועי/).isVisible())) throw new Error('no weekly sets summary');
    if (await page.getByText('📅 השבוע שלי').count()) throw new Error('week strip still on home');
    await nav('התקדמות'); await page.waitForTimeout(400);
    if (!(await page.getByText('📅 השבוע שלי').isVisible())) throw new Error('no week on progress');
    await nav('היום'); await page.waitForTimeout(300);
  });
  await step('personal process: build it (length step), open it, home card', async () => {
    await page.getByRole('button', { name: /בנה לי תהליך/ }).click(); await page.waitForTimeout(400);
    await btn(/לגדול ולבנות שריר/).click(); await btn('המשך').click();
    await btn('🛡️ חזה').click(); await btn('המשך').click();
    await btn(/אין לי זמן/).click(); await btn('המשך').click();
    await btn('דלג').click(); await page.waitForTimeout(300);
    await btn('המשך').click(); await page.waitForTimeout(300);
    if (!(await page.getByText('כמה זמן ולאן').isVisible())) throw new Error('no length step');
    await btn(/אני מתחייב ל־\d+ שבועות/).click(); await page.waitForTimeout(700);
    if (!(await page.getByLabel('הודעה מהמאמן').isVisible())) throw new Error('no coach message');
    if (!(await page.getByLabel('יום אכילה לדוגמה').isVisible())) throw new Error('no sample day');
    await btn('חזרה למסך הבית').click(); await page.waitForTimeout(400);
    if (!(await page.getByRole('button', { name: /^התהליך שלי: יום 1/ }).count())) throw new Error('no plan card on home');
  });
  await step('camera coach: offered on a curl, intro opens and closes', async () => {
    await nav('תרגילים'); await page.waitForTimeout(300);
    await page.getByLabel('חיפוש תרגיל').fill('כפיפת מרפקים במשקולות'); await page.waitForTimeout(300);
    await page.locator('button.card', { hasText: 'כפיפת מרפקים במשקולות' }).first().click(); await page.waitForTimeout(400);
    await btn(/תרגל עם מאמן מצלמה/).click(); await page.waitForTimeout(300);
    if (!(await page.getByText('איך להעמיד את הטלפון:').isVisible())) throw new Error('no camera intro');
    await btn('לא עכשיו').click(); await page.waitForTimeout(200);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    await nav('היום'); await page.waitForTimeout(300);
  });
  await step('own program: paste, review, it appears in the workout tab', async () => {
    await nav('אימון'); await page.waitForTimeout(400);
    await page.getByRole('button', { name: /יש לך תוכנית ממאמן/ }).click(); await page.waitForTimeout(300);
    await btn(/הדבק טקסט/).click();
    await page.getByLabel('טקסט התוכנית').fill('אימון A\nלחיצת חזה במשקולות 4 8-12\nפולי עליון 3x10\nאימון B\nלחיצת רגליים 3 10-15');
    await btn('קרא את התוכנית').click(); await page.waitForTimeout(300);
    await btn('שמור והפעל את התוכנית').click(); await page.waitForTimeout(500);
    const card = page.getByLabel('התוכנית שלי');
    if (!(await card.getByText('לחיצת חזה במשקולות על ספסל').count())) throw new Error('program day not shown');
    await card.getByRole('button', { name: /להשהות את התוכנית/ }).click(); await page.waitForTimeout(300);
    await nav('היום'); await page.waitForTimeout(300);
  });
  await step('build + log a set + finish workout', async () => {
    await nav('אימון'); await page.waitForTimeout(400);
    await btn('בנה לי אימון').click(); await page.waitForTimeout(900);
    await page.getByRole('button', { name: /יאללה, מתחילים/ }).last().click(); await page.waitForTimeout(900);
    // the camera is offered on the exercise in the middle of the workout
    const cam = page.getByRole('button', { name: /^(מאמן מצלמה|מצלמה): / }).first();
    if (!(await cam.isVisible())) throw new Error('no camera button in the workout');
    await cam.click(); await page.waitForTimeout(300);
    if (!(await page.getByText('איך להעמיד את הטלפון:').first().isVisible())) throw new Error('camera intro missing');
    await btn('לא עכשיו').click(); await page.waitForTimeout(300);
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /^הוסף משקל/ }).first().click().catch(() => {});
    await page.getByRole('button', { name: /^סמן סט 1 של/ }).first().click(); await page.waitForTimeout(600);
    const skip = page.getByRole('button', { name: /^(דלג|סגור)$/ }).first();
    if (await skip.isVisible().catch(() => false)) await skip.click();
    await btn('סיים', true).click(); await page.waitForTimeout(500);
    const fin = page.getByRole('button', { name: 'כן, סיים ושמור' });
    if (await fin.isVisible().catch(() => false)) await fin.click();
    await page.waitForTimeout(900);
    const done = page.getByRole('button', { name: 'מעולה! 💪' });
    if (await done.isVisible().catch(() => false)) await done.click();
  });
  await step('exercise how-to opens', async () => {
    await nav('תרגילים'); await page.waitForTimeout(400);
    await page.getByRole('button', { name: /איך מבצעים|לחיצת|סקוואט|מתח/ }).first().click(); await page.waitForTimeout(800);
    const t = await page.locator('#root').innerText();
    if (!/שרירים|איך|ביצוע|טיפ/.test(t)) throw new Error('how-to text not shown');
    await closeSheets();
  });
  await step('food search + add', async () => {
    await nav('תזונה'); await page.waitForTimeout(400);
    await page.getByRole('button', { name: /^נסה:/ }).first().click(); await page.waitForTimeout(700);
    await page.locator('ul li button').first().click(); await page.waitForTimeout(500);
    if (!(await page.getByRole('button', { name: /^שעת האכילה/ }).count())) throw new Error('no "when did you eat" row');
    await btn('הוסף ✓').click(); await page.waitForTimeout(900);
    if (!(await page.locator('.fixed[role=status]').count())) throw new Error('no timing feedback after logging');
    if (!(await page.getByLabel('מה נכון לאכול עכשיו').isVisible())) throw new Error('no timing card');
    await page.locator('.fixed[role=status]').getByRole('button', { name: 'סגור' }).click().catch(() => {});
  });
  await step('edit a logged food: amount + move to another meal', async () => {
    const pen = page.getByRole('button', { name: /^ערוך או העבר/ }).first();
    await pen.click(); await page.waitForTimeout(500);
    const before = await page.locator('.text-3xl.font-black').last().innerText();
    await page.getByRole('button', { name: 'פי 2 מהכמות' }).click(); await page.waitForTimeout(200);
    const after = await page.locator('.text-3xl.font-black').last().innerText();
    if (parseInt(after.replace(/\D/g, '')) <= parseInt(before.replace(/\D/g, ''))) throw new Error(`kcal did not grow ${before} → ${after}`);
    await page.getByRole('group', { name: 'העבר לארוחה' }).getByRole('button', { name: /צהריים/ }).click();
    await btn('שמור שינויים ✓').click(); await page.waitForTimeout(600);
    const lunch = page.locator('section', { has: page.getByRole('button', { name: 'הוסף לצהריים' }) });
    if (!(await lunch.getByRole('button', { name: /^ערוך או העבר/ }).count())) throw new Error('entry did not move to lunch');
  });
  await step('water + weight', async () => {
    await btn('+ כוס מים').click();
    await page.getByLabel('משקל היום בק״ג').fill('72.4'); await btn('שמור', true).click(); await page.waitForTimeout(400);
  });
  await step('barcode by number (shared DB)', async () => {
    await page.getByRole('button', { name: /ברקוד/ }).first().click(); await page.waitForTimeout(600);
    await page.getByLabel('מספר ברקוד').fill('7290000066318'); await page.keyboard.press('Enter');
    await page.getByText('במבה').first().waitFor({ timeout: 15000 });
    const pick = page.getByRole('group', { name: 'לאיזו ארוחה להוסיף' });
    await pick.waitFor({ timeout: 5000 });
    await pick.getByRole('button', { name: /ערב/ }).click();
    await btn('הוסף ✓').click(); await page.waitForTimeout(600);
    await closeSheets();
    const dinner = page.locator('section', { has: page.getByRole('button', { name: 'הוסף לערב' }) });
    if (!(await dinner.getByText('במבה').count())) throw new Error('scanned product did not land in the chosen meal');
  });
  await step('progress after workout', async () => { await nav('התקדמות'); await page.waitForTimeout(600); });
  await step('settings opens', async () => {
    await nav('היום'); await page.waitForTimeout(300);
    await btn('הגדרות', true).click(); await page.waitForTimeout(600);
    await page.getByText('גרסה').first().waitFor({ timeout: 4000 });
  });
  await step('no runtime errors', async () => { if (errs.length) throw new Error(errs.join(' | ')); });
  await browser.close();
}

await run(webkit, 'iPhone 15 Pro Max', 'iphone');
await run(chromium, 'Pixel 7', 'android');
const bad = results.filter((r) => r[2] !== 'ok');
for (const r of results) console.log(r.join(' · '));
console.log(bad.length ? `\n${bad.length} FAILED` : '\nALL OK');
