import { makeBackup } from '../lib/backupFile';
import { Credits } from '../components/Credits';
import { CardioLogger, useCardio } from '../components/CardioLogger';
import { WeekMini } from '../components/WeekCard';
import { Download, Flame, Repeat, Settings, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BodyMap } from '../components/BodyMap';
import { Chips, ExImage, Fireflies, Sheet, Title3D } from '../components/ui';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId, Place } from '../content/types';
import { getMeta, setMeta } from '../data/db';
import { alternatives, generateWorkout, targetFor } from '../engine/generator';
import { LevelCard } from '../components/AchievementsTab';
import { compatible, groupLabel, MIN_PER_SET_SUPERSET } from '../engine/superset';
import type { Plan } from '../engine/model';
import { consecutiveDays, readiness, weeklySets } from '../engine/recovery';
import { fmtKg, useApp } from '../lib/store';
import { useInstall } from '../lib/install';
import { applyGym, gymName } from '../lib/gym';
import { r0, targetsFor, toggleCreatine, useDay } from '../lib/nutri';
import { dayKey } from '../engine/nutrition';

function TodayNutrition() {
  const { profile, setTab } = useApp();
  const date = dayKey();
  const { total, creatine } = useDay(date);
  const cardio = useCardio(date);
  if (!profile) return null;
  const burned = cardio.reduce((a, c) => a + c.kcal, 0);
  const t = targetsFor(profile);
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="section-title !mb-0">🍽️ תזונה היום</div>
        <button className="text-sm underline text-amber-300 min-h-[40px] px-2" onClick={() => setTab('nutrition')}>הוסף אוכל</button>
      </div>
      <div className="space-y-2 text-sm">
        <div><div className="flex justify-between"><span>קלוריות</span><span className="ltr muted">{r0(total.kcal)}/{t.kcal}</span></div>
          <div className="bar mt-1"><i style={{ width: `${Math.min(100, (total.kcal / t.kcal) * 100)}%` }} /></div></div>
        <div><div className="flex justify-between"><span>💪 חלבון</span><span className="ltr muted">{r0(total.p)}/{t.p} ג׳</span></div>
          <div className="bar mt-1"><i style={{ width: `${Math.min(100, (total.p / t.p) * 100)}%`, background: 'linear-gradient(90deg,#10b981,#34d399)' }} /></div></div>
      </div>
      {burned > 0 && <p className="text-xs muted mt-2">🏃 אירובי היום: בערך <span className="ltr">{burned}</span> קק״ל{(profile.goal ?? 'bulk') === 'bulk' ? ' — במסה כדאי להשלים חלק מזה באוכל' : ''}</p>}
      <button className={`chip w-full mt-3 ${creatine ? 'chip-on' : ''}`} onClick={() => toggleCreatine(date, profile.creatineG ?? 5)} aria-pressed={!!creatine}>
        {creatine ? '✓ קריאטין נלקח היום' : '💊 סמן שלקחתי קריאטין'}
      </button>
    </section>
  );
}

const greet = () => {
  const h = new Date().getHours();
  return h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
};

export function targetText(t: { weight?: number; reps: number }, track: 'weight' | 'reps') {
  if (track === 'reps') return `${t.reps} חזרות${t.weight ? ` + ${fmtKg(t.weight)} ק״ג` : ''}`;
  return t.weight !== undefined ? `${fmtKg(t.weight)} ק״ג × ${t.reps}` : `${t.reps} חזרות`;
}

