import { track } from '../lib/analytics';
import { useRef, useState } from 'react';
import { EQUIP_HE } from '../content/muscles';
import type { Equip } from '../content/types';
import type { Profile } from '../engine/model';
import { useApp } from '../lib/store';
import { Chips, NumField, Title3D } from '../components/ui';
import { SkyHero, useHour } from '../components/SkyHero';
import { Avatar, AvatarPicker } from '../components/Avatar';
import { COACH_IDS, COACHES, faceSrc, poseSrc, type CoachId } from '../lib/coach';
import { previewVoice } from '../lib/voice';
import { ImagePlus } from 'lucide-react';
import type { ReactNode } from 'react';
import { DumbbellEditor } from '../components/DumbbellEditor';
import { GYMS } from '../content/gyms';
import { applyGym } from '../lib/gym';
import { EXPLAINER_POSTER, EXPLAINER_SRC, markExplainerSeen } from '../components/Explainer';
import { BodyFields, GoalFields } from '../components/GoalFields';
import { RestoreFromOldPhone } from '../components/PhoneMove';

export const HOME_EQUIP: Equip[] = ['dumbbells', 'pullupBar', 'bodyweight', 'chair', 'bench', 'bands', 'kettlebell', 'dipBars', 'trx', 'abWheel', 'jumpRope'];
export const GYM_EQUIP: Equip[] = ['dumbbells', 'pullupBar', 'bodyweight', 'chair', 'bench', 'barbell', 'machine', 'cable', 'kettlebell'];

export const DEFAULT_PROFILE: Profile = {
  name: '', age: 0, heightCm: 165, weightKg: 65, experience: 'intermediate',
  homeEquip: ['dumbbells', 'pullupBar', 'bodyweight', 'chair'], dumbbells: [],
  gymEquip: GYM_EQUIP, known: {}, favorites: [], restSec: { compound: 120, isolation: 75 },
};

const KNOWN: { id: string; label: string; weight: boolean }[] = [
  { id: 'pullup', label: 'מתח — כמה חזרות?', weight: false },
  { id: 'pushup', label: 'שכיבות סמיכה — כמה חזרות?', weight: false },
  { id: 'dbOhp', label: 'לחיצת כתפיים במשקולות', weight: true },
  { id: 'lateralRaise', label: 'הרחקה לצדדים', weight: true },
  { id: 'dbCurl', label: 'כפיפת מרפקים', weight: true },
  { id: 'benchPress', label: 'לחיצת חזה במוט (חדר כושר)', weight: true },
  { id: 'latPulldown', label: 'פולי עליון (חדר כושר)', weight: true },
  { id: 'legPress', label: 'לחיצת רגליים (חדר כושר)', weight: true },
];

/** Step header: the chosen coach explains why we ask. */
function StepHead({ title, tip, coach }: { title: ReactNode; tip: ReactNode; coach: CoachId }) {
  return (
    <div className="space-y-3">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      <div className="flex items-end gap-2">
        <img src={faceSrc(coach)} alt="" className="w-11 h-11 rounded-full shrink-0 object-cover" style={{ boxShadow: '0 0 0 2px var(--cream)' }} />
        <p className="text-sm rounded-2xl rounded-br-md px-3 py-2 well flex-1">{tip}</p>
      </div>
    </div>
  );
}

