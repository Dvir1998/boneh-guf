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
