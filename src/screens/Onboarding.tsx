import { useState } from 'react';
import { EQUIP_HE } from '../content/muscles';
import type { Equip } from '../content/types';
import type { Profile } from '../engine/model';
import { useApp } from '../lib/store';
import { Chips, Fireflies, NumField, Title3D } from '../components/ui';
import { DumbbellEditor } from '../components/DumbbellEditor';
import { GYMS } from '../content/gyms';
import { applyGym } from '../lib/gym';
import { GoalFields } from '../components/GoalFields';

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

export function Onboarding() {
  const { saveProfile } = useApp();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Profile>(DEFAULT_PROFILE);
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
          <div className="text-6xl mb-4 pop-in">💪</div>
          <Title3D text="בונה גוף" className="text-5xl mb-3" />
          <p className="muted mb-6">האפליקציה שבונה לך אימון כל יום — בבית או בחדר כושר — ודוחפת אותך קדימה.</p>
          <label className="block text-right">
            <span className="muted text-sm">איך לקרוא לך?</span>
            <input className="field mt-1 text-lg" value={p.name} onChange={(e) => set('name', e.target.value)} placeholder="השם שלך" autoFocus />
          </label>
        </div>
      ),
    },
    {
      ok: p.age >= 12 && p.age <= 90 && p.heightCm > 100 && p.weightKg > 30,
      body: (
        <div className="space-y-4">
          <h2 className="text-2xl font-extrabold">קצת עליך</h2>
          <p className="muted text-sm">צריך את זה כדי לחשב יעדים (גם לתזונה בהמשך). הכל נשמר רק בטלפון שלך.</p>
          <div className="grid grid-cols-3 gap-3">
            <NumField label="גיל" value={p.age || undefined} onChange={(v) => set('age', v ?? 0)} />
            <NumField label="גובה" suffix="ס״מ" value={p.heightCm} onChange={(v) => set('heightCm', v ?? 0)} />
            <NumField label="משקל" suffix="ק״ג" step={0.1} value={p.weightKg} onChange={(v) => set('weightKg', v ?? 0)} />
          </div>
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
          <h2 className="text-2xl font-extrabold">מה יש לך בבית? 🏠</h2>
          <p className="muted text-sm">סמן כל מה שיש — כל פריט פותח תרגילים נוספים. אפשר לשנות אחר כך בהגדרות.</p>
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
          <h2 className="text-2xl font-extrabold">איפה אתה מתאמן? 🏋️</h2>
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
          <h2 className="text-2xl font-extrabold">מה אתה עושה היום? (לא חובה)</h2>
          <p className="muted text-sm">כתוב משקל וחזרות שאתה עושה בסט טוב. מה שלא תמלא — האפליקציה תלמד מהאימון הראשון.</p>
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

  return (
    <div className="relative min-h-screen max-w-lg mx-auto px-5 pt-10 pb-32">
      {step === 0 && <Fireflies />}
      <div className="flex gap-1.5 mb-8" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1} aria-label={`שלב ${step + 1} מתוך ${steps.length}`}>
        {steps.map((_, i) => <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i <= step ? '#ffb020' : 'var(--track)' }} />)}
      </div>
      <div key={step} className="fade-in relative">{cur.body}</div>
      <div className="fixed bottom-0 inset-x-0 p-4 flex gap-3 max-w-lg mx-auto" style={{ paddingBottom: 'calc(1rem + var(--safe-b))' }}>
        {step > 0 && <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>חזרה</button>}
        <button className="btn btn-primary flex-1 text-lg" disabled={!cur.ok}
          onClick={() => (last ? saveProfile({ ...p, name: p.name.trim() }) : setStep(step + 1))}>
          {last ? 'יאללה, מתחילים! 🚀' : 'המשך'}
        </button>
      </div>
    </div>
  );
}
