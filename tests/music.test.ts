import { describe, expect, it } from 'vitest';
import { isPrivateList, parseYouTube } from '../src/lib/music';
import { stepWeight } from '../src/components/FocusWorkout';

describe('parseYouTube', () => {
  it('reads YouTube Music and YouTube playlists', () => {
    expect(parseYouTube('https://music.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG&si=abc')).toEqual({ list: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG', video: undefined });
    expect(parseYouTube('youtube.com/playlist?list=OLAK5uy_kEXAMPLE123')?.list).toBe('OLAK5uy_kEXAMPLE123');
  });
  it('reads single videos and video+list links', () => {
    expect(parseYouTube('https://youtu.be/dQw4w9WgXcQ')).toEqual({ list: undefined, video: 'dQw4w9WgXcQ' });
    expect(parseYouTube('https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdef123')).toEqual({ list: 'PLabcdef123', video: 'dQw4w9WgXcQ' });
    expect(parseYouTube('https://www.youtube.com/shorts/abcDEF12345')?.video).toBe('abcDEF12345');
  });
  it('rejects other sites and junk', () => {
    expect(parseYouTube('https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP')).toBeNull();
    expect(parseYouTube('hello')).toBeNull();
    expect(parseYouTube('')).toBeNull();
  });
  it('flags private auto-playlists', () => {
    expect(isPrivateList('LM')).toBe(true);
    expect(isPrivateList('PLabc')).toBe(false);
  });
});

describe('stepWeight with home dumbbells', () => {
  const owned = [5, 10];
  it('jumps between owned dumbbells', () => {
    expect(stepWeight(undefined, 1, owned)).toBe(5);
    expect(stepWeight(5, 1, owned)).toBe(10);
    expect(stepWeight(10, -1, owned)).toBe(5);
  });
  it('never gets stuck past the heaviest / lightest or off the list', () => {
    expect(stepWeight(10, 1, owned)).toBe(12.5);
    expect(stepWeight(5, -1, owned)).toBe(4);
    expect(stepWeight(1, -1, owned)).toBe(0);
    expect(stepWeight(0, -1, owned)).toBe(0);
    expect(stepWeight(7, 1, owned)).toBe(10);
    expect(stepWeight(12, 1, owned)).toBe(15);
    expect(stepWeight(17.5, -1, owned)).toBe(15);
    expect(stepWeight(12.5, -1, owned)).toBe(10);
    expect(stepWeight(3, 1, owned)).toBe(5);
  });
});
