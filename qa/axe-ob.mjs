import { chromium, devices } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const b = await chromium.launch(); const out = {};
for (const h of [10, 22]) {
  const page = await (await b.newContext({ ...devices['Pixel 7'], locale: 'he-IL', reducedMotion: 'reduce' })).newPage();
  await page.goto(`${url}?hour=${h}`); await page.waitForTimeout(900);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  out[h] = r.violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join(' | ')}`);
}
console.log(JSON.stringify(out)); await b.close();