function ActiveWorkoutCard() {
  const { active, setTab, discardWorkout } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(t); }, []);
  if (!active) return null;
  const sets = active.exercises.flatMap((e) => e.sets);
  const done = sets.filter((x) => x.done).length;
  const next = active.exercises.find((e) => e.sets.some((x) => !x.done));
  const mins = Math.max(0, Math.round((Date.now() - active.start) / 60000));
  return (
    <section className="card p-4 border-2 !border-amber-400 pop-in space-y-3" aria-label="אימון פתוח">
      <div className="flex items-center justify-between">
        <div className="section-title !mb-0">🔥 יש לך אימון פתוח</div>
        <span className="chip !min-h-0 !py-1">{active.place === 'home' ? '🏠 בית' : '🏋️ חדר כושר'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-black/25 p-2"><div className="text-xl font-black ltr">{done}/{sets.length}</div><div className="text-xs muted">סטים</div></div>
        <div className="rounded-2xl bg-black/25 p-2"><div className="text-xl font-black ltr">{mins}</div><div className="text-xs muted">דקות</div></div>
        <div className="rounded-2xl bg-black/25 p-2"><div className="text-xl font-black ltr">{active.exercises.length}</div><div className="text-xs muted">תרגילים</div></div>
      </div>
      <div className="bar"><i style={{ width: `${sets.length ? (done / sets.length) * 100 : 0}%` }} /></div>
      {next && <p className="text-sm">הבא בתור: <b>{EX_BY_ID[next.exerciseId]?.he}</b></p>}
      <button className="btn btn-primary w-full text-lg" onClick={() => setTab('workout')}>המשך אימון 💪</button>
      {!confirm ? (
        <button className="text-sm muted underline w-full" onClick={() => setConfirm(true)}>לא מתאמן היום? סגור את האימון בלי לשמור</button>
      ) : (
        <div className="rounded-2xl bg-black/30 p-3 space-y-2" role="alertdialog" aria-label="אישור סגירת אימון">
          <p className="text-sm">לסגור את האימון? הסטים שסימנת בו לא יישמרו.</p>
          <div className="flex gap-2">
            <button className="btn btn-danger flex-1 !min-h-[44px]" onClick={async () => { await discardWorkout(); setConfirm(false); }}>כן, סגור</button>
            <button className="btn btn-ghost flex-1 !min-h-[44px]" onClick={() => setConfirm(false)}>ביטול</button>
          </div>
        </div>
      )}
    </section>
  );
}

