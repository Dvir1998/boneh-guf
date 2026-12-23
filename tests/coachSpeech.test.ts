import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachSpeaker, clipFor, cueParts, countWord, prioOf, repsWord, setCamClips } from '../src/lib/coachSpeech';
import { OneEuro, LandmarkSmoother } from '../src/lib/oneEuro';

// no speech engine in node: each part "takes" 300 ms, which is enough to test who speaks when
describe('the camera coach voice', () => {
  let said: string[]; let sp: CoachSpeaker;
  beforeEach(() => { vi.useFakeTimers(); said = []; sp = new CoachSpeaker(); sp.onPart = (t) => said.push(t); });
  afterEach(() => vi.useRealTimers());

  it('says the number before the words, in words', () => {
    expect(cueParts({ text: '3', kind: 'rep', n: 3 })).toEqual(['שלוש']);
    expect(cueParts({ text: 'טכניקה נקייה', kind: 'good', n: 6 })).toEqual(['שש', 'טכניקה נקייה']);
    expect(cueParts({ text: 'רד עמוק יותר', kind: 'fix' })).toEqual(['רד עמוק יותר']);
    expect(countWord(12)).toBe('שתים עשרה'); expect(countWord(31)).toBe('31');
    expect(repsWord(1)).toBe('חזרה אחת'); expect(repsWord(2)).toBe('שתי חזרות'); expect(repsWord(8)).toBe('שמונה חזרות');
  });
  it('a fix cuts in over a count; a count never cuts a fix', () => {
    sp.say(['אחת'], prioOf('rep'));
    sp.say(['רד עמוק יותר'], prioOf('fix'));
    expect(said).toEqual(['אחת', 'רד עמוק יותר']);
    sp.say(['שתיים'], 0); // waits for the fix to finish
    expect(said[said.length - 1]).toBe('רד עמוק יותר');
    vi.advanceTimersByTime(350);
    expect(said[said.length - 1]).toBe('שתיים');
  });
  it('only the newest waiting line is kept, and a stale count is dropped', () => {
    sp.say(['גב זקוף'], 3);
    sp.say(['אחת'], 0); sp.say(['שתיים'], 0);
    vi.advanceTimersByTime(350);
    expect(said).toEqual(['גב זקוף', 'שתיים']);
    vi.advanceTimersByTime(400);
    sp.say(['א', 'ב', 'ג', 'ד', 'ה', 'ו'], 3); // a long line: 6 parts ≈ 1.8 s
    sp.say(['שלוש'], 0);
    vi.advanceTimersByTime(2500);
    expect(said).not.toContain('שלוש'); // by then "three" would be wrong
  });
  it('muted says nothing', () => { sp.muted = true; sp.say(['אחת'], 0); expect(said).toEqual([]); });
});

describe('smoothing the skeleton', () => {
  it('a still point with noise barely moves; a fast move is followed', () => {
    const f = new OneEuro(1.2, 8);
    let out = 0; const noisy: number[] = [];
    for (let i = 0; i < 60; i++) { const v = 0.5 + (i % 2 ? 0.01 : -0.01); noisy.push(v); out = f.filter(v, i * 33); }
    expect(Math.abs(out - 0.5)).toBeLessThan(0.006); // 2% shake in → under 0.6% out
    for (let i = 60; i < 75; i++) out = f.filter(0.8, i * 33); // jump
    expect(out).toBeGreaterThan(0.77); // caught up within half a second
  });
  it('an unsure point passes through and starts fresh', () => {
    const s = new LandmarkSmoother();
    s.apply([{ x: 0.1, y: 0.1, visibility: 1 }], 0);
    const r = s.apply([{ x: 0.9, y: 0.9, visibility: 0.1 }], 33);
    expect(r[0].x).toBe(0.9);
    expect(s.apply([], 66)).toEqual([]);
  });
});

describe('recorded lines, coach by coach', () => {
  it('a line plays from the recording only for a coach who has it; the others use the phone voice', () => {
    setCamClips({ lines: { 'רד עמוק יותר': 7, 'סט הושלם': 9 }, have: { alon: [7] } });
    expect(clipFor('רד עמוק יותר', 'alon')).toMatch(/voice\/alon\/cam\/7\.mp3$/);
    expect(clipFor('סט הושלם', 'alon')).toBeNull();
    expect(clipFor('רד עמוק יותר', 'noa')).toBeNull();
    expect(clipFor('שורה שלא קיימת', 'alon')).toBeNull();
  });
  it('a broken list never breaks the coach', () => {
    setCamClips(null); expect(clipFor('רד עמוק יותר', 'alon')).toBeNull();
    setCamClips({ lines: 'x' }); expect(clipFor('רד עמוק יותר', 'alon')).toBeNull();
  });
});
