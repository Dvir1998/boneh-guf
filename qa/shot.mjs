// node qa/shot.mjs <path> <out.png> [w] [h] — one screenshot of a dev page
import { chromium } from 'playwright';
const [, , p, out, w = 1500, h = 620] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const g = await b.newPage({ viewport: { width: +w, height: +h } });
g.on('pageerror', (e) => console.log('ERR', e.message)); g.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 600)));
await g.goto('http://localhost:5199' + p); await g.waitForFunction('window.ready', null, { timeout: 40000 }).catch(() => console.log('not ready')); await g.screenshot({ path: out }); await b.close();