export function Onboarding() {
  const { saveProfile, reload } = useApp();
  const [step, setStep] = useState(0);
  const [intro, setIntro] = useState(true);
  const [p, setP] = useState<Profile>(DEFAULT_PROFILE);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const hour = useHour();
  const coach: CoachId = p.coach ?? 'alon';
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const toggle = (k: 'homeEquip' | 'gymEquip', q: Equip) => set(k, p[k].includes(q) ? p[k].filter((x) => x !== q) : [...p[k], q]);
  const setKnown = (id: string, patch: { weight?: number; reps?: number }) => {
    const cur = p.known[id] ?? { reps: 0 };
    const next = { ...cur, ...patch };
    const known = { ...p.known };
    if (!next.reps && !next.weight) delete known[id]; else known[id] = { weight: next.weight, reps: next.reps ?? 0 };
    set('known', known);
  };

  const steps = [
    {
      ok: p.name.trim().length > 0,
      body: (
        <div className="text-center">
          <Title3D text="סט נעים" className="text-5xl mb-2" />
          <p className="muted mb-5">אימון שנבנה לך כל יום, בבית או בחדר הכושר, עם מאמן שמלווה אותך בכל סט. חינם, בלי הרשמה.</p>
          <label className="block text-right">
            <span className="muted text-sm">איך לקרוא לך?</span>
            <input className="field mt-1 text-lg" value={p.name} onChange={(e) => set('name', e.target.value)} placeholder="השם שלך" autoFocus />
          </label>
          <div className="text-right mt-5">
            <div className="muted text-sm mb-2">מי יאמן אותך?</div>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="בחירת מאמן">
              {COACH_IDS.map((c) => (
                <button key={c} type="button" aria-pressed={p.coach === c} onClick={() => { set('coach', c); previewVoice(c); }}
                  className={`rounded-2xl p-2 flex items-center gap-2 border-2 ${p.coach === c ? 'border-amber-400 bg-amber-400/15' : 'border-transparent well'}`}>
                  <img src={faceSrc(c)} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
                  <span className="text-right min-w-0"><b className="block">{COACHES[c].he}</b><span className="text-xs muted">{COACHES[c].kind}</span></span>
                </button>
              ))}
            </div>
            {p.coach && <p className="text-xs muted mt-2" aria-live="polite">{COACHES[p.coach].blurb} 🔊</p>}
          </div>
          <button type="button" className="mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 well min-h-[44px]" onClick={() => setAvatarOpen(true)}>
            {p.avatar ? <Avatar profile={p} size={32} /> : <ImagePlus size={18} />}
            <span className="text-sm font-semibold">{p.avatar ? 'החלף תמונת פרופיל' : 'הוסף תמונת פרופיל (לא חובה)'}</span>
          </button>
          <RestoreFromOldPhone onRestored={() => { track('restore-onboarding'); return reload(); }} />
          <p className="text-[11px] muted mt-5">נוצר ע״י דביר ביטון · ExplAIn, בשיתוף רשת סטודיו נעים</p>
        </div>
      ),
    },
    {
      ok: p.age >= 12 && p.age <= 90 && p.heightCm > 100 && p.weightKg > 30 && !!p.sex && !!p.lifestyle,
      body: (
        <div className="space-y-4">
          <StepHead coach={coach} title="קצת עליך" tip="צריך את זה כדי לחשב לך יעדים לאימון ולתזונה. הכל נשמר רק בטלפון שלך." />
          <div className="grid grid-cols-3 gap-3">
            <NumField label="גיל" value={p.age || undefined} onChange={(v) => set('age', v ?? 0)} />
            <NumField label="גובה" suffix="ס״מ" value={p.heightCm} onChange={(v) => set('heightCm', v ?? 0)} />
            <NumField label="משקל" suffix="ק״ג" step={0.1} value={p.weightKg} onChange={(v) => set('weightKg', v ?? 0)} />
          </div>
          <BodyFields p={p} set={set} />
          <div>
            <div className="muted text-sm mb-2">ניסיון באימונים</div>
            <Chips value={p.experience} onChange={(v) => set('experience', v)} options={[
              { v: 'beginner', l: 'מתחיל (פחות משנה)' }, { v: 'intermediate', l: 'בינוני (1–3 שנים)' }, { v: 'advanced', l: 'מתקדם' },
            ]} />
          </div>
          <GoalFields p={p} set={set} />
        </div>
      ),
    },
    {
      ok: p.homeEquip.length > 0 && (!p.homeEquip.includes('dumbbells') || p.dumbbells.length > 0),
      body: (
        <div className="space-y-4">
          <StepHead coach={coach} title="מה יש לך בבית? 🏠" tip="סמן כל מה שיש. כל פריט פותח תרגילים נוספים, ואפשר לשנות אחר כך בהגדרות." />
          <Chips value={p.homeEquip} onChange={(q) => toggle('homeEquip', q)} options={HOME_EQUIP.map((q) => ({ v: q, l: EQUIP_HE[q] }))} />
          {p.homeEquip.includes('dumbbells') && (
            <div className="card p-4">
              <div className="font-bold mb-1">אילו משקלים יש לך? (ק״ג לכל יד)</div>
              <p className="muted text-sm mb-3">ככה האפליקציה לא תציע לך משקל שאין לך. משקולת מתכווננת? הוסף כל משקל שאפשר להרכיב.</p>
              <DumbbellEditor value={p.dumbbells} onChange={(v) => set('dumbbells', v)} />
            </div>
          )}
        </div>
      ),
    },
    {
      ok: true,
      body: (
        <div className="space-y-4">
          <StepHead coach={coach} title="איפה אתה מתאמן? 🏋️" tip="בחר את חדר הכושר שלך, והאימונים ייבנו רק מהמכשירים שיש בו." />
          <Chips value={p.gymId ?? ''} onChange={(id) => setP(applyGym(p, id))} options={GYMS.map((g) => ({ v: g.id, l: g.he }))} />
          {p.gymId === 'naim' && <p className="text-sm text-amber-300">בסטודיו נעים האימונים ייבנו רק מהמכשירים שבדקנו שיש שם (Matrix) — כולל תמונות של המכשירים.</p>}
          {p.gymId === 'generic' && <p className="text-sm text-amber-300">בחדר כושר אחר מניחים שיש את כל המכונות הנפוצות. אין אצלך מכונה? בטל אותה בהגדרות ← חדר הכושר שלי, והיא לא תופיע באימונים.</p>}
          <p className="muted text-sm">ציוד כללי שיש לך במכון (בטל מה שאין):</p>
          <Chips value={p.gymEquip} onChange={(q) => toggle('gymEquip', q)} options={GYM_EQUIP.map((q) => ({ v: q, l: EQUIP_HE[q] }))} />
        </div>
      ),
    },
    {
      ok: true,
      body: (
        <div className="space-y-3">
          <StepHead coach={coach} title="מה אתה עושה היום? (לא חובה)" tip="כתוב משקל וחזרות של סט טוב. מה שלא תמלא, אני אלמד מהאימון הראשון." />
          {KNOWN.map((k) => (
            <div key={k.id} className="card p-3">
              <div className="font-semibold mb-2">{k.label}</div>
              <div className="grid grid-cols-2 gap-3">
                {k.weight && <NumField label="משקל" suffix="ק״ג" step={0.5} value={p.known[k.id]?.weight} onChange={(v) => setKnown(k.id, { weight: v })} />}
                <NumField label="חזרות" value={p.known[k.id]?.reps || undefined} onChange={(v) => setKnown(k.id, { reps: v ?? 0 })} />
              </div>
            </div>
          ))}
        </div>
      ),
    },
  ];

  const cur = steps[step];
  const last = step === steps.length - 1;

  if (intro) return <Welcome onStart={() => { setIntro(false); scrollTo(0, 0); }} />;

  return (
    <div className={`relative min-h-screen max-w-lg mx-auto px-5 pb-32 ${step === 0 ? 'pt-0' : 'pt-10'}`}>
      {step === 0 && (
        <SkyHero hour={hour} bleed="-mx-5 mb-4" height={250}>
          <img src={poseSrc('noa', 'encourage')} alt="" aria-hidden className="absolute bottom-0 left-3 h-[190px] coach-img c-idle" />
          <img src={poseSrc('alon', 'celebrate')} alt="" aria-hidden className="absolute bottom-0 right-3 h-[190px] coach-img c-rep" />
        </SkyHero>
      )}
      <div className="flex gap-1.5 mb-8" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1} aria-label={`שלב ${step + 1} מתוך ${steps.length}`}>
        {steps.map((_, i) => <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i <= step ? '#ffb020' : 'var(--track)' }} />)}
      </div>
      <div key={step} className="fade-in relative">{cur.body}</div>
      <div className="fixed bottom-0 inset-x-0 p-4 flex gap-3 max-w-lg mx-auto" style={{ paddingBottom: 'calc(1rem + var(--safe-b))' }}>
        {step > 0 && <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>חזרה</button>}
        <button className="btn btn-primary flex-1 text-lg" disabled={!cur.ok}
          onClick={() => { if (last) { track('onboarding-done'); saveProfile({ ...p, name: p.name.trim() }); } else setStep(step + 1); }}>
          {last ? 'יאללה, מתחילים! 🚀' : 'המשך'}
        </button>
      </div>
      <AvatarPicker open={avatarOpen} onClose={() => setAvatarOpen(false)} profile={p} onSave={(a) => set('avatar', a)} />
    </div>
  );
}

