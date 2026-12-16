import type { ReactNode } from 'react';
import { CalendarDays, Camera, MapPin, MessageCircle } from 'lucide-react';

/** Studio Na'im Petah Tikva — today's hours and the studio's own links. Shown only to people who train there.
 *  Source: naim.org.il/location/ptikva (checked 16.12.2026). Class times live in the studio's own booking site, never copied here. */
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

export function StudioCard() {
  const s = studioStatus(new Date());
  const link = (href: string, label: string, icon: ReactNode, primary = false) => (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={`flex items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-sm font-bold min-h-[44px] ${primary ? 'col-span-3' : 'well'}`}
      style={primary ? { background: '#FF6B4A', color: '#fff' } : undefined}>{icon}{label}</a>
  );
  return (
    <section className="card p-4 space-y-3" aria-label="סטודיו נעים פתח תקווה">
      <div className="flex items-start gap-3">
        <span className="w-11 h-11 rounded-2xl grid place-items-center well shrink-0 text-xl" aria-hidden>🏋️</span>
        <div className="flex-1 min-w-0">
          <b className="block">סטודיו נעים · פתח תקווה</b>
          <div className="text-sm"><span className="font-bold" style={{ color: s.open ? '#16a34a' : '#FF6B4A' }}>{s.text}</span><span className="muted"> · היום <span className="ltr">{s.today}</span></span></div>
          <div className="text-xs muted">{NAIM_PT.address}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {link(NAIM_PT.timetable, 'מערכת שעות והרשמה לשיעורים', <CalendarDays size={18} />, true)}
        {link(NAIM_PT.whatsapp, 'וואטסאפ', <MessageCircle size={17} />)}
        {link(NAIM_PT.waze, 'ניווט', <MapPin size={17} />)}
        {link(NAIM_PT.instagram, 'אינסטגרם', <Camera size={17} />)}
      </div>
      <p className="text-[11px] muted">שעות לפי אתר הסטודיו. בחגים ובאירועים — כדאי לבדוק בוואטסאפ.</p>
    </section>
  );
}
