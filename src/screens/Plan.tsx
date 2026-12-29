import { useLiveQuery } from 'dexie-react-hooks';
import { track as trackEvent } from '../lib/analytics';
import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { NumField, Sheet } from '../components/ui';
import { ProgramEditor } from '../components/ProgramEditor';
import { db } from '../data/db';
import { EX_BY_ID } from '../content/exercises';
import { dayKey, suggestAdjust, weeklyRate } from '../engine/nutrition';
import {
  AIMS, AREAS, BLOCKERS, careMessage, checkinDue, lengthHe, MAX_WEEKS, MIN_WEEKS, planDay, planLength, planTargets, planWeeks, RULES, suggestTrack, TRACKS, weekSteps,
  type Aim, type Area, type Blocker, type Plan, type PlanCheckin, type Track,
} from '../engine/plan';
import { sampleDay } from '../engine/sampleDay';
import { personalRecords } from '../engine/stats';
import { DAYS_HE } from '../lib/reminders';
import { r0, r1, targetsFor } from '../lib/nutri';
import { useApp } from '../lib/store';
import { isWorkout, type Profile, type Session } from '../engine/model';

const DAY = 864e5;
const done = (s: Session) => s.exercises.some((e) => e.sets.some((x) => x.done));

/** Average of the weigh-ins of the last 7 days (falls back to the latest one). */
function weekAvg(ws: { date: string; kg: number }[], now = Date.now()): number | undefined {
  const recent = ws.filter((w) => now - new Date(`${w.date}T12:00:00`).getTime() < 7 * DAY);
  if (recent.length) return r1(recent.reduce((a, w) => a + w.kg, 0) / recent.length);
  return ws.length ? [...ws].sort((a, b) => b.date.localeCompare(a.date))[0].kg : undefined;
}

export function PlanScreen() {
  const { profile, setTab } = useApp();
  const [editing, setEditing] = useState<false | 'edit' | 'next'>(false);
  if (!profile) return null;
  return (
    <div className="space-y-4 pb-4">
      <header className="flex items-center gap-2">
        <button className="w-11 h-11 rounded-full grid place-items-center well" aria-label="חזרה למסך הבית" onClick={() => (editing ? setEditing(false) : setTab('today'))}><ChevronRight size={22} /></button>
        <h1 className="text-2xl font-black">התהליך שלי</h1>
      </header>
      {!profile.plan || editing ? <PlanWizard profile={profile} next={editing === 'next'} onDone={() => setEditing(false)} /> : <PlanView profile={profile} plan={profile.plan} onEdit={() => setEditing('edit')} onNext={() => setEditing('next')} />}
    </div>
  );
}

/* ───────────────────────── wizard ───────────────────────── */

