import { Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NumField } from './ui';
import { FoodPicker } from './FoodPicker';
import { DISH_BY_ID, DISHES, PARTS, type Dish, type Group, type Part } from '../content/restaurant';
import { amountOf, draftTotal, forgotten, partMacros, readWords, type Amount, type Draft } from '../lib/builder';

const r0 = (n: number) => Math.round(n);
const SHOW = 9;
const LEVELS: [string, number][] = [['קצת', 0.5], ['רגיל', 1], ['הרבה', 1.6]];

/** The dish types, as big tappable tiles. */
export function DishTiles({ onPick }: { onPick: (d: Dish) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {DISHES.map((d) => (
        <button key={d.id} className="rounded-2xl well px-1 py-2.5 text-center min-h-[72px]" onClick={() => onPick(d)}>
          <span className="block text-2xl leading-none mb-1" aria-hidden>{d.icon}</span>
          <span className="block text-xs font-bold leading-tight">{d.he}</span>
        </button>
      ))}
    </div>
  );
}

/** Build a dish part by part: say it in words or tap, set how much of each, and see the total change as you go. */
export function BuildDish({ draft, onChange, onDone, onBack, doneLabel = 'המשך', backLabel = 'חזרה' }: {
  draft: Draft; onChange: (d: Draft) => void; onDone: () => void; onBack: () => void; doneLabel?: string; backLabel?: string;
}) {
  const dish = DISH_BY_ID[draft.dish];
  const [words, setWords] = useState('');
  const [heard, setHeard] = useState('');
  const [all, setAll] = useState<Record<string, boolean>>({});
  const [other, setOther] = useState(false);
  const sum = useMemo(() => draftTotal(draft), [draft]);
  const tip = forgotten(draft);

  const setPick = (key: string, a: Amount | null, one?: Group) => {
    const picks = { ...draft.picks };
    if (one && a) for (const id of one.parts) delete picks[`${one.id}:${id}`];
    if (a) picks[key] = a; else delete picks[key];
    onChange({ ...draft, picks });
  };
  const read = () => {
    const r = readWords(dish, words);
    if (!r.found) { setHeard('לא זיהיתי רכיבים במה שכתבתם. אפשר לסמן למטה.'); return; }
    onChange({ ...draft, picks: r.picks });
    setHeard(`סימנתי ${r.found} רכיבים. עברו למטה ובדקו שהכול נכון.`);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="block">
          <span className="text-sm font-bold">כתבו או הכתיבו, ואני אסמן</span>
          <textarea className="field mt-1 !min-h-[62px]" maxLength={300} value={words} onChange={(e) => { setWords(e.target.value); setHeard(''); }}
            placeholder={dish.id === 'burger' ? 'למשל: 240 גרם, צ׳דר מעושן, ריבת בצל, צ׳יפס ופחית קולה' : 'למשל: בלאפה, הרבה טחינה, בלי בצל, ופחית קולה'} />
        </label>
        {words.trim().length > 2 && <button className="btn btn-ghost w-full" onClick={read}>סמן לפי מה שכתבתי</button>}
        {heard && <p className="text-sm" role="status">{heard}</p>}
      </div>

      {dish.groups.map((g) => {
        const on = g.parts.filter((id) => draft.picks[`${g.id}:${id}`]);
        const open = all[g.id];
        const shown = open ? g.parts : g.parts.filter((id, i) => i < SHOW || on.includes(id));
        return (
          <section key={g.id} aria-label={g.he}>
            <div className="font-extrabold">{g.he}{g.one && <span className="muted font-normal text-xs"> · בוחרים אחד</span>}</div>
            {g.hint && <p className="text-xs muted">{g.hint}</p>}
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {shown.map((id) => {
                const key = `${g.id}:${id}`, is = !!draft.picks[key];
                return (
                  <button key={id} className={`chip !min-h-[40px] !py-1 !px-3 text-sm ${is ? 'chip-on' : ''}`} aria-pressed={is}
                    onClick={() => setPick(key, is ? null : amountOf(PARTS[id]), g.one ? g : undefined)}>{PARTS[id].he}</button>
                );
              })}
              {g.parts.length > shown.length && <button className="chip !min-h-[40px] !py-1 !px-3 text-sm muted" onClick={() => setAll((a) => ({ ...a, [g.id]: true }))}>עוד {g.parts.length - shown.length}…</button>}
            </div>
            {on.length > 0 && (
              <ul className="space-y-1.5 mt-2">
                {on.map((id) => <AmountRow key={id} part={PARTS[id]} a={draft.picks[`${g.id}:${id}`]} set={(a) => setPick(`${g.id}:${id}`, a)} />)}
              </ul>
            )}
          </section>
        );
      })}

      <section aria-label="משהו שלא ברשימה" className="space-y-1.5">
        {draft.extras.map((x, i) => (
          <div key={i} className="rounded-2xl well px-3 py-2 flex items-center gap-2">
            <span className="flex-1 min-w-0 truncate font-semibold">{x.name}</span>
            <input className="field !w-20 text-center !py-1" dir="ltr" inputMode="numeric" type="number" min={1} value={x.g || ''} aria-label={`גרמים של ${x.name}`}
              onChange={(e) => onChange({ ...draft, extras: draft.extras.map((y, j) => (j === i ? { ...y, g: Math.min(2000, Math.max(0, Number(e.target.value))) } : y)) })} />
            <span className="text-xs muted">ג׳</span>
            <button className="p-1.5 muted" aria-label={`הסר ${x.name}`} onClick={() => onChange({ ...draft, extras: draft.extras.filter((_, j) => j !== i) })}><X size={16} /></button>
          </div>
        ))}
        {other
          ? <FoodPicker label="חפש רכיב שלא ברשימה" placeholder="חפשו בכל מאגר המזון…" onPick={(f) => { onChange({ ...draft, extras: [...draft.extras, { name: f.he, per100: f.per100, g: f.unit?.g ?? 50, foodId: f.id }] }); setOther(false); }} />
          : <button className="btn btn-ghost w-full" onClick={() => setOther(true)}><Plus size={18} /> משהו שלא ברשימה</button>}
      </section>

      <div className="sticky -mx-4 px-4 pt-2 space-y-1.5 z-10" style={{ bottom: '-2rem', paddingBottom: '1.6rem', background: 'var(--card-solid)', borderTop: '1px solid var(--border)' }}>
        <div className="flex items-baseline justify-center gap-3" role="status" aria-live="polite">
          <span><b className="text-xl ltr">{r0(sum.kcal).toLocaleString('en-US')}</b> קק״ל</span>
          <span className="text-sm">חלבון <b className="ltr">{r0(sum.p)}</b></span>
          <span className="text-sm muted">פחמ׳ <span className="ltr">{r0(sum.c)}</span> · שומן <span className="ltr">{r0(sum.f)}</span></span>
        </div>
        <button className="btn btn-primary w-full text-lg" disabled={sum.kcal <= 0} onClick={onDone}>{doneLabel}</button>
      </div>
      {tip && <p className="text-xs muted">💡 {tip}</p>}
      <button className="text-sm muted underline w-full min-h-[36px]" onClick={onBack}>{backLabel}</button>
    </div>
  );
}

