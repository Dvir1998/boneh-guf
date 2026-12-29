import { isWorkout } from '../engine/model';
import { useLiveQuery } from 'dexie-react-hooks';
import { PlatePhoto } from '../components/PlatePhoto';
import { RestaurantMeal } from '../components/RestaurantMeal';
import { ChevronLeft, ChevronRight, Flame, Plus, ScanBarcode, Star, Trash2, Pencil } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AddFood } from '../components/AddFood';
import { LineChart } from '../components/LineChart';
import { GoalForecast } from '../components/GoalForecast';
import { Sheet } from '../components/ui';
import { db, type FoodEntry, type MealId } from '../data/db';
import { EditFoodEntry } from '../components/EditFoodEntry';
import { TimingCard } from '../components/TimingCard';
import { entryFeedback, nutritionDay } from '../engine/timing';
import { timingInput } from '../lib/mealtime';
import { dayKey, GLASS_ML, GOAL_HE, movingAvg, portion, rateRange, streak, suggestAdjust, waterTarget, weeklyRate } from '../engine/nutrition';
import { FOOD_BY_ID } from '../content/foods';
import { IDEA_FOR, type IdeaMeal, type MealIdea } from '../content/meals';
import { MealIdeas } from '../components/MealIdeas';
import { BodyFields, EnergyExplain } from '../components/GoalFields';
import { addEntry, MEALS, mealNow, r0, r1, targetsFor, toggleCreatine, useDay } from '../lib/nutri';
import { fmtDate, uid, useApp } from '../lib/store';

function Arc({ pct, color, size, stroke, children, label }: { pct: number; color: string; size: number; stroke: number; children?: React.ReactNode; label: string }) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r;
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(t); }, []);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="-rotate-90" role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: 'var(--ring-track)' }} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" style={{ stroke: color }} className="ring-arc"
          strokeDasharray={C} strokeDashoffset={shown ? C * (1 - Math.min(1, Math.max(0, pct))) : C} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

const MACRO = [
  { k: 'p', he: 'חלבון', color: '#E8685A', icon: '🍗' },
  { k: 'c', he: 'פחמימות', color: '#F2A93B', icon: '🌾' },
  { k: 'f', he: 'שומן', color: '#4EA3E0', icon: '🥑' },
] as const;

/** Week strip (Sunday first). Dots mark days with food logged. */
function DayStrip({ date, onPick, logged }: { date: string; onPick: (d: string) => void; logged: Set<string> }) {
  const sel = new Date(`${date}T12:00:00`);
  const start = new Date(sel); start.setDate(sel.getDate() - sel.getDay());
  const today = nutritionDay();
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const shiftWeek = (n: number) => { const d = new Date(sel); d.setDate(sel.getDate() + n * 7); const k = dayKey(d); onPick(k > today ? today : k); };
  return (
    <div className="flex items-center gap-1">
      <button className="btn btn-ghost !min-h-[36px] !p-1" onClick={() => shiftWeek(-1)} aria-label="שבוע קודם"><ChevronRight size={18} /></button>
      <div className="flex-1 grid grid-cols-7 gap-1" role="group" aria-label="בחירת יום">
        {days.map((d) => {
          const k = dayKey(d), on = k === date, future = k > today;
          return (
            <button key={k} disabled={future} onClick={() => onPick(k)} aria-pressed={on} aria-label={fmtDate(d.getTime(), { weekday: 'long', day: 'numeric', month: 'numeric' })}
              className={`rounded-2xl py-1.5 flex flex-col items-center gap-0.5 border ${on ? 'day-on' : 'border-transparent'} ${future ? 'opacity-35' : ''}`}>
              <span className="text-[11px] muted">{d.toLocaleDateString('he-IL', { weekday: 'narrow' })}</span>
              <span className={`w-8 h-8 rounded-full grid place-items-center text-sm font-bold ${k === today ? 'day-today' : ''}`}>{d.getDate()}</span>
              <i className="w-1.5 h-1.5 rounded-full" style={{ background: logged.has(k) ? '#FF9A3D' : 'transparent' }} />
            </button>
          );
        })}
      </div>
      <button className="btn btn-ghost !min-h-[36px] !p-1" onClick={() => shiftWeek(1)} disabled={dayKey(new Date(start.getTime() + 7 * 864e5)) > today} aria-label="שבוע הבא"><ChevronLeft size={18} /></button>
    </div>
  );
}

