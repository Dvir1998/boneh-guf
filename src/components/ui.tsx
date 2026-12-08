import { X } from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';

export function Title3D({ text, className = '' }: { text: string; className?: string }) {
  return <h1 className={`t3d ${className}`} data-text={text}><span>{text}</span></h1>;
}

export function Fireflies({ count = 14 }: { count?: number }) {
  const flies = useMemo(() => Array.from({ length: count }, () => ({
    left: Math.random() * 100, top: Math.random() * 100, d: 7 + Math.random() * 6, b: 1.8 + Math.random() * 2, delay: -Math.random() * 6,
  })), [count]);
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {flies.map((f, i) => (
        <span key={i} className="firefly" style={{ left: `${f.left}%`, top: `${f.top}%`, ['--d' as string]: `${f.d}s`, ['--b' as string]: `${f.b}s`, animationDelay: `${f.delay}s` }} />
      ))}
    </div>
  );
}

export function Confetti({ count = 60 }: { count?: number }) {
  const bits = useMemo(() => Array.from({ length: count }, () => ({
    left: Math.random() * 100, t: 1.8 + Math.random() * 1.8, delay: Math.random() * 0.6,
    c: ['#ffd25a', '#ff9a0a', '#a78bfa', '#34d399', '#fff3c2'][Math.floor(Math.random() * 5)],
  })), [count]);
  return <>{bits.map((b, i) => <span key={i} className="confetti" style={{ left: `${b.left}%`, background: b.c, ['--t' as string]: `${b.t}s`, animationDelay: `${b.delay}s` }} />)}</>;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', esc); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal>
      <button className="absolute inset-0 bg-black/60" aria-label="סגור" onClick={onClose} />
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl p-4 pb-8 fade-in"
        style={{ background: 'var(--card-solid)', borderTop: '2px solid var(--border)', color: 'var(--text)' }}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button className="btn btn-ghost !min-h-0 !p-2" onClick={onClose} aria-label="סגור"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Chips<T extends string | number>({ options, value, onChange, label }: {
  options: { v: T; l: ReactNode }[]; value: T | T[]; onChange: (v: T) => void; label?: string;
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={String(o.v)} type="button" className={`chip ${on(o.v) ? 'chip-on' : ''}`} aria-pressed={on(o.v)} onClick={() => onChange(o.v)}>{o.l}</button>
      ))}
    </div>
  );
}

export function NumField({ value, onChange, step = 1, label, suffix, min = 0 }: {
  value: number | undefined; onChange: (v: number | undefined) => void; step?: number; label: string; suffix?: string; min?: number;
}) {
  return (
    <label className="block">
      <span className="text-sm muted">{label}</span>
      <div className="flex items-center gap-2 mt-1">
        <input className="field text-center text-lg font-bold" dir="ltr" inputMode="decimal" type="number" min={min} step={step}
          value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />
        {suffix && <span className="muted shrink-0">{suffix}</span>}
      </div>
    </label>
  );
}

export function ExImage({ img, alt, animate = false, className = '', cover = false }: { img?: string; alt: string; animate?: boolean; className?: string; cover?: boolean }) {
  const fit = cover ? 'object-cover' : 'object-contain';
  if (!img) return <div className={`grid place-items-center bg-black/20 text-3xl ${className}`} aria-hidden>🏋️</div>;
  return (
    <div className={`relative overflow-hidden bg-white ${className}`}>
      <img src={`./ex/${img}-0.webp`} alt={alt} loading="lazy" className={`absolute inset-0 w-full h-full ${fit}`} />
      <img src={`./ex/${img}-1.webp`} alt="" loading="lazy" className={`absolute inset-0 w-full h-full ${fit} ${animate ? 'ex-flip' : 'opacity-0'}`} />
    </div>
  );
}