function PlanWizard({ profile, next, onDone }: { profile: Profile; next?: boolean; onDone: () => void }) {
  const { saveProfile } = useApp();
  // a finished plan starts the next process fresh (new start, new numbers); otherwise this edits the current one
  const prev = profile.plan;
  const old = next ? undefined : prev;
  const seed = old ?? prev;
  const [step, setStep] = useState(0);
  const [aim, setAim] = useState<Aim | null>(seed?.aim ?? null);
  const [areas, setAreas] = useState<Area[]>(seed?.areas ?? []);
  const [blockers, setBlockers] = useState<Blocker[]>(seed?.blockers ?? []);
  const lastWaist = useLiveQuery(() => db.measures.orderBy('date').reverse().filter((m) => !!m.waist).first(), []);
  const [waist, setWaist] = useState<number | undefined>(old?.startWaist);
  const [why, setWhy] = useState(seed?.why ?? '');
  const [track, setTrack] = useState<Track | null>(old?.track ?? null);
  const [goalKg, setGoalKg] = useState<number | undefined>(old?.goalKg ?? (next ? undefined : profile.targetKg));
  const [hasDate, setHasDate] = useState(!!old?.eventDate);
  const [eventDate, setEventDate] = useState(old?.eventDate ?? '');
  const [eventName, setEventName] = useState(old?.eventName ?? '');
  // an older 90-day plan keeps its length unless the person changes it
  const [weeksSet, setWeeksSet] = useState<number | null>(old ? planWeeks(old) : null);
  const w = waist ?? lastWaist?.waist;

  const sug = aim ? suggestTrack({ aim, sex: profile.sex, heightCm: profile.heightCm, weightKg: profile.weightKg, waistCm: w, age: profile.age }) : null;
  const chosen: Track = track ?? sug?.track ?? 'maintain';
  const moving = chosen === 'cut' || chosen === 'bulk';
  const goalOk = moving && goalKg !== undefined && (chosen === 'cut' ? goalKg < profile.weightKg : goalKg > profile.weightKg) ? goalKg : undefined;
  const len = aim ? planLength({ aim, track: chosen, weightKg: profile.weightKg, heightCm: profile.heightCm, age: profile.age, goalKg: goalOk, eventDate: hasDate && eventDate ? eventDate : undefined }) : null;
  const weeks = weeksSet ?? len?.weeks ?? 12;
  const maxW = hasDate ? 26 : MAX_WEEKS;
  const tg = planTargets(chosen, profile.weightKg, profile.age, w, weeks, len?.goalKg ?? goalOk);
  const short = moving && goalOk !== undefined && !len?.warn && Math.abs(tg.milestones[1] - goalOk) >= 0.5;
  const kcal = targetsFor({ ...profile, goal: TRACKS[chosen].goal });
  const toggle = <T,>(list: T[], x: T, max = 99) => (list.includes(x) ? list.filter((y) => y !== x) : list.length < max ? [...list, x] : list);
  const steps = ['המטרה', 'איפה', 'מה עצר', 'הלמה', 'המסלול', 'הזמן'];
  const unitHe = tg.unit === 'cm' ? 'ס״מ' : 'ק״ג';
  const legacy = !!old && !old.weeks && weeks === 13;
  const chapterNext = next && prev?.totalWeeks && prev.totalWeeks > planWeeks(prev) ? (prev.chapter ?? 1) + 1 : undefined;

  const commit = async () => {
    const plan: Plan = {
      start: old?.start ?? dayKey(), aim: aim!, areas, blockers, why: why.trim() || undefined, track: chosen,
      startKg: old?.startKg ?? profile.weightKg, startWaist: old?.startWaist ?? w, milestones: tg.milestones, unit: tg.unit,
      checkins: old?.checkins ?? [], celebrated: old?.celebrated,
      weeks: legacy ? undefined : weeks, goalKg: goalOk,
      eventDate: hasDate && eventDate ? eventDate : undefined, eventName: hasDate && eventName.trim() ? eventName.trim() : undefined,
      chapter: chapterNext ?? (len?.totalWeeks ? old?.chapter ?? 1 : undefined),
      totalWeeks: len?.totalWeeks && weeks < len.totalWeeks ? len.totalWeeks : undefined,
    };
    trackEvent('plan-start');
    await saveProfile({ ...profile, plan, goal: TRACKS[chosen].goal, targetKg: tg.unit === 'kg' && moving ? goalOk ?? tg.milestones[1] : profile.targetKg });
    if (waist && waist !== lastWaist?.waist) {
      const today = dayKey();
      const cur = await db.measures.get(today);
      await db.measures.put({ ...(cur ?? { date: today }), waist });
    }
    onDone();
  };

  const card = (on: boolean) => `w-full text-right rounded-2xl p-3.5 border-2 ${on ? 'border-amber-400' : 'border-transparent'} well`;
  return (
    <section className="space-y-4" aria-label="בניית התהליך">
      <div className="flex gap-1" aria-label={`שלב ${step + 1} מתוך ${steps.length}`}>
        {steps.map((s, i) => <i key={s} className="h-1.5 flex-1 rounded-full" style={{ background: i <= step ? '#FFB020' : 'rgba(127,127,127,.25)' }} />)}
      </div>

      {step === 0 && (
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold">{next ? 'סיימת תהליך. מה הלאה?' : 'מה אתה הכי רוצה שיקרה?'}</h2>
          <p className="text-sm muted">לכל אחד מטרה אחרת — והתהליך נבנה סביב שלך, כולל כמה זמן הוא יימשך.</p>
          {(Object.keys(AIMS) as Aim[]).map((a) => (
            <button key={a} className={card(aim === a)} aria-pressed={aim === a} onClick={() => { setAim(a); setTrack(null); }}>
              <div className="font-bold text-lg">{AIMS[a].icon} {AIMS[a].he}</div>
              <div className="text-sm muted">{AIMS[a].sub}</div>
            </button>
          ))}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold">איפה הכי חשוב לך להשתפר?</h2>
          <p className="text-sm muted">עד 3. השרירים האלה יקבלו בערך רבע יותר נפח, ויופיעו ראשונים באימון.</p>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(AREAS) as Area[]).map((a) => (
              <button key={a} className={`chip !min-h-[52px] text-base justify-center ${areas.includes(a) ? 'chip-on' : ''}`} aria-pressed={areas.includes(a)} onClick={() => setAreas(toggle(areas, a, 3))}>{AREAS[a].icon} {AREAS[a].he}</button>
            ))}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold">מה עצר אותך עד היום?</h2>
          <p className="text-sm muted">בכנות. אפשר כמה — התהליך יתחיל בדיוק מזה.</p>
          <div className="grid grid-cols-1 gap-2">
            {(Object.keys(BLOCKERS) as Blocker[]).map((b) => (
              <button key={b} className={`chip !min-h-[48px] text-base ${blockers.includes(b) ? 'chip-on' : ''}`} aria-pressed={blockers.includes(b)} onClick={() => setBlockers(toggle(blockers, b))}>{BLOCKERS[b].icon} {BLOCKERS[b].he}</button>
            ))}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold">למה זה חשוב לך עכשיו?</h2>
            <p className="text-sm muted">משפט אחד, במילים שלך. נזכיר לך אותו בימים שקשה לצאת לאימון.</p>
            <textarea className="field min-h-[84px]" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} placeholder="למשל: אני רוצה להרגיש חזק ובטוח בעצמי בחוף הים בקיץ" aria-label="למה זה חשוב לך" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-extrabold">היקף מותניים</h2>
            <p className="text-sm muted">בגובה הטבור, בטן רפויה, בבוקר. זה הנתון שהכי עוזר להחליט אם לגדול, לחטב או גם וגם. אין מטר? אפשר לדלג.</p>
            <NumField label="היקף מותניים" suffix="ס״מ" value={waist ?? lastWaist?.waist} onChange={(v) => { setWaist(v); setTrack(null); }} step={0.5} />
          </div>
        </div>
      )}

      {step === 4 && sug && (
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold">ההמלצה שלי בשבילך</h2>
          <div className="card p-4 space-y-2" style={{ borderColor: '#FFB020' }}>
            <div className="text-2xl font-black">{TRACKS[chosen].he}</div>
            <p className="text-sm muted">{TRACKS[chosen].sub}</p>
            {chosen === sug.track ? <p className="text-sm leading-relaxed">{sug.why}</p> : <p className="text-sm text-amber-500">בחרת מסלול אחר מההמלצה ({TRACKS[sug.track].he}) — זה בסדר, הכול יכויל לפי הבחירה שלך.</p>}
          </div>
          <div className="flex gap-1.5 flex-wrap" role="group" aria-label="מסלול אחר">
            {(Object.keys(TRACKS) as Track[]).map((t) => <button key={t} className={`chip !min-h-[38px] text-sm ${chosen === t ? 'chip-on' : ''}`} aria-pressed={chosen === t} onClick={() => setTrack(t)}>{TRACKS[t].he}</button>)}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="קלוריות ביום" value={`${r0(kcal.kcal)}`} />
            <Stat label="חלבון ביום" value={`${r0(kcal.p)} ג׳`} />
            <Stat label="קצב בחודש" value={chosen === 'maintain' || chosen === 'recomp' ? 'משקל יציב' : `${Math.abs(tg.monthly[0])}–${Math.abs(tg.monthly[1])} ק״ג`} />
          </div>
          <p className="text-xs muted">ההערכה הראשונית מתעדכנת כל שבוע לפי המשקל והמותניים שלך בצ׳ק־אין. זו לא המלצה רפואית.</p>
        </div>
      )}

      {step === 5 && len && (
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold">כמה זמן ולאן</h2>
          {moving && (
            <div className="space-y-1.5">
              <p className="text-sm muted">{chosen === 'cut' ? 'לאיזה משקל אתה רוצה להגיע? אפשר לדלג — נציע יעד בריא.' : 'יש משקל שאתה רוצה להגיע אליו? אפשר לדלג.'}</p>
              <NumField label="משקל יעד" suffix="ק״ג" value={goalKg} onChange={(v) => { setGoalKg(v); setWeeksSet(null); }} step={0.5} />
              {goalKg !== undefined && goalOk === undefined && <p className="text-xs text-amber-500">{chosen === 'cut' ? 'במסלול חיטוב היעד צריך להיות נמוך מהמשקל של היום.' : 'במסלול מסה היעד צריך להיות גבוה מהמשקל של היום.'}</p>}
            </div>
          )}
          <label className="flex items-center gap-2 min-h-[44px]">
            <input type="checkbox" className="w-5 h-5" checked={hasDate} onChange={(e) => { setHasDate(e.target.checked); setWeeksSet(null); }} />
            <span className="font-bold">יש לי תאריך יעד</span><span className="text-sm muted">(חתונה, חופשה, תחרות…)</span>
          </label>
          {hasDate && (
            <div className="grid grid-cols-2 gap-2">
              <input type="date" className="field ltr" value={eventDate} min={dayKey()} onChange={(e) => { setEventDate(e.target.value); setWeeksSet(null); }} aria-label="תאריך היעד" />
              <input className="field" value={eventName} onChange={(e) => setEventName(e.target.value)} placeholder="מה התאריך?" maxLength={30} aria-label="מה התאריך" />
            </div>
          )}
          <div className="card p-4 space-y-3" style={{ borderColor: '#FFB020' }}>
            <div className="flex items-center justify-between gap-2">
              <button className="w-12 h-12 rounded-full well text-2xl font-black" aria-label="שבוע פחות" disabled={weeks <= MIN_WEEKS} onClick={() => setWeeksSet(Math.max(MIN_WEEKS, weeks - 1))}>−</button>
              <div className="text-center"><div className="text-3xl font-black"><span className="ltr">{weeks}</span> שבועות</div><div className="text-xs muted">עד {fmtEnd(old?.start ?? dayKey(), weeks)}</div></div>
              <button className="w-12 h-12 rounded-full well text-2xl font-black" aria-label="שבוע יותר" disabled={weeks >= maxW} onClick={() => setWeeksSet(Math.min(maxW, weeks + 1))}>+</button>
            </div>
            {weeksSet === null || weeksSet === len.weeks
              ? <p className="text-sm leading-relaxed">{len.why}</p>
              : <p className="text-sm">המלצתי: <b>{len.weeks} שבועות</b> — {len.why} <button className="underline text-amber-500" onClick={() => setWeeksSet(null)}>חזור להמלצה</button></p>}
            {len.warn && <p className="text-sm text-amber-500 leading-relaxed">{len.warn}</p>}
            {weeks < 6 && !hasDate && <p className="text-xs muted">פחות מ־6 שבועות זה מעט כדי לראות שינוי בגוף — אבל מספיק כדי לבנות שגרה.</p>}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="עכשיו" value={tg.unit === 'cm' ? `${w} ס״מ` : `${profile.weightKg} ק״ג`} />
            <Stat label={`יעד שבוע ${Math.floor(weeks / 2)}`} value={`${tg.milestones[0]} ${unitHe}`} />
            <Stat label="יעד בסוף" value={`${tg.milestones[1]} ${unitHe}`} />
          </div>
          {short && <p className="text-sm muted">בקצב המתוכנן תהיה בסוף התהליך בערך ב־{tg.milestones[1]} ק״ג. ל־{goalOk} ק״ג ממשיכים בפרק הבא — או מוסיפים שבועות.</p>}
        </div>
      )}

      <div className="flex gap-2 pt-1">
        {step > 0 && <button className="btn btn-ghost !min-h-[50px]" onClick={() => setStep(step - 1)}>הקודם</button>}
        {step < 5
          ? <button className="btn btn-primary flex-1 !min-h-[50px]" disabled={step === 0 && !aim} onClick={() => setStep(step + 1)}>{step === 3 && !why && !(waist ?? lastWaist?.waist) ? 'דלג' : 'המשך'}</button>
          : <button className="btn btn-primary flex-1 !min-h-[54px] text-lg" onClick={commit}>{old ? 'שמור את השינויים' : `אני מתחייב ל־${legacy ? '90 יום' : `${weeks} שבועות`} 🤝`}</button>}
      </div>
    </section>
  );
}