export function Today() {
  const { profile, sessions, active, setTab, startWorkout, openExercise, saveProfile } = useApp();
  const [place, setPlace] = useState<Place>('gym');
  const [minutes, setMinutes] = useState(45);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [pickMuscles, setPickMuscles] = useState(false);
  const [cardio, setCardio] = useState(false);
  const [only, setOnly] = useState<MuscleId[]>([]);
  const install = useInstall();
  const now = Date.now();

  const [backupStale, setBackupStale] = useState(false);
  useEffect(() => {
    getMeta<number>('lastBackup').then((t) => setBackupStale(!t || Date.now() - t > 7 * 864e5));
  }, []);
  useEffect(() => {
    getMeta<{ place: Place; minutes: number }>('lastChoice').then((c) => { if (c) { setPlace(c.place); setMinutes(c.minutes); } });
  }, []);

  // a plan that was already started shouldn't reappear after the workout ends
  useEffect(() => { if (active) setPlan(null); }, [active]);

  const ready = useMemo(() => readiness(sessions, now), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const weekly = useMemo(() => weeklySets(sessions, now), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const streak = consecutiveDays(sessions, now);
  if (!profile) return null;

  const build = (force = false, muscles?: MuscleId[]) => {
    setMeta('lastChoice', { place, minutes });
    setPlan(generateWorkout({ place, minutes, profile, sessions, now: Date.now(), force, only: muscles?.length ? muscles : undefined, supersets: !!profile.supersets }));
  };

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

  const ranked = [...MUSCLE_IDS].sort((a, b) => MUSCLES[b].priority - MUSCLES[a].priority);

  return (
    <div className="space-y-4">
      <header className="relative card p-5 overflow-hidden">
        <Fireflies count={10} />
        <div className="relative flex items-start justify-between">
          <div>
            <p className="muted text-sm">{greet()}, {profile.name}</p>
            <Title3D text="בונה גוף" className="text-4xl mt-1" />
          </div>
          <button className="btn btn-ghost !min-h-0 !p-2.5" onClick={() => setTab('settings')} aria-label="הגדרות"><Settings size={20} /></button>
        </div>
        <div className="relative mt-3 flex gap-2 flex-wrap">
          <span className="chip !min-h-0 !py-1 flex items-center gap-1"><Flame size={16} className="text-orange-400" /> רצף: <b className="ltr">{streak}</b> ימים</span>
          <span className="chip !min-h-0 !py-1">אימונים: <b className="ltr">{sessions.length}</b></span>
        </div>
      </header>

      <section className="card p-4">
        <div className="section-title">השרירים שלך עכשיו</div>
        <BodyMap mode="ready" ready={ready} size={120} />
        <div className="flex justify-center gap-4 text-xs mt-2">
          <span><i className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" /> מוכן</span>
          <span><i className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400" /> מתאושש</span>
          <span><i className="inline-block w-2.5 h-2.5 rounded-full bg-red-400" /> עייף</span>
        </div>
      </section>

      {active && <ActiveWorkoutCard />}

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

      {!active && (
        <>
      <section className="card p-4 space-y-4">
        <div>
          <div className="section-title">איפה מתאמנים היום?</div>
          <Chips value={place} onChange={(v) => { setPlace(v); setPlan(null); }} options={[{ v: 'home', l: '🏠 בבית' }, { v: 'gym', l: `🏋️ ${profile.gymId ? gymName(profile) : 'חדר כושר'}` }]} />
        </div>
        <div>
          <div className="section-title">כמה זמן יש לך?</div>
          <Chips value={minutes} onChange={(v) => { setMinutes(v); setPlan(null); }} options={[20, 30, 45, 60, 75].map((m) => ({ v: m, l: <span className="ltr">{m}′</span> }))} />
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
      </section>
      <CardioLogger open={cardio} onClose={() => setCardio(false)} />

      {plan && (
        <section className="card p-4 space-y-3 pop-in" aria-live="polite">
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
                    <div className="text-sm muted"><span className="ltr">{it.sets}</span> סטים · {targetText(it.target, ex.track)}</div>
                  </div>
                  <button className="btn btn-ghost !min-h-0 !p-2" onClick={() => setSwapFor(i)} aria-label={`החלף את ${ex.he}`}><Repeat size={18} /></button>
                </li>
              );
            })}
          </ol>
          <p className="muted text-sm">⏱ בערך <span className="ltr">{Math.round(plan.items.reduce((a, b) => a + b.sets * (b.group !== undefined ? MIN_PER_SET_SUPERSET : 3), 0))}</span> דקות</p>
          <button className="btn btn-primary w-full text-lg" onClick={() => startWorkout(plan, place)}>{plan.light ? 'התחל יום קל' : 'יאללה, מתחילים! 💪'}</button>
          {plan.light && <button className="btn btn-ghost w-full" onClick={() => build(true)}>בכל זאת — אימון מלא</button>}
        </section>
      )}
        </>
      )}

      <TodayNutrition />

      <section className="card p-4">
        <div className="section-title">סטים השבוע (7 ימים אחרונים)</div>
        <div className="space-y-2">
          {ranked.map((m) => {
            const [lo, hi] = MUSCLES[m].weekly;
            const v = weekly[m];
            return (
              <div key={m} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-2 text-sm">
                <span>{MUSCLES[m].he}</span>
                <div className="bar"><i style={{ width: `${Math.min(100, (v / hi) * 100)}%`, background: v >= lo ? 'linear-gradient(90deg,#10b981,#34d399)' : undefined }} /></div>
                <span className="muted ltr text-left">{Math.round(v)}/{hi}</span>
              </div>
            );
          })}
        </div>
      </section>

      <WeekMini />

      {sessions.length > 0 && <button className="block w-full text-right" onClick={() => setTab('progress')} aria-label="הרמה וההישגים שלי"><LevelCard compact /></button>}

      {install.canInstall && (
        <button className="card w-full p-4 text-right flex items-center gap-3" onClick={install.prompt}>
          <Download className="text-amber-400" /> <span><b>התקן את בונה גוף בטלפון</b><br /><span className="muted text-sm">נפתח כמו אפליקציה ועובד גם בלי אינטרנט</span></span>
        </button>
      )}

      {backupStale && sessions.length >= 3 && (
        <section className="card p-4 !border-amber-400 border-2 space-y-2">
          <div><b>💾 עבר שבוע מהגיבוי האחרון</b><br /><span className="muted text-sm">כל הנתונים נשמרים רק בטלפון. לחיצה אחת — ושלח לדרייב או לוואטסאפ לעצמך.</span></div>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1 !min-h-[44px]" onClick={async () => { try { if (await makeBackup(true)) setBackupStale(false); } catch { setTab('settings'); } }}>גבה עכשיו</button>
            <button className="btn btn-ghost !min-h-[44px]" onClick={() => setTab('settings')}>הגדרות</button>
          </div>
        </section>
      )}

      <Credits />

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
