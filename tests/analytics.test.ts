import { describe, expect, it } from 'vitest';
import { EVENT_TITLE, HIT_URL, isTrackable, track } from '../src/lib/analytics';

describe('analytics', () => {
  it('counts only on the published site', () => {
    expect(isTrackable('dvir1998.github.io')).toBe(true);
    expect(isTrackable('localhost')).toBe(false);
    expect(isTrackable('127.0.0.1')).toBe(false);
    expect(isTrackable('evil-dvir1998.github.io.example.com')).toBe(false);
  });

  it('every event has a Hebrew title', () => {
    for (const t of Object.values(EVENT_TITLE)) expect(t).toMatch(/[א-ת]/);
  });

  it('counts only on our own server', () => {
    expect(new URL(HIT_URL).host).toBe('boneh-guf-server.vercel.app');
  });

  it('is a safe no-op outside the browser', () => {
    expect(() => track('workout-start')).not.toThrow();
  });
});
