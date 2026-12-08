import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getMeta, setMeta } from '../data/db';
import { isPrivateList, parseYouTube, type YtSource } from '../lib/music';

/* Minimal typing for the YouTube IFrame Player API */
interface YTPlayer { playVideo(): void; pauseVideo(): void; nextVideo(): void; previousVideo(): void; destroy(): void; getPlayerState(): number }
interface YTNamespace { Player: new (el: HTMLElement, o: object) => YTPlayer; PlayerState: { PLAYING: number } }
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

let apiLoading: Promise<YTNamespace> | null = null;
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiLoading) return apiLoading;
  apiLoading = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT as YTNamespace); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    document.head.appendChild(s);
  });
  return apiLoading;
}

/** In-workout music: a YouTube / YouTube Music playlist that plays inside the workout screen.
 *  The player stays visible (YouTube requires at least 200×200 px) while it plays; closing the panel stops it. */
export function MusicPanel({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);

  useEffect(() => { getMeta<string>('music').then((u) => { setUrl(u ?? ''); setDraft(u ?? ''); if (!u) setEditing(true); }); }, []);

  const src: YtSource | null = url ? parseYouTube(url) : null;

  useEffect(() => {
    if (!src || editing || !host.current) return;
    let dead = false;
    const el = document.createElement('div');
    host.current.replaceChildren(el);
    loadApi().then((YT) => {
      if (dead) return;
      player.current = new YT.Player(el, {
        width: 200, height: 200, host: 'https://www.youtube-nocookie.com',
        ...(src.video ? { videoId: src.video } : {}),
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, ...(src.list ? { listType: 'playlist', list: src.list } : {}) },
        events: {
          onReady: (e: { target: YTPlayer }) => e.target.playVideo(),
          onStateChange: (e: { data: number }) => setPlaying(e.data === YT.PlayerState.PLAYING),
        },
      });
    });
    return () => { dead = true; player.current?.destroy(); player.current = null; setPlaying(false); };
  }, [url, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    const p = parseYouTube(draft);
    if (!p) return setErr('זה לא נראה כמו קישור של יוטיוב או YouTube Music');
    if (isPrivateList(p.list)) return setErr('"שירים שאהבתי" הוא פלייליסט פרטי שיוטיוב לא מאפשר לנגן מחוץ לאפליקציה. בחרו פלייליסט ציבורי או לא־רשום.');
    setErr(''); setMeta('music', draft.trim()); setUrl(draft.trim()); setEditing(false);
  };

  return (
    <div className="mx-4 mt-2 rounded-2xl p-3" style={{ background: 'rgba(255,255,255,.08)' }} role="region" aria-label="נגן מוזיקה">
      {editing || !src ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <b className="text-sm">🎵 הפלייליסט שלך</b>
            <button className="focus-btn !w-9 !h-9" onClick={onClose} aria-label="סגור נגן"><X size={18} /></button>
          </div>
          <p className="text-[12px] opacity-75">ביוטיוב או ב־YouTube Music: פלייליסט ← שיתוף ← העתקת קישור, והדביקו כאן. נשמר לפעם הבאה.</p>
          <input className="w-full rounded-xl px-3 py-2.5 text-[15px] ltr" style={{ background: 'rgba(255,255,255,.12)', color: '#fff' }}
            value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="https://music.youtube.com/playlist?list=…" inputMode="url" aria-label="קישור לפלייליסט" />
          {err && <p className="text-[12px]" style={{ color: '#FFB49F' }} role="alert">{err}</p>}
          <div className="flex gap-2">
            <button className="focus-btn !w-auto px-4 font-bold flex-1" style={{ background: '#FF6B4A', color: '#1E2447' }} onClick={save}>נגן</button>
            {url && <button className="focus-btn !w-auto px-4" onClick={() => { setDraft(url); setEditing(false); setErr(''); }}>ביטול</button>}
          </div>
        </div>
      ) : (
        <div className="flex gap-3 items-center">
          <div ref={host} className="shrink-0 rounded-xl overflow-hidden bg-black" style={{ width: 200, height: 200 }} />
          <div className="flex-1 flex flex-col items-center gap-3">
            <div className="flex items-center gap-2" dir="ltr">
              <button className="focus-btn" onClick={() => player.current?.previousVideo()} aria-label="השיר הקודם"><SkipBack size={20} /></button>
              <button className="focus-btn !w-14 !h-14" style={{ background: '#FF6B4A', color: '#1E2447' }}
                onClick={() => (playing ? player.current?.pauseVideo() : player.current?.playVideo())} aria-label={playing ? 'השהה' : 'נגן'}>
                {playing ? <Pause size={26} /> : <Play size={26} />}
              </button>
              <button className="focus-btn" onClick={() => player.current?.nextVideo()} aria-label="השיר הבא"><SkipForward size={20} /></button>
            </div>
            <button className="text-[12px] underline opacity-80" onClick={() => setEditing(true)}>החלף פלייליסט</button>
            <button className="text-[12px] opacity-70" onClick={onClose}>סגור (עוצר את המוזיקה)</button>
          </div>
        </div>
      )}
    </div>
  );
}
