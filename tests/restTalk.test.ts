import { describe, expect, it } from 'vitest';
import { FACTS, JOKES, PERSONA, TIPS } from '../src/content/restTalk';
import { COACH_LIST } from '../src/content/coaches';
import { EXERCISES } from '../src/content/exercises';
import { MIX, moveTalk, pickTalk, showAt, BEAT, OPEN, PUNCH_AT } from '../src/lib/restTalk';

const all = [...JOKES, ...FACTS, ...TIPS, ...Object.values(PERSONA).flat()];
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe('rest talk content', () => {
  it('is a big pool with unique ids, and every joke has a punchline', () => {
    expect(all.length).toBeGreaterThanOrEqual(120);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    for (const j of JOKES) expect(j.punch, j.id).toBeTruthy();
  });
  it('every coach has a personality and a mix', () => {
    for (const c of COACH_LIST) { expect(PERSONA[c.id].length).toBeGreaterThanOrEqual(5); expect(MIX[c.id]).toBeTruthy(); }
  });
  it('lines stay short enough for the bubble', () => {
    for (const t of all) expect((t.text + (t.punch ?? '')).length, t.id).toBeLessThanOrEqual(130);
  });
});

describe('picking', () => {
  it('never repeats a joke until all jokes were told', () => {
    const seen = new Set<string>();
    const told: string[] = [];
    for (let i = 0; i < 400 && told.length < JOKES.length; i++) {
      const t = pickTalk('moti', seen, rnd, null);
      seen.add(t.id);
      if (t.kind === 'joke') told.push(t.id);
    }
    expect(new Set(told).size).toBe(told.length);
    expect(told.length).toBe(JOKES.length);
    // the pool refills afterwards instead of running dry
    const more = Array.from({ length: 30 }, () => { const t = pickTalk('moti', seen, rnd, null); seen.add(t.id); return t; });
    expect(more.every(Boolean)).toBe(true);
  });
  it('a teaching coach talks less jokes than a funny one', () => {
    const count = (c: 'alon' | 'moti') => { const s = new Set<string>(); let j = 0; for (let i = 0; i < 300; i++) { const t = pickTalk(c, s, rnd, null); if (t.kind === 'joke') j++; } return j; };
    expect(count('moti')).toBeGreaterThan(count('alon') * 2);
  });
  it('talks about the next exercise', () => {
    const t = moveTalk(EXERCISES[0], 0)!;
    expect(t.text).toContain(EXERCISES[0].he);
  });
});

describe('the show timeline', () => {
  const joke = () => true;
  it('opens with the rest cue, then a line per beat, punchline after a pause', () => {
    expect(showAt(1, 80, joke).beat).toBe(-1);
    const s = showAt(OPEN + 1, 80, joke);
    expect([s.beat, s.showPunch]).toEqual([0, false]);
    const p = showAt(OPEN + PUNCH_AT + 0.5, 80, joke);
    expect([p.showPunch, p.pose]).toEqual([true, 'celebrate']);
    expect(showAt(OPEN + BEAT + 1, 70, joke).beat).toBe(1);
  });
  it('poses change from beat to beat', () => {
    const poses = new Set([0, 1, 2, 3, 4].map((b) => showAt(OPEN + b * BEAT + 0.5, 200, () => false).pose));
    expect(poses.size).toBe(5);
  });
  it('the last ten seconds get you ready', () => {
    expect(showAt(50, 9, joke).ready).toBe(true);
  });
});
