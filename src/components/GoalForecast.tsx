import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../data/db';
import { forecast, FC_MIN_SPAN, FC_MIN_WEIGHINS, planRate, type Forecast } from '../engine/forecast';
import { fmtDate, fmtKg, useApp } from '../lib/store';

const DAY = 864e5;
const yearOf = (t: number) => new Date(t).getFullYear();
/** "15 במרץ" — adds the year only when it is not this year. */
export const fmtEta = (t: number) =>
  fmtDate(t, yearOf(t) === yearOf(Date.now()) ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
/** "אמצע מרץ 2027" — a friendlier headline than an exact day. */
export function fuzzyMonth(t: number) {
  const d = new Date(t);
  const part = d.getDate() <= 10 ? 'תחילת' : d.getDate() <= 20 ? 'אמצע' : 'סוף';
  const m = d.toLocaleDateString('he-IL', yearOf(t) === yearOf(Date.now()) ? { month: 'long' } : { month: 'long', year: 'numeric' });
  return `${part} ${m}`;
}
const sgn = (x: number) => `${x > 0 ? '+' : ''}${x}`;

function useForecast(): { f: Forecast; perWeek: number } {
  const { profile, sessions } = useApp();
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? [];
  const f = forecast(weights, profile?.targetKg, profile?.weightKg ?? 70);
  const since = Date.now() - 21 * DAY;
  const perWeek = +(sessions.filter((s) => s.start > since).length / 3).toFixed(1);
  return { f, perWeek };
}

/** Past trend (solid), projection to the target (dashed), the target line and the likely-range band. */
function ProjectionChart({ f }: { f: Forecast }) {
  if (!f.line || !f.eta || f.target === undefined) return null;
  const W = 320, H = 118, P = 18;
  const [[t0, y0], [t1, y1]] = f.line;
  const tEnd = Math.max(f.late ?? f.eta, f.eta);
  const ys = [y0, y1, f.target];
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const pad = Math.max(0.5, (hi - lo) * 0.15); lo -= pad; hi += pad;
  const px = (t: number) => P + ((t - t0) / (tEnd - t0)) * (W - 2 * P);
  const py = (y: number) => H - P - ((y - lo) / (hi - lo)) * (H - 2 * P - 8);
  const ty = py(f.target);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: 'ltr' }} role="img"
      aria-label={`תחזית: מ־${fmtKg(+y1.toFixed(1))} ק״ג היום ל־${fmtKg(f.target)} ק״ג בערך ב${fmtEta(f.eta)}`}>
      {f.late && <rect x={px(f.early!)} y={ty - 7} width={Math.max(2, px(f.late) - px(f.early!))} height={14} rx={7} fill="rgba(63,203,142,.18)" />}
      <line x1={P} x2={W - P} y1={ty} y2={ty} stroke="#3FCB8E" strokeWidth="1.5" strokeDasharray="3 4" />
      <text x={P} y={ty - 6} fontSize="10" fontWeight="800" fill="#2FA572">יעד {fmtKg(f.target)}</text>
      <path d={`M${px(t0)},${py(y0)} L${px(t1)},${py(y1)}`} stroke="url(#fcg)" strokeWidth="3.5" strokeLinecap="round" />
      <path d={`M${px(t1)},${py(y1)} L${px(f.eta)},${ty}`} stroke="#ff9a0a" strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" />
      <defs><linearGradient id="fcg" x1="0" x2="1"><stop offset="0" stopColor="#ffd9b4" /><stop offset="1" stopColor="#ff9a0a" /></linearGradient></defs>
      <circle cx={px(t1)} cy={py(y1)} r="5" fill="#ff9a0a" stroke="#fff" strokeWidth="2" />
      <circle cx={px(f.eta)} cy={ty} r="6" fill="#3FCB8E" stroke="#fff" strokeWidth="2" />
      <text x={px(t1)} y={H - 3} fontSize="10" textAnchor="middle" style={{ fill: 'var(--muted)' }}>היום</text>
      <text x={Math.min(px(f.eta), W - P)} y={H - 3} fontSize="10" textAnchor="end" style={{ fill: 'var(--muted)' }}>{fmtDate(f.eta, { day: 'numeric', month: 'numeric' })}</text>
    </svg>
  );
}

function SetTarget({ compact }: { compact?: boolean }) {
  const { profile, saveProfile } = useApp();
  const [v, setV] = useState('');
  if (!profile) return null;
  const kg = Number(v);
  const ok = kg > 30 && kg < 250 && Math.abs(kg - profile.weightKg) >= 0.5;
  return (
    <div className="space-y-2">
      {!compact && <p className="text-sm">קבע משקל יעד, ונחשב מתי תגיע אליו לפי הקצב האמיתי שלך.</p>}
      <div className="flex gap-2">
        <input className="field text-center text-lg font-bold" dir="ltr" inputMode="decimal" type="number" step={0.5}
          placeholder={String(Math.round(profile.weightKg + (profile.goal === 'cut' ? -5 : 5)))} value={v} onChange={(e) => setV(e.target.value)} aria-label="משקל יעד בק״ג" />
        <button className="btn btn-primary !min-h-[44px]" disabled={!ok} onClick={() => saveProfile({ ...profile, targetKg: kg })}>קבע יעד</button>
      </div>
    </div>
  );
}

