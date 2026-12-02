import { fmtDate } from '../lib/store';

/** Minimal SVG line chart (dates on x, value on y). */
export function LineChart({ points, label, height = 140, prs, unit = '' }: { points: { x: number; y: number }[]; label: string; height?: number; prs?: boolean[]; unit?: string }) {
  if (points.length < 2) return null;
  const W = 320; const H = height; const P = 24;
  const xs = points.map((p) => p.x); const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const px = (x: number) => P + ((x - x0) / Math.max(1, x1 - x0)) * (W - 2 * P);
  const py = (y: number) => H - P - ((y - y0) / (y1 - y0)) * (H - 2 * P);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const first = points[0];
  const change = ((last.y - first.y) / Math.max(1, first.y)) * 100;
  return (
    <figure className="rounded-2xl bg-black/25 p-2">
      <figcaption className="flex justify-between text-xs px-1">
        <span className="muted">{label}</span>
        <span className={change >= 0 ? 'text-emerald-300' : 'text-red-300'}><span className="ltr">{change >= 0 ? '+' : ''}{change.toFixed(0)}%</span></span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: "ltr" }} role="img" aria-label={label}>
        <defs><linearGradient id="lc" x1="0" x2="1"><stop offset="0" stopColor="#ff9a0a" /><stop offset="1" style={{ stopColor: 'var(--gold)' }} /></linearGradient></defs>
        <path d={`${d} L${px(last.x)},${H - P} L${px(first.x)},${H - P}Z`} fill="rgba(255,176,32,.12)" />
        <path d={d} fill="none" stroke="url(#lc)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => prs?.[i]
          ? <g key={i}><circle cx={px(p.x)} cy={py(p.y)} r="7.5" fill="#FFD45C" stroke="#c97412" strokeWidth="1.5" /><text x={px(p.x)} y={py(p.y) + 3.5} fontSize="9" textAnchor="middle" fill="#5a2d00" fontWeight="900">PR</text></g>
          : <circle key={i} cx={px(p.x)} cy={py(p.y)} r="3.5" style={{ fill: 'var(--gold)' }} />)}
        <text x={P} y={H - 6} fontSize="10" style={{ fill: 'var(--muted)' }}>{fmtDate(first.x, { day: 'numeric', month: 'numeric' })}</text>
        <text x={W - P} y={H - 6} fontSize="10" style={{ fill: 'var(--muted)' }} textAnchor="end">{fmtDate(last.x, { day: 'numeric', month: 'numeric' })}</text>
        <text x={px(last.x)} y={py(last.y) - 8} fontSize="11" style={{ fill: 'var(--ink-hi)' }} textAnchor="end" fontWeight="700">{Math.round(last.y).toLocaleString('he-IL')}{unit}</text>
      </svg>
    </figure>
  );
}
