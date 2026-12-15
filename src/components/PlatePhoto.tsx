import { track } from '../lib/analytics';
import { Camera, Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chips, Sheet } from './ui';
import { getMeta, setMeta, type MealId } from '../data/db';
import { addEntry, MEALS, mealNow } from '../lib/nutri';
import { analyzePlate, foodAIStatus, applyAnswers, photoToJpeg, scaleItem, totals, type PlateResult, aiLeftText, useAiLeft } from '../lib/foodAI';

const r0 = (n: number) => Math.round(n);

/** "Photograph my plate": the app estimates the components, asks up to 3 quick questions, and logs it. */
export function PlatePhoto({ date }: { date: string }) {
  const aiLeft = useAiLeft();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<PlateResult | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [adj, setAdj] = useState<Record<number, number>>({});
  const [meal, setMeal] = useState<MealId>(mealNow());
  const [saved, setSaved] = useState(false);

  // the button always shows: if the server can't be reached, the tap explains why instead of hiding the feature
  const [on, setOn] = useState<boolean | null>(null);
  const [paid, setPaid] = useState(false);
  useEffect(() => { getMeta<boolean>('aiConsent').then((v) => setConsent(!!v)); foodAIStatus().then((s) => { setOn(s.ready); setPaid(s.paid); }); }, []);
  // the camera must open in the same tap (iPhone blocks it after an await)
  const start = () => {
    if (on === false) { // ask again: the first check may have run while offline
      setErr(''); setPhoto(null); setRes(null); setOpen(true);
      foodAIStatus().then((s) => { setOn(s.ready); setPaid(s.paid); if (s.ready) setOpen(false); else setErr(navigator.onLine ? 'ניתוח התמונות לא זמין כרגע. נסו שוב בעוד כמה דקות, או הוסיפו ידנית.' : 'אין חיבור לאינטרנט. ניתוח התמונות צריך רשת.'); });
      return;
    }
    if (!consent) { setOpen(true); return; }
    input.current?.click();
  };

  const onFile = async (f: File) => {
    setOpen(true); setErr(''); setRes(null); setAnswers([]); setAdj({}); setSaved(false); setMeal(mealNow());
    setBusy(true);
    try {
      const { b64, url } = await photoToJpeg(f);
      setPhoto(url);
      const r = await analyzePlate(b64);
      track('ai-photo');
      setRes(r);
      setAnswers(r.questions.map(() => -1));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'הניתוח נכשל — נסה שוב.');
    }
    setBusy(false);
  };

  const items = useMemo(() => {
    if (!res) return [];
    return applyAnswers(res, answers).map((it, i) => (adj[i] === 0 ? null : scaleItem(it, adj[i] ?? 1))).map((it, i) => (it ? { ...it, i } : null)).filter(Boolean) as (ReturnType<typeof scaleItem> & { i: number })[];
  }, [res, answers, adj]);
  const sum = totals(items);
  const lowConf = res?.items.some((x) => x.confidence === 'low');

  const save = async () => {
    for (const it of items) {
      await addEntry({ date, meal, name: `📸 ${it.name}`, grams: it.grams, macros: { kcal: it.kcal, p: it.p, c: it.c, f: it.f } });
    }
    setSaved(true);
    setTimeout(() => { setOpen(false); setPhoto(null); setRes(null); }, 900);
  };

  return (
    <>
      <button className="card w-full p-3.5 text-right flex items-center gap-3" onClick={start}>
        <span className="w-11 h-11 rounded-2xl grid place-items-center shrink-0 text-white" style={{ background: 'linear-gradient(135deg,#FF6B4A,#FFC72C)' }} aria-hidden><Camera size={22} /></span>
        <span className="flex-1"><b>צלם את המנה</b><br /><span className="text-sm muted">האפליקציה מזהה מה בצלחת, שואלת 2–3 שאלות ומחשבת</span>
          <br /><span className={`text-xs ${aiLeft ? 'muted' : 'text-amber-300'}`}>📸 {aiLeftText(aiLeft)}</span></span>
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />

      <Sheet open={open} onClose={() => setOpen(false)} title={res?.dish ? `📸 ${res.dish}` : '📸 צלם את המנה'}>
        {on === false && !photo && (
          <div className="space-y-3">
            {err ? <p className="text-amber-300" role="alert">{err}</p> : <p role="status">בודק חיבור…</p>}
            {on === false && err && <button className="btn btn-ghost w-full" onClick={() => setOpen(false)}>סגור</button>}
          </div>
        )}
        {on !== false && !consent && !photo && (
          <div className="space-y-3">
            <p>מצלמים את הצלחת לפני שאוכלים, והאפליקציה מעריכה כמה קלוריות וחלבון יש בה. אחר כך היא שואלת עד 3 שאלות קצרות כדי לדייק.</p>
            <ul className="text-sm muted list-disc pr-5 space-y-1">
              <li>התמונה נשלחת לניתוח במודל AI של Google ‏(Gemini). אצלנו היא לא נשמרת ולא קשורה לשם שלך.{paid ? ' Google לא משתמשת בה לאימון המודלים שלה.' : ' Google רשאית להשתמש בה כדי לשפר את המודלים שלה — אל תצלם דברים פרטיים, רק את הצלחת.'}</li>
              <li>זו הערכה, לא שקילה: בדרך כלל טעות של 20%–30%, בעיקר בשמן וברטבים. השאלות מצמצמות אותה.</li>
              <li>טיפ: צלם מלמעלה, באור טוב, עם כל הצלחת בתמונה.</li>
            </ul>
            <button className="btn btn-primary w-full" onClick={() => { input.current?.click(); setConsent(true); setMeta('aiConsent', true); }}>הבנתי, צלם</button>
          </div>
        )}

        {photo && (
          <div className="space-y-3">
            <img src={photo} alt="המנה שצילמת" className="w-full max-h-56 object-cover rounded-2xl" />
            {busy && <p className="text-center font-bold py-2" role="status">מנתח את הצלחת… <span className="muted font-normal">(כמה שניות)</span></p>}
            {err && (
              <div className="space-y-2">
                <p className="text-amber-300" role="alert">{err}</p>
                <button className="btn btn-ghost w-full" onClick={() => input.current?.click()}><Camera size={18} /> צלם שוב</button>
              </div>
            )}
            {res?.notFood && (
              <div className="space-y-2">
                <p role="alert">לא זיהיתי אוכל בתמונה. נסה לצלם את הצלחת מלמעלה, כשהיא ממלאת את רוב התמונה.</p>
                <button className="btn btn-ghost w-full" onClick={() => input.current?.click()}><Camera size={18} /> צלם שוב</button>
              </div>
            )}
            {res && !res.notFood && (
              <>
                {res.questions.map((q, qi) => (
                  <div key={qi} className="rounded-2xl well p-3">
                    <div className="font-bold mb-2">{q.q}</div>
                    <Chips value={answers[qi] >= 0 ? answers[qi] : 0} onChange={(v) => setAnswers((a) => a.map((x, j) => (j === qi ? v : x)))}
                      options={q.options.map((o, oi) => ({ v: oi, l: <>{o.label}{answers[qi] < 0 && oi === 0 ? <span className="muted text-xs"> (ניחוש)</span> : null}</> }))} />
                  </div>
                ))}

                <div className="section-title !mb-1">מה זיהיתי</div>
                <ul className="space-y-1.5">
                  {items.map((it) => (
                    <li key={it.i} className="flex items-center gap-2 rounded-2xl well px-3 py-2">
                      <div className="flex-1 min-w-0">
                        <div className="truncate font-semibold">{it.name}</div>
                        <div className="text-xs muted">{it.grams > 0 ? <><span className="ltr">{it.grams}</span> ג׳ · </> : null}<span className="ltr">{r0(it.kcal)}</span> קק״ל · חלבון <span className="ltr">{it.p}</span> ג׳</div>
                      </div>
                      <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`פחות ${it.name}`} onClick={() => setAdj((a) => ({ ...a, [it.i]: Math.max(0.25, (a[it.i] ?? 1) - 0.25) }))}><Minus size={16} /></button>
                      <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`יותר ${it.name}`} onClick={() => setAdj((a) => ({ ...a, [it.i]: Math.min(4, (a[it.i] ?? 1) + 0.25) }))}><Plus size={16} /></button>
                      <button className="p-1.5 muted" aria-label={`הסר ${it.name}`} onClick={() => setAdj((a) => ({ ...a, [it.i]: 0 }))}><X size={16} /></button>
                    </li>
                  ))}
                </ul>

                <div className="grid grid-cols-4 gap-2 text-center">
                  {([['קק״ל', sum.kcal], ['חלבון', sum.p], ['פחמ׳', sum.c], ['שומן', sum.f]] as const).map(([l, v]) => (
                    <div key={l} className="rounded-2xl well p-2"><div className="text-lg font-black ltr">{r0(v)}</div><div className="text-xs muted">{l}</div></div>
                  ))}
                </div>
                {lowConf && <p className="text-xs muted">חלק מהכמויות קשה לראות בתמונה — אפשר לתקן עם ‎+/−‎ ליד כל רכיב.</p>}
                {res.note && <p className="text-sm">💡 {res.note}</p>}

                <Chips value={meal} onChange={setMeal} options={MEALS.map((m) => ({ v: m.id, l: `${m.icon} ${m.he}` }))} />
                <button className="btn btn-primary w-full text-lg" disabled={!items.length || saved} onClick={save}>{saved ? '✅ נוסף ליומן' : `הוסף ליומן (${r0(sum.kcal)} קק״ל)`}</button>
                <button className="text-sm muted underline w-full min-h-[40px]" onClick={() => input.current?.click()}>צלם מחדש</button>
                <p className="text-[11px] muted text-center">הערכה של AI, לא שקילה. אינו ייעוץ תזונתי.</p>
              </>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
