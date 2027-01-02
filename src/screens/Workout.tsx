import { isLoadable } from '../engine/progression';
import { WaterButton } from '../components/WaterButton';
import { fmtSet } from '../lib/setFormat';
import { Camera, Check, Info, Maximize2, Plus, Repeat, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ExerciseNote } from '../components/ExerciseNote';
import { CardioLogger } from '../components/CardioLogger';
import { Confetti, ExImage, Sheet, Title3D } from '../components/ui';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES } from '../content/muscles';
import { alternatives, available, historyFor, targetFor } from '../engine/generator';
import { warmupSets } from '../engine/warmup';
import { useRestCountdown, type Rest } from '../lib/restClock';
import { isLivePR } from '../engine/stats';
import { FocusWorkout } from '../components/FocusWorkout';
import { CameraCoach } from '../components/CameraCoach';
import { specFor } from '../engine/form';
import { WorkoutBuilder } from '../components/WorkoutBuilder';
import type { Session, SetLog } from '../engine/model';
import { compatible, groupLabel, isSupersetHop, nextStep, SUPERSET_GAP_SEC, type Step } from '../engine/superset';
import { level, totalXP } from '../engine/gamify';
import { useGameData } from '../lib/game';
import { cardFor, shareCard } from '../lib/share';
import { doneClip, restClip, sayClips, setVoiceCoach, type Clip } from '../lib/voice';
import { coachOf } from '../lib/coach';
import { fmtKg, useApp, type FinishSummary } from '../lib/store';
import { targetText } from './Today';

function RestTimer({ rest, voice, onAdd, onSkip }: { rest: Rest; voice: boolean; onAdd: () => void; onSkip: () => void }) {
  const left = useRestCountdown(rest, voice);
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');
  return (
    <div className="fixed inset-x-0 z-40 px-3" style={{ bottom: 'calc(76px + var(--safe-b))' }}>
      <div className={`max-w-lg mx-auto card p-2.5 flex items-center gap-2 ${left === 0 ? '!border-emerald-400' : ''}`} role="timer" aria-live="off">
        <div className="flex-1 min-w-0 text-[13px] muted leading-tight">{left === 0 ? 'יאללה, סט הבא!' : rest.hop ? '⚡ עבור ל:' : 'מנוחה'}{rest.next && <b className="block text-white truncate">{rest.next}</b>}</div>
        <div className="text-2xl font-black ltr text-center tabular-nums shrink-0">{mm}:{ss}</div>
        <WaterButton variant="rest" />
        <button className="btn btn-ghost !min-h-[40px] !py-1.5 !px-2.5 shrink-0" onClick={onAdd}>+30″</button>
        <button className="btn btn-ghost !min-h-[40px] !py-1.5 !px-2.5 shrink-0" onClick={onSkip}>{left === 0 ? 'סגור' : 'דלג'}</button>
      </div>
    </div>
  );
}

