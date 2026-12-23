import { useMemo, useRef, useState } from 'react';
import { track } from '../lib/analytics';
import { Camera, ClipboardPaste, Pencil, Plus, Trash2 } from 'lucide-react';
import { EXERCISES, EX_BY_ID } from '../content/exercises';
import { MUSCLES } from '../content/muscles';
import type { MuscleId } from '../content/types';
import { fromPhoto, parseProgram, programVolume, toProgram, WEEKDAYS_HE, type ParsedDay, type Program } from '../engine/program';
import { AREAS } from '../engine/plan';
import { analyzeProgram } from '../lib/foodAI';
import { compressImage } from '../lib/image';
import { useApp } from '../lib/store';
import { ExImage, Sheet } from './ui';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Program → editable days (every line already matched). */
const toParsed = (p: Program): ParsedDay[] => p.days.map((d) => ({
  name: d.name, weekday: d.weekday,
  items: d.items.map((i) => ({ raw: i.raw ?? EX_BY_ID[i.exerciseId]?.he ?? '', name: i.raw ?? '', exerciseId: i.exerciseId, candidates: [], sets: i.sets, repLo: i.repLo, repHi: i.repHi })),
}));

/** "I have my own program": paste it, photograph it or build it by hand — then check every line and save. */
export function ProgramEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, saveProfile } = useApp();
  const [days, setDays] = useState<ParsedDay[] | null>(null);
  const [mode, setMode] = useState<'start' | 'paste'>('start');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<{ d: number; i: number } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const editing = days ?? (open && profile?.program ? toParsed(profile.program) : null);

  const close = () => { setDays(null); setMode('start'); setText(''); setErr(null); onClose(); };
  const set = (next: ParsedDay[]) => setDays(next);
  const read = () => {
    const d = parseProgram(text);
    if (!d.length) { setErr('לא מצאתי תרגילים עם סטים וחזרות. כל שורה צריכה שם תרגיל, מספר סטים וחזרות — למשל: "לחיצת חזה 4 8-12".'); return; }
    setErr(null); set(d);
  };
  const photo = async (f: File) => {
    setErr(null); setBusy('קורא את התוכנית מהתמונה… (עד חצי דקה)');
    try {
      const b64 = (await compressImage(f, 1600, 0.85)).split(',')[1];
      const r = await analyzeProgram(b64);
      if (r.notProgram || !r.days.length) setErr('לא זיהיתי תוכנית אימון בתמונה. נסה צילום ישר וברור, או הדבק את הטקסט.');
      else set(fromPhoto(r.days));
    } catch (e) { setErr(e instanceof Error ? e.message : 'הקריאה נכשלה — נסה שוב או הדבק טקסט.'); }
    setBusy(null);
  };
  if (!profile) return null;

  const save = async () => {
    if (!editing) return;
    const p = toProgram(editing, profile.program?.name ?? 'התוכנית שלי');
    if (!p.days.length) { setErr('אין עדיין תרגילים שמורים — בחר תרגיל לכל שורה.'); return; }
    if (!profile.program) track('program-own');
    await saveProfile({ ...profile, program: { ...p, created: profile.program?.created ?? p.created } });
    close();
  };
  const remove = async () => { await saveProfile({ ...profile, program: undefined }); close(); };

  return (
    <Sheet open={open} onClose={close} title={editing ? 'התוכנית שלי' : 'יש לי תוכנית משלי'}>
      {!editing ? (
        <div className="space-y-3">
          <p className="text-sm muted">יש לך תוכנית ממאמן, מאתר או ממחברת? הכנס אותה — והאפליקציה תריץ אותה: תיעוד, משקלים לפי הפעם הקודמת, והעמסה הדרגתית בתוך טווח החזרות שלך.</p>
          {mode === 'paste' ? (
            <div className="space-y-2">
              <textarea className="field min-h-[200px] text-sm" value={text} onChange={(e) => setText(e.target.value)} autoFocus aria-label="טקסט התוכנית"
                placeholder={'יום ראשון\nלחיצת חזה במשקולות 4 8-12\nמתח 3x6-12\n\nיום שלישי\nסקוואט 3 סטים של 8-12\n…'} />
              <button className="btn btn-primary w-full !min-h-[48px]" onClick={read} disabled={text.trim().length < 5}>קרא את התוכנית</button>
            </div>
          ) : (
            <>
              <button className="w-full rounded-2xl well p-4 text-right flex items-center gap-3" onClick={() => setMode('paste')}>
                <ClipboardPaste size={26} /><span><b>הדבק טקסט</b><br /><span className="text-sm muted">מוואטסאפ, ממסמך או מהפתקים — בכל צורה</span></span>
              </button>
              <button className="w-full rounded-2xl well p-4 text-right flex items-center gap-3" onClick={() => file.current?.click()} disabled={!!busy}>
                <Camera size={26} /><span><b>צלם או העלה תמונה</b><br /><span className="text-sm muted">צילום מסך, דף מודפס או כתב יד</span></span>
              </button>
              <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) photo(f); e.target.value = ''; }} />
              <button className="w-full rounded-2xl well p-4 text-right flex items-center gap-3" onClick={() => set([{ name: 'אימון A', items: [] }])}>
                <Pencil size={26} /><span><b>בנה ידנית</b><br /><span className="text-sm muted">ימים, תרגילים, סטים וחזרות</span></span>
              </button>
            </>
          )}
          {busy && <p className="text-sm text-center" role="status">{busy}</p>}
        </div>
      ) : (
        <Review days={editing} onChange={set} onPick={(d, i) => setPick({ d, i })} focus={profile.plan?.areas.flatMap((a) => AREAS[a].muscles) ?? []} />
      )}
      {err && <p className="text-sm mt-3 rounded-2xl p-3" style={{ background: 'rgba(255,107,74,.15)' }} role="alert">{err}</p>}
      {editing && (
        <div className="space-y-2 pt-3">
          <button className="btn btn-primary w-full !min-h-[50px]" onClick={save}>שמור והפעל את התוכנית</button>
          {profile.program && <button className="text-sm muted underline w-full min-h-[40px]" onClick={remove}>מחק את התוכנית וחזור לאימונים שהאפליקציה בונה</button>}
        </div>
      )}
      <ExercisePicker open={!!pick} candidates={pick && editing ? editing[pick.d].items[pick.i].candidates : []} raw={pick && editing ? editing[pick.d].items[pick.i].name : ''}
        onClose={() => setPick(null)}
        onPick={(id) => { if (!pick || !editing) return; set(editing.map((d, k) => (k !== pick.d ? d : { ...d, items: d.items.map((it, j) => (j !== pick.i ? it : { ...it, exerciseId: id })) }))); setPick(null); }} />
    </Sheet>
  );
}