const fmtEnd = (start: string, weeks: number) => new Date(new Date(`${start}T12:00:00`).getTime() + (weeks * 7 - 1) * DAY).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' });

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl well p-2.5"><div className="font-black text-lg leading-tight">{value}</div><div className="text-[11px] muted mt-0.5">{label}</div></div>;
}

/* ───────────────────────── the plan ───────────────────────── */

function PlanView({ profile, plan, onEdit, onNext }: { profile: Profile; plan: Plan; onEdit: () => void; onNext: () => void }) {
  const { sessions, setTab, saveProfile } = useApp();
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? [];
  const measures = useLiveQuery(() => db.measures.orderBy('date').toArray(), []) ?? [];
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray(), []) ?? [];
  const [checkin, setCheckin] = useState(false);
  const [allSteps, setAllSteps] = useState(false);
  const [ownProgram, setOwnProgram] = useState(false);
  const now = Date.now();
  const pd = planDay(plan, now);
  const t = targetsFor(profile);
  const tpw = profile.trainDays?.length || profile.trainPerWeek || 3;
  const kg = weekAvg(weights, now);
  const waist = [...measures].reverse().find((m) => m.waist)?.waist;
  const workouts = sessions.filter(isWorkout).map((s) => s.end ?? s.start);
  const moves = sessions.filter((s) => s.loose).map((s) => s.start);
  const prs = personalRecords(sessions, now).filter((p) => p.isNew).length;
  const care = careMessage({ now, name: profile.name, plan, workouts, moves, trainPerWeek: tpw, currentKg: kg, latestWaist: waist, prsThisWeek: prs, proteinDays: 0 });
  const steps = weekSteps(plan, tpw);
  const day = sampleDay({ targets: t, wake: profile.wakeAt, sleep: profile.sleepAt, shake: plan.blockers.includes('eating') || plan.track === 'bulk' });
  const unit = plan.unit === 'cm' ? 'ס״מ' : 'ק״ג';
  const due = checkinDue(plan, now);

  // tracking this week
  const weighins = weights.filter((w) => now - new Date(`${w.date}T12:00:00`).getTime() < 7 * DAY).length;
  const waistWeek = measures.some((m) => m.waist && now - new Date(`${m.date}T12:00:00`).getTime() < 7 * DAY);
  const lastPhoto = photos.length ? photos[photos.length - 1].date : null;
  const photoOk = !!lastPhoto && now - new Date(`${lastPhoto}T12:00:00`).getTime() < 30 * DAY;
  const weekWorkouts = workouts.filter((x) => now - x < 7 * DAY).length;

  // the rule that matches now
  const rate = weeklyRate(weights, now);
  const sug = suggestAdjust(rate, TRACKS[plan.track].goal, profile.weightKg, profile.age);
  const ruleNow = rate === null ? null : sug ? (sug.delta > 0 ? 'slow' : 'fast') : plan.track === 'recomp' ? 'recomp' : 'ok';

  const celebrate = async (idx: number) => saveProfile({ ...profile, plan: { ...plan, celebrated: [...(plan.celebrated ?? []), idx] } });
  const careTone = care.tone === 'go' ? 'rgba(63,185,132,.12)' : care.tone === 'warn' ? 'rgba(255,176,32,.14)' : 'rgba(120,140,255,.10)';

  if (pd.done) return <PlanDone profile={profile} plan={plan} kg={kg} waist={waist} onNew={onNext} />;

  return (
    <div className="space-y-4">
      <section className="card p-4 space-y-2" aria-label="ההתקדמות בתהליך">
        <div className="flex items-baseline justify-between">
          <div className="text-lg font-black">יום <span className="ltr">{pd.day}</span> מתוך <span className="ltr">{pd.total}</span></div>
          <div className="text-sm muted">שבוע {pd.week} מתוך {pd.weeks} · {pd.phase}</div>
        </div>
        {(plan.eventName || plan.chapter) && <p className="text-sm muted">{plan.chapter ? `פרק ${plan.chapter}${plan.totalWeeks ? ` · הדרך כולה כ־${plan.totalWeeks} שבועות` : ''}` : ''}{plan.chapter && plan.eventName ? ' · ' : ''}{plan.eventName ? `🎯 ${plan.eventName}` : ''}</p>}
        <div className="h-3 rounded-full overflow-hidden" style={{ background: 'rgba(127,127,127,.2)' }} role="progressbar" aria-valuenow={pd.day} aria-valuemin={1} aria-valuemax={pd.total}>
          <i className="block h-full rounded-full" style={{ width: `${(pd.day / pd.total) * 100}%`, background: 'linear-gradient(90deg,#FF6B4A,#FFB020)' }} />
        </div>
      </section>

      <section className="rounded-3xl p-4 space-y-2" style={{ background: careTone }} role="status" aria-label="הודעה מהמאמן">
        <div className="flex items-start gap-2.5">
          <span className="text-3xl leading-none" aria-hidden>{care.icon}</span>
          <div className="flex-1"><div className="font-extrabold text-lg">{care.title}</div><p className="text-sm leading-relaxed mt-0.5">{care.text}</p></div>
        </div>
        {care.action === 'checkin' && <button className="btn btn-primary w-full !min-h-[46px]" onClick={() => setCheckin(true)}>לצ׳ק־אין של שבוע {due}</button>}
        {care.action === 'workout' && <button className="btn btn-primary w-full !min-h-[46px]" onClick={() => setTab('workout')}>לאימון קצר</button>}
        {care.action === 'celebrate' && care.milestone !== undefined && <button className="btn btn-primary w-full !min-h-[46px]" onClick={() => celebrate(care.milestone!)}>תודה! ממשיכים 💪</button>}
      </section>

      {plan.why && (
        <blockquote className="card p-4 text-center">
          <p className="text-lg font-bold leading-relaxed">״{plan.why}״</p>
          <footer className="text-xs muted mt-1">הלמה שלך</footer>
        </blockquote>
      )}

      <section className="card p-4 space-y-3" aria-label="המסלול והיעדים">
        <div className="section-title !mb-0">{AIMS[plan.aim].icon} {AIMS[plan.aim].he} · {TRACKS[plan.track].he}</div>
        <p className="text-sm muted">{TRACKS[plan.track].sub}</p>
        {plan.areas.length > 0 && <div className="flex gap-1.5 flex-wrap">{plan.areas.map((a) => <span key={a} className="chip !min-h-[32px] !py-0.5 text-sm">{AREAS[a].icon} {AREAS[a].he}</span>)}</div>}
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="התחלה" value={`${plan.unit === 'cm' ? plan.startWaist : plan.startKg} ${unit}`} />
          <Stat label={`יעד שבוע ${Math.floor(pd.weeks / 2)}`} value={`${plan.milestones[0]} ${unit}`} />
          <Stat label="יעד בסוף" value={`${plan.milestones[1]} ${unit}`} />
          <Stat label="עכשיו" value={plan.unit === 'cm' ? (waist ? `${waist} ס״מ` : '—') : kg ? `${kg} ק״ג` : '—'} />
          <Stat label="קלוריות" value={`${r0(t.kcal)}`} />
          <Stat label="חלבון" value={`${r0(t.p)} ג׳`} />
        </div>
        <p className="text-xs muted">ועוד: 7–9 שעות שינה. השריר נבנה בשינה, לא באימון.</p>
      </section>

      <section className="card p-4 space-y-2" aria-label="הצעד של השבוע">
        <div className="section-title !mb-0">👣 הצעד של שבוע {pd.week}</div>
        <p className="text-[15px] leading-relaxed">{steps[pd.week - 1]}</p>
        <button className="text-sm underline text-amber-500 min-h-[40px]" onClick={() => setAllSteps(!allSteps)} aria-expanded={allSteps}>{allSteps ? 'הסתר' : `כל ${pd.weeks} השבועות`}</button>
        {allSteps && (
          <ol className="space-y-1.5 text-sm">
            {steps.map((s, i) => <li key={i} className={`flex gap-2 ${i + 1 < pd.week ? 'muted line-through' : i + 1 === pd.week ? 'font-bold' : ''}`}><span className="ltr w-6 shrink-0">{i + 1}.</span><span>{s}</span></li>)}
          </ol>
        )}
      </section>

      <section className="card p-4 space-y-2" aria-label="האימונים">
        <div className="section-title !mb-0">🏋️ האימונים</div>
        <p className="text-sm leading-relaxed">
          <b className="ltr">{tpw}</b> אימונים בשבוע{profile.trainDays?.length ? <> · ימים {profile.trainDays.map((d) => DAYS_HE[d]).join(' ')}</> : ''}.
          {' '}כל אימון נבנה לפי מה שכל שריר צריך השבוע{plan.areas.length ? <>, עם דגש על {plan.areas.map((a) => AREAS[a].he).join(', ')}</> : ''}. כ־10–18 סטים לשריר בשבוע, רוב הסטים כשנשארות עוד כשתי חזרות בטנק.
        </p>
        {profile.program?.active
          ? <p className="text-sm rounded-2xl well p-3">📋 אתה מתאמן לפי <b>{profile.program.name}</b> — <span className="ltr">{profile.program.days.length}</span> ימים. האפליקציה מריצה אותה עם העמסה הדרגתית בטווח החזרות שלך.</p>
          : null}
        <button className="btn btn-primary w-full !min-h-[46px]" onClick={() => setTab('workout')}>{profile.program?.active ? 'לאימון של היום מהתוכנית' : 'לבניית האימון של היום'}</button>
        <button className="text-sm underline w-full min-h-[40px] text-amber-500" onClick={() => setOwnProgram(true)}>{profile.program ? 'עריכת התוכנית שלי' : '📋 יש לי תוכנית משלי — להכניס אותה'}</button>
        <ProgramEditor open={ownProgram} onClose={() => setOwnProgram(false)} />
      </section>

      <section className="card p-4 space-y-3" aria-label="יום אכילה לדוגמה">
        <div className="section-title !mb-0">🍽️ יום אכילה לדוגמה</div>
        <p className="text-xs muted">מחושב לפי היעד שלך: <b className="ltr">{day.total.kcal}</b> קק״ל (יעד <span className="ltr">{r0(t.kcal)}</span>) ו־<b className="ltr">{day.total.p}</b> ג׳ חלבון (יעד <span className="ltr">{r0(t.p)}</span>{day.total.p > t.p + 10 ? ' — קצת מעל זה בסדר גמור' : ''}). רעיון בלבד — כל ארוחה אפשר להחליף.</p>
        {day.meals.map((m) => (
          <div key={m.title} className="rounded-2xl well p-3">
            <div className="flex items-baseline justify-between"><b>{m.icon} <span className="ltr">{m.time}</span> {m.title}</b><span className="text-xs muted"><span className="ltr">{m.m.kcal}</span> קק״ל · <span className="ltr">{m.m.p}</span> ג׳ חלבון</span></div>
            <ul className="text-sm mt-1 space-y-0.5">{m.items.map((x) => <li key={x.id}>• {x.he} — {x.unit ?? `${x.grams} ג׳`}</li>)}</ul>
          </div>
        ))}
      </section>

      <Overload sessions={sessions} />

      <section className="card p-4 space-y-2" aria-label="מעקב שבועי">
        <div className="section-title !mb-0">📏 איך נדע שאתה מתקדם</div>
        <Check ok={weighins >= 4} text={`שקילה בבוקר 4 פעמים בשבוע — השבוע: ${weighins}`} act={() => setTab('nutrition')} />
        <Check ok={waistWeek} text="היקף מותניים פעם בשבוע" act={() => setTab('progress')} />
        <Check ok={photoOk} text={`תמונה פעם בחודש (מלפנים, מהצד, מאחור)${lastPhoto ? '' : ' — עוד אין'}`} act={() => setTab('progress')} />
        <Check ok={weekWorkouts >= tpw} text={`אימונים השבוע: ${weekWorkouts} מתוך ${tpw}`} act={() => setTab('workout')} />
        {!due && pd.day >= 6 && <button className="text-sm underline muted min-h-[40px]" onClick={() => setCheckin(true)}>צ׳ק־אין עכשיו</button>}
      </section>

      <section className="card p-4 space-y-2" aria-label="כללי ההתאמה">
        <div className="section-title !mb-0">⚖️ כללי ההתאמה</div>
        <p className="text-xs muted">ככה מתאימים את התהליך כל שבוע — האפליקציה מסמנת איפה אתה עכשיו.</p>
        {RULES.filter((r) => plan.track === 'recomp' || plan.track === 'maintain' ? r.id !== 'slow' : r.id !== 'recomp').map((r) => (
          <div key={r.id} className={`rounded-2xl p-2.5 text-sm grid grid-cols-[1fr_auto] gap-2 ${ruleNow === r.id ? 'font-bold' : ''}`} style={{ background: ruleNow === r.id ? 'rgba(255,176,32,.18)' : 'rgba(127,127,127,.08)' }}>
            <span>{r.when}</span><span className="text-left">{r.then}</span>
          </div>
        ))}
        {rate === null && <p className="text-xs muted">צריך שקילות של שבועיים כדי לסמן — כל שקילה מקרבת.</p>}
      </section>

      <div className="flex gap-2">
        <button className="btn btn-ghost flex-1 !min-h-[44px]" onClick={onEdit}>לשנות מטרה או מסלול</button>
      </div>

      <CheckinSheet open={checkin} onClose={() => setCheckin(false)} profile={profile} plan={plan} week={due ?? pd.week} kg={kg} waist={waist} />
    </div>
  );
}

