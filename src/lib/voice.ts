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