function Review({ days, onChange, onPick, focus }: { days: ParsedDay[]; onChange: (d: ParsedDay[]) => void; onPick: (d: number, i: number) => void; focus: MuscleId[] }) {
  const upd = (k: number, f: (d: ParsedDay) => ParsedDay) => onChange(days.map((d, j) => (j === k ? f(d) : d)));
  const setItem = (k: number, i: number, patch: Partial<ParsedDay['items'][number]>) => upd(k, (x) => ({ ...x, items: x.items.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
  const unmatched = days.reduce((a, d) => a + d.items.filter((i) => !i.exerciseId).length, 0);
  const vol = useMemo(() => programVolume(toProgram(days)), [days]);
  const big: MuscleId[] = ['chest', 'lats', 'upperBack', 'quads', 'hamstrings', 'glutes', 'sideDelt', 'biceps', 'triceps'];
  const low = big.filter((m) => (vol[m] ?? 0) < (focus.includes(m) ? 10 : 6));
  return (
    <div className="space-y-4">
      {unmatched > 0 && <p className="text-sm rounded-2xl p-3" style={{ background: 'rgba(255,176,32,.16)' }}>יש <b className="ltr">{unmatched}</b> {unmatched === 1 ? 'שורה שלא זיהיתי' : 'שורות שלא זיהיתי'} — לחץ ובחר את התרגיל הכי קרוב. שורות בלי תרגיל לא נשמרות.</p>}
      {days.map((d, k) => (
        <section key={k} className="rounded-3xl well p-3 space-y-2" aria-label={d.name}>
          <div className="flex gap-2 items-center">
            <input className="field !min-h-[42px] flex-1 font-bold" value={d.name} onChange={(e) => upd(k, (x) => ({ ...x, name: e.target.value.slice(0, 30) }))} aria-label="שם היום" />
            <select className="field !min-h-[42px] !w-auto" value={d.weekday ?? ''} aria-label="יום בשבוע" onChange={(e) => upd(k, (x) => ({ ...x, weekday: e.target.value === '' ? undefined : +e.target.value }))}>
              <option value="">בסבב</option>
              {WEEKDAYS_HE.map((w, i) => <option key={w} value={i}>{w}</option>)}
            </select>
            <button className="w-10 h-10 grid place-items-center muted" aria-label={`מחק את ${d.name}`} onClick={() => onChange(days.filter((_, j) => j !== k))}><Trash2 size={18} /></button>
          </div>
          <ul className="space-y-2">
            {d.items.map((it, i) => {
              const ex = it.exerciseId ? EX_BY_ID[it.exerciseId] : null;
              return (
                <li key={i} className="rounded-2xl p-2 space-y-1.5" style={{ background: ex ? 'rgba(127,127,127,.08)' : 'rgba(255,176,32,.16)' }}>
                  <div className="flex items-center gap-2">
                    <button className="flex items-center gap-2 flex-1 min-w-0 text-right" onClick={() => onPick(k, i)} aria-label={ex ? `${ex.he}, לחץ להחלפה` : `לא זוהה: ${it.name}. לחץ לבחירת תרגיל`}>
                      {ex ? <ExImage img={ex.img} alt="" className="w-11 h-11 rounded-xl shrink-0" /> : <span className="w-11 h-11 rounded-xl grid place-items-center shrink-0 text-xl" style={{ background: 'rgba(255,176,32,.3)' }}>?</span>}
                      <span className="min-w-0">
                        <span className="block font-bold truncate">{ex ? ex.he : 'בחר תרגיל'}</span>
                        {it.name && it.name !== ex?.he && <span className="block text-xs muted truncate">כתוב אצלך: {it.name}</span>}
                      </span>
                    </button>
                    <button className="w-9 h-9 grid place-items-center muted shrink-0" aria-label="מחק שורה" onClick={() => upd(k, (x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))}><Trash2 size={16} /></button>
                  </div>
                  <div className="flex items-center gap-2 text-sm flex-wrap">
                    <label className="flex items-center gap-1">סטים
                      <select className="field !min-h-[38px] !py-0 !w-auto text-center ltr" value={it.sets} aria-label="סטים" onChange={(e) => setItem(k, i, { sets: +e.target.value })}>{range(1, 10).map((n) => <option key={n}>{n}</option>)}</select>
                    </label>
                    <label className="flex items-center gap-1">חזרות
                      <select className="field !min-h-[38px] !py-0 !w-auto text-center ltr" value={it.repLo} aria-label="חזרות מינימום" onChange={(e) => { const lo = +e.target.value; setItem(k, i, { repLo: lo, repHi: Math.max(lo, it.repHi) }); }}>{range(1, 30).map((n) => <option key={n}>{n}</option>)}</select>
                    </label>
                    <label className="flex items-center gap-1">עד
                      <select className="field !min-h-[38px] !py-0 !w-auto text-center ltr" value={it.repHi} aria-label="חזרות מקסימום" onChange={(e) => { const hi = +e.target.value; setItem(k, i, { repHi: hi, repLo: Math.min(hi, it.repLo) }); }}>{range(1, 30).map((n) => <option key={n}>{n}</option>)}</select>
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
          <button className="text-sm underline min-h-[40px] flex items-center gap-1" onClick={() => { upd(k, (x) => ({ ...x, items: [...x.items, { raw: '', name: '', exerciseId: null, candidates: [], sets: 3, repLo: 8, repHi: 12 }] })); onPick(k, d.items.length); }}><Plus size={16} /> הוסף תרגיל</button>
        </section>
      ))}
      <button className="btn btn-ghost w-full !min-h-[44px]" onClick={() => onChange([...days, { name: `אימון ${String.fromCharCode(65 + days.length)}`, items: [] }])}><Plus size={18} /> הוסף יום</button>
      {days.some((d) => d.items.some((i) => i.exerciseId)) && (
        <section className="rounded-2xl p-3 text-sm space-y-1" style={{ background: 'rgba(120,140,255,.1)' }} aria-label="מה התוכנית מכסה">
          <b>מה התוכנית מכסה בשבוע (סטים ישירים):</b>
          <p className="leading-relaxed">{big.map((m) => <span key={m} className="inline-block ml-2">{MUSCLES[m].he} <b className="ltr">{Math.round(vol[m] ?? 0)}</b></span>)}</p>
          {low.length > 0 && <p className="muted">שים לב: {low.map((m) => MUSCLES[m].he).join(', ')} {low.length === 1 ? 'מקבל' : 'מקבלים'} פחות מ{low.some((m) => focus.includes(m)) ? '־10 סטים (ואלה האזורים שבחרת לגדול בהם)' : '־6 סטים'} בשבוע. זו התוכנית שלך — רק שתדע.</p>}
        </section>
      )}
    </div>
  );
}

function ExercisePicker({ open, candidates, raw, onClose, onPick }: { open: boolean; candidates: string[]; raw: string; onClose: () => void; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const t = q.trim();
    const all = t ? EXERCISES.filter((e) => e.he.includes(t) || e.en.toLowerCase().includes(t.toLowerCase())) : EXERCISES;
    const top = candidates.map((c) => EX_BY_ID[c]).filter(Boolean);
    return t ? all.slice(0, 40) : [...top, ...all.filter((e) => !candidates.includes(e.id))].slice(0, 60);
  }, [q, candidates]);
  return (
    <Sheet open={open} onClose={() => { setQ(''); onClose(); }} title="בחר תרגיל">
      {raw && <p className="text-sm muted mb-2">כתוב אצלך: <b>{raw}</b></p>}
      <input className="field mb-2" placeholder="חפש תרגיל…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש תרגיל" />
      <ul className="space-y-1.5">
        {list.map((e, k) => (
          <li key={e.id}>
            <button className="w-full flex items-center gap-2 rounded-2xl well p-2 text-right" onClick={() => { setQ(''); onPick(e.id); }}>
              <ExImage img={e.img} alt="" className="w-10 h-10 rounded-xl shrink-0" />
              <span className="flex-1 min-w-0"><span className="block font-bold truncate">{e.he}</span><span className="text-xs muted">{e.primary.map((m) => MUSCLES[m].he).join(' · ')}</span></span>
              {!q && k < candidates.length && <span className="text-xs text-amber-500 shrink-0">מתאים</span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
