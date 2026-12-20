import { useEffect, useState, type ReactNode } from 'react';
import { Sheet } from './ui';
import { NaimClassesSheet } from './NaimClasses';
import { CalendarDays, Camera, MapPin, MessageCircle } from 'lucide-react';

/** Studio Na'im Petah Tikva — today's hours and the studio's own links. Shown only to people who train there.
 *  Source: naim.org.il/location/ptikva (checked 16.12.2026). Classes are read live from the studio's own timetable (NaimClasses). */
export const NAIM_PT = {
  address: 'ארלוזורוב 35, פתח תקווה',
  // [open, close] in minutes after midnight, Sunday = 0
  hours: [[390, 1380], [390, 1380], [390, 1380], [390, 1380], [390, 1380], [480, 1080], [540, 1320]] as [number, number][],
  timetable: 'https://timetable.naim.org.il',
  whatsapp: 'https://wa.me/972525679547',
  waze: `https://waze.com/ul?q=${encodeURIComponent('ארלוזורוב 35 פתח תקווה')}&navigate=yes`,
  instagram: 'https://instagram.com/studionaim',
};

const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

/** "פתוח עכשיו · עד 23:00" / "סגור · נפתח ב־6:30" for a given moment. */
export function studioStatus(now: Date): { open: boolean; text: string; today: string } {
  const d = now.getDay(), mins = now.getHours() * 60 + now.getMinutes();
  const [o, c] = NAIM_PT.hours[d];
  const today = `${hhmm(o)}–${hhmm(c)}`;
  if (mins >= o && mins < c) return { open: true, text: `פתוח עכשיו · עד ${hhmm(c)}`, today };
  if (mins < o) return { open: false, text: `סגור · נפתח היום ב־${hhmm(o)}`, today };
  const [no] = NAIM_PT.hours[(d + 1) % 7];
  return { open: false, text: `סגור · נפתח מחר ב־${hhmm(no)}`, today };
}

/** The studio's links and today's hours — the body of the studio sheet. */
export function StudioDetails({ now = new Date(), onClasses }: { now?: Date; onClasses?: () => void }) {
  const s = studioStatus(now);
  const link = (href: string, label: string, icon: ReactNode, primary = false) => (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={`flex items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-sm font-bold min-h-[44px] ${primary ? 'col-span-3' : 'well'}`}
      style={primary ? { background: '#FF6B4A', color: '#fff' } : undefined}>{icon}{label}</a>
  );
  return (
    <div className="space-y-3" aria-label="סטודיו נעים פתח תקווה">
      <div className="flex items-start gap-3">
        <span className="w-11 h-11 rounded-2xl grid place-items-center well shrink-0 text-xl" aria-hidden>🏋️</span>
        <div className="flex-1 min-w-0">
          <div className="text-sm"><span className="font-bold" style={{ color: s.open ? '#16a34a' : '#FF6B4A' }}>{s.text}</span><span className="muted"> · היום <span className="ltr">{s.today}</span></span></div>
          <div className="text-xs muted">{NAIM_PT.address}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {onClasses
          ? <button onClick={onClasses} className="col-span-3 flex items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-[15px] font-bold min-h-[48px]" style={{ background: '#FF6B4A', color: '#fff' }}><CalendarDays size={18} />שיעורים בנעים · מה מתאים לי היום</button>
          : link(NAIM_PT.timetable, 'מערכת שעות והרשמה לשיעורים', <CalendarDays size={18} />, true)}
        {link(NAIM_PT.whatsapp, 'וואטסאפ', <MessageCircle size={17} />)}
        {link(NAIM_PT.waze, 'ניווט', <MapPin size={17} />)}
        {link(NAIM_PT.instagram, 'אינסטגרם', <Camera size={17} />)}
      </div>
      <p className="text-[11px] muted">שעות לפי אתר הסטודיו. בחגים ובאירועים — כדאי לבדוק בוואטסאפ.</p>
    </div>
  );
}

/** Small "online"-style pill for the home screen's top bar: a live green dot when the studio is open, red when closed.
 *  Tapping it opens the studio's hours and links. */
export function StudioPill({ night }: { night: boolean }) {
  const [now, setNow] = useState(() => new Date());
  const [open, setOpen] = useState(false);
  const [classes, setClasses] = useState(false);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  const s = studioStatus(now);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`סטודיו נעים: ${s.text}. לחץ לשעות ולמערכת השיעורים`}
        className="rounded-full pl-3 pr-2.5 h-11 text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
        style={{ background: night ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.75)', color: night ? '#fff' : '#2B211D', backdropFilter: 'blur(6px)' }}>
        <span className={`live-dot ${s.open ? 'is-open' : 'is-closed'}`} aria-hidden />
        <span>נעים</span><span className="font-semibold" style={{ color: s.open ? (night ? '#4ade80' : '#15803d') : (night ? '#fca5a5' : '#c2410c') }}>{s.open ? 'פתוח' : 'סגור'}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="סטודיו נעים · פתח תקווה"><StudioDetails now={now} onClasses={() => { setOpen(false); setClasses(true); }} /></Sheet>
      <NaimClassesSheet open={classes} onClose={() => setClasses(false)} />
    </>
  );
}
