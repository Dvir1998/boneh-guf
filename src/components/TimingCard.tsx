import { useEffect, useState } from 'react';
import type { FoodEntry } from '../data/db';
import { clockOf, DEFAULT_SLEEP, DEFAULT_WAKE, nutritionDay, timingAdvice, toMin } from '../engine/timing';
import { nightOutOf, setNightOut, timingInput } from '../lib/mealtime';
import { useApp } from '../lib/store';

const TONE = {
  go: { bg: 'rgba(63,185,132,.12)', border: 'rgba(63,185,132,.45)' },
  info: { bg: 'rgba(120,140,255,.10)', border: 'rgba(120,140,255,.35)' },
  warn: { bg: 'rgba(255,176,32,.14)', border: 'rgba(255,176,32,.6)' },
};

/** "What is smart to eat now": one piece of advice from the clock, today's food, training, sleep and a night out. */
export function TimingCard({ entries }: { entries: FoodEntry[] }) {
  const { profile, sessions, active, saveProfile } = useApp();
  const [now, setNow] = useState(() => Date.now());
  const [hours, setHours] = useState(false);
  const [wake, setWake] = useState(profile?.wakeAt ?? DEFAULT_WAKE);
  const [sleep, setSleep] = useState(profile?.sleepAt ?? DEFAULT_SLEEP);
  const [outOpen, setOutOpen] = useState(false);
  const [leave, setLeave] = useState('21:30');
  const [, bump] = useState(0);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  if (!profile) return null;

  const day = nutritionDay(now);
  const out = nightOutOf(day);
  const a = timingAdvice(timingInput(profile, entries, sessions, active, now));
  const tone = TONE[a.tone];
  const mins = new Date(now).getHours() * 60 + new Date(now).getMinutes();
  const sleepMin = toMin(profile.sleepAt, 1410);
  // offer "going out?" from the afternoon until bedtime
  const offerOut = !out && mins >= 15 * 60 && (sleepMin < 720 || mins < sleepMin);
  const saveHours = async () => { await saveProfile({ ...profile, wakeAt: wake, sleepAt: sleep }); setHours(false); };

  return (
    <section className="card p-4 space-y-3" aria-label="מה נכון לאכול עכשיו">
      <div className="flex items-center justify-between">
        <div className="section-title !mb-0">⏰ מה נכון עכשיו</div>
        <button className="text-xs muted underline min-h-[36px]" onClick={() => setHours(!hours)} aria-expanded={hours}>
          {profile.sleepAt ? <>השעות שלי <span className="ltr">{profile.wakeAt ?? DEFAULT_WAKE}–{profile.sleepAt}</span></> : 'מתי אתה קם וישן?'}
        </button>
      </div>

      {(hours || !profile.sleepAt) && (
        <div className="rounded-2xl well p-3 space-y-2">
          <p className="text-sm">{profile.sleepAt ? 'השעות הרגילות שלך' : 'כדי לכוון את ההמלצות אליך: מתי אתה בדרך כלל קם והולך לישון?'}</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs muted">קם בערך<input type="time" className="field mt-1 text-center ltr" value={wake} onChange={(e) => setWake(e.target.value)} aria-label="שעת קימה" /></label>
            <label className="text-xs muted">הולך לישון<input type="time" className="field mt-1 text-center ltr" value={sleep} onChange={(e) => setSleep(e.target.value)} aria-label="שעת שינה" /></label>
          </div>
          <p className="text-[11px] muted">מה שאוכלים אחרי חצות ועד השינה נספר ליום שלפני — כי זה סוף היום שלך.</p>
          <button className="btn btn-primary w-full !min-h-[42px]" onClick={saveHours}>שמור</button>
        </div>
      )}

      <div className="rounded-2xl p-3.5 space-y-1.5" style={{ background: tone.bg, border: `1px solid ${tone.border}` }} role="status">
        <div className="flex items-start gap-2.5">
          <span className="text-2xl leading-none" aria-hidden>{a.icon}</span>
          <div className="flex-1 min-w-0">
            <div className="font-extrabold">{a.title}</div>
            <p className="text-sm mt-0.5 leading-relaxed">{a.text}</p>
          </div>
        </div>
        {a.ideas && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {a.ideas.map((x) => <span key={x} className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: 'var(--card-solid)' }}>{x}</span>)}
          </div>
        )}
      </div>

      {out ? (
        <div className="flex items-center justify-between text-sm">
          <span>🍻 יוצא הערב ב־<span className="ltr">{out.leave}</span></span>
          <button className="underline muted min-h-[36px]" onClick={() => { setNightOut(day, null); bump((x) => x + 1); }}>ביטול</button>
        </div>
      ) : offerOut && (outOpen ? (
        <div className="rounded-2xl well p-3 space-y-2">
          <label className="text-sm block">מתי יוצאים?<input type="time" className="field mt-1 text-center ltr" value={leave} onChange={(e) => setLeave(e.target.value)} aria-label="שעת יציאה" /></label>
          <p className="text-[11px] muted">אכין לך את היום: ארוחה לפני, תקציב שתייה בתוך היעד, ותזכורת מים. השתייה נרשמת כמו אוכל (״בירה״, ״יין״…).</p>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1 !min-h-[42px]" onClick={() => { setNightOut(day, leave); setOutOpen(false); bump((x) => x + 1); }}>יאללה</button>
            <button className="btn btn-ghost !min-h-[42px]" onClick={() => setOutOpen(false)}>לא</button>
          </div>
        </div>
      ) : (
        <button className="chip !min-h-[38px] text-sm" onClick={() => setOutOpen(true)}>🍻 יוצא הערב?</button>
      ))}
      <p className="text-[11px] muted">מתעדכן לפי השעה ({clockOf(now)}), מה שאכלת, האימון והשינה. אינו ייעוץ תזונתי.</p>
    </section>
  );
}