function Check({ ok, text, act }: { ok: boolean; text: string; act: () => void }) {
  return (
    <button className="w-full flex items-center gap-2.5 text-right text-sm min-h-[40px]" onClick={act}>
      <span className="w-6 h-6 rounded-full grid place-items-center text-xs font-black shrink-0" style={{ background: ok ? '#3FB984' : 'rgba(127,127,127,.25)', color: '#fff' }} aria-hidden>{ok ? '✓' : ''}</span>
      <span className={ok ? 'muted' : ''}>{text}</span>
    </button>
  );
}

/** Progressive overload, shown on the person's own most-trained exercise. */
function Overload({ sessions }: { sessions: Session[] }) {
  const rows = useMemo(() => {
    const count: Record<string, number> = {};
    sessions.filter(done).forEach((s) => s.exercises.forEach((e) => { if (e.sets.some((x) => x.done)) count[e.exerciseId] = (count[e.exerciseId] ?? 0) + 1; }));
    const id = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!id || count[id] < 2) return null;
    const last = [...sessions].filter((s) => s.exercises.some((e) => e.exerciseId === id && e.sets.some((x) => x.done))).sort((a, b) => a.start - b.start).slice(-5);
    return { name: EX_BY_ID[id]?.he ?? id, rows: last.map((s) => {
      const sets = s.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets.filter((x) => x.done));
      const wgt = Math.max(...sets.map((x) => x.weight ?? 0));
      return { date: new Date(s.start).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }), weight: wgt, reps: sets.map((x) => x.reps).join(', ') };
    }) };
  }, [sessions]);
  const example = [['1', '20', '8, 8, 8, 8'], ['2', '20', '10, 9, 9, 8'], ['3', '20', '11, 11, 10, 10'], ['4', '20', '12, 12, 12, 12'], ['5', '22', '8, 8, 8, 8']];
  return (
    <section className="card p-4 space-y-2" aria-label="איך שריר גדל">
      <div className="section-title !mb-0">📈 איך שריר באמת גדל</div>
      <p className="text-sm leading-relaxed">העמסה הדרגתית: באותו משקל מוסיפים חזרות עד שמגיעים לראש הטווח בכל הסטים — ואז מעלים משקל ומתחילים שוב מלמטה. האפליקציה מציעה את זה לבד בכל אימון.</p>
      <table className="w-full text-sm text-center table-fixed">
        <thead><tr className="muted text-xs"><th className="font-semibold py-1 w-1/4">{rows ? 'אימון' : 'שבוע'}</th><th className="font-semibold w-1/4">משקל</th><th className="font-semibold w-1/2">חזרות</th></tr></thead>
        <tbody>
          {rows ? rows.rows.map((r, i) => <tr key={i}><td className="py-1 ltr">{r.date}</td><td className="ltr">{r.weight || '—'}</td><td className="ltr">{r.reps}</td></tr>)
            : example.map(([w, kg, reps]) => <tr key={w}><td className="py-1">{w}</td><td className="ltr">{kg}</td><td className="ltr">{reps}</td></tr>)}
        </tbody>
      </table>
      <p className="text-xs muted">{rows ? `מתוך האימונים שלך ב${rows.name}.` : 'דוגמה — אחרי כמה אימונים תופיע כאן הטבלה שלך.'} מנוחה: 2–3 דקות בתרגילים גדולים, 1–2 בקטנים.</p>
    </section>
  );
}