function AmountRow({ part, a, set }: { part: Part; a: Amount; set: (a: Amount | null) => void }) {
  const [exact, setExact] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  // bring the chosen size into view inside its strip (the page itself doesn't move)
  useEffect(() => { const s = strip.current, el = s?.querySelector<HTMLElement>('.chip-on'); if (s && el) s.scrollLeft = el.offsetLeft - s.clientWidth / 2 + el.offsetWidth / 2; }, [a.g]);
  const counted = !!(part.u || part.sizes);
  const step = part.u && !part.sizes && a.n <= 1 ? 0.5 : 1;
  const grams = a.g * a.n;
  const custom = part.sizes && !part.sizes.some(([, g]) => g === a.g);
  return (
    <li className="rounded-2xl well px-3 py-2 space-y-1.5">
      <div className="flex items-center gap-2">
        <button className="flex-1 min-w-0 text-right" onClick={() => setExact(!exact)} aria-expanded={exact} aria-label={`כמות מדויקת של ${part.he}`}>
          <div className="font-semibold text-sm leading-tight">{part.he}</div>
          <div className="text-xs muted"><span className="ltr">{r0(grams)}</span> {part.id && isDrink(part) ? 'מ״ל' : 'ג׳'} · <span className="ltr">{r0(partMacros(part, a).kcal)}</span> קק״ל · <u>גרמים</u></div>
        </button>
        {counted ? (
          <div className="flex items-center gap-1 shrink-0">
            <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`פחות ${part.he}`} onClick={() => set(a.n - step > 0 ? { ...a, n: a.n - step } : null)}><Minus size={16} /></button>
            <b className="w-7 text-center">{a.n === 0.5 ? 'חצי' : <span className="ltr">{a.n}</span>}</b>
            <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`עוד ${part.he}`} onClick={() => set({ ...a, n: Math.min(40, a.n + (a.n < 1 ? 0.5 : 1)) })}><Plus size={16} /></button>
          </div>
        ) : (
          <div className="flex gap-1 shrink-0" role="group" aria-label={`כמה ${part.he}`}>
            {LEVELS.map(([l, k]) => { const g = Math.max(1, Math.round(part.g * k)); return <button key={l} className={`chip !min-h-[36px] !py-0.5 !px-2.5 text-xs ${a.g === g ? 'chip-on' : ''}`} aria-pressed={a.g === g} onClick={() => set({ g, n: 1 })}>{l}</button>; })}
          </div>
        )}
      </div>
      {part.sizes && (
        <div ref={strip} className="relative flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label={`גודל של ${part.he}`}>
          {custom && <span className="chip chip-on shrink-0 !min-h-[36px] !py-0.5 !px-2.5 text-xs grid place-items-center"><span><span className="ltr">{a.g}</span> ג׳</span></span>}
          {part.sizes.map(([l, g]) => <button key={l} className={`chip shrink-0 !min-h-[36px] !py-0.5 !px-2.5 text-xs ${a.g === g ? 'chip-on' : ''}`} aria-pressed={a.g === g} onClick={() => set({ ...a, g })}>{l}</button>)}
        </div>
      )}
      {exact && <NumField label={part.raw ? 'כמה גרם? (המשקל בתפריט, לפני צלייה)' : part.u ? `כמה גרם כל ${part.u}?` : 'כמה גרם בדיוק?'} step={10} value={a.g} onChange={(g) => g && g > 0 && set({ ...a, g: Math.min(2000, g) })} />}
    </li>
  );
}
const DRINK_IDS = new Set(DISH_BY_ID.burger.groups.find((g) => g.line === 'drink')!.parts);
const isDrink = (p: Part) => DRINK_IDS.has(p.id);
