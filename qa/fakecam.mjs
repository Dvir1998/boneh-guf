// Renders our own 3D person making a mistake and then fixing it, as a fake camera feed: node qa/fakecam.mjs <ex> <fix index> <out.mjpeg>
import { chromium } from 'playwright'; import { execFileSync } from 'node:child_process'; import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
const [, , ex, i, out, az = '62'] = process.argv; rmSync('/tmp/fc', { recursive: true, force: true }); mkdirSync('/tmp/fc');
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const g = await b.newPage({ viewport: { width: 480, height: 854 } });
await g.goto(`http://localhost:5199/qa/fix.html?ex=${ex}&i=${i}&cam=1&az=${az}`); await g.waitForFunction('window.ready');
await g.addStyleTag({ content: 'body{background:#b9b3a8!important}' });
const SEC = +(process.env.SEC ?? 2.6), fps = +(process.env.FPS ?? 12); let n = 0; const shot = async (s, w) => { await g.evaluate(([s, w]) => window.cam(s, w), [s, w]); writeFileSync(`/tmp/fc/${String(n++).padStart(4, '0')}.jpg`, await g.screenshot({ type: 'jpeg', quality: 85 })); };
for (let k = 0; k < 5 * fps; k++) await shot(0, 0);
for (const w of (process.env.W ?? '1,1,1,0,0,0').split(',').map(Number)) { for (let k = 0; k < SEC * fps; k++) await shot((1 - Math.cos((2 * Math.PI * k) / (SEC * fps))) / 2, w); for (let k = 0; k < 4; k++) await shot(0, w); }
for (let k = 0; k < 7 * fps; k++) await shot(0, 0);
await b.close(); execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps), '-i', '/tmp/fc/%04d.jpg', '-c:v', 'mjpeg', '-q:v', '3', out]); console.log(n, 'frames');
