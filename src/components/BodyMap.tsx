import type { MuscleId } from '../content/types';
import { MUSCLES } from '../content/muscles';

type Shape = { m: MuscleId; el: 'e'; cx: number; cy: number; rx: number; ry: number } | { m: MuscleId; el: 'p'; d: string };

const mirror = (cx: number, cy: number, rx: number, ry: number, m: MuscleId): Shape[] => [
  { m, el: 'e', cx, cy, rx, ry }, { m, el: 'e', cx: 120 - cx, cy, rx, ry },
];

const FRONT: Shape[] = [
  ...mirror(27, 61, 6, 9, 'sideDelt'),
  ...mirror(36, 56, 9, 8, 'frontDelt'),
  { m: 'chest', el: 'p', d: 'M59,50 Q45,47 39,57 Q38,74 51,77 Q59,77 59,70Z' },
  { m: 'chest', el: 'p', d: 'M61,50 Q75,47 81,57 Q82,74 69,77 Q61,77 61,70Z' },
  { m: 'abs', el: 'p', d: 'M50,82 Q60,79 70,82 L69,124 Q60,130 51,124Z' },
  ...mirror(27, 86, 7, 14, 'biceps'),
  ...mirror(22, 118, 6, 15, 'forearms'),
  ...mirror(49, 162, 11, 28, 'quads'),
  ...mirror(48, 216, 7, 19, 'calves'),
];

const BACK: Shape[] = [
  { m: 'upperBack', el: 'p', d: 'M47,42 L73,42 L84,56 L60,84 L36,56Z' },
  ...mirror(27, 61, 6, 9, 'sideDelt'),
  ...mirror(34, 57, 9, 8, 'rearDelt'),
  { m: 'lats', el: 'p', d: 'M41,64 Q36,94 51,120 L58,98 Q52,80 47,66Z' },
  { m: 'lats', el: 'p', d: 'M79,64 Q84,94 69,120 L62,98 Q68,80 73,66Z' },
  ...mirror(27, 88, 7, 14, 'triceps'),
  ...mirror(22, 118, 6, 15, 'forearms'),
  ...mirror(50, 141, 11, 12, 'glutes'),
  ...mirror(49, 176, 10, 22, 'hamstrings'),
  ...mirror(48, 216, 8, 18, 'calves'),
];

function Silhouette() {
  const c = { fill: 'var(--body-base)' };
  const st = { stroke: 'var(--body-base)' };
  return (
    <g>
      <circle cx="60" cy="21" r="13" style={c} />
      <rect x="54" y="32" width="12" height="12" rx="4" style={c} />
      <path d="M38,45 Q60,38 82,45 L88,66 L80,132 Q60,142 40,132 L32,66Z" style={c} />
      <g style={st} strokeLinecap="round" fill="none">
        <path d="M31,58 L25,100 L21,138" strokeWidth="14" />
        <path d="M89,58 L95,100 L99,138" strokeWidth="14" />
        <path d="M50,132 L48,190 L48,244" strokeWidth="21" />
        <path d="M70,132 L72,190 L72,244" strokeWidth="21" />
      </g>
    </g>
  );
}

export function readyColor(r: number) {
  return r >= 0.8 ? '#34d399' : r >= 0.5 ? '#fbbf24' : '#f87171';
}

interface Props {
  /** 'ready' colors by readiness 0..1; 'highlight' shows primary/secondary muscles. */
  mode: 'ready' | 'highlight';
  ready?: Partial<Record<MuscleId, number>>;
  primary?: MuscleId[];
  secondary?: MuscleId[];
  selected?: MuscleId | null;
  onPick?: (m: MuscleId) => void;
  size?: number;
}

export function BodyMap({ mode, ready = {}, primary = [], secondary = [], selected, onPick, size = 130 }: Props) {
  const fill = (m: MuscleId) => {
    if (mode === 'ready') return readyColor(ready[m] ?? 1);
    if (primary.includes(m)) return 'url(#gold)';
    if (secondary.includes(m)) return 'rgba(255,196,77,.45)';
    return 'var(--body-idle)';
  };
  const render = (shapes: Shape[]) => shapes.map((s, i) => {
    const common = {
      key: i, opacity: mode === 'ready' ? 0.85 : 1, strokeWidth: selected === s.m ? 2 : 1,
      onClick: onPick ? () => onPick(s.m) : undefined,
      style: { cursor: onPick ? 'pointer' : 'default', fill: fill(s.m), stroke: selected === s.m ? 'var(--text)' : 'var(--body-stroke)' },
    };
    return s.el === 'e'
      ? <ellipse {...common} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry}><title>{MUSCLES[s.m].he}</title></ellipse>
      : <path {...common} d={s.d}><title>{MUSCLES[s.m].he}</title></path>;
  });
  return (
    <div className="flex justify-center gap-2" dir="ltr">
      {[['מלפנים', FRONT], ['מאחור', BACK]].map(([label, shapes]) => (
        <figure key={label as string} className="flex flex-col items-center">
          <svg viewBox="0 0 120 252" width={size} height={size * 2.1} role="img" aria-label={`מפת שרירים ${label}`}>
            <defs>
              <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3c2" /><stop offset=".5" stopColor="#ffd34d" /><stop offset="1" stopColor="#ff9f0a" /></linearGradient>
            </defs>
            <Silhouette />
            {render(shapes as Shape[])}
          </svg>
          <figcaption className="text-xs muted">{label as string}</figcaption>
        </figure>
      ))}
    </div>
  );
}