function CheckinSheet({ open, onClose, profile, plan, week, kg, waist }: { open: boolean; onClose: () => void; profile: Profile; plan: Plan; week: number; kg?: number; waist?: number }) {
  const { saveProfile } = useApp();
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? [];
  const [w, setW] = useState<number | undefined>(undefined);
  const [feel, setFeel] = useState<PlanCheckin['feel']>();
  const [note, setNote] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [delta, setDelta] = useState(0);
  const rate = weeklyRate(weights);
  const sug = suggestAdjust(rate, TRACKS[plan.track].goal, profile.weightKg, profile.age);
  const save = async () => {
    const c: PlanCheckin = { week, date: dayKey(), kg, waist: w ?? waist, feel, note: note.trim() || undefined };
    const next = { ...plan, checkins: [...plan.checkins.filter((x) => x.week !== week), c] };
    await saveProfile({ ...profile, plan: next });
    if (w) { const today = dayKey(); const cur = await db.measures.get(today); await db.measures.put({ ...(cur ?? { date: today }), waist: w }); }
    const prevWaist = [...plan.checkins].filter((x) => x.week < week && x.waist).sort((a, b) => b.week - a.week)[0]?.waist ?? plan.startWaist;
    const wd = w && prevWaist ? r1(w - prevWaist) : null;
    const parts: string[] = [];
    if (rate === null) parts.push('עוד אין מספיק שקילות לחישוב קצב — שקילה 4 בקרים בשבוע תאפשר לדייק מהשבוע הבא.');
    else if (sug) { parts.push(sug.text); setDelta(sug.delta); }
    else parts.push(`קצב של ${rate > 0 ? '+' : ''}${rate} ק״ג בשבוע — בדיוק בטווח. לא משנים כלום.`);
    if (wd !== null) parts.push(wd < 0 ? `המותניים ירדו ${-wd} ס״מ 👏` : wd > 0.9 && plan.track === 'bulk' ? `המותניים עלו ${wd} ס״מ — עוקבים; אם זה ממשיך, מורידים מעט קלוריות.` : 'המותניים יציבים.');
    if (feel && feel <= 2) parts.push('שבוע קשה — השבוע הבא יכול להיות קל יותר. העיקר לא לעצור.');
    else if (feel && feel >= 4) parts.push('מרגיש טוב — זה הזמן לדחוף קצת בחזרות.');
    setResult(parts.join(' '));
  };
  const apply = async () => { await saveProfile({ ...profile, kcalAdjust: (profile.kcalAdjust ?? 0) + delta }); setDelta(0); onClose(); setResult(null); };
  const close = () => { onClose(); setResult(null); setDelta(0); };
  const FEEL = ['😫', '😕', '😐', '🙂', '💪'];
  return (
    <Sheet open={open} onClose={close} title={`צ׳ק־אין · שבוע ${week}`}>
      {result ? (
        <div className="space-y-3">
          <p className="text-[15px] leading-relaxed">{result}</p>
          {delta !== 0 && <button className="btn btn-primary w-full !min-h-[48px]" onClick={apply}>{delta > 0 ? `להוסיף ${delta}` : `להוריד ${-delta}`} קק״ל ביום</button>}
          <button className="btn btn-ghost w-full !min-h-[44px]" onClick={close}>{delta !== 0 ? 'לא עכשיו' : 'סגור'}</button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl well p-3 text-sm">ממוצע משקל השבוע: <b className="ltr">{kg ?? '—'}</b> {kg ? 'ק״ג' : '(אין שקילות — אפשר להוסיף בעמוד התזונה)'}</div>
          <NumField label="היקף מותניים היום" suffix="ס״מ" value={w ?? waist} onChange={setW} step={0.5} />
          <div>
            <div className="text-sm muted mb-1.5">איך היה השבוע?</div>
            <div className="flex justify-between" role="group" aria-label="איך היה השבוע">
              {FEEL.map((f, i) => <button key={f} className={`w-12 h-12 rounded-2xl text-2xl ${feel === i + 1 ? 'ring-2 ring-amber-400' : ''} well`} aria-pressed={feel === i + 1} aria-label={`${i + 1} מתוך 5`} onClick={() => setFeel((i + 1) as PlanCheckin['feel'])}>{f}</button>)}
            </div>
          </div>
          <textarea className="field min-h-[60px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="משהו שרצית לזכור מהשבוע (לא חובה)" aria-label="הערה" maxLength={200} />
          <button className="btn btn-primary w-full !min-h-[50px]" onClick={save}>סיימתי</button>
        </div>
      )}
    </Sheet>
  );
}

