"""Records a coach's missing lines with the free Gemini TTS quota, cuts the batch into clips and checks each one by listening.
usage: record.py <coach> <max requests>    state and unfinished clips live here in the repo, so nothing is lost between machines.
The one-off token is read from /root/.tts_token and never printed or committed."""
import base64, difflib, json, os, re, subprocess, sys, time, urllib.error, urllib.request
import numpy as np, soundfile as sf
from faster_whisper import WhisperModel
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.join(HERE, '../../public/voice')
API = 'https://boneh-guf-server.vercel.app/api/tts'; MODEL = os.environ.get('TTS_MODEL', 'gemini-3.8-flash-tts'); SR = 24000
COACHES = {'raz': ('Charon', 'Say in Hebrew, very calm, deep and slow, like a relaxed coach breathing evenly, with a short pause after each line')}
_w = None
def ears():
    global _w
    _w = _w or WhisperModel('ivrit-ai/whisper-large-v3-turbo-ct2', device='cpu', compute_type='int8')
    return _w
norm = lambda s: re.sub(r'[^א-ת ]', '', re.sub(r'[—–-]', ' ', s)).split()
flat = lambda s: ''.join(norm(s))
NUM = {'1': 'אחת', '2': 'שתיים', '3': 'שלוש', '4': 'ארבע', '5': 'חמש', '6': 'שש', '7': 'שבע', '8': 'שמונה', '9': 'תשע', '10': 'עשר', '11': 'אחת עשרה', '12': 'שתים עשרה', '13': 'שלוש עשרה', '14': 'ארבע עשרה', '15': 'חמש עשרה', '16': 'שש עשרה', '17': 'שבע עשרה', '18': 'שמונה עשרה', '19': 'תשע עשרה', '20': 'עשרים'}
words_of = lambda t: re.sub(r'\d+', lambda m: NUM.get(m[0], m[0]), t)
def hear(a):
    a16 = np.interp(np.arange(0, len(a), 1.5), np.arange(len(a)), a).astype('float32')
    seg, _ = ears().transcribe(a16, language='he', beam_size=5, word_timestamps=True, condition_on_previous_text=False)
    return [w for s in seg for w in s.words]
