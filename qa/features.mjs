import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'he-IL', acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const shot = (n) => page.screenshot({ path: `shots/f-${n}.png`, fullPage: true });
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
const nav = (t) => page.getByRole('navigation').getByRole('button', { name: t }).click();
const out = {};
await page.goto(url); await page.waitForTimeout(600);
await page.getByPlaceholder('השם שלך').fill('דביר'); await click('המשך');
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
await click('המשך'); await click('המשך'); await click('יאללה, מתחילים');
await page.waitForTimeout(300);
await click('סטודיו נעים'); await page.waitForTimeout(200);
await click('🏋️ סטודיו נעים');
// supersets on
await page.getByText('⚡ סופרסטים').click();
await click('בנה לי אימון'); await page.waitForTimeout(400); await shot('01-plan-superset');
out.planHasSuperset = await page.getByLabel(/סופרסט A/).count();
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(400); await page.getByRole('button', { name: 'תצוגת רשימה' }).click(); await page.waitForTimeout(300);
out.workoutBadge = await page.getByText(/⚡ סופרסט A · לסירוגין עם/).count();
// voice toggle (no Hebrew voice in headless → shows install note)
await click('הפעל מאמן קולי'); await page.waitForTimeout(1800);
out.voiceNote = await page.getByRole('status').first().innerText().catch(() => '');
// fill first set of superset exercise and mark done
const first = page.locator('section').filter({ hasText: '⚡ סופרסט A' }).first();
const w = first.getByLabel('משקל סט 1');
if (await w.count()) await w.fill('10');
await first.getByLabel('סמן סט 1 כבוצע').click(); await page.waitForTimeout(300);
out.timerText = await page.getByRole('timer').innerText();
await shot('02-superset-hop');
await click('דלג');
await click('סיים'); await page.waitForTimeout(600); { const y = page.getByRole('button', { name: 'כן, סיים ושמור' }); if (await y.count()) { await y.click(); await page.waitForTimeout(600); } } await shot('03-summary');
out.summaryLevel = await page.getByText(/רמה/).first().innerText().catch(() => '');
out.shareBtn = await page.getByRole('button', { name: '📤 שתף' }).count();
const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
await click('📤 שתף');
const d = await dl; if (d) { await d.saveAs('shots/f-share-card.png'); out.shareCard = 'saved'; }
await click('מעולה! 💪');
// progress tabs
await nav('התקדמות'); await page.waitForTimeout(300);
await click('🏆 הישגים'); await page.waitForTimeout(400); await shot('04-awards');
out.badgesEarned = await page.getByText('הושג ✓').count();
out.challenges = await page.getByText(/אתגרי השבוע/).count();
await click('📏 גוף'); await page.waitForTimeout(300);
await click('מדידה חדשה');
await page.getByLabel('כתפיים').fill('112'); await page.getByLabel('מותניים').fill('76'); await page.getByLabel('זרוע').fill('31');
await click('שמור'); await page.waitForTimeout(400); await shot('05-body');
out.vTaper = await page.getByText(/מדד V/).innerText().catch(() => '');
// photo upload (tiny generated png)
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
await page.getByLabel('צלם תמונת התקדמות').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png });
await page.waitForTimeout(800);
out.photos = await page.locator('img[alt^="חזית"]').count();
// nutrition: water + ideas
await nav('תזונה'); await page.waitForTimeout(300);
await click('+ כוס מים'); await click('+ כוס מים'); await page.waitForTimeout(200);
out.water = await page.getByText(/ליטר · רצף/).innerText();
await page.getByRole('button', { name: /רעיונות לארוחות/ }).click(); await page.waitForTimeout(300); await shot('06-ideas');
await page.getByRole('button', { name: '🍎 נשנוש' }).click(); await page.getByRole('button', { name: /הוסף שייק חלבון/ }).click(); await page.waitForTimeout(400);
out.ideaAdded = await page.getByText('✓ נוסף').count();
await page.getByRole('button', { name: 'סגור' }).last().click(); await page.waitForTimeout(200); await shot('07-nutrition');
// library video for a formerly-missing exercise
await nav('תרגילים'); await page.getByLabel('חיפוש תרגיל').fill('פול-אובר');
await page.getByRole('button', { name: /פול-אובר/ }).first().click(); await page.waitForTimeout(300);
out.pulloverVideo = await page.getByRole('button', { name: /נגן סרטון/ }).count();
await page.getByRole('button', { name: 'סגור' }).last().click();
await nav('היום'); await page.waitForTimeout(300); await shot('08-today');
out.levelOnToday = await page.getByRole('button', { name: 'הרמה וההישגים שלי' }).count();
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
await browser.close();
