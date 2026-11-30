import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { change, MEASURE_HE, MEASURE_KEYS, series, vTaper, type MeasureKey } from '../engine/body';
import { dayKey } from '../engine/nutrition';
import { db, type Measure, type Pose, type ProgressPhoto } from '../data/db';
import { compressImage } from '../lib/image';
import { fmtDate, uid } from '../lib/store';
import { LineChart } from './LineChart';
import { Chips, NumField, Sheet } from './ui';

const POSE_HE: Record<Pose, string> = { front: 'חזית', side: 'צד', back: 'גב' };
const fmtDay = (d: string) => fmtDate(new Date(`${d}T12:00:00`).getTime());

function Measurements() {
  const list = useLiveQuery(() => db.measures.orderBy('date').toArray(), []) ?? [];
  const [form, setForm] = useState<Partial<Record<MeasureKey, number>> | null>(null);
  const [metric, setMetric] = useState<MeasureKey>('shoulders');
  const latest = list[list.length - 1];
  const taper = latest ? vTaper(latest) : null;

  const openForm = () => setForm(Object.fromEntries(MEASURE_KEYS.map((k) => [k, latest?.[k]])) as Partial<Record<MeasureKey, number>>);
  const save = async () => {
    if (!form) return;
    const m: Measure = { date: dayKey() };
    for (const k of MEASURE_KEYS) if (form[k] && form[k]! > 0) m[k] = form[k];
    await db.measures.put(m);
    setForm(null);
  };
  const pts = series(list, metric);

  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="section-title !mb-0">📏 מדידות גוף</div>
        <button className="btn btn-primary !min-h-0 !py-2" onClick={openForm}>מדידה חדשה</button>
      </div>
      {!list.length ? (
        <p className="text-sm muted">משקל לבד לא מספר אם גדלת או השמנת. מדוד פעם בשבועיים — כתפיים, חזה וזרוע אמורים לעלות, מותניים להישאר יציבים.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            {MEASURE_KEYS.filter((k) => latest?.[k]).map((k) => {
              const ch = change(list, k);
              const good = ch === null ? null : MEASURE_HE[k].goal === 'up' ? ch > 0 : ch < 0;
              return (
                <button key={k} className={`rounded-2xl p-2 ${metric === k ? 'bg-amber-400/20 border border-amber-400' : 'bg-black/25'}`} onClick={() => setMetric(k)}>
                  <div className="text-xs muted">{MEASURE_HE[k].he}</div>
                  <div className="text-lg font-black ltr">{latest![k]}</div>
                  {ch !== null && ch !== 0 && <div className={`text-xs ltr ${good ? 'text-emerald-300' : 'text-red-300'}`}>{ch > 0 ? '+' : ''}{ch}</div>}
                </button>
              );
            })}
          </div>
          {taper && (
            <div className="rounded-2xl bg-black/25 p-3 text-sm">
              <b>מדד V (כתפיים ÷ מותניים): <span className="ltr text-amber-300">{taper.toFixed(2)}</span></b>
              <div className="bar mt-2"><i style={{ width: `${Math.min(100, ((taper - 1.2) / 0.45) * 100)}%` }} /></div>
              <p className="muted mt-1">{taper >= 1.55 ? 'מבנה V מרשים — שמור על המותניים ותמשיך לבנות כתפיים וגב.' : 'כדי להיראות רחב יותר: כתפיים צדדיות, גב רחב (מתח/פולי) — ומותניים שלא גדלים.'}</p>
            </div>
          )}
          {pts.length > 1 ? <LineChart points={pts} label={`${MEASURE_HE[metric].he} (ס״מ)`} /> : <p className="text-xs muted">גרף יופיע אחרי 2 מדידות של {MEASURE_HE[metric].he}.</p>}
        </>
      )}

      <Sheet open={!!form} onClose={() => setForm(null)} title="מדידה חדשה (ס״מ)">
        {form && (
          <div className="space-y-3">
            <p className="text-sm muted">מודדים בבוקר, לפני אוכל, עם סרט מדידה רך צמוד לעור (לא לוחץ).</p>
            {MEASURE_KEYS.map((k) => (
              <div key={k}>
                <NumField label={MEASURE_HE[k].he} suffix="ס״מ" step={0.5} value={form[k]} onChange={(v) => setForm({ ...form, [k]: v })} />
                <p className="text-xs muted mt-0.5">{MEASURE_HE[k].how}</p>
              </div>
            ))}
            <button className="btn btn-primary w-full" onClick={save} disabled={!MEASURE_KEYS.some((k) => form[k])}>שמור</button>
          </div>
        )}
      </Sheet>
    </section>
  );
}

