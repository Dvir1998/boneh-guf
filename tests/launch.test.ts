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
