import { describe, expect, it } from 'vitest';
import { fingerprint } from '../src/lib/cloudBackup';
import { channelFrom } from '../src/lib/analytics';
// @ts-expect-error plain JS server module
import { cleanSrc, EVENTS } from '../server/api/hit.js';
// @ts-expect-error plain JS server module
import { summarize } from '../server/api/stats.js';

describe('backup fingerprint', () => {
  it('ignores the export time but sees real changes', async () => {
    const a = await fingerprint('{"app":"x","version":2,"exportedAt":1700000000000,"profile":{"w":70}}');
    const b = await fingerprint('{"app":"x","version":2,"exportedAt":1800000000000,"profile":{"w":70}}');
    const c = await fingerprint('{"app":"x","version":2,"exportedAt":1800000000000,"profile":{"w":71}}');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('channel tags', () => {
  it('reads ref, src or utm_source, safely', () => {
    expect(channelFrom('?ref=ig')).toBe('ig');
    expect(channelFrom('?utm_source=FB')).toBe('fb');
    expect(channelFrom('?src=naim&x=1')).toBe('naim');
    expect(channelFrom('?ref=<script>')).toBeNull();
    expect(channelFrom('')).toBeNull();
  });
  it('server cleans tags the same way', () => {
    expect(cleanSrc('IG')).toBe('ig');
    expect(cleanSrc('a b')).toBe('direct');
    expect(cleanSrc(undefined)).toBe('direct');
    expect(EVENTS.has('ai-photo') && EVENTS.has('backup-on') && !EVENTS.has('evil')).toBe(true);
  });
});

describe('stats summary', () => {
  it('groups by channel and by day, AI apart', () => {
    const { byChannel, byDay } = summarize([
      { day: '2026-12-15', k: 'new:ig', n: 3 }, { day: '2026-12-14', k: 'new:ig', n: 2 },
      { day: '2026-12-15', k: 'onboarding-done:ig', n: 1 }, { day: '2026-12-15', k: 'ai:all', n: 7 },
    ]);
    expect(byChannel.ig).toEqual({ new: 5, 'onboarding-done': 1 });
    expect(byDay['2026-12-15']).toEqual({ new: 3, 'onboarding-done': 1, 'ai:all': 7 });
    expect(byChannel.all).toBeUndefined();
  });
});

import { hourBucket, osOf, returnEvent } from '../src/lib/analytics';
describe('usage signals', () => {
  it('reads the phone kind', () => {
    expect(osOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios');
    expect(osOf('Mozilla/5.0 (Linux; Android 15; Pixel 7)')).toBe('android');
    expect(osOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('other');
  });
  it('counts each return once', () => {
    const none = () => false;
    expect(returnEvent('2026-12-15', '2026-12-16', none)).toBe('ret-d1');
    expect(returnEvent('2026-12-15', '2026-12-17', none)).toBeNull();
    expect(returnEvent('2026-12-01', '2026-12-09', none)).toBe('ret-w1');
    expect(returnEvent('2026-12-01', '2026-12-09', (k) => k === 'w1')).toBeNull();
    expect(returnEvent('2026-11-01', '2026-12-05', none)).toBe('ret-m1');
  });
  it('buckets workout hours', () => {
    expect(hourBucket(7)).toBe('hr-morning'); expect(hourBucket(13)).toBe('hr-noon');
    expect(hourBucket(19)).toBe('hr-evening'); expect(hourBucket(23)).toBe('hr-night'); expect(hourBucket(3)).toBe('hr-night');
  });
});

import { eggSize, withEggUnit } from '../src/content/foods';
import { makeConfirmer } from '../src/lib/barcode';
describe('scanning accuracy', () => {
  it('egg size from the carton name', () => {
    expect(eggSize('ביצים L תנובה 12 יח׳')).toBe('L');
    expect(eggSize('ביצים טריות גודל M')).toBe('M');
    expect(eggSize('ביצי חופש XL')).toBe('XL');
    expect(eggSize('ביצים')).toBeNull();
    expect(eggSize('Milka L')).toBeNull();
  });
  it('a scanned egg carton counts per egg of its size', () => {
    const f = withEggUnit({ he: 'ביצים M', unit: { he: 'אריזה', g: 600 } });
    expect(f.unit).toEqual({ he: 'ביצה M', g: 51 });
    expect(f.units).toEqual([{ he: 'אריזה', g: 600 }]);
    expect(withEggUnit({ he: 'ביצים L' }).unit).toEqual({ he: 'ביצה L', g: 60 });
  });
  it('one stray read never picks a product; two matching reads do', () => {
    const c = makeConfirmer(2, 6);
    expect(c('7290000000015')).toBeNull();
    expect(c('7290000000022')).toBeNull();
    expect(c(null)).toBeNull();
    expect(c('7290000000015')).toBe('7290000000015');
  });
});

import { studioStatus } from '../src/components/StudioCard';
describe('Studio Na\'im hours', () => {
  const at = (iso: string) => new Date(iso);
  it('weekday open/closed', () => {
    expect(studioStatus(at('2026-12-16T10:00:00')).text).toBe('פתוח עכשיו · עד 23:00');   // Wednesday
    expect(studioStatus(at('2026-12-16T05:00:00')).text).toBe('סגור · נפתח היום ב־6:30');
    expect(studioStatus(at('2026-12-16T23:30:00')).text).toBe('סגור · נפתח מחר ב־6:30');
  });
  it('Friday closes at 18:00, Saturday opens at 9:00', () => {
    expect(studioStatus(at('2026-12-18T18:30:00')).text).toBe('סגור · נפתח מחר ב־9:00');
    expect(studioStatus(at('2026-12-19T12:00:00')).today).toBe('9:00–22:00');
  });
});