function Photos() {
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray(), []) ?? [];
  const [pose, setPose] = useState<Pose>('front');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<ProgressPhoto | null>(null);
  const [compare, setCompare] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const ofPose = photos.filter((p) => p.pose === pose);
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const first = ofPose.find((p) => p.id === a) ?? ofPose[0];
  const last = ofPose.find((p) => p.id === b) ?? ofPose[ofPose.length - 1];

  const add = async (f?: File) => {
    if (!f) return;
    setBusy(true); setErr(null);
    try {
      await db.photos.put({ id: uid(), date: dayKey(), pose, dataUrl: await compressImage(f) });
    } catch {
      setErr('לא הצלחתי לקרוא את התמונה — נסה שוב.');
    }
    setBusy(false);
    if (file.current) file.current.value = '';
  };

  return (
    <section className="card p-4 space-y-3">
      <div className="section-title !mb-0">📸 תמונות התקדמות</div>
      <p className="text-sm muted">🔒 התמונות נשמרות רק בטלפון שלך (ונכללות בקובץ הגיבוי). אותה תאורה, אותו מקום, פעם בשבועיים.</p>
      <Chips value={pose} onChange={setPose} options={(['front', 'side', 'back'] as Pose[]).map((v) => ({ v, l: POSE_HE[v] }))} />
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => add(e.target.files?.[0])} aria-label="צלם תמונת התקדמות" />
      <button className="btn btn-primary w-full" onClick={() => file.current?.click()} disabled={busy}><Camera size={18} /> {busy ? 'שומר…' : `צלם / בחר תמונה (${POSE_HE[pose]})`}</button>
      {err && <p className="text-sm text-red-300" role="alert">{err}</p>}

      {ofPose.length >= 2 && (
        <button className="btn btn-ghost w-full" onClick={() => setCompare(true)}>השווה לפני / אחרי</button>
      )}
      {ofPose.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {[...ofPose].reverse().map((p) => (
            <button key={p.id} className="relative rounded-xl overflow-hidden aspect-[3/4] bg-black/30" onClick={() => setView(p)}>
              <img src={p.dataUrl} alt={`${POSE_HE[p.pose]} ${fmtDay(p.date)}`} className="w-full h-full object-cover" loading="lazy" />
              <span className="absolute bottom-0 inset-x-0 text-[11px] bg-black/60 py-0.5">{fmtDay(p.date)}</span>
            </button>
          ))}
        </div>
      )}

      <Sheet open={!!view} onClose={() => setView(null)} title={view ? `${POSE_HE[view.pose]} · ${fmtDay(view.date)}` : ''}>
        {view && (
          <div className="space-y-3">
            <img src={view.dataUrl} alt="" className="w-full rounded-2xl" />
            <button className="btn btn-danger w-full" onClick={async () => { await db.photos.delete(view.id); setView(null); }}><Trash2 size={16} /> מחק תמונה</button>
          </div>
        )}
      </Sheet>

      <Sheet open={compare} onClose={() => setCompare(false)} title="לפני ואחרי">
        {first && last && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[[first, setA, 'לפני'], [last, setB, 'אחרי']].map(([p, set, l]) => {
                const ph = p as ProgressPhoto;
                return (
                  <div key={l as string} className="space-y-1">
                    <img src={ph.dataUrl} alt={`${l} ${fmtDay(ph.date)}`} className="w-full aspect-[3/4] object-cover rounded-xl" />
                    <select className="field !py-1 text-sm" value={ph.id} onChange={(e) => (set as (v: string) => void)(e.target.value)} aria-label={`תמונת ${l}`}>
                      {ofPose.map((o) => <option key={o.id} value={o.id}>{fmtDay(o.date)}</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
            <p className="text-sm muted text-center">
              {Math.round((new Date(`${last.date}T12:00:00`).getTime() - new Date(`${first.date}T12:00:00`).getTime()) / 864e5)} ימים בין התמונות
            </p>
          </div>
        )}
      </Sheet>
    </section>
  );
}

export function BodyTab() {
  return (
    <div className="space-y-4">
      <Measurements />
      <Photos />
    </div>
  );
}
