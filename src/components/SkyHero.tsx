import { Settings } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { hourOf, moonPos, phaseName, skyColors, skyPalette, starFactor, sunPos } from '../lib/sky';
import { NaimCat } from './Credits';
import { pinnedHour } from '../lib/theme';

/** Stage is laid out on a 390×300 grid (the mockup's phone width) and scaled with percentages. */
const W = 390, H = 300;
const px = (x: number) => `${(x / W) * 100}%`;
const py = (y: number) => `${(y / H) * 100}%`;

const rnd = (k: number) => { const x = Math.sin(k * 99.13) * 43758.5; return x - Math.floor(x); };
const STARS = Array.from({ length: 38 }, (_, k) => ({ x: rnd(k + 1) * 380, y: rnd(k + 50) * 190, s: rnd(k + 9) > 0.8 ? 3 : 2, cls: `tw${1 + (k % 3)}` }));

/** Live hour (updates every minute). `?hour=19.5` in the URL pins it — handy for previews and QA. */
export function useHour() {
  const pinned = useMemo(pinnedHour, []);
  const [h, setH] = useState(() => pinned ?? hourOf(new Date()));
  useEffect(() => {
    if (pinned !== null) return;
    const t = setInterval(() => setH(hourOf(new Date())), 60_000);
    return () => clearInterval(t);
  }, [pinned]);
  return h;
}

export function SkyHero({ hour, top, children, bleed = '-mx-4 -mt-4', height = H, catLeft = false, welcome = false }: { hour: number; top?: ReactNode; children?: ReactNode; bleed?: string; height?: number; catLeft?: boolean; welcome?: boolean }) {
  const [c1, c2] = skyColors(hour);
  const sun = sunPos(hour), moon = moonPos(hour), nf = starFactor(hour), pal = skyPalette(hour);
  const sunUp = sun.p > 0 && sun.p < 1, moonUp = moon.p > 0 && moon.p < 1;
  const sunColor = sun.low ? '#FF9F5A' : '#FFD45C';
  const sunGlow = sun.low ? 'rgba(255,140,80,.65)' : 'rgba(255,220,120,.55)';

  return (
    <div className={`sky-hero relative overflow-hidden ${bleed}`} style={{ height, background: `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)` }}>
      <div className="absolute inset-0" role="img" aria-label={`השמיים עכשיו: ${phaseName(hour)}`}>
      <div className="absolute inset-0" style={{ opacity: nf, transition: 'opacity 2s' }} aria-hidden>
        {STARS.map((s, i) => (
          <i key={i} className={`absolute rounded-full bg-white ${s.cls}`} style={{ left: px(s.x), top: py(s.y), width: s.s, height: s.s }} />
        ))}
        {nf > 0.6 && <i className="sky-shoot absolute" style={{ top: 40, left: px(300) }} />}
      </div>

      {/* sun with its breathing glow */}
      <div aria-hidden className="absolute sky-glow rounded-full" style={{ width: 150, height: 150, margin: '-75px 0 0 -75px', left: px(sun.x), top: py(sun.y), opacity: sunUp ? 1 : 0, background: `radial-gradient(circle, ${sunGlow}, transparent 65%)`, transition: 'opacity 2s' }} />
      <div aria-hidden className="absolute rounded-full" style={{ width: 56, height: 56, margin: '-28px 0 0 -28px', left: px(sun.x), top: py(sun.y), opacity: sunUp ? 1 : 0, background: sunColor, boxShadow: `0 0 40px ${sunColor}`, transition: 'opacity 2s' }} />
      {/* moon */}
      <div aria-hidden className="absolute rounded-full" style={{ width: 44, height: 44, margin: '-22px 0 0 -22px', left: px(moon.x), top: py(moon.y), opacity: moonUp ? (nf > 0.3 ? 1 : nf) : 0, background: '#F4EEDC', boxShadow: '0 0 30px rgba(244,238,220,.55), inset -10px -6px 0 rgba(180,170,150,.35)', transition: 'opacity 2s' }} />

      {/* drifting clouds */}
      <div aria-hidden className="absolute rounded-full sky-drift1" style={{ top: 96, left: px(20), width: 128, height: 34, background: pal.cloud }} />
      {/* with the welcome text on the right, its cloud floats above the text instead of behind it */}
      <div aria-hidden className="absolute rounded-full sky-drift2" style={welcome ? { top: 66, left: px(222), width: 118, height: 32, background: pal.cloud } : { top: 132, left: px(230), width: 150, height: 40, background: pal.cloud }} />
      {!welcome && <div aria-hidden className="absolute rounded-full sky-drift1" style={{ top: 60, left: px(180), width: 80, height: 24, background: pal.cloud, opacity: 0.7 }} />}

      {/* hills — the front one melts into the page */}
      <div aria-hidden className="absolute rounded-[50%]" style={{ bottom: -46, left: -60, right: -60, height: 120, background: pal.hillBack, transition: 'background 2s' }} />
      <div aria-hidden className="absolute rounded-[50%]" style={{ bottom: -56, left: -40, right: -40, height: 110, background: 'var(--bg)' }} />

      {/* Studio Na'im's cat stretching on the hill */}
      <div className="absolute sky-floaty" style={{ bottom: 38, left: catLeft ? '24%' : '50%', width: catLeft ? 176 : 210, marginLeft: catLeft ? -88 : -105, color: pal.cat, filter: `drop-shadow(0 10px 14px ${pal.catShadow})` }} aria-hidden>
        <NaimCat className="w-full h-auto" />
      </div>
      </div>

      {top && <div className="absolute top-3 inset-x-4 flex items-center justify-between">{top}</div>}
      {children}
    </div>
  );
}

export function SettingsButton({ onClick, night }: { onClick: () => void; night: boolean }) {
  return (
    <button onClick={onClick} aria-label="הגדרות" className="grid place-items-center w-11 h-11 rounded-full"
      style={{ background: night ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.7)', color: night ? '#fff' : '#2B211D', backdropFilter: 'blur(6px)' }}>
      <Settings size={20} />
    </button>
  );
}
