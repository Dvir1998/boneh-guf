"""Counting has to keep up with the reps: closes long pauses inside a counted line and speeds it up a little if it is still long.
usage: tighten.py <coach>   Every changed clip is listened to again; a clip that got less clear stays as it was."""
import json, os, shutil, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import record as R, soundfile as sf
coach = sys.argv[1]; L = json.load(open(f'{R.HERE}/lines.json'))
nums = {R.flat(x) for x in R.NUM.values()}
jobs = [(f'{R.APP}/{coach}/cam/{i}.mp3', t, 1.0 if R.flat(t) in nums else 1.5) for i, t in enumerate(L['cam']) if R.flat(t) in nums or t.endswith('חזרות') or t == 'חזרה אחת']
jobs += [(f'{R.HERE}/pending/{coach}/{k}.mp3', L['scripts'][coach][k], .9) for k in ('c1', 'c2', 'c3')]
def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(R.SR), '-'], capture_output=True, check=True).stdout, '<f4').copy()
for p, text, most in jobs:
    a = load(p); was = len(a) / R.SR
    if was <= most: continue
    db = R.loud(a); on = np.where(db > -34)[0]; keep = np.zeros(len(db), bool)
    for i in on: keep[max(0, i - 3):i + 6] = True          # 30 ms before a sound and 60 ms after it survive, the rest of a pause goes
    keep[:max(0, on[0] - 3)] = False
    b = a[:len(db) * 240][np.repeat(keep, 240)]
    rate = min(1.35, max(1, len(b) / R.SR / most))
    sf.write('/tmp/t.wav', b, R.SR); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/t.wav', '-af', f'atempo={rate:.3f}', '/tmp/t2.wav'], check=True)
    c = sf.read('/tmp/t2.wav', dtype='float32')[0]; s, got = R.score(c, text)
    print(f'{"ok  " if s >= .9 else "KEPT"} {was:.2f} -> {len(b) / R.SR:.2f} -> {len(c) / R.SR:.2f} x{rate:.2f} {s:.2f} {text} | {got}', flush=True)
    if s >= .9: R.save(c, p)
