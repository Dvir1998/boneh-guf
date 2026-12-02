import { describe, expect, it } from 'vitest';
import { firstOccurrence, gcalUrl, icsFor, rrule, type Reminder } from '../src/lib/reminders';

const from = new Date('2026-12-02T10:00:00'); // Wednesday
const workout: Reminder = { title: 'אימון', details: 'x', time: '18:30', minutes: 60, days: [0, 2, 4] };
const creatine: Reminder = { title: 'קריאטין', details: 'y', time: '09:00', minutes: 5 };

describe('calendar reminders', () => {
  it('weekly rule only for the chosen days; daily when no days', () => {
    expect(rrule(workout)).toBe('RRULE:FREQ=WEEKLY;BYDAY=SU,TU,TH');
    expect(rrule(creatine)).toBe('RRULE:FREQ=DAILY');
  });
  it('first occurrence is the next chosen day at the chosen time', () => {
    const d = firstOccurrence(workout, from);
    expect(d.getDay()).toBe(4); // Thursday
    expect(d.getHours()).toBe(18);
    expect(d.getMinutes()).toBe(30);
  });
  it('a daily reminder already past today starts tomorrow', () => {
    expect(firstOccurrence(creatine, from).getDate()).toBe(3);
  });
  it('google calendar link carries the repeat rule and time zone', () => {
    const u = new URL(gcalUrl(workout, from, 'Asia/Jerusalem'));
    expect(u.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;BYDAY=SU,TU,TH');
    expect(u.searchParams.get('ctz')).toBe('Asia/Jerusalem');
    expect(u.searchParams.get('dates')).toBe('20261203T183000/20261203T193000');
  });
  it('ics has one event with an alarm per reminder', () => {
    const ics = icsFor([workout, creatine], from, 'Asia/Jerusalem');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics).toContain('DTSTART;TZID=Asia/Jerusalem:20261203T090000');
  });
});
