import { CalendarPlus, Download } from 'lucide-react';
import type { Profile } from '../engine/model';
import { DAYS_HE, gcalUrl, icsFor, type Reminder } from '../lib/reminders';
import { Chips } from './ui';

const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem'; } catch { return 'Asia/Jerusalem'; } };

export function remindersFor(p: Profile): { key: string; label: string; r: Reminder }[] {
  const days = p.trainDays ?? [];
  const out: { key: string; label: string; r: Reminder }[] = [];
  if (days.length) out.push({ key: 'workout', label: 'אימון', r: { title: '🏋️ אימון — סט נעים', details: 'פתח את האפליקציה ולחץ "בנה לי אימון".', time: p.remindAt?.workout ?? '18:00', minutes: 60, days } });
  out.push({ key: 'creatine', label: 'קריאטין', r: { title: `💊 קריאטין ${p.creatineG ?? 5} ג׳`, details: 'לקחת? סמן באפליקציה.', time: p.remindAt?.creatine ?? '09:00', minutes: 5 } });
  out.push({ key: 'backup', label: 'גיבוי שבועי', r: { title: '💾 גיבוי — סט נעים', details: 'הגדרות ← שלח גיבוי לדרייב / וואטסאפ.', time: '20:00', minutes: 5, days: [6] } });
  return out;
}

/** Training days + calendar reminders. */
export function ReminderSettings({ p, set }: { p: Profile; set: <K extends keyof Profile>(k: K, v: Profile[K]) => void }) {
  const days = p.trainDays ?? [];
  const toggleDay = (d: number) => set('trainDays', days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort());
  const setTime = (k: 'workout' | 'creatine', v: string) => set('remindAt', { ...(p.remindAt ?? {}), [k]: v });
  const list = remindersFor(p);
  const downloadIcs = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([icsFor(list.map((x) => x.r), new Date(), tz())], { type: 'text/calendar' }));
    a.download = 'boneh-guf-reminders.ics';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <section className="card p-4 space-y-3">
      <div className="section-title">📅 ימי אימון ותזכורות</div>
      <div className="text-sm muted">באילו ימים אתה מתכנן להתאמן?</div>
      <Chips value={days} onChange={toggleDay} label="ימי אימון" options={DAYS_HE.map((l, v) => ({ v, l }))} />
      {days.length > 0 && (
        <div className="rounded-2xl well p-3 space-y-2">
          <div className="text-sm font-bold">עם איזה ציוד מתאמנים בכל יום?</div>
          <div className="text-xs muted">ביום שקבעת, מסך הבית כבר לא ישאל. "כל פעם" = תבחר באותו יום.</div>
          {days.map((d) => {
            const v = p.dayPlace?.[d] ?? 'ask';
            const pick = (x: 'home' | 'gym' | 'ask') => {
              const next = { ...(p.dayPlace ?? {}) };
              if (x === 'ask') delete next[d]; else next[d] = x;
              set('dayPlace', next);
            };
            return (
              <div key={d} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-sm font-bold">יום {DAYS_HE[d]}</span>
                <div className="flex flex-1 rounded-full p-1 bg-black/20" role="group" aria-label={`ציוד ביום ${DAYS_HE[d]}`}>
                  {([['home', '🏠 בית'], ['gym', '🏋️ חדר כושר'], ['ask', 'כל פעם']] as const).map(([k, l]) => (
                    <button key={k} className={`flex-1 rounded-full min-h-[36px] text-xs font-bold ${v === k ? 'chip-on' : ''}`} aria-pressed={v === k} onClick={() => pick(k)}>{l}</button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block min-w-0"><span className="text-sm muted">⏰ שעת אימון</span>
          <input className="field mt-1 ltr text-center" type="time" value={p.remindAt?.workout ?? '18:00'} onChange={(e) => setTime('workout', e.target.value)} /></label>
        <label className="block min-w-0"><span className="text-sm muted">💊 שעת קריאטין</span>
          <input className="field mt-1 ltr text-center" type="time" value={p.remindAt?.creatine ?? '09:00'} onChange={(e) => setTime('creatine', e.target.value)} /></label>
      </div>
      <p className="text-xs muted">אפליקציית רשת לא יכולה לצלצל בשעה קבועה כשהיא סגורה. לכן התזכורות נכנסות ליומן גוגל, שמתריע תמיד. לחץ על כל אחת ← "שמור" ביומן. (שמור קודם את השינויים למטה.)</p>
      <div className="grid gap-2">
        {list.map((x) => (
          <a key={x.key} className="btn btn-ghost !min-h-[44px] justify-start" href={gcalUrl(x.r, new Date(), tz())} target="_blank" rel="noreferrer">
            <CalendarPlus size={18} /> {x.label} ליומן גוגל
            <span className="text-xs muted ms-auto ltr">{x.r.time}{x.r.days ? ` · ${x.r.days.map((d) => DAYS_HE[d]).join(' ')}` : ' · כל יום'}</span>
          </a>
        ))}
        <button className="text-sm muted underline min-h-[40px]" onClick={downloadIcs}><Download size={14} className="inline" /> יומן אחר? הורד קובץ ‎.ics עם כל התזכורות</button>
      </div>
    </section>
  );
}
