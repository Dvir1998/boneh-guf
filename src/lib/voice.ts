/** Thin wrapper over the browser's speech synthesis, tuned for Hebrew. */

export const voiceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function hebrewVoice(): SpeechSynthesisVoice | undefined {
  if (!voiceSupported()) return undefined;
  return speechSynthesis.getVoices().find((v) => /^(he|iw)/i.test(v.lang));
}

/** Voices load asynchronously on Android — resolve once they are there (or after 1.5 s). */
export function voicesReady(): Promise<boolean> {
  if (!voiceSupported()) return Promise.resolve(false);
  if (speechSynthesis.getVoices().length) return Promise.resolve(!!hebrewVoice());
  return new Promise((res) => {
    const done = () => res(!!hebrewVoice());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}

export function speak(text: string) {
  if (!voiceSupported()) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'he-IL';
    const v = hebrewVoice();
    if (v) u.voice = v;
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch { /* speech not available */ }
}

/* ---------- recorded coach voice (Alon / Noa), with the browser voice as a fallback ---------- */

export const CLIPS = ['on', 'go', 'next', 'nextEx', 'last', 'ten', 'restEnd', 'superset', 'pr', 'allDone', 'finish',
  'rest30', 'rest45', 'rest60', 'rest75', 'rest90', 'rest120', 'rest150', 'rest180',
  'done1', 'done2', 'done3', 'done4', 'start1', 'start2', 'restA', 'restB', 'restC', 'c3', 'c2', 'c1', 'rep1', 'rep2', 'halfway'] as const;
export type Clip = typeof CLIPS[number];

/** What each clip says — used as the spoken fallback when a recording can't play. */
export const CLIP_TEXT: Record<Clip, string> = {
  on: 'המאמן הקולי מופעל. בהצלחה!', go: 'יאללה, מתחילים!', next: 'יאללה, לסט הבא!', nextEx: 'עוברים לתרגיל הבא.',
  last: 'סט אחרון. הכל בפנים!', ten: 'עוד עשר שניות.', restEnd: 'המנוחה נגמרה. קדימה!', superset: 'סופרסט! עוברים ישר לתרגיל הבא.',
  pr: 'וואו! שיא אישי חדש!', allDone: 'כל הסטים בוצעו! עכשיו לוחצים על סיים.', finish: 'כל הכבוד! אימון מעולה. עכשיו ארוחה עם חלבון.',
  rest30: 'מנוחה של חצי דקה.', rest45: 'מנוחה של ארבעים וחמש שניות.', rest60: 'מנוחה של דקה.', rest75: 'מנוחה של דקה ורבע.',
  rest90: 'מנוחה של דקה וחצי.', rest120: 'מנוחה של שתי דקות.', rest150: 'מנוחה של שתי דקות וחצי.', rest180: 'מנוחה של שלוש דקות.',
  done1: 'סט מעולה!', done2: 'יפה מאוד!', done3: 'ככה עושים את זה!', done4: 'איזה כוח!',
  start1: 'תנועה נקייה, בלי למהר.', start2: 'נשימה עמוקה, ונכנסים.',
  restA: 'נושמים. הסט הבא יהיה טוב.', restB: 'לוגמים קצת מים.', restC: 'מנערים את הידיים ומתאפסים.',
  c3: 'שלוש.', c2: 'שתיים.', c1: 'אחת!', rep1: 'שליטה בירידה!', rep2: 'עוד אחת, כמעט שם!', halfway: 'חצי אימון מאחורינו!',
};

const REST_STEPS = [30, 45, 60, 75, 90, 120, 150, 180] as const;
/** The recorded rest length closest to `sec`. */
export function restClip(sec: number): Clip {
  const best = REST_STEPS.reduce((a, b) => (Math.abs(b - sec) < Math.abs(a - sec) ? b : a));
  return `rest${best}` as Clip;
}
export const doneClip = (seed: number): Clip => (['done1', 'done2', 'done3', 'done4'] as const)[Math.abs(seed) % 4];

let voiceCoach: 'alon' | 'noa' = 'alon';
export const setVoiceCoach = (c: 'alon' | 'noa') => { voiceCoach = c; };
export const clipUrl = (c: 'alon' | 'noa', k: Clip) => `./voice/${c}/${k}.mp3`;

let queue: Clip[] = [];
let playing: HTMLAudioElement | null = null;

function playNext() {
  const k = queue.shift();
  if (!k) { playing = null; return; }
  if (typeof Audio === 'undefined') { speak(CLIP_TEXT[k]); return; }
  const a = new Audio(clipUrl(voiceCoach, k));
  playing = a;
  const fail = () => { if (playing !== a) return; playing = null; const rest = queue.splice(0); speak([k, ...rest].map((x) => CLIP_TEXT[x]).join(' ')); };
  a.onended = () => { if (playing === a) playNext(); };
  a.onerror = fail;
  a.play().catch(fail);
}

/** Say these clips one after another in the coach's recorded voice. A new call replaces whatever is playing. */
export function sayClips(clips: Clip[]) {
  try { playing?.pause(); } catch { /* ignore */ }
  playing = null;
  if (voiceSupported()) try { speechSynthesis.cancel(); } catch { /* ignore */ }
  queue = [...clips];
  playNext();
}
