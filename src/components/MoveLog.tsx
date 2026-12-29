import { Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId } from '../content/types';
import { BASE_STEPS, CARDIO_BY_ID, LEVEL_HE } from '../engine/cardio';
import { FAMILY } from '../engine/generator';
import { doneSets, isWorkout, LOOSE_FULL, type Session } from '../engine/model';
import { actName, looseMinutes, mergeItems, parseMoves, swapsOf, type ActItem, type MoveItem } from '../engine/moves';
import { dayKey } from '../engine/nutrition';
import { exerciseHistory } from '../engine/progression';
import { forEachSet, weeklySets } from '../engine/recovery';
import { useApp } from '../lib/store';
import { useCardio } from './CardioLogger';
import { SendToHealth, StepsField } from './HealthBridge';
import { Sheet } from './ui';
import { requestBuild } from './WorkoutBuilder';

type Item = (MoveItem | ActItem) & { key: string };
const QUICK: { l: string; ex?: string; act?: string }[] = [
  { l: 'שכיבות סמיכה', ex: 'pushup' }, { l: 'מתח', ex: 'pullup' }, { l: 'מתח הפוך', ex: 'chinup' }, { l: 'מקבילים על כיסא', ex: 'chairDips' },
  { l: 'סקוואטים', ex: 'bwSquat' }, { l: 'בטן', ex: 'crunch' }, { l: 'פלאנק', ex: 'plank' }, { l: 'הליכה', act: 'walk' }, { l: 'ריצה', act: 'run' }, { l: 'אופניים', act: 'cycle' },
];
const EXAMPLE = '3 סטים שכיבות סמיכה 12, מתח 5 ו־5, הלכתי 40 דקות';
let n = 0;
const key = () => `m${++n}`;

function Stepper({ value, onChange, step, label, min = 1, max = 500 }: { value: number; onChange: (v: number) => void; step: number; label: string; min?: number; max?: number }) {
  return (
    <span className="inline-flex items-center rounded-xl border" style={{ borderColor: 'var(--border)' }}>
      <button className="w-10 h-11 grid place-items-center" aria-label={`${label}: פחות`} onClick={() => onChange(Math.max(min, value - step))}><Minus size={15} /></button>
      <input className="w-11 h-11 text-center font-black bg-transparent" style={{ color: 'var(--text)' }} dir="ltr" inputMode="numeric" type="number" aria-label={label} value={value || ''}
        onChange={(e) => onChange(Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))))} />
      <button className="w-10 h-11 grid place-items-center" aria-label={`${label}: יותר`} onClick={() => onChange(Math.min(max, value + step))}><Plus size={15} /></button>
    </span>
  );
}

function MoveRow({ it, onChange, onRemove }: { it: MoveItem; onChange: (v: MoveItem) => void; onRemove: () => void }) {
  const ex = EX_BY_ID[it.exerciseId];
  const [more, setMore] = useState(false);
  const set = (sets: number[]) => onChange({ ...it, sets, est: undefined });
  const swap = (id: string) => { onChange({ ...it, exerciseId: id, swap: swapsOf(id), ask: undefined }); setMore(false); };
  return (
    <li className="rounded-2xl well p-3 space-y-2">
      <div className="flex items-center gap-2">
        <span className="flex-1 min-w-0"><b>{ex.he}</b><br /><span className="text-xs muted">{ex.primary.map((m) => MUSCLES[m].he).join(' · ')}</span></span>
        <button className="btn btn-ghost !min-h-[40px] !p-2" onClick={onRemove} aria-label={`הסר ${ex.he}`}><Trash2 size={16} /></button>
      </div>
      {it.ask ? (
        <div className="space-y-1.5" role="group" aria-label="איזו גרסה?">
          <div className="text-sm font-bold text-amber-300">מה היה על הכיסא?</div>
          <div className="flex flex-wrap gap-2">
            <button className="chip" onClick={() => swap('pushupDecline')}>הרגליים (קשה יותר)</button>
            <button className="chip" onClick={() => swap('pushupIncline')}>הידיים (קל יותר)</button>
          </div>
        </div>
      ) : it.swap.length > 0 && (more
        ? <div className="flex flex-wrap gap-1.5">{it.swap.map((id) => <button key={id} className="chip !min-h-[40px] text-sm" onClick={() => swap(id)}>{EX_BY_ID[id].he}</button>)}</div>
        : <button className="text-sm underline muted min-h-[32px]" onClick={() => setMore(true)}>זה היה משהו אחר</button>)}
      {it.est && <p className="text-xs text-amber-300">הכמות היא הערכה שלי. תקן אם צריך. כל עוד היא הערכה, היא נספרת לשרירים אבל לא לשיאים.</p>}
      <div className="flex flex-wrap gap-2 items-center">
        {it.sets.map((r, i) => (
          <Stepper key={i} value={r} step={ex.hold ? 5 : 1} label={`${ex.he} סט ${i + 1} ${ex.hold ? 'שניות' : 'חזרות'}`} onChange={(v) => set(it.sets.map((x, j) => (j === i ? v : x)))} />
        ))}
      </div>
      <div className="flex gap-4 text-sm items-center">
        <span className="muted">{ex.hold ? 'שניות לסט' : 'חזרות לסט'}</span>
        <button className="underline min-h-[40px]" onClick={() => set([...it.sets, it.sets[it.sets.length - 1] ?? ex.repRange[0]])}>+ עוד סט</button>
        {it.sets.length > 1 && <button className="underline min-h-[40px] muted" onClick={() => set(it.sets.slice(0, -1))}>הורד סט</button>}
        {it.weight !== undefined && <span className="muted ms-auto"><span className="ltr">{it.weight}</span> ק״ג</span>}
      </div>
    </li>
  );
}