export function Nutrition() {
  const { profile, saveProfile } = useApp();
  const [date, setDate] = useState(() => nutritionDay());
  const [feedback, setFeedback] = useState<string | null>(null);
  const pendingFb = useRef<string | null>(null);
  const [adding, setAdding] = useState<MealId | null>(null);
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  const [scanFirst, setScanFirst] = useState(false);
  const [startQuery, setStartQuery] = useState<string | undefined>();
  const [seenNew, setSeenNew] = useState(() => { try { return localStorage.getItem('seen-food-v10') === '1'; } catch { return true; } });
  const hideNew = () => { setSeenNew(true); try { localStorage.setItem('seen-food-v10', '1'); } catch { /* ignore */ } };
  const [saveMeal, setSaveMeal] = useState<MealId | null>(null);
  const [mealName, setMealName] = useState('');
  const [w, setW] = useState('');
  const { entries, total, creatine } = useDay(date);
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? [];
  const creatineDays = useLiveQuery(() => db.creatine.toArray(), []) ?? [];
  const water = useLiveQuery(() => db.water.get(date), [date]);
  const waterDays = useLiveQuery(() => db.water.toArray(), []) ?? [];
  const loggedDays = new Set(useLiveQuery(() => db.food.orderBy('date').uniqueKeys(), []) as string[] ?? []);
  const [ideas, setIdeas] = useState(false);
  const [ideaSlot, setIdeaSlot] = useState<IdeaMeal>(IDEA_FOR[mealNow()]);
  const [added, setAdded] = useState<string | null>(null);
  const { sessions, active } = useApp();
  useEffect(() => { if (!feedback) return; const t = setTimeout(() => setFeedback(null), 15000); return () => clearTimeout(t); }, [feedback]);
  if (!profile) return null;

  const t = targetsFor(profile);
  const isToday = date === nutritionDay();
  const creatineG = profile.creatineG ?? 5;
  const cStreak = streak(creatineDays.map((x) => x.date));

  const trainedOn = sessions.some((x) => dayKey(x.start) === date && isWorkout(x));
  const wTarget = waterTarget(todayKg(), trainedOn);
  const ml = water?.ml ?? 0;
  const setWater = (v: number) => db.water.put({ date, ml: Math.max(0, v) });
  const wStreak = streak(waterDays.filter((x) => x.ml >= waterTarget(profile.weightKg, false)).map((x) => x.date));
  function todayKg() { return weights.find((x) => x.date === date)?.kg ?? profile!.weightKg; }

  const addIdea = async (idea: MealIdea) => {
    const meal: MealId = ideaSlot === 'snack' ? 'snacks' : ideaSlot;
    for (const [fid, g] of idea.items) {
      const f = FOOD_BY_ID[fid];
      await addEntry({ date, meal, name: f.he, grams: g, macros: portion(f.per100, g), foodId: fid });
    }
    setAdded(idea.id);
  };
  const leftP = Math.max(0, t.p - total.p);
  /** Right after logging: one or two sentences judged by when it was eaten. */
  const onLogged = async (e: FoodEntry) => {
    const list = await db.food.where('date').equals(e.date).toArray();
    const txt = entryFeedback({ at: e.at, macros: e.macros, name: e.name, alc: e.alc }, timingInput(profile, list, sessions, active));
    pendingFb.current = txt;
    return txt;
  };

  const rate = weeklyRate(weights);
  const goal = profile.goal ?? 'bulk';
  const [rLo, rHi] = rateRange(goal, profile.weightKg, profile.age);
  const sugg = suggestAdjust(rate, goal, profile.weightKg, profile.age);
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
      <header className="space-y-2">
        <h1 className="text-2xl font-extrabold">{isToday ? 'תזונה' : fmtDate(new Date(`${date}T12:00:00`).getTime(), { weekday: 'long', day: 'numeric', month: 'numeric' })}</h1>
        <DayStrip date={date} onPick={setDate} logged={loggedDays} />
      </header>

      <section className="card p-5 flex items-center gap-4" aria-label="קלוריות">
        <div className="flex-1">
          <div className="text-[44px] font-black leading-none ltr text-right">{r0(Math.abs(t.kcal - total.kcal)).toLocaleString('he-IL')}</div>
          <div className="text-sm muted mt-1">{total.kcal <= t.kcal ? 'קלוריות שנשארו' : 'קלוריות מעל היעד'}</div>
          <div className="text-xs muted mt-2">אכלת <b className="ltr">{r0(total.kcal).toLocaleString('he-IL')}</b> מתוך <span className="ltr">{t.kcal.toLocaleString('he-IL')}</span></div>
        </div>
        <Arc pct={total.kcal / t.kcal} color={total.kcal > t.kcal * 1.05 ? '#E8685A' : 'var(--text)'} size={112} stroke={10} label={`${r0(total.kcal)} מתוך ${t.kcal} קלוריות`}>
          <span className="w-12 h-12 rounded-full grid place-items-center well"><Flame size={26} className="text-orange-400" /></span>
        </Arc>
      </section>

      <div className="grid grid-cols-3 gap-2.5" aria-label="מאקרו">
        {MACRO.map((m) => {
          const v = total[m.k], tg = t[m.k], left = tg - v;
          return (
            <section key={m.k} className="card p-3 flex flex-col gap-2">
              <div>
                <div className="text-xl font-black leading-tight"><span className="ltr">{r0(Math.abs(left))}</span> <span className="text-sm font-bold">ג׳</span></div>
                <div className="text-[11px] muted leading-tight">{m.he} {left >= 0 ? 'שנשארו' : 'מעל'}</div>
              </div>
              <Arc pct={v / tg} color={m.color} size={64} stroke={7} label={`${m.he}: ${r0(v)} מתוך ${tg} גרם`}>
                <span className="text-lg" aria-hidden>{m.icon}</span>
              </Arc>
            </section>
          );
        })}
      </div>

      {isToday && <TimingCard entries={entries} />}

      {(!profile.sex || !profile.lifestyle) && (
        <section className="card p-3.5 space-y-2" aria-label="השלמת פרטים">
          <div className="font-extrabold">🎯 שתי שאלות כדי שהיעד יהיה מדויק לך</div>
          <p className="text-sm muted">עד עכשיו חישבנו לפי ברירת מחדל. גבר ואישה, ומי שיושב או עומד כל היום, שורפים אחרת — לפעמים בהפרש של מאות קלוריות.</p>
          <BodyFields p={profile} set={(k, v) => saveProfile({ ...profile, [k]: v })} />
        </section>
      )}
      <EnergyExplain p={profile} />
      {!seenNew && (
        <section className="card p-3.5 space-y-2" aria-label="חדש בתזונה">
          <div className="flex items-start gap-2">
            <span className="text-2xl" aria-hidden>🍺</span>
            <div className="flex-1">
              <div className="font-extrabold">חדש: 156 מזונות ומשקאות נוספים</div>
              <p className="text-sm muted">בירות (גולדסטאר, מכבי, קרלסברג…), יינות, צ׳ייסרים, קוקטיילים, קפה ומנות מסעדה. לוחצים ״הוסף״ ופשוט כותבים מה אכלת או שתית.</p>
            </div>
            <button className="muted px-1 text-lg" aria-label="הסתר" onClick={hideNew}>✕</button>
          </div>
          <div className="flex gap-2 flex-wrap">
            {['בירה', 'יין', 'קוקטייל', 'קפה'].map((w) => (
              <button key={w} className="chip !min-h-[36px] !py-1 !px-3 text-sm" onClick={() => { setStartQuery(w); setAdding(mealNow()); }}>נסה: {w}</button>
            ))}
          </div>
        </section>
      )}
      <PlatePhoto date={date} />
      <RestaurantMeal date={date} />
      <button className="card w-full p-3.5 text-right flex items-center gap-3" onClick={() => { setScanFirst(true); setAdding(mealNow()); }}>
        <span className="w-11 h-11 rounded-2xl grid place-items-center well shrink-0" aria-hidden><ScanBarcode size={22} /></span>
        <span className="flex-1"><b>סרוק ברקוד של מוצר</b><br /><span className="text-sm muted">מכוונים את המצלמה — והערכים נכנסים לבד</span></span>
      </button>

      {MEALS.map((m) => {
        const list = entries.filter((e) => e.meal === m.id);
        const kcal = list.reduce((a, e) => a + e.macros.kcal, 0);
        const p = list.reduce((a, e) => a + e.macros.p, 0);
        return (
          <section key={m.id} className="card p-3.5">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl grid place-items-center text-xl well shrink-0" aria-hidden>{m.icon}</span>
              <div className="flex-1 min-w-0"><b>{m.he}</b><div className="text-xs muted">{list.length ? <><span className="ltr">{r0(kcal)}</span> קק״ל · חלבון <span className="ltr">{r0(p)}</span> ג׳</> : 'עוד לא נרשם'}</div></div>
              {list.length > 0 && <button className="btn btn-ghost !min-h-0 !p-2" onClick={() => setSaveMeal(m.id)} aria-label={`שמור את ${m.he} כארוחה קבועה`}><Star size={16} /></button>}
              <button className="add-pill" onClick={() => setAdding(m.id)} aria-label={`הוסף ל${m.he}`}><Plus size={17} strokeWidth={2.8} /> הוסף</button>
            </div>
            {list.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {list.map((e) => (
                  <li key={e.id} className="flex items-center gap-1.5 rounded-2xl well px-3 py-2">
                    <button className="flex-1 min-w-0 text-right" onClick={() => setEditing(e)}>
                      <div className="truncate">{e.name}</div>
                      <div className="text-xs muted">{e.grams > 0 ? <>{e.amt ? `${e.amt} · ` : ''}<span className="ltr">{r0(e.grams)}</span> ג׳ · </> : '⚡ מהיר · '}חלבון <span className="ltr">{r1(e.macros.p)}</span></div>
                    </button>
                    <span className="rounded-full px-2.5 py-0.5 text-sm font-bold ltr flex items-center gap-1" style={{ background: 'var(--card)' }}><Flame size={13} className="text-orange-400" />{r0(e.macros.kcal)}</span>
                    <button className="p-2" style={{ color: 'var(--accent, #FF6B4A)' }} onClick={() => setEditing(e)} aria-label={`ערוך או העבר ${e.name}`}><Pencil size={16} /></button>
                    <button className="p-2 muted" onClick={() => db.food.delete(e.id)} aria-label={`מחק ${e.name}`}><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <button className="card w-full p-4 text-right flex items-center gap-3" onClick={() => { setIdeas(true); setAdded(null); setIdeaSlot(IDEA_FOR[mealNow()]); }}>
        <span className="text-3xl">💡</span>
        <span className="flex-1"><b>רעיונות לארוחות — בבית ובחוץ</b><br /><span className="text-sm muted">{leftP > 0 ? <>חסרים לך עוד <b className="ltr">{r0(leftP)}</b> ג׳ חלבון היום — בחר ארוחה והיא תתווסף בלחיצה</> : 'הגעת ליעד החלבון היום 💪'}</span></span>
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
        <GoalForecast compact />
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

      <EditFoodEntry entry={editing} onClose={() => setEditing(null)} />
      <AddFood open={adding !== null} onClose={() => { setAdding(null); setScanFirst(false); setStartQuery(undefined); if (pendingFb.current) { setFeedback(pendingFb.current); pendingFb.current = null; } }} date={date} meal={adding ?? mealNow()} startMode={scanFirst ? 'scan' : undefined} startQuery={startQuery} onLogged={onLogged} />
      {feedback && (
        <div className="fixed inset-x-3 bottom-24 z-40 rounded-3xl p-3.5 flex items-start gap-2 fade-in" role="status" style={{ background: 'var(--card-solid)', border: '2px solid var(--border)', color: 'var(--text)', boxShadow: '0 10px 30px rgba(0,0,0,.3)' }}>
          <p className="flex-1 text-sm leading-relaxed">{feedback}</p>
          <button className="muted px-1 text-lg min-h-[36px]" aria-label="סגור" onClick={() => setFeedback(null)}>✕</button>
        </div>
      )}

      <Sheet open={ideas} onClose={() => setIdeas(false)} title="רעיונות לארוחות">
        <MealIdeas slot={ideaSlot} onSlot={(v) => { setIdeaSlot(v); setAdded(null); }} onAdd={addIdea} added={added} leftP={leftP} />
      </Sheet>

      <Sheet open={saveMeal !== null} onClose={() => setSaveMeal(null)} title="שמור כארוחה קבועה">
        <p className="text-sm muted mb-3">בפעם הבאה תוסיף את כל הארוחה בלחיצה אחת.</p>
        <input className="field mb-3" placeholder="שם, למשל: ארוחת בוקר רגילה" value={mealName} onChange={(e) => setMealName(e.target.value)} />
        <button className="btn btn-primary w-full" onClick={doSaveMeal}>שמור ⭐</button>
      </Sheet>
    </div>
  );
}
