import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FoodItem } from '../content/foods';
import { searchFoods } from '../lib/foodSearch';
import { useAllFoods } from '../lib/nutri';

/** A small inline search over the food list: type a few letters, tap the food. Used to fix what a photo got wrong. */
export function FoodPicker({ onPick, placeholder = 'חפש מזון…', autoFocus = true, label }: {
  onPick: (f: FoodItem) => void; placeholder?: string; autoFocus?: boolean; label: string;
}) {
  const foods = useAllFoods();
  const [q, setQ] = useState('');
  const hits = useMemo(() => (q.trim().length >= 2 ? searchFoods(foods, q, { limit: 6 }) : []), [foods, q]);
  return (
    <div className="space-y-1.5">
      <label className="relative block">
        <span className="sr-only">{label}</span>
        <Search size={16} className="absolute top-1/2 -translate-y-1/2 right-3 muted pointer-events-none" aria-hidden />
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <input className="field !pr-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} aria-label={label} enterKeyHint="search" />
      </label>
      {q.trim().length >= 2 && (
        hits.length ? (
          <ul className="space-y-1" role="listbox" aria-label="תוצאות">
            {hits.map((f) => (
              <li key={f.id}>
                <button className="w-full text-right rounded-xl well px-3 py-2 flex items-center gap-2 min-h-[44px]" role="option" aria-selected={false} onClick={() => { onPick(f); setQ(''); }}>
                  <span className="flex-1 min-w-0 truncate font-semibold">{f.he}</span>
                  <span className="text-xs muted shrink-0"><span className="ltr">{Math.round(f.per100.kcal)}</span> קק״ל ל־100</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm muted px-1">לא מצאתי. נסה מילה אחרת, או תאר במילים למטה.</p>
      )}
    </div>
  );
}
