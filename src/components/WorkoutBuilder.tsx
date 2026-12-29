import { Repeat, Sparkles } from 'lucide-react';
import { ProgramToday } from './ProgramToday';
import { ProgramEditor } from './ProgramEditor';
import { useEffect, useState } from 'react';
import { BodyMap } from './BodyMap';
import { CardioLogger } from './CardioLogger';
import { MoveLink } from './MoveLog';
import { Chips, ExImage, Sheet } from './ui';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId, Place } from '../content/types';
import { getMeta, setMeta } from '../data/db';
import { alternatives, generateWorkout, MIN_PER_SET_QUICK, targetFor } from '../engine/generator';
import { compatible, groupLabel, MIN_PER_SET_SUPERSET } from '../engine/superset';
import type { Plan } from '../engine/model';
import { plannedPlace } from '../engine/home';
import { applyGym, gymName } from '../lib/gym';
import { useApp } from '../lib/store';
import { targetText } from '../screens/Today';

export interface BuildRequest { force?: boolean; muscles?: MuscleId[]; place?: Place; minutes?: number }
let pending: BuildRequest | null = null;
/** Set while the builder is on screen, so a request made from the workout tab itself runs right away. */
let live: ((r: BuildRequest) => void) | null = null;

/** Home and other screens ask for a workout; the builder on the workout tab picks the request up when it opens. */
export function requestBuild(r: BuildRequest, setTab: (t: 'workout') => void) {
  if (live) { live(r); return; }
  pending = r;
  setTab('workout');
}

