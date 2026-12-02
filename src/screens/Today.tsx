import type { Exercise } from '../content/types';
import { makeBackup } from '../lib/backupFile';
import { Credits } from '../components/Credits';
import { CardioLogger, useCardio } from '../components/CardioLogger';
import { WeekMini } from '../components/WeekCard';
import { Download, Flame, Repeat, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BodyMap, readyColor } from '../components/BodyMap';
import { MuscleSheet } from '../components/MuscleSheet';
import { Avatar, AvatarPicker } from '../components/Avatar';
import { lazy, Suspense } from 'react';
const Body3D = lazy(() => import('../components/Body3D'));
/** 3D figure is an experiment: shown only with ?3d in the address (the 2D map is the real thing). */
const TRY_3D = typeof location !== 'undefined' && new URLSearchParams(location.search).has('3d');
import { Chips, ExImage, Sheet } from '../components/ui';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId, Place } from '../content/types';
import { getMeta, setMeta } from '../data/db';
import { alternatives, generateWorkout, MIN_PER_SET_QUICK, targetFor } from '../engine/generator';
import { LevelCard } from '../components/AchievementsTab';
import { compatible, groupLabel, MIN_PER_SET_SUPERSET } from '../engine/superset';
import type { Plan } from '../engine/model';
import { consecutiveDays, readiness, weeklySets } from '../engine/recovery';
import { fmtKg, useApp } from '../lib/store';
import { useInstall } from '../lib/install';
import { applyGym, gymName } from '../lib/gym';
import { targetsFor, useDay } from '../lib/nutri';
import { dayKey } from '../engine/nutrition';
import { SettingsButton, SkyHero, useHour } from '../components/SkyHero';
import { ForYouCard, GoalRings, PathBar, StretchSheet } from '../components/HomeParts';
import { homeStatus, heList, plannedPlace } from '../engine/home';
import { greeting, isNight } from '../lib/sky';
import { regionOf, REGION_HE, type Region } from '../content/stretches';

