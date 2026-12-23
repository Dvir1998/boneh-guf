import { track } from '../lib/analytics';
import { Camera } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Sheet } from './ui';
import { PlateReview } from './PlateReview';
import { BuildDish } from './BuildDish';
import { getMeta, setMeta } from '../data/db';
import { dishFor, draftItems, newDraft, rememberBuild, type Draft } from '../lib/builder';
import { analyzePlate, foodAIStatus, photoToJpeg, type PlateResult, aiLeftText, useAiLeft } from '../lib/foodAI';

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
  const [resKey, setResKey] = useState(0);
  // a camera can't see inside a burger: the person can build it part by part instead
  const [draft, setDraft] = useState<Draft | null>(null);
  const [building, setBuilding] = useState(false);
  const [b64, setB64] = useState('');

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

  const analyze = async (img: string, hint: string) => {
    setErr(''); setBusy(true);
    try {
      const r = await analyzePlate(img, hint);
      track(hint ? 'ai-photo-fix' : 'ai-photo');
      setRes(r); setResKey((k) => k + 1); setDraft(null); setBuilding(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'הניתוח נכשל — נסה שוב.');
    }
    setBusy(false);
  };
  const onFile = async (f: File) => {
    setOpen(true); setErr(''); setRes(null); setDraft(null); setBuilding(false);
    setBusy(true);
    try {
      const { b64: img, url } = await photoToJpeg(f);
      setPhoto(url); setB64(img);
      await analyze(img, '');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'הניתוח נכשל — נסה שוב.');
      setBusy(false);
    }
  };

  const type = res && !res.notFood ? dishFor(res.dish) ?? res.items.map((x) => dishFor(x.name)).find(Boolean) ?? null : null;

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
                {building && draft ? (
                  <BuildDish draft={draft} onChange={setDraft} doneLabel="זה מה שהיה בצלחת" backLabel="חזרה למה שהמצלמה זיהתה" onBack={() => setBuilding(false)}
                    onDone={() => { track('resto-build'); setRes({ ...res, items: draftItems(draft), questions: [], note: '' }); setResKey((k) => k + 1); setBuilding(false); }} />
                ) : (
                  <>
                    {type && (
                      <button className="w-full text-right rounded-2xl well p-3" onClick={() => { setDraft((d) => d ?? newDraft(type, `${res.dish} ${res.items.map((x) => x.name).join(', ')}`.replace(/\d+/g, ' '))); setBuilding(true); }}>
                        🔧 <b>{draft ? 'שינוי ההרכבה' : 'המצלמה לא רואה מה יש בפנים'}</b><br />
                        <span className="text-sm muted">{type.icon} סמנו בדיוק מה היה ב{type.he}: משקל, גבינה, רטבים, תוספות ושתייה</span>
                      </button>
                    )}
                    <PlateReview key={resKey} res={res} date={date} prefix="📸" busy={busy} disclaimer={draft ? 'הערכה לפי ערכים מקובלים, לא שקילה. אינו ייעוץ תזונתי.' : undefined} onReanalyze={draft ? undefined : (h) => analyze(b64, h)}
                      onRetake={() => input.current?.click()} onSaved={() => { if (draft) rememberBuild(draft); setOpen(false); setPhoto(null); setRes(null); }} />
                  </>
                )}
              </>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
