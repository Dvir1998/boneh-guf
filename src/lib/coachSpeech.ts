// The camera coach's voice. A real coach doesn't cut himself off mid-sentence to say a number, and a fix matters more than a count:
// - a more important line cuts in (fix > setup > praise > count); an equal or lesser one waits its turn
// - only the newest waiting line is kept, and a count that waited too long is dropped (it would be stale)
// - the coach's recorded voice plays when there is a clip for the line; otherwise the phone's voice says it
import { getVoiceCoach, voiceSupported, hebrewVoice } from './voice';

export type Prio = 0 | 1 | 2 | 3; // 0 count · 1 praise · 2 setup · 3 fix
export const prioOf = (kind: string): Prio => (kind === 'fix' ? 3 : kind === 'setup' ? 2 : kind === 'good' ? 1 : 0);

const NUM = ['', 'אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע', 'עשר', 'אחת עשרה', 'שתים עשרה', 'שלוש עשרה', 'ארבע עשרה', 'חמש עשרה', 'שש עשרה', 'שבע עשרה', 'שמונה עשרה', 'תשע עשרה', 'עשרים'];
/** How a count is said: words, so the phone's voice doesn't read "3" oddly and the recorded clip can match. */
export const countWord = (n: number) => NUM[n] ?? String(n);

/** "חזרה אחת", "שתי חזרות", "חמש חזרות" — the number agrees with the word. */
export const repsWord = (n: number) => (n === 1 ? 'חזרה אחת' : n === 2 ? 'שתי חזרות' : `${countWord(n)} חזרות`);

/** Recorded lines: text → clip number, shared by all coaches (voice/<coach>/cam/<n>.mp3). Loaded once; empty until there are clips. */
let manifest: Record<string, number> | null = null;
let manifestLoading: Promise<void> | null = null;
export function loadCamClips(): Promise<void> {
  if (manifest || manifestLoading) return manifestLoading ?? Promise.resolve();
  manifestLoading = fetch(`${import.meta.env.BASE_URL}voice/cam.json`).then((r) => (r.ok ? r.json() : {})).then((j) => { manifest = j && typeof j === "object" ? (j as Record<string, number>) : {}; }).catch(() => { manifest = {}; });
  return manifestLoading;
}
export const clipFor = (text: string, coach = getVoiceCoach()) => {
  const n = manifest?.[text.trim()];
  return n === undefined ? null : `${import.meta.env.BASE_URL}voice/${coach}/cam/${n}.mp3`;
};

interface Line { parts: string[]; prio: Prio; at: number }

export class CoachSpeaker {
  private now: { prio: Prio; stop: () => void } | null = null;
  private waiting: Line | null = null;
  muted = false;
  /** Called as each part starts (for the screen's caption, and for tests). */
  onPart?: (text: string) => void;

  /** Say these parts in order, as one line. */
  say(parts: string[], prio: Prio) {
    if (this.muted || !parts.length) return;
    const line: Line = { parts: parts.filter(Boolean), prio, at: Date.now() };
    if (!this.now) return this.play(line);
    if (prio > this.now.prio) { this.now.stop(); this.now = null; this.waiting = null; return this.play(line); }
    // keep only the newest waiting line, unless the one already waiting matters more
    if (!this.waiting || prio >= this.waiting.prio) this.waiting = line;
  }

  stop() { this.waiting = null; this.now?.stop(); this.now = null; }

  private next() {
    this.now = null;
    const w = this.waiting; this.waiting = null;
    if (!w) return;
    if (w.prio === 0 && Date.now() - w.at > 1500) return; // a late count is wrong, not helpful
    this.play(w);
  }

  private play(line: Line) {
    let cancelled = false, audio: HTMLAudioElement | null = null;
    const stop = () => { cancelled = true; audio?.pause(); if (voiceSupported()) try { speechSynthesis.cancel(); } catch { /* ignore */ } };
    this.now = { prio: line.prio, stop };
    const parts = [...line.parts];
    const step = () => {
      if (cancelled) return;
      const text = parts.shift();
      if (text === undefined) { this.next(); return; }
      this.onPart?.(text);
      const url = clipFor(text);
      if (url) {
        audio = new Audio(url);
        audio.onended = step;
        audio.onerror = () => { audio = null; tts(text, step); };
        audio.play().catch(() => { audio = null; tts(text, step); });
      } else tts(text, step);
    };
    const tts = (text: string, done: () => void) => {
      if (cancelled) return;
      if (!voiceSupported()) { setTimeout(done, 300); return; }
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'he-IL'; const v = hebrewVoice(); if (v) u.voice = v; u.rate = 1.08;
        let fired = false; const fin = () => { if (!fired) { fired = true; done(); } };
        u.onend = fin; u.onerror = fin;
        setTimeout(fin, 900 + text.length * 120); // some phones never fire onend
        speechSynthesis.speak(u);
      } catch { setTimeout(done, 300); }
    };
    step();
  }
}

/** The words for one engine cue: the rep number first when a rep was just counted, then the words. */
export function cueParts(cue: { text: string; kind: string; n?: number }): string[] {
  if (cue.kind === 'rep') return [countWord(cue.n ?? Number(cue.text))];
  return cue.n ? [countWord(cue.n), cue.text] : [cue.text];
}
