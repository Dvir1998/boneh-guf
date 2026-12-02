import { RotateCcw } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { BACK, FRONT, SILHOUETTE_FRONT, type MusclePath } from '../content/bodyShapes';
import { MUSCLES } from '../content/muscles';
import type { MuscleId } from '../content/types';
import { mix } from '../lib/sky';

/** Recovery colour, continuous: red (fatigued) → amber → green (ready). */
export function readyColor(r: number) {
  r = Math.max(0, Math.min(1, r));
  return r < 0.5 ? mix('#E8685A', '#F2A93B', r / 0.5) : mix('#F2A93B', '#3FB984', (r - 0.5) / 0.5);
}

type View = 'front' | 'back';

interface Props {
  /** 'ready' colours by readiness 0..1; 'highlight' shows primary/secondary muscles. */
  mode: 'ready' | 'highlight';
  ready?: Partial<Record<MuscleId, number>>;
  primary?: MuscleId[];
  secondary?: MuscleId[];
  selected?: MuscleId | null;
  onPick?: (m: MuscleId) => void;
  /** Width of one figure in px. */
  size?: number;
  /** 'pair' shows front and back side by side; 'flip' shows one at a time with a 3D turn. */
  layout?: 'pair' | 'flip';
  /** Extra controls next to the front/back toggle (e.g. a 3D button). */
  extra?: ReactNode;
}

const MIRROR = 'translate(200,0) scale(-1,1)';

function group(paths: MusclePath[]) {
  const g = new Map<MuscleId, string[]>();
  for (const p of paths) g.set(p.m, [...(g.get(p.m) ?? []), p.d]);
  return [...g.entries()];
}
const GROUPS = { front: group(FRONT), back: group(BACK) };

function Figure({ view, fill, selected, onPick, size, label }: {
  view: View; fill: (m: MuscleId) => string; selected?: MuscleId | null; onPick?: (m: MuscleId) => void; size: number; label: (m: MuscleId) => string;
}) {
  return (
    <svg viewBox="0 0 200 420" width={size} height={size * 2.1} role="group" aria-label={`מפת שרירים ${view === 'front' ? 'מלפנים' : 'מאחור'}`} className="block">
      <defs>
        <linearGradient id="bm-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3c2" /><stop offset=".5" stopColor="#ffd34d" /><stop offset="1" stopColor="#ff9f0a" /></linearGradient>
      </defs>
      <g style={{ fill: 'var(--body-base)' }} aria-hidden>
        <path d={SILHOUETTE_FRONT} /><path d={SILHOUETTE_FRONT} transform={MIRROR} />
      </g>
      {GROUPS[view].map(([m, ds]) => {
        const on = selected === m;
        const style = { fill: fill(m), stroke: on ? 'var(--text)' : 'var(--body-stroke)', strokeWidth: on ? 2.4 : 1.2, cursor: onPick ? 'pointer' : 'default', transition: 'fill .6s ease' };
        return (
          <g key={m} className={`bm-muscle ${on ? 'bm-on' : ''}`} style={style}
            role={onPick ? 'button' : 'img'} tabIndex={onPick ? 0 : undefined} aria-label={label(m)} aria-pressed={onPick ? on : undefined}
            onClick={onPick ? () => onPick(m) : undefined}
            onKeyDown={onPick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(m); } } : undefined}>
            {ds.map((d, i) => <path key={i} d={d} />)}
            {ds.map((d, i) => <path key={`r${i}`} d={d} transform={MIRROR} />)}
          </g>
        );
      })}
    </svg>
  );
}

export function BodyMap({ mode, ready = {}, primary = [], secondary = [], selected, onPick, size = 130, layout = 'pair', extra }: Props) {
  const fill = (m: MuscleId) => {
    if (mode === 'ready') return readyColor(ready[m] ?? 1);
    if (primary.includes(m)) return 'url(#bm-gold)';
    if (secondary.includes(m)) return 'rgba(255,196,77,.45)';
    return 'var(--body-idle)';
  };
  const label = (m: MuscleId) => mode === 'ready'
    ? `${MUSCLES[m].he}: ${Math.round((ready[m] ?? 1) * 100)}% התאוששות`
    : `${MUSCLES[m].he}${primary.includes(m) ? ' (נבחר)' : secondary.includes(m) ? ' (משני)' : ''}`;

  // flip layout: which side faces the user; drag sideways to turn
  const [view, setView] = useState<View>('front');
  const drag = useRef<number | null>(null);
  const figs = useMemo(() => (['front', 'back'] as View[]), []);

  if (layout === 'pair') {
    return (
      <div className="flex justify-center gap-2" dir="ltr">
        {figs.map((v) => (
          <figure key={v} className="flex flex-col items-center">
            <Figure view={v} fill={fill} selected={selected} onPick={onPick} size={size} label={label} />
            <figcaption className="text-xs muted">{v === 'front' ? 'מלפנים' : 'מאחור'}</figcaption>
          </figure>
        ))}
      </div>
    );
  }

  const flip = () => setView((v) => (v === 'front' ? 'back' : 'front'));
  return (
    <div className="flex flex-col items-center">
      <div className="bm-stage" style={{ width: size, height: size * 2.1 }}
        onPointerDown={(e) => { drag.current = e.clientX; }}
        onPointerUp={(e) => { if (drag.current !== null && Math.abs(e.clientX - drag.current) > 40) flip(); drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}>
        <div className={`bm-card ${view === 'back' ? 'bm-flipped' : ''}`}>
          <div className="bm-face" aria-hidden={view !== 'front'}><Figure view="front" fill={fill} selected={selected} onPick={view === 'front' ? onPick : undefined} size={size} label={label} /></div>
          <div className="bm-face bm-back" aria-hidden={view !== 'back'}><Figure view="back" fill={fill} selected={selected} onPick={view === 'back' ? onPick : undefined} size={size} label={label} /></div>
        </div>
      </div>
      <div className="flex items-center gap-2 mt-2">
        <div className="flex rounded-full p-1 well" role="group" aria-label="צד הגוף">
          {figs.map((v) => (
            <button key={v} className={`rounded-full px-4 min-h-[36px] text-sm font-bold ${view === v ? 'chip-on' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>{v === 'front' ? 'מלפנים' : 'מאחור'}</button>
          ))}
        </div>
        <button className="btn btn-ghost !min-h-[36px] !p-2" onClick={flip} aria-label="סובב את הגוף"><RotateCcw size={18} /></button>
        {extra}
      </div>
    </div>
  );
}
