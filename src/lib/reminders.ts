/** Calendar reminders. A web app cannot reliably notify at a set time when closed, so we put
 * recurring events into the user's calendar (Google Calendar notifies reliably). Pure — unit tested. */

export const DAYS_HE = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const RR_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const APP_URL = 'https://dvir1998.github.io/boneh-guf/';

export interface Reminder {
  title: string;
  details: string;
  /** "HH:MM" local time. */
  time: string;
  minutes: number;
  /** Weekdays (0=Sunday); empty/undefined = every day. */
  days?: number[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Next date (from `from`, inclusive) that falls on one of the days, at the given time. */
export function firstOccurrence(r: Reminder, from: Date): Date {
  const [h, m] = r.time.split(':').map(Number);
  const d = new Date(from);
  d.setHours(h, m, 0, 0);
  for (let i = 0; i < 8; i++) {
    const c = new Date(d); c.setDate(d.getDate() + i);
    if ((!r.days?.length || r.days.includes(c.getDay())) && c.getTime() >= from.getTime() - 60_000) return c;
  }
  return d;
}

const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

export function rrule(r: Reminder): string {
  return r.days?.length && r.days.length < 7 ? `RRULE:FREQ=WEEKLY;BYDAY=${[...r.days].sort().map((d) => RR_DAYS[d]).join(',')}` : 'RRULE:FREQ=DAILY';
}

/** "Add to Google Calendar" link with a repeating event (opens the Calendar app on Android). */
export function gcalUrl(r: Reminder, from: Date, tz: string): string {
  const s = firstOccurrence(r, from);
  const e = new Date(s.getTime() + r.minutes * 60_000);
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: r.title, details: `${r.details}\n${APP_URL}`, dates: `${stamp(s)}/${stamp(e)}`, recur: rrule(r), ctz: tz,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** iCalendar file with all reminders (each with a notification at start time) — for any calendar app. */
export function icsFor(rs: Reminder[], from: Date, tz: string, uidSeed = 'boneh-guf'): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//boneh-guf//HE', 'CALSCALE:GREGORIAN'];
  rs.forEach((r, i) => {
    const s = firstOccurrence(r, from);
    lines.push('BEGIN:VEVENT', `UID:${uidSeed}-${i}-${stamp(s)}@boneh-guf`, `DTSTAMP:${stamp(from)}`,
      `DTSTART;TZID=${tz}:${stamp(s)}`, `DURATION:PT${r.minutes}M`, rrule(r), `SUMMARY:${esc(r.title)}`,
      `DESCRIPTION:${esc(`${r.details}\n${APP_URL}`)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(r.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