function Summary({ s, onClose }: { s: FinishSummary; onClose: () => void }) {
  const muscles = [...new Set(s.session.exercises.flatMap((e) => EX_BY_ID[e.exerciseId].primary))];
  const game = useGameData();
  const lv = game ? level(totalXP(game)) : null;
  const [sharing, setSharing] = useState<string | null>(null);
  const share = async () => {
    setSharing('מכין תמונה…');
    const r = await shareCard(cardFor(s.session, s.prs.map((p) => p.exerciseId), lv ?? { n: 1, title: 'מתחיל' }));
    setSharing(r === 'downloaded' ? 'התמונה נשמרה בהורדות' : null);
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 bg-black/70">
      <Confetti count={s.prs.length ? 90 : 50} />
      <div className="relative card w-full max-w-md p-6 text-center overflow-hidden pop-in" style={{ isolation: 'isolate' }}>
        <div className="rays" />
        <div className="text-6xl mb-2">🏆</div>
        <Title3D text="אימון הושלם!" className="text-4xl mb-4" />
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[[s.sets, 'סטים'], [s.minutes, 'דקות'], s.volume > 0 ? [Math.round(s.volume), 'ק״ג נפח'] : [s.session.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.reps, 0), 0), 'חזרות']].map(([v, l]) => (
            <div key={l as string} className="rounded-2xl bg-black/30 p-3"><div className="text-2xl font-black ltr">{v}</div><div className="text-xs muted">{l}</div></div>
          ))}
        </div>
        {s.prs.length > 0 && (
          <div className="rounded-2xl p-3 mb-3 text-right" style={{ background: 'rgba(255,176,32,.15)', border: '2px solid #ffb020' }}>
            <b>🎉 שיאים אישיים חדשים!</b>
            <ul className="text-sm mt-1">{s.prs.map((p) => <li key={p.exerciseId}>{EX_BY_ID[p.exerciseId].he}</li>)}</ul>
          </div>
        )}
        <p className="muted text-sm mb-3">עבדת על: {muscles.map((m) => MUSCLES[m].he).join(' · ')}</p>
        {lv && <p className="text-sm mb-4">⭐ רמה <b className="ltr">{lv.n}</b> · {lv.title} · עוד <span className="ltr">{lv.toNext}</span> XP לרמה הבאה</p>}
        <div className="flex gap-2">
          <button className="btn btn-ghost flex-1" onClick={share} disabled={sharing === 'מכין תמונה…'}>📤 שתף</button>
          <button className="btn btn-primary flex-1" onClick={onClose}>מעולה! 💪</button>
        </div>
        {sharing && <p className="text-xs muted mt-2" role="status">{sharing}</p>}
      </div>
    </div>
  );
}

