// Full "new user" audit: walks every screen, screenshots, and runs automatic checks.
import AxeBuilder from '@axe-core/playwright';
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const url = process.argv[2] || 'https://dvir1998.github.io/boneh-guf/';
fs.mkdirSync('shots/audit', { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL', acceptDownloads: true });
const page = await ctx.newPage();
const log = { errors: [], steps: [], fails: [], overflow: [], smallTargets: {}, axe: {} };
page.on('pageerror', (e) => log.errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') log.errors.push('console: ' + m.text().slice(0, 200)); });

let n = 0;
async function snap(name, { axe = false } = {}) {
  n++;
  const id = `${String(n).padStart(2, '0')}-${name}`;
  await page.waitForTimeout(250);
  await page.screenshot({ path: `shots/audit/${id}.png`, fullPage: true });
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (ov > 2) log.overflow.push(`${id}: +${ov}px`);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a, input, [role=button]')]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32) && getComputedStyle(el).visibility !== 'hidden'; })
    .map((el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 30)));
  if (small.length) log.smallTargets[id] = [...new Set(small)].slice(0, 8);
  if (axe) {
    try {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      log.axe[id] = r.violations.map((v) => `${v.id} (${v.impact}) ×${v.nodes.length}: ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join(' | ')}`);
    } catch (e) { log.axe[id] = ['axe failed: ' + e.message]; }
  }
  log.steps.push(id);
}
async function step(name, fn) {
  try { await fn(); } catch (e) { log.fails.push(`${name}: ${e.message.split('\n')[0]}`); }
}
const btn = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).click();

// 1. Onboarding — exactly like a new user, reading each screen
await page.goto(url); await page.waitForTimeout(1200);
await snap('welcome', { axe: true });
await step('name', async () => { await page.getByPlaceholder('השם שלך').fill('דביר'); await btn('המשך').click(); });
await snap('profile');
await step('age', async () => { await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await btn('המשך').click(); });
await snap('home-equip');
await step('dumbbells', async () => { for (const w of ['5', '7.5', '10']) await page.getByRole('button', { name: w, exact: true }).click(); await btn('המשך').click(); });
await snap('gym-equip');
await step('gym-next', async () => btn('המשך').click());
await snap('known');
await step('finish-onb', async () => btn('יאללה, מתחילים').click());
await page.waitForTimeout(600);
await snap('today-first', { axe: true });

// 2. Today: gym choice, plan, muscle picker, swap
await step('choose-gym', async () => btn('סטודיו נעים').click());
await snap('today-gym-set');
await step('muscle-picker', async () => { await page.getByRole('button', { name: /או בחר בעצמך/ }).click(); });
await snap('muscle-picker');
await step('close-picker', async () => { await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'סגור' }).last().click({ timeout: 1500 }).catch(() => {}); });
await step('gym-place', async () => btn('🏋️ סטודיו נעים').click());
await step('build', async () => btn('בנה לי אימון').click());
await page.waitForTimeout(400);
await snap('plan', { axe: true });
await step('swap-in-plan', async () => { await page.getByRole('button', { name: /החלף/ }).first().click(); });
await snap('swap-sheet');
await step('pick-alt', async () => { await page.locator('[role=dialog] li button').first().click(); });
await step('start', async () => btn('יאללה, מתחילים! 💪').click());
await step('list view', async () => { await page.waitForTimeout(400); await btn('תצוגת רשימה').click(); });
await page.waitForTimeout(500);
await snap('workout', { axe: true });

