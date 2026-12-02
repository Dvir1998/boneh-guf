import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { fmtKg } from '../lib/store';

const QUICK = [2, 3, 4, 5, 6, 7.5, 8, 10, 12, 12.5, 15, 17.5, 20];

export function DumbbellEditor({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [custom, setCustom] = useState('');
  const sorted = [...value].sort((a, b) => a - b);
  const toggle = (w: number) => onChange(value.includes(w) ? value.filter((x) => x !== w) : [...value, w]);
  const add = () => {
    const w = Number(custom);
    if (w > 0 && w <= 100 && !value.includes(w)) onChange([...value, w]);
    setCustom('');
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {QUICK.map((w) => (
          <button key={w} type="button" className={`chip ${value.includes(w) ? 'chip-on' : ''}`} aria-pressed={value.includes(w)} onClick={() => toggle(w)}>
            <span className="ltr">{fmtKg(w)}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="field" dir="ltr" inputMode="decimal" type="number" placeholder="משקל אחר" value={custom}
          onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button type="button" className="btn btn-ghost" onClick={add} aria-label="הוסף משקל"><Plus size={18} /></button>
      </div>
      {sorted.length > 0 && (
        <div className="text-sm">
          <span className="muted">יש לך: </span>
          {sorted.map((w) => (
            <span key={w} className="inline-flex items-center gap-0.5 ms-1 mb-1 ps-2.5 rounded-full bg-white/10">
              <span className="ltr">{fmtKg(w)}</span>
              <button type="button" className="w-8 h-8 grid place-items-center rounded-full" onClick={() => toggle(w)} aria-label={`הסר ${fmtKg(w)} ק״ג`}><X size={14} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
