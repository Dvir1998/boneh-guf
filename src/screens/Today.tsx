import type { Exercise } from '../content/types';
import { programNext } from '../engine/program';
import { nutritionDay } from '../engine/timing';
import { makeBackup } from '../lib/backupFile';
import { Credits } from '../components/Credits';
import { LastWeekCard } from '../components/WeekCard';
import { Download, Flame } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BodyMap, readyColor } from '../components/BodyMap';
import { MoveCard } from '../components/MoveLog';
import { StudioPill } from '../components/StudioCard';
import { NaimClassesSheet, useBestClass } from '../components/NaimClasses';
import { classify, KIND_HE, spot, spotHe, title as classTitle } from '../engine/classes';
import { MuscleSheet } from '../components/MuscleSheet';
import { Avatar, AvatarPicker } from '../components/Avatar';
import { requestBuild } from '../components/WorkoutBuilder';
import { lazy, Suspense } from 'react';
const Body3D = lazy(() => import('../components/Body3D'));
/** 3D figure is an experiment: shown only with ?3d in the address (the 2D map is the real thing). */
const TRY_3D = typeof location !== 'undefined' && new URLSearchParams(location.search).has('3d');
import { Sheet } from '../components/ui';
import { ExplainerCard, ExplainerPlayer, explainerQueued, explainerSeen, markExplainerSeen } from '../components/Explainer';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId, Place } from '../content/types';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta } from '../data/db';
import { LevelCard } from '../components/AchievementsTab';
import { moveDays, moveStreak, readiness, weeklySets } from '../engine/recovery';
import { fmtKg, useApp } from '../lib/store';
import { useInstall } from '../lib/install';
import { targetsFor, useDay } from '../lib/nutri';
import { dayKey } from '../engine/nutrition';
import { SettingsButton, SkyHero, useHour } from '../components/SkyHero';
import { ForYouCard, GoalRings, PathBar, PlanCard, StretchSheet, WeeklySetsCard } from '../components/HomeParts';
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
  const { profile, sessions, active, setTab, saveProfile } = useApp();
  const [place, setPlace] = useState<Place>('gym');
  const [stretch, setStretch] = useState<Region | null>(null);
  const [classesOpen, setClassesOpen] = useState(false);
  const bestClass = useBestClass(profile?.gymId === 'naim');
  const [muscleOpen, setMuscleOpen] = useState<MuscleId | null>(null);
  const [show3d, setShow3d] = useState(false);
  const [quickPick, setQuickPick] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [explainer, setExplainer] = useState(() => explainerQueued());
  const [showExplainerCard, setShowExplainerCard] = useState(() => !explainerSeen() && !explainerQueued());
  const install = useInstall();
  const hour = useHour();
  const day = useDay(nutritionDay());
  const now = Date.now();

  const [backupStale, setBackupStale] = useState(false);
  useEffect(() => {
    getMeta<number>('lastBackup').then((t) => setBackupStale(!t || Date.now() - t > 7 * 864e5));
  }, []);
  const planned = profile ? plannedPlace(profile, new Date()) : undefined;
  const [minutes, setMinutes] = useState(45);
  useEffect(() => {
    getMeta<{ place: Place; minutes: number }>('lastChoice').then((c) => {
      if (c) setMinutes(c.minutes);
      if (planned) setPlace(planned); else if (c) setPlace(c.place);
    });
  }, [planned]);

  const ready = useMemo(() => readiness(sessions, now), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const weekly = useMemo(() => weeklySets(sessions, now), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardioAll = useLiveQuery(() => db.cardio.toArray(), []) ?? [];
  const streak = moveStreak(moveDays(sessions, cardioAll), now);
  if (!profile) return null;

  // the builder lives on the workout tab: home only asks for a workout and hands over
  const build = (force = false, muscles?: MuscleId[], o: { place?: Place; minutes?: number } = {}) => requestBuild({ force, muscles, ...o }, setTab);

  const female = profile.sex === 'female';
  const status = homeStatus({ weekly, ready, streak, female });
  const night = isNight(hour);
  const proteinLeft = Math.round(targetsFor(profile).p - day.total.p);
  const tiredRegion: Region = status.tired.length ? regionOf(status.tired[0]) : 'legs';
  const focusHe = heList(status.focus.map((m) => MUSCLES[m].he));


  return (
    <div className="space-y-4">
      <SkyHero hour={hour} top={<>
        <div className="flex items-center gap-2">
          <button onClick={() => setAvatarOpen(true)} aria-label="תמונת פרופיל — לחץ להחלפה" className="rounded-full avatar-btn"><Avatar profile={profile} size={46} ring="var(--bg)" /></button>
          {streak > 0 && <span className="rounded-full px-3 py-1.5 text-sm font-bold flex items-center gap-1" style={{ background: night ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.75)', color: night ? '#fff' : '#2B211D', backdropFilter: 'blur(6px)' }}>
            <Flame size={15} className="text-orange-400" /> <span className="ltr">{streak}</span> ברצף</span>}
        </div>
        <div className="flex items-center gap-2">
          {profile.gymId === 'naim' && <StudioPill night={night} />}
          <SettingsButton night={night} onClick={() => setTab('settings')} />
        </div>
      </>} catLeft welcome height={268}>
        <div className="absolute right-4 bottom-[62px] max-w-[52%] text-right welcome-card fade-in" style={{ color: night ? '#fff' : '#2B211D' }}>
          <div className="text-[13px] font-semibold opacity-90">ברוכים הבאים ל</div>
          <div className="text-[30px] leading-none brand-font welcome-brand">סט נעים</div>
          <div className="text-[13px] font-semibold opacity-90 mt-1">הסטודיו שלך. בכיס.</div>
        </div>
      </SkyHero>

      <div className="relative space-y-4" style={{ marginTop: showExplainerCard ? -44 : -18 }}>
      {showExplainerCard && <ExplainerCard onPlay={() => setExplainer(true)} onDismiss={() => { markExplainerSeen(); setShowExplainerCard(false); }} />}
      <NaimClassesSheet open={classesOpen} onClose={() => setClassesOpen(false)} />
      <ExplainerPlayer open={explainer} onClose={() => { setExplainer(false); setShowExplainerCard(false); }} />

      <header className="space-y-1.5 fade-in">
        <p className="muted">{greeting(hour)}, {profile.name}</p>
        <h1 className="text-[28px] font-extrabold leading-tight">{status.headline}</h1>
        <p className="muted leading-relaxed">{status.body}</p>
      </header>
      <PathBar pos={status.pos} load={status.load} />

      {active && <ActiveWorkoutCard />}

      {!active && (
        <section aria-label="בשבילך">
          <h2 className="text-xl font-extrabold mb-2">בשבילך</h2>
          <div className="foryou flex gap-2.5 overflow-x-auto -mx-4 px-4 pb-1">
            {profile.program?.active && profile.program.days.length
              ? (() => { const nx = programNext(profile.program, sessions); const d = profile.program.days[nx.idx];
                  return <ForYouCard kicker={nx.when === 'upcoming' ? 'התוכנית שלך · הבא' : 'התוכנית שלך · היום'} icon="dumbbell" title={d.name} tag={`● ${d.items.length} תרגילים`} tone="orange" onClick={() => setTab('workout')} />; })()
              : status.load === 'over'
              ? <ForYouCard kicker="מומלץ להיום" icon="stretch" title="יום קל ומתיחות" tag="● התאוששות" tone="purple" onClick={() => setStretch(tiredRegion)} />
              : <ForYouCard kicker="מומלץ להיום" icon="dumbbell" title={focusHe ? `${focusHe}${place === 'gym' ? ' בחדר כושר' : ' בבית'}` : 'אימון מאוזן'} tag={`● ${minutes}′`} tone="orange"
                  onClick={() => build(true, status.focus)} />}
            {bestClass && (() => { const s = spot(bestClass.c, Date.now()); return (
              <ForYouCard kicker={`${KIND_HE[classify(bestClass.c.name).kind].icon} שיעור בנעים`} icon="calendar" title={`${classTitle(bestClass.c.name)} ${bestClass.c.start}`} tone="purple"
                tag={`● ${s.state === 'open' && bestClass.c.max ? `${s.left} מקומות` : spotHe(s, bestClass.c)}`} onClick={() => setClassesOpen(true)} />); })()}
            <ForYouCard kicker="אין זמן?" icon="home" title="אימון בית מהיר" tag="● 5 · 10 · 15′" tone="blue" onClick={() => setQuickPick(true)} />
            <ForYouCard kicker="טיפ תזונה" icon="egg" green tone="green" onClick={() => setTab('nutrition')}
              title={proteinLeft > 0 ? `חסרים לך ${proteinLeft} ג׳ חלבון` : 'יעד החלבון הושג 💪'} tag={proteinLeft > 0 ? 'רעיונות לארוחה' : 'כל הכבוד'} />
            <ForYouCard kicker="התאוששות" icon="stretch" title={`מתיחות ל${REGION_HE[tiredRegion]}`} tag="● 10 דק׳" tone="purple" onClick={() => setStretch(tiredRegion)} />
          </div>
        </section>
      )}

      <MoveCard />

      <PlanCard />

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

      <GoalRings />

      <WeeklySetsCard weekly={weekly} onPick={setMuscleOpen} />

      <LastWeekCard />

      {sessions.length > 0 && <button className="block w-full text-right" onClick={() => setTab('progress')} aria-label="הרמה וההישגים שלי"><LevelCard compact /></button>}

      {install.canInstall && (
        <button className="card w-full p-4 text-right flex items-center gap-3" onClick={install.prompt}>
          <Download className="text-amber-400" /> <span><b>התקן את סט נעים בטלפון</b><br /><span className="muted text-sm">נפתח כמו אפליקציה ועובד גם בלי אינטרנט</span></span>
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
      </div>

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

    </div>
  );
}