def score(a, text):
    got = words_of(' '.join(w.word.strip() for w in hear(np.pad(a, SR // 3))))
    return difflib.SequenceMatcher(None, flat(text), flat(got), autojunk=False).ratio(), got
def loud(a, win=240):
    n = len(a) // win; e = np.sqrt((a[:n * win].reshape(n, win) ** 2).mean(1) + 1e-12)
    return 20 * np.log10(e / (np.percentile(e, 95) + 1e-9))
def trim(a):
    on = np.where(loud(a) > -38)[0]
    if not len(on): return a[:0]
    b = a[max(0, on[0] * 240 - 960):(on[-1] + 1) * 240 + 2400].copy()
    f = min(240, len(b) // 4); b[:f] *= np.linspace(0, 1, f); b[-f * 3:] *= np.linspace(1, 0, f * 3)
    return b
def cut(a, texts):
    """Where each line starts and ends: match what was heard to what was asked, then cut in the quietest long gap between lines."""
    chars, times = '', []
    for w in hear(a):
        t = flat(words_of(w.word))
        for i in range(len(t)): chars += t[i]; times.append(w.start + (w.end - w.start) * (i + .5) / len(t))
    want = ''.join(flat(t) for t in texts); at = {}
    for m in difflib.SequenceMatcher(None, want, chars, autojunk=False).get_matching_blocks():
        for k in range(m.size): at[m.a + k] = times[m.b + k]
    ends, p = [], 0
    for t in texts:
        n = len(flat(t)); hit = [at[i] for i in range(p, p + n) if i in at]; ends.append((hit[0], hit[-1]) if hit else None); p += n
    db = loud(a); q = db < -34; gaps = []; s = None
    for i, x in enumerate(list(q) + [False]):
        if x and s is None: s = i
        if not x and s is not None: gaps.append((s * .01, i * .01)); s = None
    cuts = [0.0]
    for x, y in zip(ends, ends[1:]):
        if not x or not y: cuts.append(None); continue
        g = [(e - b, (b + e) / 2) for b, e in gaps if x[1] - .25 < (b + e) / 2 < y[0] + .25 and e - b > .06]
        cuts.append(max(g)[1] if g else None)
    if ends[0]:  # this model sometimes reads the style sentence out loud first: start after it
        g = [(b + e) / 2 for b, e in gaps if b > .3 and (b + e) / 2 < ends[0][0] + .1 and e - b > .15]
        if g: cuts[0] = g[-1]
    cuts.append(len(a) / SR)
    return [trim(a[int(c * SR):int(d * SR)]) if c is not None and d is not None else None for c, d in zip(cuts, cuts[1:])]
def speak(voice, style, texts):
    body = json.dumps({'text': style + ':\n\n' + '\n\n'.join(texts), 'voice': voice, 'model': MODEL}).encode()
    r = urllib.request.Request(API, body, {'Content-Type': 'application/json', 'x-tts-token': open('/root/.tts_token').read().strip()})
    try: j = json.load(urllib.request.urlopen(r, timeout=150))
    except urllib.error.HTTPError as e: print('server', e.code, e.read().decode()[:400], flush=True); return None if e.code == 429 else False
    except Exception as e: print('failed', type(e).__name__, flush=True); return False
    raw = base64.b64decode(j['data'])
    if raw[:4] == b'RIFF':
        import io; a, sr = sf.read(io.BytesIO(raw), dtype='float32'); assert sr == SR
        return a
    assert 'rate=24000' in j['mime'] or 'L16' in j['mime'], j['mime']
    return np.frombuffer(raw, '<i2').astype('float32') / 32768
def save(a, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True); sf.write('/tmp/clip.wav', a, SR)
    g = -20 - 20 * np.log10(np.sqrt((a ** 2).mean()) + 1e-9)  # same mean level as the other coaches
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/clip.wav', '-af', f'volume={g:.2f}dB,alimiter=limit=0.89:level=false', '-ar', '24000', '-ac', '1', '-b:a', '48k', dst], check=True)
def main(coach, budget):
    L = json.load(open(f'{HERE}/lines.json')); sp = f'{HERE}/state.json'; st = json.load(open(sp)) if os.path.exists(sp) else {}
    done = st.setdefault(coach, {}); voice, style = COACHES[coach]
    kind = lambda t: 2 if t.endswith('חזרות') or t == 'חזרה אחת' else 1 if len(t.split()) <= 2 and flat(t) in {flat(x) for x in NUM.values()} else 0
    cam = [(f'cam_{i}', t) for i, t in enumerate(L['cam'])]
    todo = [x for x in [c for c in cam if kind(c[1]) == 0] + list(L['scripts'][coach].items()) + [c for c in cam if kind(c[1]) == 1] + [c for c in cam if kind(c[1]) == 2] if x[0] not in done]
    while todo and budget > 0:
        batch, todo = todo[:14], todo[14:]; budget -= 1
        print(f'recording {len(batch)} ({len(todo)} after)', flush=True)
        a = speak(voice, style, [t for _, t in batch])
        if a is None: break
        if a is False: todo += batch; time.sleep(30); continue
        sf.write(f'/tmp/raw_{int(time.time())}.wav', a, SR)
        for (k, t), c in zip(batch, cut(a, [t for _, t in batch])):
            s, got = score(c, t) if c is not None and len(c) > SR * .15 else (0, '-')
            ok = s >= .9 and not re.search('[a-z]{3}', got, re.I) and .03 * SR * len(flat(t)) < len(c) < SR * (1.6 + .28 * len(flat(t)))
            print(f'  {"OK " if ok else "BAD"} {s:.2f} {0 if c is None else len(c) / SR:.1f}s {k}: {t} | {got}', flush=True)
            if ok: save(c, f'{APP}/{coach}/cam/{k[4:]}.mp3' if k.startswith('cam_') else f'{HERE}/pending/{coach}/{k}.mp3'); done[k] = round(s, 2)
            else: todo.append((k, t))
        json.dump(st, open(sp, 'w'), indent=0); time.sleep(20)
    print(coach, len(done), 'of', len(L['cam']) + len(L['scripts'][coach]), 'model', MODEL)
if __name__ == '__main__': main(sys.argv[1], int(sys.argv[2]))
