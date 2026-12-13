import { describe, expect, it } from 'vitest';
import { codeId, newCode, normCode, open, seal, validCode } from '../src/lib/cloudBackup';

describe('recovery code', () => {
  it('looks like XXXX-XXXX-XXXX-XXXX-XXXX without look-alike characters', () => {
    const c = newCode();
    expect(c).toMatch(/^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){4}$/);
    expect(validCode(c)).toBe(true);
    expect(newCode()).not.toBe(c);
  });
  it('typing it loosely still works (spaces, no dashes, lower case)', () => {
    const c = newCode();
    expect(normCode(c.toLowerCase().replace(/-/g, ' '))).toBe(normCode(c));
    expect(validCode('ABCD-EFGH')).toBe(false);
  });
  it('the storage id is a stable hash and does not reveal the code', async () => {
    const c = newCode();
    const id = await codeId(c);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(await codeId(c.toLowerCase())).toBe(id);
    expect(id).not.toContain(normCode(c).toLowerCase());
  });
});

describe('encryption', () => {
  const data = JSON.stringify({ app: 'boneh-guf', sessions: Array.from({ length: 200 }, (_, i) => ({ id: i, note: 'סקוואט 3×8 ב־80 ק״ג' })) });
  it('round-trips, and the stored bytes do not contain the data', async () => {
    const c = newCode();
    const sealed = await seal(data, c);
    expect(new TextDecoder().decode(sealed)).not.toContain('סקוואט');
    expect(sealed.length).toBeLessThan(data.length); // gzip before encrypting
    expect(await open(sealed, c)).toBe(data);
  });
  it('a wrong code cannot open it', async () => {
    const sealed = await seal(data, newCode());
    await expect(open(sealed, newCode())).rejects.toThrow(/הקוד לא מתאים/);
  });
  it('tampered bytes are rejected', async () => {
    const c = newCode();
    const sealed = await seal(data, c);
    sealed[sealed.length - 1] ^= 1;
    await expect(open(sealed, c)).rejects.toThrow();
  });
});