export function targetText(t: { weight?: number; reps: number }, ex: Exercise) {
  if (ex.track === 'reps') {
    const w = t.weight ?? 0;
    return `${t.reps} חזרות${w > 0 ? ` + ${fmtKg(w)} ק״ג בחגורה` : w < 0 ? ` (עזרה ${fmtKg(-w)} ק״ג)` : ''}`;
  }
  if (ex.assist) return t.weight !== undefined ? `עזרה ${fmtKg(t.weight)} ק״ג × ${t.reps}` : `${t.reps} חזרות`;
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
  const [stretch, setStretch] = useState<Region | null>(null);
  const [muscleOpen, setMuscleOpen] = useState<MuscleId | null>(null);
  const [show3d, setShow3d] = useState(false);
  const [quickPick, setQuickPick] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const install = useInstall();
  const hour = useHour();
  const day = useDay(dayKey());
  const now = Date.now();

  const [backupStale, setBackupStale] = useState(false);
  useEffect(() => {
    getMeta<number>('lastBackup').then((t) => setBackupStale(!t || Date.now() - t > 7 * 864e5));
  }, []);
  const planned = profile ? plannedPlace(profile, new Date()) : undefined;
  const [changePlace, setChangePlace] = useState(false);
  useEffect(() => {
    getMeta<{ place: Place; minutes: number }>('lastChoice').then((c) => {
      if (c) setMinutes(c.minutes);
      if (planned) setPlace(planned); else if (c) setPlace(c.place);
    });
  }, [planned]);

  // a plan that was already started shouldn't reappear after the workout ends
  useEffect(() => { if (active) setPlan(null); }, [active]);

  const ready = useMemo(() => readiness(sessions, now), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const weekly = useMemo(() => weeklySets(sessions, now), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const streak = consecutiveDays(sessions, now);
  if (!profile) return null;

  const build = (force = false, muscles?: MuscleId[], o: { place?: Place; minutes?: number } = {}) => {
    const pl = o.place ?? place, mn = o.minutes ?? minutes;
    if (o.place) setPlace(pl);
    if (o.minutes) setMinutes(mn);
    setMeta('lastChoice', { place: pl, minutes: mn });
    setPlan(generateWorkout({ place: pl, minutes: mn, profile, sessions, now: Date.now(), force, only: muscles?.length ? muscles : undefined, supersets: !!profile.supersets }));
    setTimeout(() => document.getElementById('plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const female = profile.sex === 'female';
  const status = homeStatus({ weekly, ready, streak, female });
  const night = isNight(hour);
  const proteinLeft = Math.round(targetsFor(profile).p - day.total.p);
  const tiredRegion: Region = status.tired.length ? regionOf(status.tired[0]) : 'legs';
  const focusHe = heList(status.focus.map((m) => MUSCLES[m].he));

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
      <SkyHero hour={hour} top={<>
        <div className="flex items-center gap-2">
          <button onClick={() => setAvatarOpen(true)} aria-label="תמונת פרופיל — לחץ להחלפה" className="rounded-full avatar-btn"><Avatar profile={profile} size={46} ring="var(--bg)" /></button>
          {streak > 0 && <span className="rounded-full px-3 py-1.5 text-sm font-bold flex items-center gap-1" style={{ background: night ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.75)', color: night ? '#fff' : '#2B211D', backdropFilter: 'blur(6px)' }}>
            <Flame size={15} className="text-orange-400" /> <span className="ltr">{streak}</span> ברצף</span>}
        </div>
        <SettingsButton night={night} onClick={() => setTab('settings')} />
      </>} catLeft>
        <div className="absolute right-4 bottom-[70px] max-w-[50%] text-right welcome-card fade-in" style={{ color: night ? '#fff' : '#2B211D' }}>
          <div className="text-[13px] font-semibold opacity-90">ברוכים הבאים</div>
          <div className="text-[19px] font-extrabold leading-tight">לאפליקציית הבריאות</div>
          <div className="text-[21px] font-black leading-tight welcome-brand">של סטודיו נעים</div>
        </div>
      </SkyHero>

      <header className="space-y-1.5 -mt-2 fade-in">
        <p className="muted">{greeting(hour)}, {profile.name}</p>
        <h1 className="text-[28px] font-extrabold leading-tight">{status.headline}</h1>
        <p className="muted leading-relaxed">{status.body}</p>
      </header>
      <PathBar pos={status.pos} load={status.load} />

      {!active && (
        <section aria-label="בשבילך">
          <h2 className="text-xl font-extrabold mb-2">בשבילך</h2>
          <div className="foryou flex gap-2.5 overflow-x-auto -mx-4 px-4 pb-1">
            {status.load === 'over'
              ? <ForYouCard kicker="מומלץ להיום" icon="stretch" title="יום קל ומתיחות" tag="● התאוששות" tone="purple" onClick={() => setStretch(tiredRegion)} />
              : <ForYouCard kicker="מומלץ להיום" icon="dumbbell" title={focusHe ? `${focusHe}${place === 'gym' ? ' בחדר כושר' : ' בבית'}` : 'אימון מאוזן'} tag={`● ${minutes}′`} tone="orange"
                  onClick={() => build(true, status.focus)} />}
            <ForYouCard kicker="אין זמן?" icon="home" title="אימון בית מהיר" tag="● 5 · 10 · 15′" tone="blue" onClick={() => setQuickPick(true)} />
            <ForYouCard kicker="טיפ תזונה" icon="egg" green tone="green" onClick={() => setTab('nutrition')}
              title={proteinLeft > 0 ? `חסרים לך ${proteinLeft} ג׳ חלבון` : 'יעד החלבון הושג 💪'} tag={proteinLeft > 0 ? 'רעיונות לארוחה' : 'כל הכבוד'} />
            <ForYouCard kicker="התאוששות" icon="stretch" title={`מתיחות ל${REGION_HE[tiredRegion]}`} tag="● 10 דק׳" tone="purple" onClick={() => setStretch(tiredRegion)} />
          </div>
        </section>
      )}

      <section className="card p-4" aria-label="השרירים שלך עכשיו">
        <div className="flex items-center justify-between mb-1">
          <div className="section-title !mb-0">השרירים שלך עכשיו</div>
          <span className="text-xs muted">לחץ על שריר לפרטים</span>
        </div>
        <BodyMap mode="ready" ready={ready} layout="flip" size={176} selected={muscleOpen} onPick={setMuscleOpen}
          extra={TRY_3D ? <button className="btn btn-ghost !min-h-[36px] !px-3 text-sm font-extrabold" onClick={() => setShow3d(true)} aria-label="תצוגת תלת־ממד">3D</button> : undefined} />
        <div className="mt-3" aria-hidden>
          <div className="h-2 rounded-full" style={{ background: 'linear-gradient(90deg,#E8685A,#F2A93B,#3FB984)' }} />
          <div className="flex justify-between text-[11px] muted mt-1" dir="ltr"><span>עייף</span><span>מתאושש</span><span>מוכן</span></div>
        </div>
        {(() => {
          const low = [...MUSCLE_IDS].filter((m) => ready[m] < 0.8).sort((a, b) => ready[a] - ready[b]).slice(0, 4);
          return low.length ? (
            <div className="flex flex-wrap gap-2 mt-3">
              <span className="text-sm muted self-center">עדיין מתאוששים:</span>
              {low.map((m) => (
                <button key={m} className="chip !min-h-[36px] !py-1 text-sm flex items-center gap-1.5" onClick={() => setMuscleOpen(m)}>
                  <i className="w-2.5 h-2.5 rounded-full" style={{ background: readyColor(ready[m]) }} />{MUSCLES[m].he} <span className="ltr muted">{Math.round(ready[m] * 100)}%</span>
                </button>
              ))}
            </div>
          ) : <p className="text-sm mt-3 text-center">כל השרירים מוכנים לאימון 💪</p>;
        })()}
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
      </section>
      <CardioLogger open={cardio} onClose={() => setCardio(false)} />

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
        </>
      )}

      <GoalRings />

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

      <StretchSheet region={stretch} onClose={() => setStretch(null)} />
      <AvatarPicker open={avatarOpen} onClose={() => setAvatarOpen(false)} profile={profile} onSave={(a) => saveProfile({ ...profile, avatar: a })} />
      <Sheet open={quickPick} onClose={() => setQuickPick(false)} title="אימון בית מהיר">
        <p className="text-sm muted mb-3">סבב קצר בלי ציוד מיוחד: 45 שניות עבודה, 30 שניות מנוחה, ושוב. מתאים לבוקר, להפסקה או ליום עמוס.</p>
        <div className="grid grid-cols-3 gap-2">
          {([[5, 'ניצוץ', '2 תרגילים'], [10, 'קצר וחזק', '3 תרגילים'], [15, 'מלא ומהיר', '4 תרגילים']] as const).map(([m, t, d]) => (
            <button key={m} className="rounded-3xl p-3 flex flex-col items-center gap-1 border-2 well quick-opt" style={{ borderColor: 'var(--border)' }}
              onClick={() => { setQuickPick(false); build(false, undefined, { place: 'home', minutes: m }); }} aria-label={`אימון של ${m} דקות`}>
              <span className="text-3xl font-black ltr">{m}′</span>
              <span className="text-sm font-bold">{t}</span>
              <span className="text-[11px] muted">{d}</span>
            </button>
          ))}
        </div>
      </Sheet>
      <MuscleSheet muscle={muscleOpen} place={place} onClose={() => setMuscleOpen(null)} onBuild={(m) => { setMuscleOpen(null); setShow3d(false); build(true, [m]); }} />
      {show3d && (
        <Suspense fallback={<div className="fixed inset-0 z-50 grid place-items-center bg-black/70 text-white" role="status">טוען תלת־ממד…</div>}>
          <Body3D ready={ready} onClose={() => setShow3d(false)} onPick={(m) => setMuscleOpen(m)} />
        </Suspense>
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