/** Goal forecast card: when will I get there if I keep going like this? */
export function GoalForecast({ compact }: { compact?: boolean }) {
  const { f, perWeek } = useForecast();
  const tgt = f.target;
  const left = f.remaining !== undefined ? Math.abs(f.remaining) : 0;
  const dir = (f.remaining ?? 0) > 0 ? 'לעלות' : 'לרדת';
  const plan = f.remaining !== undefined ? planRate(f.remaining) : 0;

  let body: React.ReactNode;
  if (f.status === 'noTarget') body = <SetTarget compact={compact} />;
  else if (f.status === 'reached') body = <p className="font-bold">🎉 הגעת ליעד של <span className="ltr">{fmtKg(tgt)}</span> ק״ג! אפשר לקבוע יעד חדש בהגדרות או לעבור למטרת שמירה.</p>;
  else if (f.status === 'needData') {
    const got = Math.min(1, f.weighIns / FC_MIN_WEIGHINS) * 0.5 + Math.min(1, f.spanDays / FC_MIN_SPAN) * 0.5;
    body = (
      <div className="space-y-2">
        <p className="text-sm">נשארו <b className="ltr">{fmtKg(+left.toFixed(1))}</b> ק״ג {dir}. בקצב המומלץ (<span className="ltr">{sgn(plan)}</span> ק״ג בשבוע) תגיע בערך ב<b>{fuzzyMonth(f.planEta!)}</b>.</p>
        <p className="text-sm">לתחזית אישית לפי הקצב <b>שלך</b>: {f.needWeighIns ? <>עוד <b className="ltr">{f.needWeighIns}</b> שקילות</> : null}{f.needWeighIns && f.needDays ? ' ו' : ''}{f.needDays ? <>עוד <b className="ltr">{f.needDays}</b> ימים של שקילות</> : null}.</p>
        <div className="h-2 rounded-full well overflow-hidden" role="progressbar" aria-label="נתונים לתחזית" aria-valuenow={Math.round(got * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full" style={{ width: `${Math.round(got * 100)}%`, background: 'linear-gradient(90deg,#ffb347,#3FCB8E)' }} />
        </div>
        {!compact && <p className="text-xs muted">שקילה 3 פעמים בשבוע, בבוקר לפני אוכל, מספיקה.</p>}
      </div>
    );
  } else if (f.status === 'wrongWay') {
    body = (
      <div className="space-y-1.5">
        <p className="text-sm">ב־4 השבועות האחרונים המשקל לא מתקדם לכיוון היעד{f.rate !== undefined && <> (<span className="ltr">{sgn(f.rate)}</span> ק״ג בשבוע)</>}, אז אין עדיין תאריך אמין.</p>
        <p className="text-sm">בקצב המומלץ היית מגיע בערך ב<b>{fuzzyMonth(f.planEta!)}</b>. {(f.remaining ?? 0) > 0 ? 'כדי לגדול צריך לאכול קצת יותר' : 'כדי לרדת צריך לאכול קצת פחות'} — ההצעה המדויקת מחכה במסך התזונה.</p>
      </div>
    );
  } else {
    const paceTxt = f.pace === 'good' ? 'קצב בריא 👌'
      : f.pace === 'tooFast' ? ((f.remaining ?? 0) > 0 ? 'מהר מהמומלץ — חלק מהעלייה יהיה שומן' : 'מהר מהמומלץ — ככה מאבדים גם שריר')
      : <>איטי מהמומלץ — בקצב <span className="ltr">{sgn(plan)}</span> ק״ג בשבוע היית מגיע ב{fuzzyMonth(f.planEta!)}</>;
    body = (
      <div className="space-y-2">
        <div>
          <div className="text-xs muted">אם תמשיך ככה, תגיע ל־<span className="ltr">{fmtKg(tgt)}</span> ק״ג</div>
          <div className="text-[26px] font-black leading-tight">ב{fuzzyMonth(f.eta!)}</div>
          <div className="text-xs muted">טווח סביר: {fmtEta(f.early!)} {f.late ? <>עד {fmtEta(f.late)}</> : 'ואילך'}</div>
        </div>
        {!compact && <ProjectionChart f={f} />}
        <p className="text-sm">הקצב שלך <b className="ltr">{sgn(f.rate!)}</b> ק״ג בשבוע · נשארו <b className="ltr">{fmtKg(+left.toFixed(1))}</b> ק״ג · <span className={f.pace === 'good' ? 'text-emerald-500 font-bold' : 'font-bold'}>{paceTxt}</span></p>
        {!compact && <p className="text-xs muted">מבוסס על {f.weighIns} שקילות ב־4 השבועות האחרונים{perWeek >= 1 && <> ועל {Math.round(perWeek)} אימונים בשבוע</>}. ככל שתתמיד, התחזית מדייקת.</p>}
      </div>
    );
  }

  return (
    <section className={compact ? 'rounded-2xl p-3 well space-y-1' : 'card p-4 space-y-2'} aria-label="תחזית יעד">
      <div className={compact ? 'text-sm font-extrabold' : 'section-title'}>🎯 תחזית יעד{tgt && f.status !== 'noTarget' ? <span className="muted font-bold text-sm"> · יעד <span className="ltr">{fmtKg(tgt)}</span> ק״ג</span> : null}</div>
      {body}
    </section>
  );
}
