import { chromium, devices } from 'playwright';
import fs from 'node:fs';
const O = '/home/claude/qa_move/';
const browser = await chromium.launch();
const log = (...a) => console.log(...a);

// ── old phone (Galaxy) ──
const a = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL', acceptDownloads: true });
const page = await a.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
await page.goto('http://localhost:4173/?hour=10'); await page.waitForTimeout(1200);
await page.getByPlaceholder('השם שלך').fill('דביר');
await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(900);
await click('בנה לי אימון'); await page.waitForTimeout(500);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(1200);
for (let i = 0; i < 5; i++) { const go = page.getByRole('button', { name: /להתחיל/ }).first(); if (await go.count()) { await go.click().catch(() => {}); await page.waitForTimeout(300); } }
const chip = page.getByRole('button', { name: /^עובד על/ });
log('muscle chip:', await chip.count(), await chip.getAttribute('aria-label').catch(() => null));
await page.screenshot({ path: O + '1-focus.png' });
await chip.click(); await page.waitForTimeout(500);
await page.screenshot({ path: O + '2-muscle-sheet.png' });
log('sheet title:', await page.getByRole('dialog').locator('h2').textContent());
await page.getByRole('dialog').getByRole('button', { name: 'סגור' }).last().click();
// tick one set, save playlist, finish
await page.getByRole('button', { name: 'הוסף חזרות' }).first().click().catch(() => {});
await page.getByRole('button', { name: /סמן סט/ }).first().click(); await page.waitForTimeout(500);
await page.getByRole('button', { name: 'מוזיקה' }).click();
await page.getByLabel('קישור לפלייליסט').fill('https://music.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG'); await page.getByRole('button', { name: 'נגן', exact: true }).click(); await page.waitForTimeout(800);
await page.getByRole('button', { name: 'סיים', exact: true }).click(); await page.waitForTimeout(300);
await click('כן, סיים ושמור'); await page.waitForTimeout(1500);
for (const t of ['סגור', 'מעולה', 'חזרה']) { const b = page.getByRole('button', { name: t }).first(); if (await b.count()) await b.click().catch(() => {}); }
await page.evaluate(() => localStorage.setItem('bg-theme', 'dark'));
await page.goto('http://localhost:4173/?hour=10'); await page.waitForTimeout(1200);
await page.getByRole('button', { name: /הגדרות/ }).first().click(); await page.waitForTimeout(500);
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'הורד קובץ', exact: true }).click()]);
const file = O + 'backup.json'; await dl.saveAs(file);
const j = JSON.parse(fs.readFileSync(file, 'utf8'));
log('backup: sessions', j.sessions.length, 'dumbbells', j.profile.dumbbells, 'settings', JSON.stringify(j.settings));

// ── new phone (iPhone, Safari icon) ──
const b = await browser.newContext({ ...devices['iPhone 15 Pro Max'], locale: 'he-IL' });
const ip = await b.newPage(); ip.on('pageerror', (e) => errs.push('ios: ' + e.message));
await ip.goto('http://localhost:4173/?hour=10'); await ip.waitForTimeout(1200);
await ip.getByRole('button', { name: /עוברים מטלפון אחר/ }).click(); await ip.waitForTimeout(300);
log('ios install card:', await ip.getByText('התקנה באייפון').count());
await ip.screenshot({ path: O + '3-iphone-onboarding.png', fullPage: true });
await ip.locator('input[type=file]').setInputFiles(file); await ip.waitForTimeout(1500);
await ip.screenshot({ path: O + '4-iphone-after.png' });
const st = await ip.evaluate(async () => ({ theme: document.documentElement.dataset.theme, ls: localStorage.getItem('bg-theme'), text: document.body.innerText.slice(0, 200) }));
log('after restore:', JSON.stringify(st));
log('errors:', errs);
await browser.close();
