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

import { CLIP_KEYS, COACHES, type Clip, type CoachId } from '../content/coaches';
export type { Clip };
export const CLIPS = CLIP_KEYS;
/** What a clip says for the current coach — the spoken fallback when a recording can't play. */
export const clipText = (k: Clip, c: CoachId = voiceCoach) => COACHES[c].script[k];

const REST_STEPS = [30, 45, 60, 75, 90, 120, 150, 180] as const;
/** The recorded rest length closest to `sec`. */
export function restClip(sec: number): Clip {
  const best = REST_STEPS.reduce((a, b) => (Math.abs(b - sec) < Math.abs(a - sec) ? b : a));
  return `rest${best}` as Clip;
}
export const doneClip = (seed: number): Clip => (['done1', 'done2', 'done3', 'done4'] as const)[Math.abs(seed) % 4];

let voiceCoach: CoachId = 'alon';
export const setVoiceCoach = (c: CoachId) => { voiceCoach = c; };
export const getVoiceCoach = () => voiceCoach;
export const clipUrl = (c: CoachId, k: Clip) => `./voice/${c}/${k}.mp3`;

let queue: Clip[] = [];
let queueCoach: CoachId = 'alon';
let playing: HTMLAudioElement | null = null;

function playNext() {
  const k = queue.shift();
  if (!k) { playing = null; return; }
  if (typeof Audio === 'undefined') { speak(clipText(k, queueCoach)); return; }
  const a = new Audio(clipUrl(queueCoach, k));
  playing = a;
  const fail = () => { if (playing !== a) return; playing = null; const rest = queue.splice(0); speak([k, ...rest].map((x) => clipText(x, queueCoach)).join(' ')); };
  a.onended = () => { if (playing === a) playNext(); };
  a.onerror = fail;
  a.play().catch(fail);
}

/** Say these clips one after another in the coach's recorded voice. A new call replaces whatever is playing. */
export function sayClips(clips: Clip[], c: CoachId = voiceCoach) {
  queueCoach = c;
  try { playing?.pause(); } catch { /* ignore */ }
  playing = null;
  if (voiceSupported()) try { speechSynthesis.cancel(); } catch { /* ignore */ }
  queue = [...clips];
  playNext();
}

/** Let someone hear a coach when picking one. */
export function previewVoice(c: CoachId) {
  sayClips(['on'], c);
}