/** The very first screen behind the link: the explainer video, before any question. Watching is optional. */
function Welcome({ onStart }: { onStart: () => void }) {
  const opened = useRef(false);
  return (
    <div className="relative min-h-screen max-w-lg mx-auto px-5 pt-6 pb-32 text-center fade-in">
      <Title3D text="סט נעים" className="text-5xl mb-1" />
      <p className="font-extrabold text-lg">ברוכים הבאים! 👋</p>
      <p className="muted text-sm mb-3">לפני שמתחילים: סרטון של 2 דקות שמסביר איך להפיק מהאפליקציה את המקסימום</p>
      <video src={EXPLAINER_SRC} poster={EXPLAINER_POSTER} controls playsInline preload="metadata"
        className="block rounded-3xl bg-black shadow-xl mx-auto" style={{ aspectRatio: '9 / 16', height: 'min(62vh, calc((100vw - 40px) * 16 / 9))', width: 'auto', maxWidth: '100%' }}
        aria-label="סרטון הסבר על האפליקציה"
        onPlay={() => { if (!opened.current) { opened.current = true; markExplainerSeen(); track('explainer-open'); } }}
        onEnded={() => track('explainer-done')} />
      <p className="text-xs muted mt-3">אפשר גם לדלג. הסרטון תמיד מחכה בהגדרות.</p>
      <div className="fixed bottom-0 inset-x-0 p-4 max-w-lg mx-auto" style={{ paddingBottom: 'calc(1rem + var(--safe-b))' }}>
        <button className="btn btn-primary w-full text-lg" onClick={onStart}>בוא נתחיל ←</button>
      </div>
    </div>
  );
}
