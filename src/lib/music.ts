/** Playlist links for the in-workout music player (YouTube / YouTube Music). */
export interface YtSource { list?: string; video?: string }

/** Reads a YouTube or YouTube Music link: a playlist (?list=), a video (watch?v=, youtu.be/…, /shorts/…) or both. */
export function parseYouTube(raw: string): YtSource | null {
  const s = raw.trim();
  if (!s) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  if (!['youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) return null;
  const ok = (x: string | null | undefined) => (x && /^[\w-]{6,64}$/.test(x) ? x : undefined);
  const list = ok(u.searchParams.get('list'));
  let video = ok(u.searchParams.get('v'));
  if (host === 'youtu.be') video = ok(u.pathname.slice(1).split('/')[0]);
  const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/);
  if (m) video = ok(m[1]);
  if (!list && !video) return null;
  return { list, video };
}

/** The user's private auto-playlists ("Liked music", "Watch later") can't be embedded. */
export function isPrivateList(list?: string): boolean {
  return !!list && /^(LM|LL|WL)$/.test(list);
}
