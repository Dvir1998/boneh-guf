// QA for the v3 features: balanced plan, goal, notes, warm-up, cardio, edit session, week report, reminders, backup.
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const url = process.argv[2] || 'http://localhost:4173/';
fs.mkdirSync('shots/v3', { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL', acceptDownloads: true });
const page = await ctx.newPage();
const out = { errors: [], fails: [] };
page.on('pageerror', (e) => out.errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') out.errors.push('console: ' + m.text().slice(0, 200)); });
const shot = (n) => page.screenshot({ path: `shots/v3/${n}.png`, fullPage: true });
const btn = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).click();
async function step(name, fn) { try { await fn(); } catch (e) { out.fails.push(`${name}: ${e.message.split('\n')[0]}`); } }

await page.goto(url); await page.waitForTimeout(1000);
await step('onb', async () => {
  await page.getByPlaceholder('השם שלך').fill('דביר'); await btn('המשך').click();
  await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click();
  await btn('חיטוב (להוריד שומן)').click();
  await page.getByLabel('משקל יעד (לא חובה)').fill('62');
  await shot('01-onb-goal');
  await btn('המשך').click();
  for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
  await btn('המשך').click();
  await btn('סטודיו נעים').click(); await btn('המשך').click();
  await btn('יאללה, מתחילים').click();
});
await page.waitForTimeout(600);
await shot('02-today');
out.weekMini = await page.getByText('📅 השבוע שלי').count();

await step('build', async () => { await btn('🏋️ סטודיו נעים').click(); await btn('בנה לי אימון').click(); });
await page.waitForTimeout(400);
await shot('03-plan');
out.planText = (await page.locator('section[aria-live]').innerText()).replace(/\s+/g, ' ').slice(0, 400);
out.planHasLegs = /ארבע־ראשי|ירך אחורית|ישבן|סקוואט|לחיצת רגליים/.test(out.planText);
out.planHasPush = /חזה|לחיצ/.test(out.planText);
out.planHasPull = /גב|פולי|חתירה|מתח/.test(out.planText);

await step('start', async () => btn('יאללה, מתחילים! 💪').click());
await step('list view', async () => { await page.waitForTimeout(400); await btn('תצוגת רשימה').click(); });
await page.waitForTimeout(500);
await step('warmup', async () => {
  const w = page.getByLabel('משקל סט 1').first();
  await w.fill('60');
});
await page.waitForTimeout(200);
out.warmup = await page.getByText(/חימום לפני/).first().innerText().catch(() => null);
await step('note', async () => {
  await btn(/הוסף הערה שלי/).click();
  await page.getByLabel('הערה אישית לתרגיל').fill('מושב בגובה 4');
  await btn('שמור הערה').click();
});
await page.waitForTimeout(300);
out.noteShown = await page.getByText('📝 מושב בגובה 4').count();
await shot('04-workout-note-warmup');
await step('set1', async () => { await page.getByRole('button', { name: 'סמן סט 1 כבוצע' }).first().click(); await btn('דלג').click(); });
await step('cardio', async () => {
  await btn('🏃 הוסף אירובי').click();
  await btn(/אליפטיקל/).click();
  await page.getByLabel('כמה דקות?').fill('25');
  await shot('05-cardio');
  await btn('שמור', { exact: true }).click();
});
await step('finish', async () => { await btn('סיים', { exact: true }).click(); await btn('כן, סיים ושמור').click(); });
await page.waitForTimeout(700);
await step('close-summary', async () => btn('מעולה! 💪').click());
await page.waitForTimeout(400);
await shot('06-today-after');
out.todayWeek = (await page.getByRole('list', { name: 'השבוע' }).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
out.cardioOnToday = await page.getByText(/אירובי היום/).count();

await step('progress', async () => nav('התקדמות'));
await page.waitForTimeout(400);
await shot('07-progress');
out.report = (await page.getByText(/דוח שבועי/).first().innerText().catch(() => null));
out.cardioHistory = await page.getByText('🏃 אירובי').count();
await step('edit', async () => {
  await page.locator('article button[aria-expanded]').first().click();
  await btn('ערוך').click();
  const reps = page.getByLabel(/סט 1 חזרות/).first();
  await reps.fill('7');
  await shot('08-edit');
  await btn('שמור שינויים').click();
});
await page.waitForTimeout(400);
out.historyAfterEdit = (await page.locator('article').first().innerText()).replace(/\s+/g, ' ').slice(0, 200);

await step('nutrition', async () => nav('תזונה'));
await page.waitForTimeout(400);
out.goalLine = await page.getByText(/מטרה:/).first().innerText().catch(() => null);
out.targetLine = await page.getByText(/משקל יעד/).first().innerText().catch(() => null);
await shot('09-nutrition');

await step('settings', async () => { await nav('היום'); await page.getByRole('button', { name: 'הגדרות', exact: true }).first().click(); });
await page.waitForTimeout(400);
out.settingsTarget = await page.getByText(/יעד יומי/).first().innerText().catch(() => null);
await step('days', async () => { for (const d of ['א׳', 'ג׳', 'ה׳']) await page.getByRole('group', { name: 'ימי אימון' }).getByRole('button', { name: d }).click(); });
out.gcal = await page.getByRole('link', { name: /אימון ליומן גוגל/ }).getAttribute('href').catch(() => null);
await shot('10-settings');
await step('save', async () => btn('שמור שינויים').click());
await step('backup', async () => {
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await btn('הורד קובץ', { exact: true }).click();
  const d = await dl; out.backup = d?.suggestedFilename() ?? null;
  if (d) { const p = await d.path(); const j = JSON.parse(fs.readFileSync(p, 'utf8')); out.backupHasCardio = (j.extra?.cardio ?? []).length; out.backupNote = j.profile?.notes; out.backupGoal = j.profile?.goal; }
});
await step('home', async () => nav('היום'));
await page.waitForTimeout(400);
out.todayPlanned = await page.getByText(/היום יום אימון לפי הלוח/).count();
await shot('11-today-final');

console.log(JSON.stringify(out, null, 1));
await browser.close();