function ActRow({ it, onChange, onRemove }: { it: ActItem; onChange: (v: ActItem) => void; onRemove: () => void }) {
  const k = CARDIO_BY_ID[it.kind];
  return (
    <li className="rounded-2xl well p-3 space-y-2">
      <div className="flex items-center gap-2">
        <span className="flex-1 font-bold">{k.icon} {k.he}</span>
        <Stepper value={it.minutes} step={5} label={`${k.he} דקות`} max={600} onChange={(minutes) => onChange({ ...it, minutes, est: undefined })} /><span className="text-sm muted">דק׳</span>
        <button className="btn btn-ghost !min-h-[40px] !p-2" onClick={onRemove} aria-label={`הסר ${k.he}`}><Trash2 size={16} /></button>
      </div>
      {it.est && <p className="text-xs text-amber-300">לא אמרת כמה זמן, אז שמתי הערכה. תקן אם צריך.</p>}
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={`קצב ${k.he}`}>
        {([1, 2, 3] as const).map((l) => (
          <button key={l} className={`chip !min-h-[44px] !px-1 flex flex-col items-center justify-center text-xs ${it.level === l ? 'chip-on' : ''}`} aria-pressed={it.level === l} onClick={() => onChange({ ...it, level: l })}><b>{LEVEL_HE[l - 1]}</b><span className="opacity-80">{k.hint[l - 1]}</span></button>
        ))}
      </div>
    </li>
  );
}

