// dev page: one moment of one lesson. ?ex=dbCurl&i=0&b=bad|fix|good&k=0..1 (npx vite, then /qa/fix.html)
import { fixesFor, moveFor } from '../src/content/fixes';
import { EX_BY_ID } from '../src/content/exercises';
import { specFor, SPECS } from '../src/engine/form';
import { beats, FixScene, poseAt } from '../src/lib/fixScene';
import { COACH_LOOK, TRAINEE_LOOK } from '../src/lib/people';
const q = new URLSearchParams(location.search), ex = q.get('ex')!, spec = specFor(ex) ?? SPECS[ex];
const s = new FixScene(document.getElementById('c') as HTMLCanvasElement), m = moveFor(ex, spec), fx = fixesFor(spec, ex), i = +(q.get('i') ?? 0);
(window as never as { scene: unknown }).scene = s; void EX_BY_ID;
await s.load(m, fx, { coach: COACH_LOOK[(q.get('c') ?? 'alon') as 'alon'], trainee: TRAINEE_LOOK[(q.get('t') ?? 'male') as 'male'] });
s.resize(innerWidth, innerHeight); s.start(i, true); const b = beats(m, fx[i]), k = +(q.get('k') ?? .5);
if (q.get('film')) (window as never as { film: unknown }).film = { ...b, cue: fx[i].cue, tag: fx[i].tag };
else if (q.get('cam')) (window as never as { cam: unknown }).cam = (p: number, w: number) => s.camera(poseAt(m, fx[i], p, w), +(q.get('az') ?? 60));
else if (q.get('live')) { let p = performance.now(); const f = (n: number) => { s.update((n - p) / 1000); p = n; requestAnimationFrame(f); }; requestAnimationFrame(f); }
else if (q.get('s')) s.still(+q.get('s')!);
else { s.playing = true; s.seek({ bad: b.bad * k, step: b.bad + b.step * k, fix: b.bad + b.step + b.fix * k, good: b.bad + b.step + b.fix + b.good * k }[q.get('b') ?? 'bad']!); }
(window as never as { ready: boolean }).ready = true;
