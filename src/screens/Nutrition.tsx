import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AddFood } from '../components/AddFood';
import { LineChart } from '../components/LineChart';
import { Sheet } from '../components/ui';
import { db, type MealId } from '../data/db';
import { dayKey, GLASS_ML, GOAL_HE, movingAvg, portion, rateRange, streak, suggestAdjust, waterTarget, weeklyRate, weeksToTarget } from '../engine/nutrition';
import { FOOD_BY_ID } from '../content/foods';
import { ideaMacros, MEAL_IDEAS } from '../content/meals';
import { addEntry, MEALS, mealNow, r0, r1, targetsFor, toggleCreatine, useDay } from '../lib/nutri';
import { fmtDate, uid, useApp } from '../lib/store';

function Ring({ value, max }: { value: number; max: number }) {
  const r = 52; const C = 2 * Math.PI * r;
  const pct = Math.min(1, value / Math.max(1, max));
  const over = value > max * 1.05;
  return (
    <svg viewBox="0 0 120 120" width="130" height="130" role="img" aria-label={`${r0(value)} מתוך ${max} קלוריות`}>
      <defs><linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd25a" /><stop offset="1" stopColor="#ff9a0a" /></linearGradient></defs>
      <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="11" />
      <circle cx="60" cy="60" r={r} fill="none" stroke={over ? '#f87171' : 'url(#ring)'} strokeWidth="11" strokeLinecap="round"
        strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 60 60)" />
      <text x="60" y="58" textAnchor="middle" fontSize="24" fontWeight="900" fill="#fff3c2">{r0(value)}</text>
      <text x="60" y="78" textAnchor="middle" fontSize="11" fill="#aab5d8">מתוך {max}</text>
    </svg>
  );
}

function MacroBar({ label, v, t, color }: { label: string; v: number; t: number; color?: string }) {
  return (
    <div className="text-sm">
      <div className="flex justify-between"><span>{label}</span><span className="ltr muted">{r0(v)}/{t} ג׳</span></div>
      <div className="bar mt-1"><i style={{ width: `${Math.min(100, (v / Math.max(1, t)) * 100)}%`, background: color }} /></div>
    </div>
  );
}

