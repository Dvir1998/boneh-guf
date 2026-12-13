// QA: credits links — Na'im site, Dvir links sheet, WhatsApp + call.
import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'he-IL' }); const page = await ctx.newPage();
const out = { errors: [] }; page.on('pageerror', (e) => out.errors.push(e.message));
await page.goto(url); await page.waitForTimeout(800);
await page.getByPlaceholder('השם שלך').fill('דביר'); await page.getByRole('button', { name: 'המשך' }).click();
await page.getByLabel('גיל').fill('28'); await page.getByRole('button', { name: 'גבר', exact: true }).click(); await page.getByRole('button', { name: 'רוב היום בישיבה', exact: true }).click(); await page.getByRole('button', { name: 'המשך' }).click();
await page.getByRole('button', { name: '5', exact: true }).click(); await page.getByRole('button', { name: 'המשך' }).click();
await page.getByRole('button', { name: 'סטודיו נעים' }).first().click(); await page.getByRole('button', { name: 'המשך' }).click();
await page.getByRole('button', { name: /יאללה, מתחילים/ }).click(); await page.waitForTimeout(600);
out.naimHref = await page.getByRole('link', { name: 'לאתר של רשת סטודיו נעים' }).getAttribute('href');
out.naimTextHref = await page.getByRole('link', { name: 'רשת סטודיו נעים', exact: true }).getAttribute('href');
await page.getByRole('button', { name: /דביר ביטון — קישורים/ }).click(); await page.waitForTimeout(500);
out.wa = await page.getByRole('link', { name: /וואטסאפ$/ }).first().getAttribute('href');
out.tel = await page.getByRole('link', { name: /התקשר/ }).getAttribute('href');
out.links = await page.locator('[role=dialog] ul a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
await page.screenshot({ path: 'shots/credits-sheet.png' });
console.log(JSON.stringify(out, null, 1)); await b.close();