function PlanDone({ plan, kg, waist, onNew }: { profile: Profile; plan: Plan; kg?: number; waist?: number; onNew: () => void }) {
  const dKg = kg !== undefined ? r1(kg - plan.startKg) : null;
  const dW = waist !== undefined && plan.startWaist ? r1(waist - plan.startWaist) : null;
  const more = !!plan.totalWeeks && plan.totalWeeks > planWeeks(plan);
  return (
    <section className="card p-5 space-y-3 text-center" aria-label={`סיכום ${lengthHe(plan)}`}>
      <div className="text-5xl" aria-hidden>🏁</div>
      <h2 className="text-2xl font-black">{more ? `סיימת את פרק ${plan.chapter ?? 1}` : `סיימת ${lengthHe(plan)}`}</h2>
      <p className="text-sm muted">רוב האנשים מוותרים בשבוע השלישי. אתה לא.</p>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="משקל" value={dKg === null ? '—' : `${dKg > 0 ? '+' : ''}${dKg} ק״ג`} />
        <Stat label="מותניים" value={dW === null ? '—' : `${dW > 0 ? '+' : ''}${dW} ס״מ`} />
        <Stat label="צ׳ק־אינים" value={`${plan.checkins.length}/${planWeeks(plan)}`} />
      </div>
      <p className="text-sm">השוו את התמונה של יום 1 לתמונה של היום — שם רואים את מה שהמשקל לא מראה.</p>
      {more && <p className="text-sm font-bold">עכשיו שבוע שמירה: אוכלים בקלוריות שמירה וממשיכים להתאמן. אחר כך — הפרק הבא.</p>}
      <button className="btn btn-primary w-full !min-h-[50px]" onClick={onNew}>{more ? `לבנות את פרק ${(plan.chapter ?? 1) + 1}` : 'לבנות את התהליך הבא'}</button>
    </section>
  );
}
