import { describe, expect, it } from 'vitest';
import { parseBackup } from '../src/data/backup';

describe('backup validation', () => {
  it('rejects broken JSON', () => expect(parseBackup('{oops').ok).toBe(false));
  it('rejects a JSON file from another app', () => expect(parseBackup(JSON.stringify({ app: 'other', version: 1, sessions: [] })).ok).toBe(false));
  it('rejects a newer version', () => expect(parseBackup(JSON.stringify({ app: 'boneh-guf', version: 99, sessions: [] })).ok).toBe(false));
  it('rejects a corrupt session', () => {
    expect(parseBackup(JSON.stringify({ app: 'boneh-guf', version: 1, profile: null, sessions: [{ id: 1 }] })).ok).toBe(false);
  });
  it('accepts a valid backup', () => {
    const r = parseBackup(JSON.stringify({ app: 'boneh-guf', version: 1, profile: null, sessions: [{ id: 'a', start: 1, place: 'home', exercises: [] }] }));
    expect(r.ok).toBe(true);
  });
});

describe('backup with nutrition tables', () => {
  const base = { app: 'boneh-guf', version: 1, profile: null, sessions: [] };
  it('accepts known nutrition tables', () => {
    expect(parseBackup(JSON.stringify({ ...base, extra: { weights: [{ date: '2026-12-01', kg: 65 }], food: [] } })).ok).toBe(true);
  });
  it('rejects unknown or broken tables', () => {
    expect(parseBackup(JSON.stringify({ ...base, extra: { hacked: [] } })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, extra: { food: 'x' } })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, extra: { measures: [{ date: '2026-12-01', waist: 76 }], water: [{ date: '2026-12-01', ml: 2000 }] } })).ok).toBe(true);
    expect(parseBackup(JSON.stringify({ ...base, extra: { photos: [{ id: 'a', date: '2026-12-01', pose: 'front', dataUrl: 'data:image/jpeg;base64,AAAA' }] } })).ok).toBe(true);
    expect(parseBackup(JSON.stringify({ ...base, extra: { photos: [{ id: 'a', date: '2026-12-01', pose: 'front', dataUrl: 'javascript:alert(1)' }] } })).ok).toBe(false);
  });
});
