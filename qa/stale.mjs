import { webkit, chromium, devices } from 'playwright';
import { execSync } from 'node:child_process';
const url = 'http://localhost:4173/';
const out = {};
for (const [name, bt, dev] of [['chromium', chromium, 'Pixel 7']]) {
  const browser = await bt.launch();
  const ctx = await browser.newContext({ ...devices[dev], locale: 'he-IL' });
  const page = await ctx.newPage();
  const script = () => page.evaluate(() => Array.from(document.scripts).map((s) => s.src).find((s) => /index-/.test(s))?.match(/index-[\w-]+\.js/)?.[0]);
  await page.goto(url); await page.waitForTimeout(3000);
  await page.reload(); await page.waitForTimeout(1500);
  out.before = await script();
  out.swControlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
  execSync('npx vite build > /tmp/b2.log 2>&1');
  out.serverNow = execSync("grep -o 'index-[A-Za-z0-9_-]*\\.js' dist/index.html | head -1").toString().trim();
  await page.reload(); await page.waitForTimeout(6000);
  out.after = await script();
  // and no loop: wait more, count navigations
  let navs = 0; page.on('framenavigated', () => navs++);
  await page.waitForTimeout(5000); out.extraReloads = navs;
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