export function Workout() {
  const { active, profile, sessions, updateActive, finishWorkout, discardWorkout, openExercise, setTab, saveProfile } = useApp();
  const [rest, setRest] = useState<Rest | null>(null);
  const [focus, setFocus] = useState<Step | null>(null);
  const [cam, setCam] = useState<number | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [summary, setSummary] = useState<FinishSummary | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [cardio, setCardio] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);
  const [doneTick, setDoneTick] = useState(0);
  const [askRir, setAskRir] = useState<number | null>(null);
  const [prToast, setPrToast] = useState<{ key: number; he: string; text: string } | null>(null);
  const [setToast, setSetToast] = useState(0);
  useEffect(() => { if (!setToast) return; const t = setTimeout(() => setSetToast(0), 1800); return () => clearTimeout(t); }, [setToast]);
  useEffect(() => { setVoiceCoach(coachOf(profile)); }, [profile]);
  useEffect(() => { if (!prToast) return; const t = setTimeout(() => setPrToast(null), 3400); return () => clearTimeout(t); }, [prToast]);

  const pool = useMemo(() => (active && profile ? available(active.place, profile) : []), [active, profile]);

  if (summary) return <Summary s={summary} onClose={() => { setSummary(null); setTab('today'); }} />;
  if (!active || !profile) {
    return <WorkoutBuilder />;
  }

  const save = (s: Session) => updateActive(s);
  const patchSet = (ei: number, si: number, patch: Partial<SetLog>) => {
    const exercises = active.exercises.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((x, j) => (j === si ? { ...x, ...patch } : x)) }));
    save({ ...active, exercises });
  };
  const toggleDone = (ei: number, si: number) => {
    const set = active.exercises[ei].sets[si];
    const ex = EX_BY_ID[active.exercises[ei].exerciseId];
    if (!set.done && (!set.reps || (ex.track === 'weight' && set.weight === undefined))) {
      setMissing(`${ei}-${si}`);
      navigator.vibrate?.(80);
      return;
    }
    setMissing(null);
    const next = set.done ? -1 : active.exercises[ei].sets.findIndex((x, j) => j > si && !x.done);
    const exercises = active.exercises.map((e, i) => (i !== ei ? e : {
      ...e,
      sets: e.sets.map((x, j) => (j === si ? { ...x, done: !set.done }
        // carry the logged weight into the next set if it has none
        : j === next && x.weight === undefined ? { ...x, weight: set.weight } : x)),
    }));
    const ns = { ...active, exercises };
    save(ns);
    if (set.done) return;
    setDoneTick((x) => x + 1);
    const earlier = active.exercises.filter((x, i) => x.exerciseId === ex.id && i !== ei).flatMap((x) => x.sets)
      .concat(active.exercises[ei].sets.filter((_, j) => j !== si));
    if (isLivePR(historyFor(sessions, ex.id), earlier, set, ex)) {
      setPrToast({ key: Date.now(), he: ex.he, text: ex.track === 'reps' && !isLoadable(ex) ? `${set.reps} חזרות` : fmtSet(set, ex) });
      navigator.vibrate?.([60, 40, 60, 40, 160]);
    } else setSetToast(Date.now());
    if (ns.exercises[ei].sets.every((x) => x.done)) setAskRir(ei);
    const to = nextStep(ns, ei);
    setFocus(to);
    const hop = isSupersetHop(ns, ei, to);
    const sec = hop ? SUPERSET_GAP_SEC : active.restSec ?? (ex.kind === 'compound' ? profile.restSec.compound : profile.restSec.isolation);
    const pr = isLivePR(historyFor(sessions, ex.id), earlier, set, ex);
    const doneNow = doneCount + 1;
    const lead: Clip = pr ? 'pr' : doneNow * 2 >= total && (doneNow - 1) * 2 < total ? 'halfway' : doneClip(doneNow);
    if (!to) {
      setRest(null);
      if (profile.voice) sayClips(['allDone']);
      return;
    }
    const nx = ns.exercises[to.ei];
    const nxEx = EX_BY_ID[nx.exerciseId];
    const isLast = to.si === nx.sets.length - 1;
    const endClips: Clip[] = isLast ? ['last'] : to.ei !== ei ? ['nextEx'] : ['restEnd'];
    setRest({ endAt: Date.now() + sec * 1000, sec, next: nxEx.he, hop, endClips });
    if (profile.voice) sayClips(hop ? ['superset'] : [lead, restClip(sec)]);
  };
  const addSet = (ei: number) => {
    const e = active.exercises[ei];
    const last = e.sets[e.sets.length - 1];
    const exercises = active.exercises.map((x, i) => (i === ei ? { ...x, sets: [...x.sets, { weight: last?.weight, reps: last?.reps ?? 10, done: false }] } : x));
    save({ ...active, exercises });
  };
  const removeExercise = (ei: number) => { setFocus(null); save({ ...active, exercises: active.exercises.filter((_, i) => i !== ei) }); };
  const putExercise = (exId: string, at?: number) => {
    const ex = EX_BY_ID[exId];
    const target = targetFor(ex, { place: active.place, profile, sessions });
    const old = at === undefined ? undefined : active.exercises[at];
    const partner = old?.group === undefined ? undefined : active.exercises.find((x, i) => i !== at && x.group === old.group);
    const group = partner && compatible(ex, EX_BY_ID[partner.exerciseId]) ? old!.group : undefined;
    const item = { exerciseId: exId, target, group, sets: Array.from({ length: 3 }, () => ({ weight: target.weight, reps: target.reps, done: false })) };
    const exercises = at === undefined ? [...active.exercises, item] : active.exercises.map((x, i) => (i === at ? item : x));
    save({ ...active, exercises });
  };

  const total = active.exercises.reduce((a, e) => a + e.sets.length, 0);
  const doneCount = active.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  const firstOpen = active.exercises.findIndex((e) => e.sets.some((x) => !x.done));
  const current = focus && active.exercises[focus.ei]?.sets[focus.si] && !active.exercises[focus.ei].sets[focus.si].done ? focus.ei : firstOpen;

  const openIdx = firstOpen >= 0 ? active.exercises[firstOpen].sets.findIndex((x) => !x.done) : -1;
  const step = focus && active.exercises[focus.ei]?.sets[focus.si] && !active.exercises[focus.ei].sets[focus.si].done
    ? focus : firstOpen >= 0 ? { ei: firstOpen, si: openIdx } : null;
  const view = profile.workoutView ?? 'focus';
  const setView = (v: 'focus' | 'list') => saveProfile({ ...profile, workoutView: v });
  const answerRir = (ei: number, v: 1 | 2 | 4) => { patchSet(ei, active.exercises[ei].sets.length - 1, { rir: v }); setAskRir(null); };

  const toggleVoice = async () => {
    const on = !profile.voice;
    saveProfile({ ...profile, voice: on });
    if (!on) { setVoiceNote(null); return; }
    setVoiceNote(null);
    sayClips(['on']);
  };

  const finish = async (force = false) => {
    if (!force && doneCount > 0 && doneCount < total) { setConfirmFinish(true); return; }
    setConfirmFinish(false);
    const s = await finishWorkout();
    if (s && profile.voice) sayClips(['finish']);
    if (s) setSummary(s); else setConfirmEnd(true);
  };

  const toast = prToast && (
    <div key={prToast.key} className="pr-toast" role="status" aria-live="assertive">
      <span className="text-2xl" aria-hidden>🏆</span>
      <span><span className="block text-sm">שיא אישי חדש!</span><span className="block">{prToast.he} · <span className="ltr">{prToast.text}</span></span></span>
    </div>
  );

  const sheets = (
    <>
      <Sheet open={swapFor !== null} onClose={() => setSwapFor(null)} title="החלף תרגיל">
        {swapFor !== null && (
          <ul className="space-y-2">
            {alternatives(active.exercises[swapFor].exerciseId, active.place, profile, active.exercises.map((x) => x.exerciseId)).map((x) => (
              <li key={x.id}>
                <button className="w-full flex items-center gap-3 rounded-2xl bg-black/20 p-2 text-right" onClick={() => { putExercise(x.id, swapFor); setSwapFor(null); }}>
                  <ExImage img={x.img} alt={x.he} className="w-12 h-12 rounded-xl" /><span className="font-semibold">{x.he}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="הוסף תרגיל">
        <input className="field mb-3" placeholder="חפש תרגיל או שריר…" value={query} onChange={(ev) => setQuery(ev.target.value)} />
        <ul className="space-y-2">
          {pool.filter((x) => !query || x.he.includes(query) || x.primary.some((m) => MUSCLES[m].he.includes(query))).map((x) => (
            <li key={x.id}>
              <button className="w-full flex items-center gap-3 rounded-2xl bg-black/20 p-2 text-right" onClick={() => { putExercise(x.id); setAdding(false); setQuery(''); }}>
                <ExImage img={x.img} alt={x.he} className="w-12 h-12 rounded-xl" />
                <span><span className="font-semibold">{x.he}</span><br /><span className="text-xs muted">{x.primary.map((m) => MUSCLES[m].he).join(' · ')}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet open={confirmFinish} onClose={() => setConfirmFinish(false)} title="לסיים את האימון?">
        <p className="mb-4">סימנת <span className="ltr font-bold">{doneCount}/{total}</span> סטים. רק הסטים שסימנת יישמרו — מה שלא סימנת לא ייספר.</p>
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1" onClick={() => finish(true)}>כן, סיים ושמור</button>
          <button className="btn btn-ghost flex-1" onClick={() => setConfirmFinish(false)}>המשך להתאמן</button>
        </div>
      </Sheet>

      <Sheet open={confirmEnd} onClose={() => setConfirmEnd(false)} title="לבטל את האימון?">
        <p className="mb-4">{doneCount ? 'הסטים שסימנת לא יישמרו.' : 'עוד לא סימנת אף סט — אין מה לשמור.'} אירובי שרשמת נשמר בכל מקרה.</p>
        <div className="flex gap-2">
          <button className="btn btn-danger flex-1" onClick={() => { setConfirmEnd(false); discardWorkout(); }}>כן, בטל</button>
          <button className="btn btn-ghost flex-1" onClick={() => setConfirmEnd(false)}>המשך להתאמן</button>
        </div>
      </Sheet>
    </>
  );

  if (view === 'focus') {
    const askOpen = askRir !== null && active.exercises[askRir]?.sets[active.exercises[askRir].sets.length - 1]?.rir === undefined ? askRir : null;
    return (
      <>
        <FocusWorkout active={active} profile={profile} sessions={sessions} step={step} rest={rest} doneTick={doneTick} askRir={askOpen}
          onPatch={patchSet} onDone={toggleDone} onRir={answerRir} missing={!!step && missing === `${step.ei}-${step.si}`}
          onAddRest={() => rest && setRest({ ...rest, endAt: rest.endAt + 30_000, sec: rest.sec + 30 })} onSkipRest={() => setRest(null)}
          onList={() => setView('list')} onFinish={() => finish()} onVoice={toggleVoice} onHow={openExercise} onHome={() => setTab('today')} pr={!!prToast} />
        {toast}
        {voiceNote && <p className="fixed top-16 inset-x-4 z-[45] card p-3 text-sm text-amber-300" role="status">{voiceNote}</p>}
        {sheets}
      </>
    );
  }

  return (
    <div className="space-y-3 pb-24">
      {!prToast && setToast > 0 && <div key={setToast} className="pr-toast set-toast" role="status">סט נעים!</div>}
      <header className="card p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xl font-extrabold">{active.light ? 'יום קל' : 'אימון'} · {active.place === 'home' ? 'בית 🏠' : `${profile.gymId === 'naim' ? 'סטודיו נעים' : 'חדר כושר'} 🏋️`}</div>
            <div className="muted text-sm flex items-center gap-2 flex-wrap"><span><span className="ltr">{doneCount}/{total}</span> סטים הושלמו</span><WaterButton variant="header" /></div>
          </div>
          <div className="flex gap-2">
            <button className={`btn !py-2 !px-3 ${profile.voice ? 'btn-primary' : 'btn-ghost'}`} onClick={toggleVoice} aria-pressed={!!profile.voice} aria-label={profile.voice ? 'כבה מאמן קולי' : 'הפעל מאמן קולי'}>
              {profile.voice ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
            <button className="btn btn-ghost !py-2 !px-3" onClick={() => setView('focus')} aria-label="מצב פוקוס עם המאמן"><Maximize2 size={20} /></button>
            {cam !== null && active.exercises[cam] && (() => {
              const ce = active.exercises[cam], cx = EX_BY_ID[ce.exerciseId], si = ce.sets.findIndex((x) => !x.done);
              return <CameraCoach sex={profile?.sex} exId={ce.exerciseId} spec={specFor(ce.exerciseId)} exName={cx.he} onClose={(r) => { setCam(null); if (r?.reps && si >= 0) patchSet(cam, si, { reps: r.reps }); }} />;
            })()}
            <button className="btn btn-primary !py-2" onClick={() => finish()}>סיים</button>
          </div>
        </div>
        <div className="bar mt-3"><i style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }} /></div>
        {voiceNote && <p className="text-sm text-amber-300 mt-2" role="status">{voiceNote}</p>}
      </header>

      {active.exercises.map((e, ei) => {
        const ex = EX_BY_ID[e.exerciseId];
        const prev = historyFor(sessions, e.exerciseId)[0];
        const allDone = e.sets.every((x) => x.done);
        const lastSet = e.sets[e.sets.length - 1];
        return (
          <section key={`${e.exerciseId}-${ei}`} className={`card p-4 ${ei === current ? '!border-amber-400 border-2' : ''} ${allDone ? 'opacity-80' : ''}`}>
            {e.group !== undefined && (() => {
              const pi = active.exercises.findIndex((x, i) => i !== ei && x.group === e.group);
              return pi >= 0 ? <div className="text-xs font-bold text-amber-300 mb-1">⚡ סופרסט {groupLabel(e.group)} · לסירוגין עם {EX_BY_ID[active.exercises[pi].exerciseId].he}</div> : null;
            })()}
            <div className="flex items-center gap-3 mb-2">
              <button onClick={() => openExercise(ex.id)} aria-label={`איך מבצעים ${ex.he}`}><ExImage img={ex.img} alt={ex.he} className="w-14 h-14 rounded-xl" /></button>
              <div className="flex-1 min-w-0">
                <h3 className="font-extrabold text-lg leading-tight">{allDone && '✅ '}{ex.he}</h3>
                <div className="text-xs muted">{ex.primary.map((m) => MUSCLES[m].he).join(' · ')} · טווח <span className="ltr">{(e.range ?? ex.repRange)[0]}–{(e.range ?? ex.repRange)[1]}</span></div>
              </div>
              {!allDone && (
                <button className="shrink-0 rounded-2xl px-2.5 min-h-[44px] flex flex-col items-center justify-center text-[11px] font-bold" style={{ background: 'rgba(255,107,74,.16)', color: '#FF6B4A' }}
                  onClick={() => setCam(ei)} aria-label={specFor(ex.id) ? `בדוק טכניקה במצלמה: ${ex.he}` : `מצלמה וספירת חזרות: ${ex.he}`}>
                  <Camera size={20} />{specFor(ex.id) ? 'טכניקה' : 'מצלמה'}
                </button>
              )}
            </div>
            <div className="text-sm space-y-0.5 mb-2">
              {prev && <div className="muted">פעם שעברה: <span className="ltr">{prev.map((x) => fmtSet(x, ex)).join(', ')}</span></div>}
              {e.target && <div>🎯 היעד: <b>{targetText(e.target, ex)}</b></div>}
              {e.target?.note && <div className="text-amber-300">{e.target.note}</div>}
            </div>
            {(() => {
              const firstForMuscle = active.exercises.findIndex((x) => EX_BY_ID[x.exerciseId]?.primary[0] === ex.primary[0]) === ei;
              const warm = firstForMuscle && !e.sets.some((x) => x.done) ? warmupSets(e.sets[0]?.weight ?? e.target?.weight, ex) : [];
              return warm.length > 0 && (
                <div className="text-sm mb-2 rounded-xl bg-orange-500/10 border border-orange-400/30 px-3 py-2">
                  🔥 חימום לפני (לא נספר): <span className="ltr font-bold">{warm.map((w) => `${fmtKg(w.weight)}×${w.reps}`).join(' · ')}</span>
                  <div className="text-xs muted">מנוחה קצרה (‎30–60 שנ׳) בין סטי החימום, ואז לסט הראשון.</div>
                </div>
              );
            })()}
            <div className="mb-2"><ExerciseNote key={e.exerciseId} exerciseId={e.exerciseId} /></div>

            <div className="grid gap-2" style={{ gridTemplateColumns: ex.track === 'weight' || isLoadable(ex) ? '2rem 1fr 1fr 3.25rem' : '2rem 1fr 3.25rem' }}>
              <span className="text-xs muted self-end">סט</span>
              {ex.track === 'weight' && <span className="text-xs muted self-end">{ex.assist ? 'עזרה ק״ג' : 'ק״ג'}</span>}
              {isLoadable(ex) && <span className="text-xs muted self-end">± ק״ג <span className="opacity-70">(+חגורה / −עזרה)</span></span>}
              <span className="text-xs muted self-end">חזרות</span>
              <span />
              {e.sets.map((s, si) => (
                <div key={si} className="contents">
                  <span className="self-center font-bold text-center ltr">{si + 1}</span>
                  {isLoadable(ex) && (
                    <input className="field text-center text-lg font-bold !py-1" dir="ltr" inputMode="text" type="number" step={2.5} placeholder="גוף"
                      aria-label={`משקל נוסף סט ${si + 1}`} value={s.weight ?? ''} disabled={s.done}
                      onChange={(ev) => patchSet(ei, si, { weight: ev.target.value === '' ? undefined : Number(ev.target.value) })} />
                  )}
                  {ex.track === 'weight' && (
                    <input className={`field text-center text-lg font-bold !py-1 ${missing === `${ei}-${si}` ? '!border-red-400' : ''}`} dir="ltr" inputMode="decimal" type="number" step={0.5} min={0} placeholder="ק״ג"
                      aria-label={`משקל סט ${si + 1}`} value={s.weight ?? ''} disabled={s.done}
                      onChange={(ev) => patchSet(ei, si, { weight: ev.target.value === '' ? undefined : Number(ev.target.value) })} />
                  )}
                  <input className="field text-center text-lg font-bold !py-1" dir="ltr" inputMode="numeric" type="number" min={0}
                    aria-label={`חזרות סט ${si + 1}`} value={s.reps || ''} disabled={s.done}
                    onChange={(ev) => patchSet(ei, si, { reps: Number(ev.target.value) })} />
                  <button className={`rounded-2xl grid place-items-center min-h-[48px] border-2 ${s.done ? 'bg-emerald-500 border-emerald-400 text-white keep-white' : 'border-white/30 bg-white/5'}`}
                    onClick={() => toggleDone(ei, si)} aria-label={s.done ? `בטל סט ${si + 1}` : `סמן סט ${si + 1} כבוצע`} aria-pressed={s.done}>
                    <Check size={24} strokeWidth={3} />
                  </button>
                </div>
              ))}
            </div>

            {missing?.startsWith(`${ei}-`) && <p className="text-sm text-red-300 mt-2" role="alert">כתוב כמה ק״ג הרמת כדי שנוכל לחשב את הפעם הבאה</p>}
            {allDone && lastSet && lastSet.rir === undefined && (
              <div className="mt-3 rounded-2xl bg-black/25 p-3">
                <div className="text-sm mb-2">כמה חזרות עוד היו לך בסט האחרון?</div>
                <div className="flex gap-2">
                  {([[1, '0–1'], [2, '2–3'], [4, '4+']] as const).map(([v, l]) => (
                    <button key={v} className="chip flex-1" onClick={() => patchSet(ei, e.sets.length - 1, { rir: v })}><span className="ltr">{l}</span></button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2 mt-3">
              <button className="btn btn-ghost !min-h-[40px] !py-1.5 !px-1 text-sm" onClick={() => addSet(ei)}><Plus size={16} /> סט</button>
              <button className="btn btn-ghost !min-h-[40px] !py-1.5 !px-1 text-sm" onClick={() => setSwapFor(ei)}><Repeat size={16} /> החלף</button>
              <button className="btn btn-ghost !min-h-[40px] !py-1.5 !px-1 text-sm" onClick={() => openExercise(ex.id)}><Info size={16} /> איך?</button>
              <button className="btn btn-ghost !min-h-[40px] !py-1.5 !px-1 text-sm" onClick={() => removeExercise(ei)} aria-label={`הסר את ${ex.he}`}><Trash2 size={16} /></button>
            </div>
          </section>
        );
      })}

      <div className="flex gap-2">
        <button className="btn btn-ghost flex-1" onClick={() => setAdding(true)}><Plus size={18} /> הוסף תרגיל</button>
        <button className="btn btn-ghost flex-1" onClick={() => setCardio(true)}>🏃 הוסף אירובי</button>
      </div>
      <CardioLogger open={cardio} onClose={() => setCardio(false)} />
      <button className="btn btn-primary w-full text-lg" onClick={() => finish()}>סיים אימון 🏁</button>
      <button className="btn btn-danger w-full" onClick={() => setConfirmEnd(true)}>בטל אימון</button>

      {rest && <RestTimer rest={rest} voice={!!profile.voice} onAdd={() => setRest({ ...rest, endAt: rest.endAt + 30_000 })} onSkip={() => setRest(null)} />}

      {sheets}
      {toast}
    </div>
  );
}
