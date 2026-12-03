import { existsSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { CLIP_TEXT, CLIPS, doneClip, restClip } from '../src/lib/voice';

describe('recorded coach voice', () => {
  it('every clip exists for Alon and Noa', () => {
    for (const c of ['alon', 'noa']) for (const k of CLIPS) expect(existsSync(`public/voice/${c}/${k}.mp3`), `${c}/${k}`).toBe(true);
  });
  it('every clip has fallback text', () => {
    for (const k of CLIPS) expect(CLIP_TEXT[k]).toMatch(/[א-ת]/);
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