// 3. Workout: enter weight/reps, mark sets, rest, info, add, swap, finish
await step('set1', async () => {
  const w = page.getByLabel('משקל סט 1').first();
  if (await w.count()) await w.fill('30');
  await page.getByRole('button', { name: 'סמן סט 1 כבוצע' }).first().click();
});
await snap('rest-timer');
await step('skip-rest', async () => btn('דלג').click());
await step('set2', async () => page.getByRole('button', { name: 'סמן סט 2 כבוצע' }).first().click());
await step('skip2', async () => btn('דלג').click());
await step('info', async () => page.getByRole('button', { name: /איך מבצעים/ }).first().click());
await page.waitForTimeout(600);
await snap('exercise-info');
await step('close-info', async () => page.getByRole('button', { name: 'סגור' }).last().click());
await step('add-ex', async () => page.getByRole('button', { name: /הוסף תרגיל/ }).first().click());
await snap('add-exercise-sheet');
await step('close-add', async () => page.getByRole('button', { name: 'סגור' }).last().click());
await step('set3', async () => page.getByRole('button', { name: 'סמן סט 3 כבוצע' }).first().click());
await step('skip3', async () => btn('דלג').click());
await snap('workout-mid');
await step('finish', async () => btn('סיים').click());
await page.waitForTimeout(600);
await snap('finish-dialog');
await step('confirm-finish', async () => { const b = page.getByRole('button', { name: 'כן, סיים ושמור' }).first(); if (await b.count()) await b.click(); });
await page.waitForTimeout(700);
await snap('summary');
await step('close-summary', async () => btn('מעולה! 💪').click());
await page.waitForTimeout(400);
await snap('today-after-workout', { axe: true });

// 4. Library
await step('library', async () => nav('תרגילים'));
await snap('library', { axe: true });
await step('lib-search', async () => page.getByLabel('חיפוש תרגיל').fill('לחיצת חזה'));
await snap('library-search');
await step('lib-open', async () => page.getByRole('button', { name: /לחיצת חזה/ }).first().click());
await page.waitForTimeout(600);
await snap('exercise-view', { axe: true });
await step('lib-close', async () => page.getByRole('button', { name: 'סגור' }).last().click());

// 5. Progress
await step('progress', async () => nav('התקדמות'));
await snap('progress-strength', { axe: true });
await step('body', async () => btn('📏 גוף').click());
await snap('progress-body');
await step('awards', async () => btn('🏆 הישגים').click());
await snap('progress-awards');

// 6. Nutrition
await step('nutrition', async () => nav('תזונה'));
await page.waitForTimeout(400);
await snap('nutrition', { axe: true });
await step('add-food', async () => page.getByRole('button', { name: /^הוסף ל/ }).first().click());
await snap('addfood-search');
await step('search-cottage', async () => { await page.getByRole('button', { name: '🔎 חיפוש' }).click(); await page.getByPlaceholder(/מה אכלת/).fill('קוטג'); });
await snap('addfood-results');
await step('pick-cottage', async () => page.locator('[role=dialog] li button').first().click());
await snap('addfood-amount');
await step('add-cottage', async () => btn('הוסף ✓').click());
await step('open-again', async () => page.getByRole('button', { name: /^הוסף ל/ }).first().click());
await step('scan-tab', async () => btn('📷 ברקוד').click());
await snap('addfood-scan');
await step('custom-tab', async () => btn('✍️ ידני').click());
await snap('addfood-custom');
await step('close-add', async () => page.getByRole('button', { name: 'סגור' }).last().click());
await step('weight', async () => { await page.getByLabel('משקל היום בק״ג').fill('65.4'); await page.getByRole('button', { name: 'שמור', exact: true }).first().click(); });
await step('creatine', async () => page.getByLabel('סמן קריאטין').click());
await snap('nutrition-filled');

// 7. Settings & backup
await step('to-today', async () => nav('היום'));
await step('settings', async () => btn('הגדרות').click());
await page.waitForTimeout(300);
await snap('settings', { axe: true });
await step('backup', async () => {
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await page.getByRole('button', { name: 'הורד קובץ', exact: true }).first().click({ timeout: 3000 });
  const d = await dl; log.backupFile = d ? d.suggestedFilename() : 'NO DOWNLOAD';
});
await snap('settings-after-backup');

// 8. Home workout path as a second day
await step('back', async () => btn('חזרה').click());
await step('home-place', async () => btn('🏠 הציוד שלי בבית').click());
await step('home-build', async () => btn('בנה לי אימון').click());
await page.waitForTimeout(400);
await snap('home-plan');

// 9. Desktop width sanity
await page.setViewportSize({ width: 1280, height: 900 });
await snap('desktop-today');

fs.writeFileSync('shots/audit/log.json', JSON.stringify(log, null, 1));
console.log(JSON.stringify({ steps: log.steps.length, fails: log.fails, errors: log.errors, overflow: log.overflow, backup: log.backupFile }, null, 1));
await browser.close();
