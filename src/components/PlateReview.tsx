import { Minus, Pencil, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Chips, NumField } from './ui';
import { FoodPicker } from './FoodPicker';
import { portion } from '../engine/nutrition';
import type { FoodItem } from '../content/foods';
import type { MealId } from '../data/db';
import { addEntry, MEALS, mealNow } from '../lib/nutri';
import { applyAnswers, scaleItem, totals, type PlateItem, type PlateResult, aiLeftText, useAiLeft, swapItem, swapToAlt, per100Of, fixFor, rememberFix, type PlateFix } from '../lib/foodAI';

const r0 = (n: number) => Math.round(n);

export interface PlateReviewProps {
  res: PlateResult; date: string;
  /** Emoji in front of each logged line, so the diary shows where it came from (📸 photo, 🍽️ restaurant). */
  prefix: string;
  busy?: boolean;
  onReanalyze?: (hint: string) => void;
  fixLabel?: string; fixPlaceholder?: string; fixInvite?: string;
  onRetake?: () => void; retakeLabel?: string;
  onSaved: () => void;
  /** Extra text under the totals (e.g. "estimated from the menu, before the AI refined it"). */
  footnote?: string;
  disclaimer?: string;
}

/** The editable result of an AI estimate: answer its questions, fix what each item is, exact grams, add what it missed, log it. */
export function PlateReview({ res, date, prefix, busy, onReanalyze, fixLabel = 'מה באמת יש בצלחת?', fixPlaceholder = 'למשל: זה קינואה ולא אורז, חצי מנה, והעוף מטוגן', fixInvite = 'כתוב במילים מה יש בצלחת ואנתח מחדש', onRetake, retakeLabel = 'צלם מחדש', onSaved, footnote, disclaimer = 'הערכה של AI, לא שקילה. אינו ייעוץ תזונתי.' }: PlateReviewProps) {
  const aiLeft = useAiLeft();
  const [answers, setAnswers] = useState<number[]>(() => res.questions.map(() => -1));
  const [adj, setAdj] = useState<Record<string, number>>({});
  // the user's corrections: what an item really is (by index), components the AI missed, which row is open
  const [over, setOver] = useState<Record<number, PlateItem>>({});
  const [added, setAdded] = useState<PlateItem[]>([]);
  // what this meal will teach for next time — only written when it is saved, so a fix that was undone teaches nothing
  const [taught, setTaught] = useState<Record<number, PlateFix>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [fixOpen, setFixOpen] = useState(false);
  const [fixText, setFixText] = useState('');
  const [meal, setMeal] = useState<MealId>(mealNow());
  const [saved, setSaved] = useState(false);

  // base items with the user's swaps → the answers' scaling → each row's own amount; added components keep their own key
  const nBase = res.items.length;
  const items = useMemo(() => {
    const fixed = { ...res, items: res.items.map((it, i) => over[i] ?? it) };
    const rows: (PlateItem & { k: string; i: number; orig?: PlateItem; adjK: number })[] = [
      ...applyAnswers(fixed, answers).map((it, i) => ({ ...it, k: String(i), i, orig: i < nBase ? res.items[i] : undefined, adjK: adj[String(i)] ?? 1 })),
      ...added.map((it, j) => ({ ...it, k: `a${j}`, i: -1, adjK: adj[`a${j}`] ?? 1 })),
    ];
    return rows.filter((r) => r.adjK !== 0).map((r) => ({ ...scaleItem(r, r.adjK), k: r.k, i: r.i, orig: r.orig, adjK: r.adjK, base: r }));
  }, [res, answers, adj, over, added, nBase]);

  /** Replace what row k is. For an AI item the fix is also remembered under the AI's name, so the same mistake is fixed in one tap next time. */
  const swap = (k: string, make: (it: PlateItem) => PlateItem, learn?: PlateFix) => {
    if (k.startsWith('a')) { const j = +k.slice(1); setAdded((a) => a.map((x, n) => (n === j ? make(x) : x))); }
    else {
      const i = +k;
      if (i >= nBase) return;
      setOver((o) => ({ ...o, [i]: make(res.items[i]) }));
      setTaught((t) => { const n = { ...t }; if (learn) n[i] = learn; else delete n[i]; return n; });
    }
    setEditing(null);
  };
  const swapToFood = (k: string, f: FoodItem) => swap(k, (it) => swapItem(it, f.he, f.per100, f.id), { name: f.he, per100: f.per100, foodId: f.id });
  const undoSwap = (i: number) => {
    setOver((o) => { const n = { ...o }; delete n[i]; return n; });
    setTaught((t) => { const n = { ...t }; delete n[i]; return n; });
  };
  /** Exact grams for a row: whatever the answers did, this row now weighs exactly g. */
  const setGrams = (k: string, baseGrams: number, g: number | undefined) => {
    if (!g || g <= 0 || baseGrams <= 0) return;
    setAdj((a) => ({ ...a, [k]: Math.min(20, g / baseGrams) }));
  };
  const addFood = (f: FoodItem) => {
    const g = f.unit?.g ?? 100;
    const m = portion(f.per100, g);
    setAdded((a) => [...a, { name: f.he, grams: g, kcal: m.kcal, p: m.p, c: m.c, f: m.f, foodId: f.id, confidence: 'high' }]);
    setAdding(false);
  };
  const sum = totals(items);
  const lowConf = res.items.some((x) => x.confidence === 'low');

  const save = async () => {
    for (const [i, fix] of Object.entries(taught)) if (over[+i] && res.items[+i] && adj[i] !== 0) rememberFix(res.items[+i].name, fix);
    for (const it of items) {
      await addEntry({ date, meal, name: `${prefix} ${it.name}`, grams: it.grams, macros: { kcal: it.kcal, p: it.p, c: it.c, f: it.f }, ...(it.foodId ? { foodId: it.foodId } : {}) });
    }
    setSaved(true);
    setTimeout(onSaved, 900);
  };

  return (
    <>
                {res.questions.map((q, qi) => (
                  <div key={qi} className="rounded-2xl well p-3">
                    <div className="font-bold mb-2">{q.q}</div>
                    <Chips value={answers[qi] >= 0 ? answers[qi] : 0} onChange={(v) => setAnswers((a) => a.map((x, j) => (j === qi ? v : x)))}
                      options={q.options.map((o, oi) => ({ v: oi, l: <>{o.label}{answers[qi] < 0 && oi === 0 ? <span className="muted text-xs"> (ניחוש)</span> : null}</> }))} />
                  </div>
                ))}

                <div className="section-title !mb-1">מה זיהיתי <span className="muted font-normal text-xs">· לחץ על רכיב כדי לתקן</span></div>
                <ul className="space-y-1.5">
                  {items.map((it) => {
                    const open = editing === it.k;
                    const learned = it.orig && !over[it.i] ? fixFor(it.orig.name) : null;
                    const alts = !over[it.i] ? (it.base.alts ?? []) : [];
                    const baseGrams = it.adjK ? it.grams / it.adjK : 0;
                    return (
                      <li key={it.k} className="rounded-2xl well">
                        <div className="flex items-center gap-2 px-3 py-2">
                          <button className="flex-1 min-w-0 text-right" onClick={() => { setEditing(open ? null : it.k); setAdding(false); }} aria-expanded={open} aria-label={`תקן ${it.name}`}>
                            <div className="truncate font-semibold flex items-center gap-1.5">{it.name} <Pencil size={13} className="muted shrink-0" aria-hidden />{over[it.i] && <span className="text-[11px] text-emerald-300 font-normal">תוקן</span>}</div>
                            <div className="text-xs muted">{it.grams > 0 ? <><span className="ltr">{it.grams}</span> ג׳ · </> : null}<span className="ltr">{r0(it.kcal)}</span> קק״ל · חלבון <span className="ltr">{it.p}</span> ג׳</div>
                          </button>
                          <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`פחות ${it.name}`} onClick={() => setAdj((a) => ({ ...a, [it.k]: Math.max(0.25, (a[it.k] ?? 1) - 0.25) }))}><Minus size={16} /></button>
                          <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`יותר ${it.name}`} onClick={() => setAdj((a) => ({ ...a, [it.k]: Math.min(4, (a[it.k] ?? 1) + 0.25) }))}><Plus size={16} /></button>
                          <button className="p-1.5 muted" aria-label={`הסר ${it.name}`} onClick={() => { setAdj((a) => ({ ...a, [it.k]: 0 })); if (open) setEditing(null); }}><X size={16} /></button>
                        </div>
                        {learned && !open && (
                          <button className="w-full text-right text-sm px-3 pb-2 text-amber-300" onClick={() => swap(it.k, (x) => swapItem(x, learned.name, learned.per100, learned.foodId), learned)}>
                            ⭐ בפעם הקודמת תיקנת ל<b>{learned.name}</b> — <u>החלף</u>
                          </button>
                        )}
                        {open && (
                          <div className="px-3 pb-3 space-y-3 border-t border-white/10 pt-3">
                            {it.grams > 0 && <NumField label="כמה גרם בדיוק?" step={10} value={it.grams} onChange={(g) => setGrams(it.k, baseGrams, g)} />}
                            {(learned || alts.length > 0) && (
                              <div>
                                <div className="text-sm muted mb-1.5">זה בעצם…</div>
                                <div className="flex gap-1.5 flex-wrap">
                                  {learned && <button className="chip chip-on" onClick={() => swap(it.k, (x) => swapItem(x, learned.name, learned.per100, learned.foodId), learned)}>⭐ {learned.name}</button>}
                                  {alts.map((a) => (
                                    <button key={a.name} className="chip" onClick={() => swap(it.k, (x) => swapToAlt(x, a), it.grams > 0 && it.base.grams > 0 ? { name: a.name, per100: per100Of({ ...a, grams: it.base.grams })! } : undefined)}>{a.name} <span className="muted text-xs ltr">{Math.round(a.kcal * it.adjK)}</span></button>
                                  ))}
                                </div>
                              </div>
                            )}
                            {(it.i < nBase || it.k.startsWith('a')) && it.grams > 0 && (
                              <FoodPicker label={`החלף את ${it.name} במזון אחר`} placeholder="משהו אחר? חפש: קינואה, פתיתים…" autoFocus={!alts.length && !learned} onPick={(f) => swapToFood(it.k, f)} />
                            )}
                            {over[it.i] && <button className="text-sm muted underline" onClick={() => { undoSwap(it.i); setEditing(null); }}>בטל את התיקון ({res.items[it.i]?.name})</button>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {adding ? (
                  <div className="rounded-2xl well p-3 space-y-2">
                    <div className="flex items-center"><b className="flex-1">מה עוד היה בצלחת?</b><button className="p-1.5 muted" aria-label="סגור" onClick={() => setAdding(false)}><X size={16} /></button></div>
                    <FoodPicker label="הוסף רכיב שפספסתי" placeholder="למשל: טחינה, לחם, שמן…" onPick={addFood} />
                  </div>
                ) : (
                  <button className="btn btn-ghost w-full" onClick={() => { setAdding(true); setEditing(null); }}><Plus size={18} /> הוסף רכיב שפספסתי</button>
                )}

                <div className="grid grid-cols-4 gap-2 text-center">
                  {([['קק״ל', sum.kcal], ['חלבון', sum.p], ['פחמ׳', sum.c], ['שומן', sum.f]] as const).map(([l, v]) => (
                    <div key={l} className="rounded-2xl well p-2"><div className="text-lg font-black ltr">{r0(v)}</div><div className="text-xs muted">{l}</div></div>
                  ))}
                </div>
                {lowConf && <p className="text-xs muted">חלק מהכמויות הן ניחוש — לחץ על רכיב כדי לכתוב גרמים מדויקים.</p>}
                {footnote && <p className="text-xs muted">{footnote}</p>}
                {onReanalyze && <div className="rounded-2xl border border-white/10 p-3 space-y-2">
                  {fixOpen ? (
                    <>
                      <label className="block">
                        <span className="font-bold">{fixLabel}</span>
                        <textarea className="field mt-1.5 !min-h-[76px]" maxLength={200} value={fixText} onChange={(e) => setFixText(e.target.value)} placeholder={fixPlaceholder} />
                      </label>
                      <button className="btn btn-primary w-full" disabled={busy || fixText.trim().length < 3 || aiLeft <= 0} onClick={() => onReanalyze?.(fixText.trim())}>{busy ? 'מנתח מחדש…' : 'נתח שוב לפי מה שכתבתי'}</button>
                      <p className="text-[11px] muted">ניתוח חוזר משתמש בצילום אחד מהמכסה היומית ({aiLeftText(aiLeft)}). תיקונים קטנים עדיף לעשות בלחיצה על הרכיב — זה חינם.</p>
                    </>
                  ) : (
                    <button className="w-full text-right text-sm" onClick={() => setFixOpen(true)}>🗣️ <b>טעה בזיהוי?</b> <span className="muted">{fixInvite}</span></button>
                  )}
                </div>}
                {res.note && <p className="text-sm">💡 {res.note}</p>}

                <Chips value={meal} onChange={setMeal} options={MEALS.map((m) => ({ v: m.id, l: `${m.icon} ${m.he}` }))} />
                <button className="btn btn-primary w-full text-lg" disabled={!items.length || saved} onClick={save}>{saved ? '✅ נוסף ליומן' : `הוסף ליומן (${r0(sum.kcal)} קק״ל)`}</button>
                {onRetake && <button className="text-sm muted underline w-full min-h-[40px]" onClick={onRetake}>{retakeLabel}</button>}
                <p className="text-[11px] muted text-center">{disclaimer}</p>
    </>
  );
}
