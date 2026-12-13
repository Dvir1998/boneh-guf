import { useRef, useState } from 'react';
import { isIOS, isStandalone, restoreBackup } from '../lib/backupFile';
import { RestoreWithCode } from './CloudBackup';

/** iPhone has no install prompt, so we teach the two taps, and the one trap: Safari and the icon keep separate data. */
export function IosInstallCard({ compact = false }: { compact?: boolean }) {
  if (!isIOS() || isStandalone()) return null;
  return (
    <div className="rounded-2xl p-3 text-right text-sm well space-y-1.5" role="note">
      <b className="block">📲 התקנה באייפון — 3 צעדים</b>
      <ol className="list-decimal pr-5 space-y-0.5">
        <li>בספארי, לחץ על כפתור השיתוף <span aria-hidden>⬆️</span> בתחתית המסך</li>
        <li>גלול ובחר <b>"הוספה למסך הבית"</b></li>
        <li>פתח את סט נעים <b>מהאייקון</b> החדש</li>
      </ol>
      {!compact && <p className="text-xs" style={{ color: '#d97706' }}>⚠️ באייפון האפליקציה שבמסך הבית שומרת נתונים בנפרד מספארי. אם אתה מעביר נתונים מטלפון אחר — קודם התקן ופתח מהאייקון, ורק שם שחזר את הגיבוי.</p>}
    </div>
  );
}

/** "Moving from another phone?" — restore before the sign-up questions, so nobody types it all again. */
export function RestoreFromOldPhone({ onRestored }: { onRestored: () => Promise<void> | void }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const pick = async (f: File) => {
    setMsg('משחזר…');
    const r = await restoreBackup(f);
    if (!r.ok) { setMsg(`❌ ${r.error}`); return; }
    if (!r.hasProfile) { setMsg(`✅ שוחזרו ${r.count} אימונים. בגיבוי לא היה פרופיל — המשך למלא את הפרטים.`); return; }
    await onRestored();
  };
  return (
    <div className="mt-5 text-right">
      <button type="button" className="w-full rounded-2xl px-4 py-3 well font-bold min-h-[48px] text-right flex items-center gap-2" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden>📲</span> עוברים מטלפון אחר? העבר את כל הנתונים
      </button>
      {open && (
        <div className="mt-2 space-y-2 text-sm fade-in">
          <IosInstallCard />
          <div className="rounded-2xl p-3 well space-y-2">
            <b>☁️ יש לי קוד גיבוי (גיבוי אוטומטי בענן)</b>
            <RestoreWithCode onRestored={onRestored} />
          </div>
          <b className="block pt-1">📁 או מקובץ גיבוי:</b>
          <ol className="list-decimal pr-5 space-y-1 muted">
            <li>בטלפון הישן: הגדרות ← <b>"שלח גיבוי"</b> ← שלח לעצמך בוואטסאפ, במייל או לדרייב.</li>
            <li>כאן: שמור את הקובץ בטלפון (באייפון: פתח את הקובץ ← שיתוף ← <b>"שמירה בקבצים"</b>).</li>
            <li>לחץ למטה ובחר את הקובץ — האימונים, התזונה, התמונות, המשקולות והפלייליסט יחזרו כמו שהיו.</li>
          </ol>
          <button type="button" className="btn btn-primary w-full" onClick={() => file.current?.click()}>בחר קובץ גיבוי</button>
          {/* no accept filter: iOS greys out .json files that arrived as documents; the file is validated anyway */}
          <input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />
          {msg && <p role="status">{msg}</p>}
        </div>
      )}
    </div>
  );
}