/** What the logged movement did for the week, and the one thing worth adding. */
function Result({ session, added, acts, steps, onClose }: { session: Session | null; added: number; acts: ActItem[]; steps?: number; onClose: () => void }) {
  const { sessions, setTab } = useApp();
  const top0 = useRef<HTMLDivElement>(null);
  useEffect(() => { top0.current?.scrollIntoView({ block: 'end' }); }, []); // the form was scrolled down to its save button
  const weekly = weeklySets(sessions, Date.now());
  const hit = new Map<MuscleId, number>();
  if (session) forEachSet(session, (m, l) => hit.set(m, (hit.get(m) ?? 0) + l));
  const recent = !!session && Date.now() - session.start < 7 * 864e5;
  const top = [...hit.entries()].filter(([, l]) => l >= 1).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([m]) => m);
  const fam = { push: 0, pull: 0, legs: 0 };
  for (const m of MUSCLE_IDS) { const f = FAMILY[m]; if (f) fam[f] += weekly[m]; }
  const missing = (['legs', 'pull', 'push'] as const).find((f) => fam[f] < 2);
  const MISS = { legs: { he: 'הרגליים', m: ['quads', 'glutes', 'hamstrings'] as MuscleId[] }, pull: { he: 'הגב', m: ['lats', 'upperBack', 'biceps'] as MuscleId[] }, push: { he: 'החזה והכתפיים', m: ['chest', 'frontDelt', 'triceps'] as MuscleId[] } };
  const sets = session ? doneSets(session) : 0;
  return (
    <div className="space-y-4">
      <div ref={top0} className="text-center"><div className="text-5xl" aria-hidden>🤸</div><h2 className="text-xl font-extrabold mt-2">נרשם. זה נספר.</h2></div>
      {session && (
        <p>{isWorkout(session)
          ? <>הגעת ל־<b className="ltr">{sets}</b> סטים באותו יום. זה כבר <b>אימון שלם</b>, גם אם הוא היה מפוזר.</>
          : <><b className="ltr">{sets}</b> {sets === 1 ? 'סט' : 'סטים'}. נספר לשרירים ולהתקדמות, ועוד <b className="ltr">{LOOSE_FULL - sets}</b> באותו יום הופכים את זה לאימון שלם.</>}</p>
      )}
      {recent && top.length > 0 && (
        <section className="rounded-2xl well p-3 space-y-2.5" aria-label="השבוע שלך">
          <div className="font-bold">איפה זה שם אותך ב־7 הימים האחרונים</div>
          {top.map((m) => {
            const goal = MUSCLES[m].weekly[0], v = Math.round(weekly[m] * 2) / 2;
            return (
              <div key={m}>
                <div className="flex justify-between text-sm"><span>{MUSCLES[m].he}</span><span className="muted"><span className="ltr">{v}</span> מתוך <span className="ltr">{goal}</span> סטים</span></div>
                <div className="bar"><i style={{ width: `${Math.min(100, (v / goal) * 100)}%` }} /></div>
              </div>
            );
          })}
        </section>
      )}
      {acts.filter((a) => a.minutes > 0).map((a, i) => <p key={i}>{CARDIO_BY_ID[a.kind].icon} {actName(a.kind)}: <b className="ltr">{a.minutes}</b> דק׳</p>)}
      {steps !== undefined && steps > 0 && <p>👣 <b className="ltr">{steps.toLocaleString('he-IL')}</b> צעדים. {steps >= 7000 ? 'יום פעיל, שומר על הרצף.' : steps > BASE_STEPS ? 'מעל יום רגיל. 7,000 כבר נחשבים כאן ליום פעיל.' : 'בערך יום רגיל. 7,000 כבר נחשבים כאן ליום פעיל.'}</p>}
      {session && recent && missing && (
        <div className="rounded-2xl p-3 space-y-2" style={{ background: 'rgba(255,107,74,.14)', border: '1.5px solid rgba(255,107,74,.5)' }}>
          <p><b>מה חסר?</b> {MISS[missing].he} כמעט לא {missing === 'pull' ? 'קיבל' : 'קיבלו'} עבודה ב־7 הימים האחרונים. 10 דקות בבית סוגרות את זה.</p>
          <button className="btn btn-ghost w-full" onClick={() => { onClose(); requestBuild({ place: 'home', minutes: 10, muscles: MISS[missing].m, force: true }, setTab); }}>בנה לי 10 דקות ל{MISS[missing].he.slice(1)}</button>
        </div>
      )}
      {session && <SendToHealth minutes={looseMinutes(added)} />}
      <button className="btn btn-primary w-full" onClick={onClose}>סגור</button>
    </div>
  );
}

