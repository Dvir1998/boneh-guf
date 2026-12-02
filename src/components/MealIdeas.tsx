import { Plus } from 'lucide-react';
import { useState } from 'react';
import { FOOD_BY_ID } from '../content/foods';
import { ideaMacros, ideasFor, type IdeaMeal, type MealIdea } from '../content/meals';
import { r0 } from '../lib/nutri';

const SLOT_HE: [IdeaMeal, string][] = [['breakfast', '☀️ בוקר'], ['lunch', '🌤️ צהריים'], ['dinner', '🌙 ערב'], ['snack', '🍎 נשנוש']];

/** Real meals for one meal slot, home or eating out — one tap adds every component. */
export function MealIdeas({ slot, onSlot, onAdd, added, leftP }: {
  slot: IdeaMeal; onSlot?: (s: IdeaMeal) => void; onAdd: (m: MealIdea) => void; added?: string | null; leftP?: number;
}) {
  const [where, setWhere] = useState<'all' | 'home' | 'out'>('all');
  const list = ideasFor(slot).filter((m) => where === 'all' || (where === 'out') === !!m.out).map((m) => ({ m, mac: ideaMacros(m) }));
  if (leftP && leftP > 0) list.sort((a, b) => Math.abs(a.mac.p - leftP) - Math.abs(b.mac.p - leftP));
  return (
    <div className="space-y-2">
      {onSlot && (
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="איזו ארוחה">
          {SLOT_HE.map(([v, l]) => (
            <button key={v} className={`chip shrink-0 !min-h-[40px] !py-1 text-sm ${slot === v ? 'chip-on' : ''}`} aria-pressed={slot === v} onClick={() => onSlot(v)}>{l}</button>
          ))}
        </div>
      )}
      <div className="flex gap-1.5" role="group" aria-label="בבית או בחוץ">
        {([['all', 'הכל'], ['home', '🏠 בבית'], ['out', '🍴 בחוץ']] as const).map(([v, l]) => (
          <button key={v} className={`chip !min-h-[36px] !py-1 !px-3 text-sm ${where === v ? 'chip-on' : ''}`} aria-pressed={where === v} onClick={() => setWhere(v)}>{l}</button>
        ))}
      </div>
      <p className="text-xs muted">הערכים מחושבים מהמאגר לפי משקל של כל רכיב. אחרי ההוספה אפשר למחוק או לשנות פריט. במסעדה המנות משתנות — זו הערכה של מנה ממוצעת.</p>
      <ul className="space-y-2">
        {list.map(({ m, mac }) => (
          <li key={m.id} className="rounded-2xl bg-black/25 p-3">
            <div className="flex items-start gap-2">
              <span className="text-2xl">{m.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="font-bold">{m.he} {m.out && <span className="text-xs muted font-normal">· 🍴 בחוץ</span>}</div>
                <div className="text-xs muted">{m.items.map(([id, g]) => `${FOOD_BY_ID[id].he} ${g}ג׳`).join(' · ')}</div>
                <div className="text-sm mt-1"><b className="ltr text-amber-300">{r0(mac.kcal)}</b> קק״ל · 💪 <b className={`ltr ${mac.p >= 25 ? 'text-emerald-300' : ''}`}>{r0(mac.p)}</b> ג׳ חלבון · פחמ׳ <span className="ltr">{r0(mac.c)}</span> · שומן <span className="ltr">{r0(mac.f)}</span></div>
              </div>
              <button className={`btn !min-h-[44px] !py-2 ${added === m.id ? 'btn-ghost' : 'btn-primary'}`} onClick={() => onAdd(m)} disabled={added === m.id} aria-label={`הוסף ${m.he}`}>
                {added === m.id ? '✓ נוסף' : <Plus size={18} />}
              </button>
            </div>
          </li>
        ))}
        {!list.length && <li className="muted text-sm">אין רעיונות בקטגוריה הזו.</li>}
      </ul>
    </div>
  );
}
