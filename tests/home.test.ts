import { describe, expect, it } from 'vitest';
import { MUSCLES, MUSCLE_IDS } from '../src/content/muscles';
import type { MuscleId } from '../src/content/types';
import { heList, homeStatus } from '../src/engine/home';
import { greeting, isNight, moonPos, phaseName, skyColors, starFactor, sunPos } from '../src/lib/sky';
import { resolveTheme } from '../src/lib/theme';

const all = (v: number) => Object.fromEntries(MUSCLE_IDS.map((m) => [m, v])) as Record<MuscleId, number>;
const atTarget = () => Object.fromEntries(MUSCLE_IDS.map((m) => [m, MUSCLES[m].weekly[0]])) as Record<MuscleId, number>;

describe('home status', () => {
  it('no training this week → start prompt, marker at the far left', () => {
    const s = homeStatus({ weekly: all(0), ready: all(1), streak: 0 });
    expect(s.load).toBe('none');
    expect(s.pos).toBeLessThan(0.2);
    expect(s.focus.length).toBe(2);
    expect(s.focus).toContain('sideDelt'); // highest priority (wide look)
  });
  it('weekly targets met and recovered → on track, marker in the green zone', () => {
    const s = homeStatus({ weekly: atTarget(), ready: all(1), streak: 4 });
    expect(s.load).toBe('on');
    expect(s.pos).toBeGreaterThanOrEqual(0.2);
    expect(s.pos).toBeLessThanOrEqual(0.8);
    expect(s.headline).toBe('אתה במסלול הנכון');
    expect(s.body).toContain('4 ימים ברצף');
  });
  it('speaks to a woman in feminine form', () => {
    expect(homeStatus({ weekly: atTarget(), ready: all(1), streak: 0, female: true }).headline).toBe('את במסלול הנכון');
  });
  it('little volume → "increase a bit"', () => {
    const w = all(0); w.chest = 4; w.lats = 4;
    const s = homeStatus({ weekly: w, ready: all(1), streak: 1 });
    expect(s.load).toBe('low');
    expect(s.pos).toBeLessThan(0.2);
  });
  it('many fatigued muscles → rest advice, marker in overload zone, tired listed', () => {
    const r = all(1); r.quads = 0.2; r.hamstrings = 0.3; r.glutes = 0.3; r.calves = 0.4;
    const s = homeStatus({ weekly: atTarget(), ready: r, streak: 3 });
    expect(s.load).toBe('over');
    expect(s.pos).toBeGreaterThan(0.8);
    expect(s.tired[0]).toBe('quads');
    expect(s.focus.every((m) => r[m] >= 0.75)).toBe(true);
  });
  it('joins Hebrew lists with ו', () => {
    expect(heList(['גב', 'חזה'])).toBe('גב וחזה');
    expect(heList(['גב', 'חזה', 'כתפיים'])).toBe('גב, חזה וכתפיים');
  });
});

describe('sky', () => {
  it('is deep blue at midnight, warm at sunrise and sunset, blue at noon', () => {
    expect(skyColors(0)[0]).toBe('#0b1030');
    expect(skyColors(6.5)[0]).toBe('#f59a6a');
    expect(skyColors(12.5)[0]).toBe('#5ea6ea');
    expect(skyColors(17.8)[0]).toBe('#ee8656');
  });
  it('sun is up by day and highest around midday; moon is up at night', () => {
    expect(sunPos(3).p).toBeLessThan(0);
    const noon = sunPos(12.4);
    expect(noon.y).toBeLessThan(sunPos(8).y);
    expect(sunPos(6.2).low).toBe(true);
    expect(moonPos(0).p).toBeGreaterThan(0);
    expect(moonPos(0).p).toBeLessThan(1);
    const m13 = moonPos(13).p; expect(m13 <= 0 || m13 >= 1).toBe(true);
  });
  it('stars fade in at dusk and out at dawn', () => {
    expect(starFactor(23)).toBe(1);
    expect(starFactor(12)).toBe(0);
    expect(starFactor(5.4)).toBeGreaterThan(0);
    expect(starFactor(5.4)).toBeLessThan(1);
  });
  it('names the phases and greets by hour', () => {
    expect(phaseName(0.5)).toBe('חצות');
    expect(phaseName(5)).toBe('עלות השחר');
    expect(phaseName(18)).toBe('שקיעה');
    expect(greeting(8)).toBe('בוקר טוב');
    expect(greeting(22)).toBe('לילה טוב');
  });
});

describe('theme', () => {
  const at = (h: number) => new Date(2026, 11, 2, h, 0);
  it('auto is light by day and dark at night', () => {
    expect(resolveTheme('auto', at(12))).toBe('light');
    expect(resolveTheme('auto', at(21))).toBe('dark');
    expect(resolveTheme('auto', at(5))).toBe('dark');
    expect(isNight(19)).toBe(true);
  });
  it('explicit choice wins over the clock', () => {
    expect(resolveTheme('dark', at(12))).toBe('dark');
    expect(resolveTheme('light', at(23))).toBe('light');
  });
});

import { plannedPlace } from '../src/engine/home';
describe('equipment planned per weekday', () => {
  const tue = new Date(2026, 11, 1); // Tuesday
  it('uses the day set in Settings', () => {
    expect(plannedPlace({ trainDays: [0, 2], dayPlace: { 0: 'home', 2: 'gym' } }, tue)).toBe('gym');
  });
  it('asks when the day has no plan, or is not a training day', () => {
    expect(plannedPlace({ trainDays: [2] }, tue)).toBeUndefined();
    expect(plannedPlace({ trainDays: [0], dayPlace: { 2: 'gym' } }, tue)).toBeUndefined();
    expect(plannedPlace({}, tue)).toBeUndefined();
  });
});