export function MoveLog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, sessions, logMoves } = useApp();
  const [text, setText] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [steps, setSteps] = useState<number>();
  const [back, setBack] = useState(0);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ session: Session | null; added: number; acts: ActItem[]; steps?: number } | null>(null);
  const typical = useMemo(() => (id: string) => {
    const last = exerciseHistory(sessions, id)[0]?.filter((x) => x.done).map((x) => x.reps) ?? [];
    return last.length ? last.reduce((a, b) => a + b, 0) / last.length : profile?.known[id]?.reps ?? EX_BY_ID[id].repRange[0];
  }, [sessions, profile]);
  if (!open || !profile) return null;

  const close = () => { setText(''); setItems([]); setUnknown([]); setSteps(undefined); setBack(0); setTried(false); setResult(null); onClose(); };
  const read = (src = text) => {
    const p = parseMoves(src, typical);
    const next = [...items, ...p.items.map((i) => ({ ...i, key: key() }))];
    setItems(next); setUnknown(p.unknown); if (p.steps) setSteps(p.steps);
    setTried(!p.items.length && !p.steps);
    if (p.items.length || p.steps) setText(p.unknown.join(', '));
    if (p.items.length) setTimeout(() => document.getElementById('move-items')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const quick = (q: (typeof QUICK)[number]) => setItems([...items, q.ex
    ? { type: 'move', exerciseId: q.ex, sets: [Math.max(1, Math.round(typical(q.ex)))], swap: swapsOf(q.ex), key: key() }
    : { type: 'act', kind: q.act!, minutes: 30, level: 1, key: key() }]);
  const replace = (k: string, v: MoveItem | ActItem) => setItems(items.map((x) => (x.key === k ? { ...v, key: k } : x)));
  const at = () => { const d = new Date(); if (back) { d.setDate(d.getDate() - back); d.setHours(18, 0, 0, 0); } return d.getTime(); };
  const ready = items.some((i) => (i.type === 'move' ? i.sets.some((r) => r > 0) : i.minutes > 0)) || !!steps;
  const save = async () => {
    if (busy) return;
    setBusy(true);
    const all = mergeItems(items.map(({ key: _k, ...i }) => i as MoveItem | ActItem));
    const moves = all.filter((i): i is MoveItem => i.type === 'move'), acts = all.filter((i): i is ActItem => i.type === 'act');
    try { setResult({ session: await logMoves({ at: at(), moves, acts, steps }), added: moves.reduce((a, m) => a + m.sets.filter((r) => r > 0).length, 0), acts, steps }); } finally { setBusy(false); }
  };

  return (
    <Sheet open onClose={close} title={result ? undefined : '🤸 זזתי היום'}>
      {result ? <Result {...result} onClose={close} /> : (
        <div className="space-y-4">
          <p className="text-sm muted">לא היה אימון מסודר? גם כמה סטים והליכה נחשבים. ספר מה עשית, בכתב או עם המיקרופון של המקלדת.</p>
          <div className="space-y-2">
            <textarea className="field" rows={3} aria-label="מה עשית?" placeholder={EXAMPLE} value={text} onChange={(e) => { setText(e.target.value); setTried(false); }} />
            <button className="btn btn-primary w-full" disabled={!text.trim()} onClick={() => read()}>סדר לי את זה</button>
            {tried && <p className="text-sm text-amber-300" role="status">לא זיהיתי תרגיל או פעילות. נסה למשל: "{EXAMPLE}", או בחר מהרשימה כאן.</p>}
            {!tried && unknown.length > 0 && <p className="text-sm text-amber-300" role="status">את זה לא הבנתי, והשארתי לך למעלה: {unknown.join(', ')}</p>}
          </div>
          <div role="group" aria-label="הוספה מהירה" className="flex flex-wrap gap-2">
            {QUICK.map((q) => <button key={q.l} className="chip !min-h-[40px] text-sm" onClick={() => quick(q)}>+ {q.l}</button>)}
          </div>
          {items.length > 0 && (
            <ul id="move-items" className="space-y-2 scroll-mt-4" aria-label="מה שיירשם">
              {items.map((i) => (i.type === 'move'
                ? <MoveRow key={i.key} it={i} onChange={(v) => replace(i.key, v)} onRemove={() => setItems(items.filter((x) => x.key !== i.key))} />
                : <ActRow key={i.key} it={i} onChange={(v) => replace(i.key, v)} onRemove={() => setItems(items.filter((x) => x.key !== i.key))} />))}
            </ul>
          )}
          <StepsField value={steps} onChange={setSteps} />
          <div>
            <div className="text-sm muted mb-1">מתי?</div>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="מתי">
              {['היום', 'אתמול', 'שלשום'].map((l, i) => <button key={l} className={`chip !min-h-[44px] ${back === i ? 'chip-on' : ''}`} aria-pressed={back === i} onClick={() => setBack(i)}>{l}</button>)}
            </div>
          </div>
          <button className="btn btn-primary w-full text-lg" disabled={!ready || busy} onClick={save}>שמור</button>
        </div>
      )}
    </Sheet>
  );
}

/** Home card: invites to log movement that wasn't a workout, and shows what today already holds. */
export function MoveCard() {
  const { sessions } = useApp();
  const [open, setOpen] = useState(false);
  const today = dayKey();
  const cardio = useCardio(today);
  const s = sessions.find((x) => x.loose && dayKey(x.start) === today);
  const sets = s ? doneSets(s) : 0;
  const min = cardio.filter((c) => c.steps === undefined).reduce((a, c) => a + c.minutes, 0);
  const st = cardio.find((c) => c.steps !== undefined)?.steps;
  const parts = [sets ? `${sets === 1 ? 'סט אחד' : `${sets} סטים`}` : '', min ? `${min} דק׳ פעילות` : '', st ? `${st.toLocaleString('he-IL')} צעדים` : ''].filter(Boolean);
  return (
    <>
      <button className="card w-full p-4 text-right flex items-center gap-3" onClick={() => setOpen(true)}>
        <span className="text-3xl" aria-hidden>🤸</span>
        <span className="flex-1"><b>{parts.length ? `זזת היום: ${parts.join(' · ')}` : 'זזת היום בלי אימון מסודר?'}</b><br />
          <span className="muted text-sm">{parts.length ? 'עשית עוד משהו? הוסף' : 'שכיבות, מתח, הליכה: הכול נחשב. ספר לי'}</span></span>
        <Plus className="text-amber-400" aria-hidden />
      </button>
      <MoveLog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The same sheet from the workout tab. */
export function MoveLink() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="text-sm underline w-full min-h-[40px]" onClick={() => setOpen(true)}>🤸 עשית משהו לא מסודר? רשום גם את זה</button>
      <MoveLog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
