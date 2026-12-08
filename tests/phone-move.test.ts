import { describe, expect, it } from 'vitest';
import { cleanSettings, parseBackup } from '../src/data/backup';
import { MUSCLE_FEEL, MUSCLES } from '../src/content/muscles';
import { EXERCISES } from '../src/content/exercises';

const base = { app: 'boneh-guf', version: 1, exportedAt: 1, profile: null, sessions: [] };

describe('backup carries phone settings', () => {
  it('keeps theme and a YouTube playlist', () => {
    const r = parseBackup(JSON.stringify({ ...base, settings: { theme: 'dark', music: 'https://music.youtube.com/playlist?list=PLabc' } }));
    expect(r.ok && r.data.settings).toEqual({ theme: 'dark', music: 'https://music.youtube.com/playlist?list=PLabc' });
  });
  it('drops anything untrusted instead of failing the restore', () => {
    expect(cleanSettings({ theme: 'neon', music: 'javascript:alert(1)' })).toBeUndefined();
    expect(cleanSettings({ music: 'https://evil.com/youtube.com/x' })).toBeUndefined();
    expect(cleanSettings('x')).toBeUndefined();
    const r = parseBackup(JSON.stringify({ ...base, settings: { theme: 7 } }));
    expect(r.ok).toBe(true);
  });
  it('old backups without settings still restore', () => {
    const r = parseBackup(JSON.stringify(base));
    expect(r.ok && r.data.settings).toBeUndefined();
  });
});

describe('muscle info mid-set', () => {
  it('every muscle has a "where to feel it" line', () => {
    for (const m of Object.keys(MUSCLES)) expect(MUSCLE_FEEL[m as keyof typeof MUSCLES]).toMatch(/[א-ת]/);
  });
  it('every exercise names at least one primary muscle', () => {
    for (const e of EXERCISES) expect(e.primary.length, e.id).toBeGreaterThan(0);
  });
});
