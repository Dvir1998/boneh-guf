import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { db } from '../data/db';
import { dayKey } from '../engine/nutrition';
import { weekReport, weekStart } from '../engine/week';
import { DAYS_HE } from '../lib/reminders';
import { targetsFor } from '../lib/nutri';
import { useApp } from '../lib/store';

function useWeek(offset: number) {
  const { sessions, profile } = useApp();
  const now = Date.now();
  const from = dayKey(weekStart(now, offset));
  const to = dayKey(weekStart(now, offset + 1).getTime() - 1);
  const prevFrom = dayKey(weekStart(now, offset - 1));
  const cardio = useLiveQuery(() => db.cardio.where('date').between(from, to, true, true).toArray(), [from, to]) ?? [];
  const food = useLiveQuery(() => db.food.where('date').between(from, to, true, true).toArray(), [from, to]) ?? [];
  const weights = useLiveQuery(() => db.weights.where('date').between(prevFrom, to, true, true).toArray(), [prevFrom, to]) ?? [];
  const r = weekReport({ sessions, cardio, food, trainDays: profile?.trainDays, now, offset });
  const avg = (xs: { kg: number }[]) => (xs.length ? xs.reduce((a, b) => a + b.kg, 0) / xs.length : null);
  const wNow = avg(weights.filter((w) => w.date >= from));
  const wPrev = avg(weights.filter((w) => w.date < from));
  return { r, wNow, wPrev };
}

/** 7-day strip: 💪 trained, 🏃 cardio, ○ planned, today highlighted. */
export function WeekStrip({ days }: { days: ReturnType<typeof weekReport>['days'] }) {
  return (
    <div className="grid grid-cols-7 gap-1.5" role="list" aria-label="השבוע">
      {days.map((d) => {
        const icon = d.trained ? '💪' : d.cardio ? '🏃' : d.planned ? (d.future || d.today ? '○' : '✗') : '·';
        const label = `${DAYS_HE[d.dow]}: ${d.trained ? 'התאמנת' : d.cardio ? 'אירובי' : d.planned ? (d.future || d.today ? 'מתוכנן' : 'מתוכנן ולא בוצע') : 'מנוחה'}`;
        return (
          <div key={d.date} role="listitem" aria-label={label}
            className={`rounded-xl py-1.5 text-center ${d.today ? 'border-2 border-amber-400' : 'border border-white/10'} ${d.trained || d.cardio ? 'bg-emerald-500/20' : 'bg-white/5'}`}>
            <div className="text-[11px] muted">{DAYS_HE[d.dow]}</div>
            <div className={`text-lg leading-6 ${icon === '✗' ? 'text-red-300' : ''}`}>{icon}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Compact week strip for the home screen. */
export function WeekMini() {
  const { setTab, profile } = useApp();
  const { r } = useWeek(0);
  const today = r.days.find((d) => d.today);
  return (
    <section className="card p-4 space-y-2">
      <div className="flex items-center justify-between">
        <div className="section-title !mb-0">📅 השבוע שלי</div>
        <button className="text-sm underline text-amber-300 min-h-[40px] px-2" onClick={() => setTab('progress')}>דוח שבועי</button>
      </div>
      <WeekStrip days={r.days} />
      <p className="text-sm muted">
        <span className="ltr">{r.workouts}</span> אימונים · <span className="ltr">{r.sets}</span> סטים{r.cardioMin ? <> · <span className="ltr">{r.cardioMin}</span> דק׳ אירובי</> : null}
        {today?.planned && !today.trained && <> · <b className="text-amber-300">היום יום אימון לפי הלוח שלך</b></>}
        {!profile?.trainDays?.length && <> · <button className="underline" onClick={() => setTab('settings')}>קבע ימי אימון</button></>}
      </p>
    </section>
  );
}

/** Full weekly report (this week / previous weeks). */
export function WeekReportCard() {
  const { profile } = useApp();
  const [offset, setOffset] = useState(0);
  const { r, wNow, wPrev } = useWeek(offset);
  if (!profile) return null;
  const t = targetsFor(profile);
  const title = offset === 0 ? 'השבוע' : offset === -1 ? 'שבוע שעבר' : `לפני ${-offset} שבועות`;
  const range = `${r.days[0].date.slice(8)}/${r.days[0].date.slice(5, 7)}–${r.days[6].date.slice(8)}/${r.days[6].date.slice(5, 7)}`;
  const tips: string[] = [];
  if (r.plannedSoFar && r.plannedDone < r.plannedSoFar) tips.push(`פספסת ${r.plannedSoFar - r.plannedDone} מימי האימון המתוכננים.`);
  if (r.avgProtein !== null && r.avgProtein < t.p * 0.85) tips.push(`ממוצע החלבון נמוך מהיעד (${t.p} ג׳) — זה הדבר הראשון לתקן.`);
  if (r.foodDays > 0 && r.foodDays < 4 && offset !== 0) tips.push('רשמת אוכל רק בחלק מהימים — הממוצע פחות מדויק.');
  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <button className="btn btn-ghost !min-h-[40px] !p-2" onClick={() => setOffset(offset - 1)} aria-label="שבוע קודם"><ChevronRight size={18} /></button>
        <div className="text-center"><div className="section-title !mb-0">📊 דוח שבועי · {title}</div><div className="text-xs muted ltr">{range}</div></div>
        <button className="btn btn-ghost !min-h-[40px] !p-2" onClick={() => setOffset(offset + 1)} disabled={offset >= 0} aria-label="שבוע הבא"><ChevronLeft size={18} /></button>
      </div>
      <WeekStrip days={r.days} />
      <div className="grid grid-cols-3 gap-2 text-center">
        {([
          [r.workouts, 'אימונים'], [r.sets, 'סטים'], [r.minutes, 'דק׳ כוח'],
          [r.cardioMin, 'דק׳ אירובי'],
          [r.avgProtein ?? '—', `חלבון ממוצע/${t.p}`],
          [r.avgKcal ?? '—', `קק״ל ממוצע/${t.kcal}`],
        ] as [number | string, string][]).map(([v, l]) => (
          <div key={l} className="rounded-xl bg-black/20 p-2"><div className="text-xl font-extrabold ltr">{v}</div><div className="text-[11px] muted">{l}</div></div>
        ))}
      </div>
      {wNow !== null && (
        <p className="text-sm">⚖️ משקל ממוצע: <b className="ltr">{wNow.toFixed(1)}</b> ק״ג{wPrev !== null && <> · <span className="ltr">{wNow - wPrev >= 0 ? '+' : ''}{(wNow - wPrev).toFixed(2)}</span> מול השבוע הקודם</>}</p>
      )}
      {r.plannedSoFar > 0 && <p className="text-sm">🎯 ימי אימון מתוכננים: <b className="ltr">{r.plannedDone}/{r.plannedSoFar}</b> עד היום</p>}
      {tips.map((x) => <p key={x} className="text-sm text-amber-300">• {x}</p>)}
      {!tips.length && r.workouts > 0 && <p className="text-sm text-emerald-300">שבוע טוב — ככה ממשיכים 💪</p>}
    </section>
  );
}