export function Nutrition() {
  const { profile, saveProfile } = useApp();
  const [date, setDate] = useState(dayKey());
  const [adding, setAdding] = useState<MealId | null>(null);
  const [saveMeal, setSaveMeal] = useState<MealId | null>(null);
  const [mealName, setMealName] = useState('');
  const [w, setW] = useState('');
  const { entries, total, creatine } = useDay(date);
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? [];
  const creatineDays = useLiveQuery(() => db.creatine.toArray(), []) ?? [];
  const water = useLiveQuery(() => db.water.get(date), [date]);
  const waterDays = useLiveQuery(() => db.water.toArray(), []) ?? [];
  const [ideas, setIdeas] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const { sessions } = useApp();
  if (!profile) return null;

  const t = targetsFor(profile);
  const isToday = date === dayKey();
  const shift = (d: number) => setDate(dayKey(new Date(`${date}T12:00:00`).getTime() + d * 864e5));
  const creatineG = profile.creatineG ?? 5;
  const cStreak = streak(creatineDays.map((x) => x.date));

  const trainedOn = sessions.some((x) => dayKey(x.start) === date);
  const wTarget = waterTarget(todayKg(), trainedOn);
  const ml = water?.ml ?? 0;
  const setWater = (v: number) => db.water.put({ date, ml: Math.max(0, v) });
  const wStreak = streak(waterDays.filter((x) => x.ml >= waterTarget(profile.weightKg, false)).map((x) => x.date));
  function todayKg() { return weights.find((x) => x.date === date)?.kg ?? profile!.weightKg; }

  const addIdea = async (id: string) => {
    const idea = MEAL_IDEAS.find((m) => m.id === id)!;
    // eating it now → the current meal; logging another day → the meal it is meant for
    const meal: MealId = isToday ? mealNow() : idea.when === 'breakfast' ? 'breakfast' : idea.when === 'snack' ? 'snacks' : 'lunch';
    for (const [fid, g] of idea.items) {
      const f = FOOD_BY_ID[fid];
      await addEntry({ date, meal, name: f.he, grams: g, macros: portion(f.per100, g), foodId: fid });
    }
    setAdded(id);
  };
  const leftP = Math.max(0, t.p - total.p);

  const rate = weeklyRate(weights);
  const goal = profile.goal ?? 'bulk';
  const [rLo, rHi] = rateRange(goal);
  const sugg = suggestAdjust(rate, goal);
  const tgtKg = profile.targetKg && profile.targetKg > 30 ? profile.targetKg : null;
  const curKg = movingAvg(weights).slice(-1)[0]?.avg ?? profile.weightKg;
  const eta = tgtKg ? weeksToTarget(curKg, tgtKg, rate) : null;
  const sgn = (x: number) => `${x > 0 ? '+' : ''}${x}`;
  const showSugg = sugg && (!profile.lastCheckin || Date.now() - profile.lastCheckin > 6 * 864e5);
  const trend = movingAvg(weights).slice(-30).map((x) => ({ x: new Date(`${x.date}T12:00:00`).getTime(), y: x.avg }));
  const todayW = weights.find((x) => x.date === date);

  const logWeight = async () => {
    const kg = Number(w);
    if (!(kg > 25 && kg < 300)) return;
    await db.weights.put({ date, kg });
    if (isToday) await saveProfile({ ...profile, weightKg: kg });
    setW('');
  };

  const doSaveMeal = async () => {
    if (!saveMeal) return;
    const items = entries.filter((e) => e.meal === saveMeal).map(({ name, grams, macros, foodId }) => ({ name, grams, macros, foodId }));
    await db.savedMeals.put({ id: uid(), name: mealName.trim() || MEALS.find((m) => m.id === saveMeal)!.he, items });
    setSaveMeal(null);
    setMealName('');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button className="btn btn-ghost !min-h-0 !p-2" onClick={() => shift(-1)} aria-label="יום קודם"><ChevronRight size={20} /></button>
        <h1 className="text-xl font-extrabold">{isToday ? 'תזונה · היום' : fmtDate(new Date(`${date}T12:00:00`).getTime(), { weekday: 'long', day: 'numeric', month: 'numeric' })}</h1>
        <button className="btn btn-ghost !min-h-0 !p-2" onClick={() => shift(1)} disabled={isToday} aria-label="יום הבא"><ChevronLeft size={20} /></button>
      </div>

      <section className="card p-4">
        <div className="flex items-center gap-4">
          <Ring value={total.kcal} max={t.kcal} />
          <div className="flex-1 space-y-2.5">
            <MacroBar label="💪 חלבון" v={total.p} t={t.p} color={total.p >= t.p ? 'linear-gradient(90deg,#10b981,#34d399)' : undefined} />
            <MacroBar label="פחמימות" v={total.c} t={t.c} color="linear-gradient(90deg,#7c3aed,#a78bfa)" />
            <MacroBar label="שומן" v={total.f} t={t.f} color="linear-gradient(90deg,#0891b2,#22d3ee)" />
          </div>
        </div>
        <p className="text-sm text-center mt-2">
          {total.kcal < t.kcal ? <>נשארו <b className="text-amber-300 ltr">{r0(t.kcal - total.kcal)}</b> קק״ל ו-<b className="ltr">{Math.max(0, r0(t.p - total.p))}</b> ג׳ חלבון</> : <>הגעת ליעד הקלורי היום 🎯</>}
        </p>
      </section>

      {MEALS.map((m) => {
        const list = entries.filter((e) => e.meal === m.id);
        const kcal = list.reduce((a, e) => a + e.macros.kcal, 0);
        const p = list.reduce((a, e) => a + e.macros.p, 0);
        return (
          <section key={m.id} className="card p-4">
            <div className="flex items-center gap-2">
              <div className="flex-1"><b>{m.icon} {m.he}</b> <span className="text-sm muted">· <span className="ltr">{r0(kcal)}</span> קק״ל · חלבון <span className="ltr">{r0(p)}</span></span></div>
              {list.length > 0 && <button className="btn btn-ghost !min-h-0 !p-2" onClick={() => setSaveMeal(m.id)} aria-label={`שמור את ${m.he} כארוחה קבועה`}><Star size={16} /></button>}
              <button className="btn btn-primary !min-h-0 !p-2" onClick={() => setAdding(m.id)} aria-label={`הוסף ל${m.he}`}><Plus size={20} /></button>
            </div>
            {list.length > 0 && (
              <ul className="mt-2 divide-y divide-white/10">
                {list.map((e) => (
                  <li key={e.id} className="flex items-center gap-2 py-2">
                    <div className="flex-1 min-w-0">
                      <div className="truncate">{e.name}</div>
                      <div className="text-xs muted">{e.grams > 0 ? <><span className="ltr">{r0(e.grams)}</span> ג׳ · </> : '⚡ מהיר · '}חלבון <span className="ltr">{r1(e.macros.p)}</span></div>
                    </div>
                    <b className="ltr text-amber-300">{r0(e.macros.kcal)}</b>
                    <button className="p-2 muted" onClick={() => db.food.delete(e.id)} aria-label={`מחק ${e.name}`}><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <button className="card w-full p-4 text-right flex items-center gap-3" onClick={() => { setIdeas(true); setAdded(null); }}>
        <span className="text-3xl">💡</span>
        <span className="flex-1"><b>רעיונות לארוחות עשירות בחלבון</b><br /><span className="text-sm muted">{leftP > 0 ? <>חסרים לך עוד <b className="ltr">{r0(leftP)}</b> ג׳ חלבון היום — בחר ארוחה והיא תתווסף בלחיצה</> : 'הגעת ליעד החלבון היום 💪'}</span></span>
      </button>

      <section className="card p-4 flex items-center gap-3">
        <button className={`w-14 h-14 shrink-0 rounded-2xl grid place-items-center text-2xl border-2 ${creatine ? 'bg-emerald-500 border-emerald-300' : 'border-white/30 bg-white/5'}`}
          onClick={() => toggleCreatine(date, creatineG)} aria-pressed={!!creatine} aria-label="סמן קריאטין">{creatine ? '✓' : '💊'}</button>
        <div className="flex-1">
          <div className="font-bold">קריאטין <span className="ltr">{creatineG}</span> ג׳</div>
          <div className="text-sm muted">{creatine ? 'נלקח היום ✓' : 'לחץ כשלקחת'} · רצף: <b className="ltr">{cStreak}</b> ימים</div>
        </div>
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between mb-2">
          <b>💧 מים</b>
          <span className="text-sm muted"><span className="ltr">{+(ml / 1000).toFixed(2)}/{+(wTarget / 1000).toFixed(2)}</span> ליטר · רצף <b className="ltr">{wStreak}</b></span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="כוסות מים">
          {Array.from({ length: Math.max(wTarget / GLASS_ML, Math.ceil(ml / GLASS_ML)) }, (_, i) => {
            const full = i < Math.round(ml / GLASS_ML);
            return (
              <button key={i} className={`w-9 h-11 rounded-lg border-2 text-lg leading-none ${full ? 'bg-sky-500/80 border-sky-300' : 'border-white/25 bg-white/5'}`}
                onClick={() => setWater((full ? i : i + 1) * GLASS_ML)} aria-label={`${i + 1} כוסות`} aria-pressed={full}>{full ? '💧' : ''}</button>
            );
          })}
        </div>
        <div className="flex gap-2 mt-3">
          <button className="btn btn-primary flex-1 !min-h-[44px]" onClick={() => setWater(ml + GLASS_ML)}>+ כוס מים</button>
          <button className="btn btn-ghost !min-h-[44px]" onClick={() => setWater(ml + 500)}>+ חצי ליטר</button>
        </div>
        <p className="text-xs muted mt-2">{trainedOn ? 'יום אימון: היעד כולל עוד חצי ליטר.' : 'בערך 35 מ״ל לכל ק״ג משקל גוף.'} קריאטין עובד טוב יותר כשהגוף מספיק רטוב.</p>
      </section>

      <section className="card p-4 space-y-3">
        <div className="section-title">⚖️ משקל גוף</div>
        <div className="flex gap-2">
          <input className="field text-center text-lg font-bold" dir="ltr" inputMode="decimal" type="number" step={0.1}
            placeholder={todayW ? String(todayW.kg) : `${profile.weightKg}`} value={w} onChange={(e) => setW(e.target.value)} aria-label="משקל היום בק״ג" />
          <button className="btn btn-primary" onClick={logWeight} disabled={!w}>{todayW ? 'עדכן' : 'שמור'}</button>
        </div>
        <p className="text-xs muted">הכי מדויק: בבוקר, אחרי שירותים ולפני אוכל. המשקל קופץ מיום ליום — מסתכלים על ממוצע שבועי.</p>
        {trend.length > 1 && <LineChart points={trend} label="ממוצע 7 ימים (ק״ג)" />}
        <p className="text-sm">מטרה: <b>{GOAL_HE[goal]}</b> · קצב רצוי <span className="ltr">{sgn(rLo)} עד {sgn(rHi)}</span> ק״ג בשבוע</p>
        {rate !== null && <p className="text-sm">הקצב שלך: <b className="ltr">{sgn(rate)}</b> ק״ג בשבוע</p>}
        {tgtKg && (
          <p className="text-sm">🎯 משקל יעד <b className="ltr">{tgtKg}</b> ק״ג · {Math.abs(tgtKg - curKg) < 0.3 ? 'הגעת! 🎉 אפשר לעבור למטרת שמירה בהגדרות.'
            : <>נשארו <b className="ltr">{Math.abs(+(tgtKg - curKg).toFixed(1))}</b> ק״ג{eta ? <> · בקצב הנוכחי בערך <b className="ltr">{eta}</b> שבועות</> : rate !== null ? ' · בקצב הנוכחי לא מתקרבים — ראה ההצעה למטה' : ''}</>}</p>
        )}
        {showSugg && sugg && (
          <div className="rounded-2xl p-3 space-y-2" style={{ background: 'rgba(255,176,32,.12)', border: '2px solid #ffb020' }}>
            <p className="text-sm">{sugg.text}</p>
            <p className="font-bold">הצעה: {sugg.delta > 0 ? '+' : ''}<span className="ltr">{sugg.delta}</span> קק״ל ביום</p>
            <div className="flex gap-2">
              <button className="btn btn-primary flex-1 !min-h-[40px]" onClick={() => saveProfile({ ...profile, kcalAdjust: (profile.kcalAdjust ?? 0) + sugg.delta, lastCheckin: Date.now() })}>אשר</button>
              <button className="btn btn-ghost flex-1 !min-h-[40px]" onClick={() => saveProfile({ ...profile, lastCheckin: Date.now() })}>לא עכשיו</button>
            </div>
          </div>
        )}
      </section>

      <p className="text-[11px] muted text-center px-4">היעדים מחושבים לפי נוסחת Mifflin-St Jeor והמטרה שבחרת (מסה, שמירה או חיטוב — משנים בהגדרות). הערכים במאגר הם ממוצעים — למוצר ארוז, סרוק ברקוד או העתק מהתווית. אינו ייעוץ תזונתי.</p>

      <AddFood open={adding !== null} onClose={() => setAdding(null)} date={date} meal={adding ?? mealNow()} />

      <Sheet open={ideas} onClose={() => setIdeas(false)} title="ארוחות עשירות בחלבון">
        <p className="text-sm muted mb-3">כל הארוחות בנויות ממאגר המזון — אחרי ההוספה אפשר למחוק או לשנות פריט.</p>
        <ul className="space-y-2">
          {[...MEAL_IDEAS].map((m) => ({ m, mac: ideaMacros(m) }))
            .sort((a, b) => Math.abs(a.mac.p - leftP) - Math.abs(b.mac.p - leftP))
            .map(({ m, mac }) => (
              <li key={m.id} className="rounded-2xl bg-black/25 p-3">
                <div className="flex items-start gap-2">
                  <span className="text-2xl">{m.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold">{m.he}</div>
                    <div className="text-xs muted">{m.items.map(([id, g]) => `${FOOD_BY_ID[id].he} ${g}ג׳`).join(' · ')}</div>
                    <div className="text-sm mt-1">💪 <b className="ltr text-emerald-300">{r0(mac.p)}</b> ג׳ חלבון · <span className="ltr">{r0(mac.kcal)}</span> קק״ל</div>
                  </div>
                  <button className={`btn !min-h-0 !py-2 ${added === m.id ? 'btn-ghost' : 'btn-primary'}`} onClick={() => addIdea(m.id)} disabled={added === m.id} aria-label={`הוסף ${m.he}`}>
                    {added === m.id ? '✓ נוסף' : <Plus size={18} />}
                  </button>
                </div>
              </li>
            ))}
        </ul>
      </Sheet>

      <Sheet open={saveMeal !== null} onClose={() => setSaveMeal(null)} title="שמור כארוחה קבועה">
        <p className="text-sm muted mb-3">בפעם הבאה תוסיף את כל הארוחה בלחיצה אחת.</p>
        <input className="field mb-3" placeholder="שם, למשל: ארוחת בוקר רגילה" value={mealName} onChange={(e) => setMealName(e.target.value)} />
        <button className="btn btn-primary w-full" onClick={doSaveMeal}>שמור ⭐</button>
      </Sheet>
    </div>
  );
}
