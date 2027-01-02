import { ExerciseNote } from '../components/ExerciseNote';
import { trackOnce } from '../lib/analytics';
import { PlayCircle, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CameraCoach } from '../components/CameraCoach';
import { CoachFix } from '../components/CoachFix';
import { specFor } from '../engine/form';
import { BodyMap } from '../components/BodyMap';
import { Chips, ExImage, Sheet } from '../components/ui';
import { EXERCISES, EX_BY_ID } from '../content/exercises';
import { EQUIP_HE, MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId } from '../content/types';
import { bestE1rm, isLoadable } from '../engine/progression';
import { fmtSet } from '../lib/setFormat';
import { fmtDate, fmtKg, useApp } from '../lib/store';
import { LineChart } from '../components/LineChart';
import { Video } from '../components/Video';
import { gymPhotoFor, stationFor } from '../content/gyms';
import { gymName } from '../lib/gym';

export function Library() {
  const { openExercise, profile } = useApp();
  const [q, setQ] = useState('');
  const [place, setPlace] = useState<'all' | 'home' | 'gym'>('all');
  const [muscle, setMuscle] = useState<MuscleId | null>(null);
  const [onlyFav, setOnlyFav] = useState(false);

  const list = EXERCISES.filter((x) =>
    (place === 'all' || x.places.includes(place))
    && (!muscle || x.primary.includes(muscle))
    && (!onlyFav || profile?.favorites.includes(x.id))
    && (!q || x.he.includes(q) || x.en.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-extrabold">ספריית תרגילים</h1>
      <input className="field" placeholder="חפש תרגיל…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש תרגיל" />
      <Chips value={place} onChange={setPlace} options={[{ v: 'all', l: 'הכל' }, { v: 'home', l: '🏠 בית' }, { v: 'gym', l: '🏋️ חדר כושר' }]} />
      <details className="card p-3" open={!!muscle}>
        <summary className="font-bold cursor-pointer">{muscle ? `שריר: ${MUSCLES[muscle].he}` : 'בחר שריר במפה'}</summary>
        <div className="mt-3">
          <BodyMap mode="highlight" primary={muscle ? [muscle] : []} selected={muscle} onPick={(m) => setMuscle(muscle === m ? null : m)} size={110} />
          <div className="mt-3"><Chips value={muscle ?? ''} onChange={(m) => setMuscle(muscle === m ? null : (m as MuscleId))}
            options={MUSCLE_IDS.map((m) => ({ v: m, l: MUSCLES[m].he }))} /></div>
        </div>
      </details>
      <button className={`chip ${onlyFav ? 'chip-on' : ''}`} onClick={() => setOnlyFav(!onlyFav)} aria-pressed={onlyFav}>⭐ המועדפים שלי</button>
      <p className="muted text-sm"><span className="ltr">{list.length}</span> תרגילים</p>
      <ul className="grid grid-cols-2 gap-3">
        {list.map((x) => (
          <li key={x.id}>
            <button className="card w-full overflow-hidden text-right" onClick={() => openExercise(x.id)}>
              <ExImage img={x.img} alt={x.he} className="w-full aspect-square" />
              <div className="p-2.5">
                <div className="font-bold leading-tight">{profile?.favorites.includes(x.id) && '⭐ '}{x.he}</div>
                <div className="text-xs muted mt-0.5">{x.primary.map((m) => MUSCLES[m].he).join(' · ')}</div>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ExerciseView() {
  const { exerciseOpen, openExercise, sessions, profile, saveProfile } = useApp();
  const ex = exerciseOpen ? EX_BY_ID[exerciseOpen] : null;
  const hist = useMemo(() => (ex ? [...sessions].sort((a, b) => b.start - a.start).map((s) => s.exercises.filter((e) => e.exerciseId === ex.id).flatMap((e) => e.sets)).filter((h) => h.some((x) => x.done)) : []), [ex, sessions]);
  const dates = useMemo(() => (ex ? [...sessions].sort((a, b) => b.start - a.start).filter((s) => s.exercises.some((e) => e.exerciseId === ex.id && e.sets.some((x) => x.done))).map((s) => s.start) : []), [ex, sessions]);
  const [cam, setCam] = useState(false);
  if (!ex || !profile) return null;
  const fav = profile.favorites.includes(ex.id);
  const formSpec = specFor(ex.id);
  const toggleFav = () => saveProfile({ ...profile, favorites: fav ? profile.favorites.filter((x) => x !== ex.id) : [...profile.favorites, ex.id] });
  const yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${ex.en} proper form`)}`;
  const plainReps = ex.track === 'reps' && !isLoadable(ex);
  const points = hist.map((h, i) => ({ x: dates[i], y: plainReps ? Math.max(0, ...h.filter((s) => s.done).map((s) => s.reps)) : Math.round(bestE1rm(h, ex)) })).reverse();
  const harder = ex.harder ? EX_BY_ID[ex.harder] : null;

  return (
    <Sheet open onClose={() => openExercise(null)} title={ex.he}>
      <div className="space-y-4">
        {formSpec && (
          <div>
            <h3 className="font-extrabold text-lg mb-2">🤝 המאמן מתקן אותך</h3>
            <CoachFix key={ex.id} exId={ex.id} spec={formSpec} sex={profile.sex} />
          </div>
        )}
        {ex.video && <Video id={ex.video} title={ex.he} />}
        {ex.img && <ExImage img={ex.img} alt={`הדגמה של ${ex.he}`} animate className="w-full aspect-[4/3] rounded-2xl" />}
        <div className="flex gap-2 flex-wrap">
          <button className={`chip ${fav ? 'chip-on' : ''}`} onClick={toggleFav} aria-pressed={fav}><Star size={16} className="inline -mt-0.5" /> {fav ? 'במועדפים' : 'הוסף למועדפים'}</button>
          {!ex.video && <a className="chip inline-flex items-center gap-1" href={yt} target="_blank" rel="noreferrer"><PlayCircle size={16} /> חפש סרטון ביוטיוב</a>}
        </div>
        <button className="w-full rounded-2xl p-3 flex items-center gap-3 text-right" style={{ background: 'rgba(255,107,74,.14)', border: '1.5px solid rgba(255,107,74,.5)' }} onClick={() => setCam(true)}>
          <span className="text-2xl" aria-hidden>📷</span>
          <span className="flex-1">{formSpec
            ? <><span className="block font-extrabold">תרגל עם מאמן מצלמה</span><span className="block text-sm muted">מסמן בירוק ובאדום מה נכון ומה לתקן, ואומר לך בקול</span></>
            : <><span className="block font-extrabold">תרגל מול המצלמה</span><span className="block text-sm muted">מראה עם שלד וספירת חזרות (בדיקת טכניקה לתרגיל הזה בדרך)</span></>}</span>
        </button>
        {cam && <CameraCoach sex={profile.sex} spec={formSpec} exId={ex.id} exName={ex.he} saves={false} onClose={() => setCam(false)} />}
        <ExerciseNote key={ex.id} exerciseId={ex.id} />
        {(() => {
          const where = stationFor(ex, profile.gymId); const ph = gymPhotoFor(ex, profile.gymId);
          if (!where || !ex.places.includes('gym')) return null;
          if (profile.gymId) trackOnce('machine-view', 'day', ex.id); // a studio machine's explanation, once a day per exercise
          return (
            <section className="rounded-2xl bg-black/25 p-3">
              <div className="font-bold mb-2">📍 {where}{profile.gymId ? ` · ${gymName(profile)}` : ''}</div>
              {ph
                ? <figure><img src={ph.src} alt={`${ph.he} בסטודיו נעים`} className="w-full rounded-xl" loading="lazy" />
                    {ph.sign && <figcaption className="text-xs muted mt-1">חפש את השלט הזה על המכשיר באולם</figcaption>}</figure>
                : ex.machine && <p className="text-sm muted">{ex.assist ? 'במכונה הזו משקל גבוה יותר = יותר עזרה = קל יותר.' : 'כוונו את המושב והכריות לפי הגוף שלכם לפני הסט הראשון.'}</p>}
            </section>
          );
        })()}
        <div className="text-sm muted">
          ציוד: {ex.equip.map((q) => EQUIP_HE[q]).join(' + ')} · {ex.places.map((p) => (p === 'home' ? 'בית' : 'חדר כושר')).join(' / ')} · טווח חזרות <span className="ltr">{ex.repRange[0]}–{ex.repRange[1]}</span>
        </div>
        <section>
          <div className="section-title">איך מבצעים</div>
          <ol className="space-y-2">
            {ex.steps.map((s, i) => (
              <li key={i} className="flex gap-3"><span className="w-7 h-7 shrink-0 grid place-items-center rounded-full font-black text-sm" style={{ background: '#ffb020', color: '#2a1500' }}>{i + 1}</span><span>{s}</span></li>
            ))}
          </ol>
        </section>
        <section>
          <div className="section-title">⚠️ טעויות נפוצות</div>
          <ul className="space-y-1.5 list-disc ps-5">{ex.mistakes.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </section>
        <section>
          <div className="section-title">אילו שרירים עובדים</div>
          <BodyMap mode="highlight" primary={ex.primary} secondary={ex.secondary} size={100} />
          <p className="text-sm text-center mt-1"><b className="text-amber-300">ראשי:</b> {ex.primary.map((m) => MUSCLES[m].he).join(', ')}
            {ex.secondary.length > 0 && <> · <span className="muted">משני: {ex.secondary.map((m) => MUSCLES[m].he).join(', ')}</span></>}</p>
        </section>
        {harder && <p className="text-sm">⬆️ השלב הבא כשזה נהיה קל: <button className="underline text-amber-300" onClick={() => openExercise(harder.id)}>{harder.he}</button></p>}
        <section>
          <div className="section-title">ההיסטוריה שלך</div>
          {hist.length === 0 ? <p className="muted text-sm">עוד לא ביצעת את התרגיל הזה.</p> : (
            <>
              {points.length > 1 && <LineChart points={points} label={ex.hold ? 'שניות מקסימום' : plainReps ? 'חזרות מקסימום' : ex.track === 'weight' && !ex.assist ? 'כוח משוער (1RM)' : 'מדד כוח (פחות עזרה / יותר משקל = גבוה יותר)'} />}
              <ul className="text-sm space-y-1 mt-2">
                {hist.slice(0, 6).map((h, i) => (
                  <li key={i} className="flex justify-between"><span className="muted">{fmtDate(dates[i])}</span>
                    <span className="ltr">{h.map((x) => fmtSet(x, ex)).join(', ')}</span></li>
                ))}
              </ul>
            </>
          )}
        </section>
        <p className="text-[11px] muted">תמונות: free-exercise-db (נחלת הכלל). ההסברים כלליים ואינם תחליף להדרכה אישית.</p>
      </div>
    </Sheet>
  );
}
