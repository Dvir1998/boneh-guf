import { existsSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { COACH_LIST } from '../src/content/coaches';
import { clipText, CLIPS, doneClip, restClip } from '../src/lib/voice';

describe('recorded coach voice', () => {
  it('every coach has every clip recorded, and text for it', () => {
    for (const c of COACH_LIST) for (const k of CLIPS) {
      expect(existsSync(`public/voice/${c.id}/${k}.mp3`), `${c.id}/${k}`).toBe(true);
      expect(clipText(k, c.id)).toMatch(/[א-ת]/);
    }
  });
  it('every coach has all six poses and a face', () => {
    for (const c of COACH_LIST) {
      for (const p of ['encourage', 'count', 'rest', 'celebrate', 'water', 'stretch']) expect(existsSync(`public/coach/${c.file}-${p}.webp`), `${c.id} ${p}`).toBe(true);
      expect(existsSync(`public/coach/face-${c.id}.webp`)).toBe(true);
    }
  });
  it('coach lines speak to everyone (no masculine-only commands)', () => {
    const masc = /(^|\s)(תן|תעשה|תנשום|תשתה|אתה|תרים|תלחץ)(\s|[!.,]|$)/;
    for (const c of COACH_LIST) for (const k of CLIPS) expect(c.script[k], `${c.id}.${k}`).not.toMatch(masc);
  });
  it('picks the closest recorded rest length', () => {
    expect(restClip(30)).toBe('rest30');
    expect(restClip(40)).toBe('rest45');
    expect(restClip(100)).toBe('rest90');
    expect(restClip(135)).toBe('rest120');
    expect(restClip(600)).toBe('rest180');
    expect(restClip(10)).toBe('rest30');
  });
  it('rotates the praise lines', () => {
    expect(new Set([0, 1, 2, 3].map(doneClip)).size).toBe(4);
  });
});
