import { Flame, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isLiquid, type FoodItem } from '../content/foods';
import { db, type FoodEntry, type MealId } from '../data/db';
import { portion, type Macros } from '../engine/nutrition';
import { MEALS, r0, r1, useAllFoods } from '../lib/nutri';
import { atOn, clockOf } from '../engine/timing';
import { NumField, Sheet } from './ui';
import { FoodPicker } from './FoodPicker';
import { Counter } from './PieceCount';
import { countText, pieceOf } from '../lib/pieces';

/** Macros for a logged entry at a new amount: from the food itself when we still have it, otherwise scaled from what was logged. */
export function rescale(entry: Pick<FoodEntry, 'grams' | 'macros'>, grams: number, food?: Pick<FoodItem, 'per100'> | null): Macros {
  if (food) return portion(food.per100, grams);
  if (entry.grams <= 0) return entry.macros;
  const k = grams / entry.grams;
  const r = (v: number) => Math.round(v * k * 10) / 10;
  return { kcal: Math.round(entry.macros.kcal * k), p: r(entry.macros.p), c: r(entry.macros.c), f: r(entry.macros.f) };
}

/** Pencil sheet: change the amount, move to another meal, or delete a food that was already logged. */
export function EditFoodEntry({ entry, onClose }: { entry: FoodEntry | null; onClose: () => void }) {
  const foods = useAllFoods();
  const found = useMemo(() => (entry?.foodId ? foods.find((f) => f.id === entry.foodId) ?? null : null), [foods, entry?.foodId]);
  // "this is really something else": the entry becomes that food, its values from the food list
  const [swapTo, setSwapTo] = useState<FoodItem | null>(null);
  const [picking, setPicking] = useState(false);
  const food = swapTo ?? found;
  const [meal, setMeal] = useState<MealId>('breakfast');
  const [grams, setGrams] = useState<number | undefined>(0);
  const [quick, setQuick] = useState<Macros>({ kcal: 0, p: 0, c: 0, f: 0 });
  const [name, setName] = useState('');
  const [time, setTime] = useState('');
  const [counted, setCounted] = useState(false);
  useEffect(() => {
    if (!entry) return;
    setMeal(entry.meal); setGrams(entry.grams); setQuick(entry.macros); setName(entry.name); setTime(clockOf(entry.at)); setSwapTo(null); setPicking(false); setCounted(false);
  }, [entry]);
  if (!entry) return null;
  const byWeight = entry.grams > 0 || !!swapTo;
  const unit = food && isLiquid(food) ? 'מ״ל' : 'גרם';
  // logged by count, or a product that can be counted: change it in cookies, not in grams
  const piece = food && (food.barcode || food.piece) ? pieceOf(food) : null;
  // the unit weight it was logged with (a "large" cookie stays large)
  const n0 = entry.amt && !swapTo ? (/^חצי /.test(entry.amt) ? 0.5 : Number(entry.amt.match(/^[\d.]+/)?.[0] ?? 1)) : 0;
  const each = piece ? (n0 > 0 ? { ...piece, g: entry.grams / n0 } : piece) : null;
  const count = each && each.g > 0 ? Math.round(((grams ?? 0) / each.g) * 100) / 100 : 0;
  const m = byWeight ? rescale(entry, grams ?? 0, food) : quick;
  const changed = !!swapTo || time !== clockOf(entry.at) || meal !== entry.meal || name.trim() !== entry.name || (byWeight ? grams !== entry.grams : JSON.stringify(quick) !== JSON.stringify(entry.macros));
  const save = async () => {
    await db.food.update(entry.id, { meal, at: time && time !== clockOf(entry.at) ? atOn(entry.date, time) : entry.at, name: name.trim() || entry.name, grams: byWeight ? grams ?? entry.grams : 0, macros: m, ...(byWeight ? { amt: each && (entry.amt || counted) && Math.abs(count * 2 - Math.round(count * 2)) < 0.02 ? countText(count, each) : undefined } : {}), ...(swapTo ? { foodId: swapTo.id } : {}) });
    onClose();
  };
  const remove = async () => { await db.food.delete(entry.id); onClose(); };
  const setQ = (k: keyof Macros) => (v: number | undefined) => setQuick((q) => ({ ...q, [k]: v ?? 0 }));
  return (
    <Sheet open onClose={onClose} title="עריכת מה שאכלת">
      <div className="space-y-4">
        <label className="block">
          <span className="text-sm muted">שם</span>
          <input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {picking ? (
          <div className="rounded-2xl well p-3 space-y-2">
            <b>מה זה היה בעצם?</b>
            <FoodPicker label="החלף במזון אחר" placeholder="חפש: קינואה, פתיתים, טונה…" onPick={(f) => {
              setSwapTo(f); setPicking(false);
              setName(entry.name.startsWith('📸') ? `📸 ${f.he}` : f.he);
              if (!(entry.grams > 0)) setGrams(f.unit?.g ?? 100);
            }} />
            <button className="text-sm muted underline" onClick={() => setPicking(false)}>ביטול</button>
          </div>
        ) : (
          <div className="text-sm">
            <button className="underline text-right min-h-[40px]" onClick={() => setPicking(true)}>🔄 זה היה משהו אחר? החלף במזון מהרשימה</button>
            {swapTo && <div className="text-emerald-300">✓ יוחלף ל{swapTo.he} כשתשמור</div>}
          </div>
        )}
        <div>
          <div className="text-sm muted mb-1.5">באיזו ארוחה?</div>
          <div className="flex gap-1.5 flex-wrap" role="group" aria-label="העבר לארוחה">
            {MEALS.map((x) => (
              <button key={x.id} className={`chip !min-h-[40px] !py-1.5 text-sm ${meal === x.id ? 'chip-on' : ''}`} aria-pressed={meal === x.id} onClick={() => setMeal(x.id)}>{x.icon} {x.he}</button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span aria-hidden>🕐</span><span className="muted">מתי אכלת?</span>
          <input type="time" className="field !min-h-[40px] !py-1 !w-auto text-center ltr" value={time} onChange={(e) => setTime(e.target.value)} aria-label="שעת האכילה" />
        </label>
        {byWeight ? (
          <>
            {each && <Counter value={count} piece={each} onChange={(v) => { setCounted(true); setGrams(Math.round(v * each.g * 10) / 10); }} />}
            <NumField label={`כמה ${unit}?`} step={10} value={grams} onChange={setGrams} />
            <div className="flex gap-2 flex-wrap">
              {[0.5, 1.5, 2].map((k) => (
                <button key={k} className="chip" aria-label={`פי ${k} מהכמות`} onClick={() => setGrams(Math.round(entry.grams * k))}><span className="ltr">×{k}</span></button>
              ))}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <NumField label="קלוריות" step={10} value={quick.kcal} onChange={setQ('kcal')} />
            <NumField label="חלבון (ג׳)" step={1} value={quick.p} onChange={setQ('p')} />
            <NumField label="פחמימות (ג׳)" step={1} value={quick.c} onChange={setQ('c')} />
            <NumField label="שומן (ג׳)" step={1} value={quick.f} onChange={setQ('f')} />
          </div>
        )}
        <div className="rounded-2xl bg-black/25 p-3 text-center">
          <div className="text-3xl font-black text-amber-300 ltr flex items-center justify-center gap-1"><Flame size={22} className="text-orange-400" />{r0(m.kcal)}</div>
          <div className="flex justify-center gap-4 mt-1 text-sm"><span>חלבון <b className="ltr">{r1(m.p)}</b></span><span>פחמ׳ <b className="ltr">{r1(m.c)}</b></span><span>שומן <b className="ltr">{r1(m.f)}</b></span></div>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1 text-lg" disabled={!changed || (byWeight && !grams)} onClick={save}>שמור שינויים ✓</button>
          <button className="btn btn-ghost !px-3" onClick={remove} aria-label={`מחק ${entry.name}`}><Trash2 size={18} /> מחק</button>
        </div>
      </div>
    </Sheet>
  );
}
