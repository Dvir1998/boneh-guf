import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS server module
import { perDay, report, weekOf, page } from '../server/api/studio.js';
import { weekOf as phoneWeek } from '../src/lib/analytics';

const rows = (o: Record<string, Record<string, number>>) => Object.entries(o).flatMap(([day, evs]) => Object.entries(evs).map(([k, n]) => ({ day, k, n })));

describe('studio report', () => {
  it('the server groups weeks exactly like the phones count them (Sunday-based)', () => {
    for (const d of ['2026-12-20', '2026-12-23', '2026-12-26', '2026-12-27', '2027-01-01']) expect(weekOf(d)).toBe(phoneWeek(d));
    expect(weekOf('2026-12-26')).toBe('2026-12-20'); expect(weekOf('2026-12-27')).toBe('2026-12-27');
  });
  it('totals per day across channels, ignoring internal keys', () => {
    const d = perDay(rows({ '2026-12-23': { 'wau:ig': 3, 'wau:direct': 2, 'ai:ok': 9, 'miss:7290000000000': 1, 'health-ok:ai': 1, 'wau:qatest': 50 } }));
    expect(d).toEqual({ '2026-12-23': { wau: 5 } });
  });
  it('the numbers: active this week / last week, 30-day actions, members %, retention', () => {
    const d = perDay(rows({
      '2026-12-14': { 'wau:ig': 4, 'new:ig': 10, 'class-book:ig': 1 },
      '2026-12-21': { 'wau:ig': 6, 'workout-finish:ig': 5, 'class-book:ig': 2, 'class-trial:wa': 1, 'naim-member:ig': 3, 'naim-nonmember:ig': 1, 'ret-w1:ig': 4, 'mau:ig': 7 },
      '2026-12-23': { 'wau:wa': 1, 'cam-set:ig': 2, 'cam-open:ig': 3, 'machine-view:ig': 8 },
    }));
    const r = report(d, '2026-12-23');
    expect(r).toMatchObject({ activeWeek: 7, activeLastWeek: 4, activeMonth: 7, workouts30: 5, bookings30: 3, trials30: 1, camSets30: 2, machine30: 8, members: 3, nonMembers: 1, retW1: 40, newAll: 10 });
    expect(r.weeks.map((w: { w: string }) => w.w)).toEqual(['2026-12-13', '2026-12-20']);
  });
  it('renders with no data at all, and never shows a raw key', () => {
    const html = page(report({}, '2026-12-23'), '2026-12-23');
    expect(html).toContain('הספירה המפורטת התחילה');
    expect(html).not.toMatch(/undefined|NaN/);
  });
});
