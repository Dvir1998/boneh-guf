import { PlayCircle } from 'lucide-react';
import { useState } from 'react';

/** Tap-to-load YouTube demo (no data used until tapped; privacy-enhanced domain). */
export function Video({ id, title }: { id: string; title: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black">
      {on ? (
        <iframe className="absolute inset-0 w-full h-full" src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`}
          title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      ) : (
        <button className="absolute inset-0 w-full h-full" onClick={() => setOn(true)} aria-label={`נגן סרטון הדגמה: ${title}`}>
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="w-full h-full object-cover opacity-80" loading="lazy" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="flex items-center gap-2 rounded-full px-4 py-2 font-bold" style={{ background: 'linear-gradient(180deg,#ffd25a,#ff9a0a)', color: '#2a1500' }}>
              <PlayCircle size={22} /> צפה בהדגמה
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