/** The one place a workout gets built: where, how long, supersets, the plan, swaps, and starting it. */
export function WorkoutBuilder() {
  const { profile, sessions, active, setTab, startWorkout, openExercise, saveProfile } = useApp();
  const [place, setPlace] = useState<Place>('gym');
  const [minutes, setMinutes] = useState(45);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [pickMuscles, setPickMuscles] = useState(false);
  const [cardio, setCardio] = useState(false);
  const [only, setOnly] = useState<MuscleId[]>([]);
  const [changePlace, setChangePlace] = useState(false);
  const [own, setOwn] = useState(false);
  const planned = profile ? plannedPlace(profile, new Date()) : undefined;

  const build = (force = false, muscles?: MuscleId[], o: { place?: Place; minutes?: number } = {}) => {
    if (!profile) return;
    const pl = o.place ?? place, mn = o.minutes ?? minutes;
    setPlace(pl); setMinutes(mn);
    setMeta('lastChoice', { place: pl, minutes: mn });
    setPlan(generateWorkout({ place: pl, minutes: mn, profile, sessions, now: Date.now(), force, only: muscles?.length ? muscles : undefined, supersets: !!profile.supersets }));
    setTimeout(() => document.getElementById('plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  useEffect(() => {
    getMeta<{ place: Place; minutes: number }>('lastChoice').then((c) => {
      const pl = planned ?? c?.place ?? 'gym', mn = c?.minutes ?? 45;
      setPlace(pl); setMinutes(mn);
      const r = pending; pending = null;
      if (r) build(!!r.force, r.muscles, { place: r.place ?? pl, minutes: r.minutes ?? mn });
    });
  }, [planned]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { live = (r) => build(!!r.force, r.muscles, { place: r.place, minutes: r.minutes }); return () => { live = null; }; });

  if (!profile) return null;

  const swap = (i: number, exId: string) => {
    if (!plan) return;
    const ex = EX_BY_ID[exId];
    let items = plan.items.map((it, j) => (j === i ? { ...it, exerciseId: exId, target: targetFor(ex, { place, profile, sessions }) } : it));
    // a swap can break a superset pairing — fall back to straight sets for that pair
    const g = items[i].group;
    const partner = g === undefined ? -1 : items.findIndex((it, j) => j !== i && it.group === g);
    if (partner >= 0 && !compatible(ex, EX_BY_ID[items[partner].exerciseId])) {
      items = items.map((it) => (it.group === g ? { ...it, group: undefined } : it));
    }
    setPlan({ ...plan, items });
    setSwapFor(null);
  };

  return (
    <div className="space-y-4">
      <header className="pt-2">
        <h1 className="text-[28px] font-extrabold leading-tight">בונים אימון</h1>
        <p className="muted">בחר איפה ולכמה זמן — ואני בונה לך אימון לפי השרירים שמוכנים היום.</p>
      </header>
      <ProgramToday place={place} />
      {profile.program && !profile.program.active && (
        <button className="w-full rounded-2xl well p-3 text-right text-sm" onClick={() => saveProfile({ ...profile, program: { ...profile.program!, active: true } })}>📋 <b>{profile.program.name}</b> מושהית — לחץ כדי לחזור אליה</button>
      )}
      {!profile.gymId && (
        <section className="card p-4 !border-amber-400 border-2 space-y-2">
          <b>🏋️ איפה אתה מתאמן?</b>
          <p className="text-sm muted">בחר את חדר הכושר שלך — והאימונים ייבנו רק מהמכשירים שיש שם.</p>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1 !min-h-[44px]" onClick={() => saveProfile(applyGym(profile, 'naim'))}>סטודיו נעים</button>
            <button className="btn btn-ghost flex-1 !min-h-[44px]" onClick={() => saveProfile(applyGym(profile, 'generic'))}>חדר כושר אחר</button>
          </div>
        </section>
      )}
      <section className="card p-4 space-y-4">
        {planned && !changePlace
          ? (
            <div className="flex items-center gap-2 rounded-2xl well p-3">
              <span className="text-2xl" aria-hidden>{place === 'home' ? '🏠' : '🏋️'}</span>
              <span className="flex-1 text-sm">היום מתאמנים עם <b>{place === 'home' ? 'הציוד שלך בבית' : profile.gymId ? gymName(profile) : 'חדר כושר מלא'}</b><br /><span className="muted text-xs">לפי מה שקבעת בהגדרות</span></span>
              <button className="text-sm underline min-h-[40px] px-1" onClick={() => setChangePlace(true)}>לשנות להיום</button>
            </div>
          ) : (
            <div>
              <div className="section-title !mb-1">עם מה מתאמנים היום?</div>
              <p className="text-xs muted mb-2">אפשר להתאמן בכל מקום. הבחירה קובעת מאיזה ציוד נבנה האימון.</p>
              <Chips value={place} onChange={(v) => { setPlace(v); setPlan(null); }} options={[{ v: 'home', l: '🏠 הציוד שלי בבית' }, { v: 'gym', l: `🏋️ ${profile.gymId ? gymName(profile) : 'חדר כושר מלא'}` }]} />
              {!profile.trainDays?.length && <button className="text-xs muted underline mt-2 min-h-[32px]" onClick={() => setTab('settings')}>מתאמן בימים קבועים? קבע בהגדרות ולא נשאל כל פעם</button>}
            </div>
          )}
        <div>
          <div className="section-title">כמה זמן יש לך?</div>
          <Chips value={minutes} onChange={(v) => { setMinutes(v); setPlan(null); }} options={[15, 20, 30, 45, 60, 75].map((m) => ({ v: m, l: <span className="ltr">{m}′</span> }))} />
        </div>
        <label className="flex items-center gap-3 rounded-2xl bg-black/20 p-3 cursor-pointer">
          <input type="checkbox" className="w-5 h-5 accent-amber-400" checked={!!profile.supersets}
            onChange={(ev) => { saveProfile({ ...profile, supersets: ev.target.checked }); setPlan(null); }} />
          <span><b>⚡ סופרסטים</b><br /><span className="text-sm muted">זוגות תרגילים לשרירים שונים, כמעט בלי מנוחה ביניהם — יותר סטים באותו זמן</span></span>
        </label>
        <button className="btn btn-primary w-full text-lg" onClick={() => build()}>
          <Sparkles size={20} /> בנה לי אימון
        </button>
        <div className="flex gap-2">
          <button className="text-sm muted underline flex-1 min-h-[40px]" onClick={() => setPickMuscles(true)}>או בחר בעצמך אילו שרירים</button>
          <button className="text-sm muted underline flex-1 min-h-[40px]" onClick={() => setCardio(true)}>🏃 רק אירובי? רשום כאן</button>
        </div>
        <MoveLink />
        {!profile.program && <button className="text-sm underline w-full min-h-[40px] text-amber-500" onClick={() => setOwn(true)}>📋 יש לך תוכנית ממאמן או משלך? הכנס אותה</button>}
      </section>
      <CardioLogger open={cardio} onClose={() => setCardio(false)} />
      <ProgramEditor open={own} onClose={() => setOwn(false)} />

      {plan && (
        <section id="plan" className="card p-4 space-y-3 pop-in scroll-mt-4" aria-live="polite">
          {plan.light ? (
            <>
              <div className="section-title">🧘 מומלץ יום קל</div>
              <p>{plan.note}</p>
            </>
          ) : (
            <>
              <div className="section-title">האימון שלך להיום</div>
              <ul className="space-y-1 text-sm">
                {plan.focus.map((f) => <li key={f.muscle}><b className="text-amber-300">{MUSCLES[f.muscle as MuscleId].he}</b> <span className="muted">— {f.reason}</span></li>)}
              </ul>
            </>
          )}
          {plan.warmup && <p className="text-sm rounded-xl bg-black/25 p-2">🔥 {plan.warmup}</p>}
          <ol className="space-y-2">
            {plan.items.map((it, i) => {
              const ex = EX_BY_ID[it.exerciseId];
              const first = it.group !== undefined && plan.items.findIndex((x) => x.group === it.group) === i;
              return (
                <li key={i} className={`flex items-center gap-3 rounded-2xl bg-black/20 p-2 ${it.group !== undefined ? 'border-r-4 border-amber-400' : ''}`}>
                  {it.group !== undefined && <span className="text-xs font-black text-amber-300 w-5 text-center" aria-label={`סופרסט ${groupLabel(it.group)}`}>{first ? `⚡${groupLabel(it.group)}` : groupLabel(it.group)}</span>}
                  <button onClick={() => openExercise(ex.id)} aria-label={`איך מבצעים ${ex.he}`}>
                    <ExImage img={ex.img} alt={ex.he} className="w-14 h-14 rounded-xl shrink-0" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold truncate">{ex.he}</div>
                    <div className="text-sm muted"><span className="ltr">{it.sets}</span> סטים · {targetText(it.target, ex)}</div>
                  </div>
                  <button className="btn btn-ghost !min-h-0 !p-2" onClick={() => setSwapFor(i)} aria-label={`החלף את ${ex.he}`}><Repeat size={18} /></button>
                </li>
              );
            })}
          </ol>
          <p className="muted text-sm">⏱ בערך <span className="ltr">{Math.round(plan.items.reduce((a, b) => a + b.sets * (plan.quickRest ? MIN_PER_SET_QUICK : b.group !== undefined ? MIN_PER_SET_SUPERSET : 3), 0))}</span> דקות{plan.quickRest ? <> · מנוחה <span className="ltr">{plan.quickRest}</span> שנ׳ בין סטים</> : null}</p>
          <button className="btn btn-primary w-full text-lg" onClick={() => startWorkout(plan, place)}>{plan.light ? 'התחל יום קל' : 'יאללה, מתחילים! 💪'}</button>
          {plan.light && <button className="btn btn-ghost w-full" onClick={() => build(true)}>בכל זאת — אימון מלא</button>}
        </section>
      )}
      <Sheet open={swapFor !== null} onClose={() => setSwapFor(null)} title="החלף תרגיל">
        {swapFor !== null && plan && (
          <ul className="space-y-2">
            {alternatives(plan.items[swapFor].exerciseId, place, profile, plan.items.map((x) => x.exerciseId)).map((x) => (
              <li key={x.id}>
                <button className="w-full flex items-center gap-3 rounded-2xl bg-black/20 p-2 text-right" onClick={() => swap(swapFor, x.id)}>
                  <ExImage img={x.img} alt={x.he} className="w-12 h-12 rounded-xl shrink-0" />
                  <span className="font-semibold">{x.he}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <Sheet open={pickMuscles} onClose={() => setPickMuscles(false)} title="על מה מתאמנים היום?">
        <p className="muted text-sm mb-3">לחץ על השרירים במפה או ברשימה (עד 4).</p>
        <BodyMap mode="highlight" primary={only} onPick={(m) => setOnly((o) => (o.includes(m) ? o.filter((x) => x !== m) : o.length < 4 ? [...o, m] : o))} size={110} />
        <div className="mt-3">
          <Chips value={only} onChange={(m) => setOnly((o) => (o.includes(m) ? o.filter((x) => x !== m) : o.length < 4 ? [...o, m] : o))}
            options={MUSCLE_IDS.map((m) => ({ v: m, l: MUSCLES[m].he }))} />
        </div>
        <button className="btn btn-primary w-full mt-4" disabled={!only.length || !!active} onClick={() => { build(true, only); setPickMuscles(false); }}>בנה אימון לשרירים האלה</button>
      </Sheet>
    </div>
  );
}
