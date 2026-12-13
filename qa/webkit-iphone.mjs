// The app on WebKit (Safari's engine) in an iPhone-sized viewport: the closest we get to a real iPhone from here.
import { chromium, webkit, devices } from 'playwright';
const O = '/home/claude/qa_wk/';
const URL = 'http://localhost:4173/?hour=13';
const iphone = devices['iPhone 15 Pro Max'];
const report = [];
const ok = (name, pass, extra = '') => { report.push(`${pass ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`); console.log(report.at(-1)); };

async function onboard(page) {
  const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();
  await page.goto(URL); await page.waitForTimeout(1200);
  await page.getByPlaceholder('השם שלך').fill('דביר');
  await click('המשך'); await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await click('המשך');
  for (const w of ['5', '10']) await page.getByRole('button', { name: w, exact: true }).click();
  await click('המשך'); await click('המשך'); await click('יאללה, מתחילים'); await page.waitForTimeout(900);
}

const wk = await webkit.launch();
console.log('engine: WebKit', wk.version());
const ctx = await wk.newContext({ ...iphone, locale: 'he-IL' });
await ctx.route('**/world.openfoodfacts.org/**', (r) => r.fulfill({ json: { status: 1, product: { product_name_he: 'נוטלה', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } } }));
const page = await ctx.newPage(); page.setDefaultTimeout(10000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const click = (t, o = {}) => page.getByRole('button', { name: t, ...o }).first().click();

// 1. onboarding + home
await onboard(page);
ok('הרשמה ומסך בית', await page.getByRole('navigation').count() > 0);
ok('בבית אין בונה אימון', (await page.getByRole('button', { name: 'בנה לי אימון' }).count()) === 0);
await page.screenshot({ path: O + '1-home.png' });

// 2. real plate analysis against the live server, with Dvir's tuna photo
await page.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await page.waitForTimeout(1200);
ok('כפתור "צלם את המנה" מופיע', (await page.getByRole('button', { name: /צלם את המנה/ }).count()) > 0);
await click('צלם את המנה'); await page.waitForTimeout(500);
const [fc] = await Promise.all([page.waitForEvent('filechooser'), click('הבנתי, צלם')]);
await fc.setFiles('/mnt/user-data/uploads/fa30a6ce-image.jpg');
const t0 = Date.now();
const got = await page.getByText('מה זיהיתי').waitFor({ timeout: 70000 }).then(() => true).catch(() => false);
const items = got ? await page.locator('li .truncate').allInnerTexts() : [];
ok('ניתוח צלחת אמיתי (שרת + Gemini)', got, got ? `${((Date.now() - t0) / 1000).toFixed(1)} שנ׳: ${items.join(', ')}` : await page.getByRole('alert').first().innerText().catch(() => 'no result'));
await page.screenshot({ path: O + '2-plate.png' });
if (got) { await page.getByRole('button', { name: /הוסף ליומן/ }).click(); await page.waitForTimeout(1500); ok('נרשם ליומן', (await page.getByText(/^📸 /).count()) > 0); }
await page.keyboard.press('Escape').catch(() => {});

// 3. barcode from a photo — Safari has no built-in barcode reader, so this runs our own WebAssembly reader
await page.goto(URL); await page.waitForTimeout(1000);
await page.getByRole('navigation').getByRole('button', { name: 'תזונה' }).click(); await page.waitForTimeout(600);
ok('אין סורק ברקוד מובנה בדפדפן (כמו בספארי)', !(await page.evaluate(() => 'BarcodeDetector' in window)));
await click('סרוק ברקוד של מוצר'); await page.waitForTimeout(1500);
await page.screenshot({ path: O + '3-scan-open.png' });
await page.locator('input[type=file][capture]').last().setInputFiles('/home/claude/qa_scan/frame.png');
ok('ברקוד מתמונה ← מוצר', await page.getByText(/נוטלה|Nutella/).first().waitFor({ timeout: 25000 }).then(() => true).catch(() => false));
await page.screenshot({ path: O + '4-scan.png' });

// 4. workout: muscle chips, weight steppers, music panel, the coach's rest show
await page.goto(URL); await page.waitForTimeout(1000);
await page.getByRole('navigation').getByRole('button', { name: 'אימון' }).click(); await page.waitForTimeout(600);
await click('בנה לי אימון'); await page.waitForTimeout(600);
await click('יאללה, מתחילים! 💪'); await page.waitForTimeout(1200);
for (let i = 0; i < 6; i++) { const go = page.getByRole('button', { name: /להתחיל|הבא|דלג/ }).first(); if (await page.getByRole('button', { name: /^עובד על/ }).count()) break; if (await go.count()) { await go.click().catch(() => {}); await page.waitForTimeout(400); } }
ok('"עובד על" באמצע תרגיל', (await page.getByRole('button', { name: /^עובד על/ }).count()) > 0);
await page.getByRole('button', { name: /^עובד על/ }).click().catch(() => {}); await page.waitForTimeout(500);
ok('מפת שרירים נפתחת', (await page.getByText('השריר העיקרי').count()) > 0);
await page.screenshot({ path: O + '5-muscles.png' });
await page.getByRole('dialog').getByRole('button', { name: 'סגור' }).last().click().catch(() => page.keyboard.press('Escape'));
await page.getByRole('button', { name: 'מוזיקה' }).click(); await page.waitForTimeout(400);
await page.getByLabel('קישור לפלייליסט').fill('https://music.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG');
await page.getByRole('button', { name: 'נגן', exact: true }).click(); await page.waitForTimeout(4000);
const yt = await page.locator('iframe[src*="youtube"]').count();
ok('נגן YouTube Music נטען בתוך המסך', yt > 0, yt ? '' : 'אין גישה ליוטיוב מהשרת שלי, לא בהכרח בעיה');
await page.screenshot({ path: O + '6-music.png' });
await page.getByRole('button', { name: /הסתר נגן|מוזיקה/ }).first().click().catch(() => {});
const w = page.getByRole('button', { name: 'הוסף משקל' }).first();
for (let i = 0; i < 3; i++) await w.click().catch(() => {});
await page.getByRole('button', { name: /סמן סט|סיימתי את הסט/ }).first().click();
await page.waitForTimeout(14500);
const bubble = await page.locator('.stage-bubble').first().innerText().catch(() => '');
const cls = (await page.locator('.coach-img').first().getAttribute('class').catch(() => '')) || '';
const anims = await page.locator('.coach-img').first().evaluate((el) => el.getAnimations().length).catch(() => 0);
ok('המאמן במנוחה מדבר וזז', !!bubble && anims > 0, `"${bubble.replace(/\n/g, ' / ')}" · ${cls.split(' ').filter((c) => c.startsWith('c-'))} · ${anims} אנימציות`);
await page.screenshot({ path: O + '7-rest.png' });
await ctx.close();

// 5. moving phones: back up on an "Android" (Chromium), restore on the "iPhone" (WebKit) from the welcome screen
const cr = await chromium.launch();
const a = await cr.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, locale: 'he-IL', acceptDownloads: true });
const pa = await a.newPage(); pa.setDefaultTimeout(10000);
await onboard(pa);
await pa.getByRole('button', { name: /הגדרות/ }).first().click(); await pa.waitForTimeout(500);
const [dl] = await Promise.all([pa.waitForEvent('download'), pa.getByRole('button', { name: 'הורד קובץ', exact: true }).click()]);
await dl.saveAs(O + 'backup.json'); await cr.close();
const b = await wk.newContext({ ...iphone, locale: 'he-IL' });
const pb = await b.newPage(); pb.setDefaultTimeout(10000); pb.on('pageerror', (e) => errs.push('move: ' + e.message));
await pb.goto(URL); await pb.waitForTimeout(1200);
await pb.getByRole('button', { name: /עוברים מטלפון אחר/ }).click(); await pb.waitForTimeout(300);
ok('הוראות התקנה לאייפון מופיעות', (await pb.getByText('התקנה באייפון').count()) > 0);
await pb.locator('input[type=file]').last().setInputFiles(O + 'backup.json'); await pb.waitForTimeout(2000);
ok('שחזור גיבוי מאנדרואיד באייפון', (await pb.getByRole('navigation').count()) > 0 && (await pb.getByText('דביר').count()) > 0);
await pb.screenshot({ path: O + '8-restored.png' });

ok('בלי שגיאות JavaScript', errs.length === 0, errs.slice(0, 3).join(' | '));
await wk.close();
console.log('\n' + report.join('\n'));
