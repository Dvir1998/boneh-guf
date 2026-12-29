import { ClipboardPaste, Copy } from 'lucide-react';
import { useState } from 'react';
import { track } from '../lib/analytics';
import { isIOS, readSteps, shortcutUrl, SHORTCUT_NAME } from '../lib/health';

/** Today's step count from the phone: typed, or pasted from the one-tap shortcut. */
export function StepsField({ value, onChange }: { value?: number; onChange: (v: number | undefined) => void }) {
  const [msg, setMsg] = useState('');
  const [guide, setGuide] = useState(false);
  const paste = async () => {
    setMsg('');
    try {
      const n = readSteps(await navigator.clipboard.readText());
      if (n === null) setMsg('לא מצאתי מספר צעדים במה שהועתק. אפשר פשוט להקליד.');
      else { onChange(n); track('steps-log'); }
    } catch { setMsg('הטלפון לא נתן להדביק. אפשר פשוט להקליד את המספר.'); }
  };
  const ios = isIOS();
  return (
    <div className="rounded-2xl well p-3 space-y-2">
      <label className="block font-bold" htmlFor="steps">👣 כמה צעדים עשית באותו יום?</label>
      <div className="flex gap-2">
        <input id="steps" className="field text-center font-bold flex-1" dir="ltr" type="number" inputMode="numeric" min={0} max={200000} placeholder="לא חובה" value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? undefined : Math.max(0, Math.min(200000, Math.round(Number(e.target.value)))))} />
        {!!navigator.clipboard?.readText && <button className="btn btn-ghost !min-h-[48px]" onClick={paste}><ClipboardPaste size={16} /> הדבק</button>}
      </div>
      {msg && <p className="text-sm text-amber-300" role="status">{msg}</p>}
      <p className="text-xs muted">{ios ? 'המספר מופיע באפליקציית "בריאות" תחת "צעדים".' : 'המספר מופיע ב־Google Fit, ב־Samsung Health או באפליקציית השעון.'} בערך 4,000 צעדים הם יום רגיל, ולכן כהליכה נספר רק מה שמעבר להם. הליכה שכבר רשמת לא תיספר פעמיים.</p>
      {ios && <button className="text-sm underline text-amber-300 min-h-[40px]" aria-expanded={guide} onClick={() => setGuide(!guide)}>{guide ? 'סגור' : 'רוצה בלי להקליד? קיצור דרך לאייפון'}</button>}
      {ios && guide && (
        <div className="space-y-2 text-sm">
          <p>מקימים פעם אחת (כ־2 דקות) באפליקציה <b>קיצורי דרך</b> שכבר נמצאת באייפון:</p>
          <ol className="list-decimal ps-5 space-y-1.5">
            <li>לוחצים + כדי ליצור קיצור חדש, וקוראים לו "צעדים".</li>
            <li>מוסיפים פעולה שמחפשת דגימות באפליקציית בריאות <span className="whitespace-nowrap">(Find Health Samples)</span>. בוחרים סוג: צעדים, ותאריך: היום.</li>
            <li>מוסיפים פעולה שמחשבת סטטיסטיקה <span className="whitespace-nowrap">(Calculate Statistics)</span> ובוחרים סכום.</li>
            <li>מוסיפים פעולה שמעתיקה ללוח <span className="whitespace-nowrap">(Copy to Clipboard)</span>.</li>
          </ol>
          <p>מאז: מפעילים את הקיצור, חוזרים לכאן ולוחצים "הדבק".</p>
          <p className="text-amber-300">יש לך גם Apple Watch? בפעולה הראשונה הוסיפו סינון לפי מקור אחד (השעון). בלי זה הקיצור סוכם גם את הטלפון וגם את השעון, והמספר יוצא כפול.</p>
        </div>
      )}
    </div>
  );
}

/** After logging: put the strength part into Apple Health through a one-action shortcut the person sets up once. */
export function SendToHealth({ minutes }: { minutes: number }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!isIOS()) return null;
  return (
    <div className="rounded-2xl well p-3 space-y-2">
      <button className="w-full text-right font-bold min-h-[40px]" aria-expanded={open} onClick={() => setOpen(!open)}>❤️ להוסיף גם לאפליקציית "בריאות" <span className="muted font-normal text-sm">(ניסיוני)</span></button>
      {open && (
        <div className="space-y-2 text-sm">
          <p>אפל לא נותנת לאתר לכתוב לבריאות לבד. אפשר דרך קיצור דרך שמקימים פעם אחת באפליקציה <b>קיצורי דרך</b>:</p>
          <ol className="list-decimal ps-5 space-y-1.5">
            <li>יוצרים קיצור חדש וקוראים לו בדיוק <b>{SHORTCUT_NAME}</b>
              <button className="inline-flex items-center gap-1 underline ms-2 min-h-[32px]" onClick={async () => { try { await navigator.clipboard.writeText(SHORTCUT_NAME); setCopied(true); } catch { /* typed by hand */ } }}><Copy size={13} /> {copied ? 'הועתק' : 'העתק שם'}</button></li>
            <li>מוסיפים בו פעולה אחת: רישום אימון <span className="whitespace-nowrap">(Log Workout)</span>.</li>
            <li>סוג: אימון כוח. משך: בוחרים "קלט הקיצור" <span className="whitespace-nowrap">(Shortcut Input)</span>, בדקות. אם יש שדה מרחק, כותבים 0.</li>
          </ol>
          <a className="btn btn-primary w-full" href={shortcutUrl(minutes)} onClick={() => track('health-send')}><span>שלח לבריאות: כ־{minutes} דק׳</span></a>
          <p className="text-xs muted">הזמן הוא הערכה: 2 דקות לסט כולל מנוחה. את ההליכה לא שולחים, כי האייפון כבר סופר אותה בעצמו. לחיצה כפולה תרשום פעמיים.</p>
        </div>
      )}
    </div>
  );
}
