import { CalendarPlus, ExternalLink, RefreshCw, Star } from 'lucide-react';
import { track, trackOnce } from '../lib/analytics';
import { useEffect, useMemo, useState } from 'react';
import { Sheet } from './ui';
import {
  bookUrl, calendarUrl, clashText, classify, classKey, fitClasses, ilToday, KIND_HE, spot, spotHe, title,
  type ClassKind, type Fit, type FitContext, type NaimClass,
} from '../engine/classes';
import { dayKey } from '../engine/nutrition';
import { BRANCHES, branchOf, setPrefs, TIMETABLE, useClasses, usePrefs } from '../lib/naimClasses';
import { useApp } from '../lib/store';
import type { Profile, Session } from '../engine/model';

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const trainedDates = (sessions: Session[]) =>
  [...new Set(sessions.filter((s) => !s.light && s.exercises.some((e) => e.sets.some((x) => x.done))).map((s) => dayKey(new Date(s.start))))];

/** Everything the "fits you" logic needs, from the person's profile and workouts. */
export function fitContext(profile: Profile, sessions: Session[], prefs: { favorites: string[]; booked: FitContext['booked'] }, days: 1 | 2 = 2): FitContext {
  return {
    now: Date.now(), trainDays: profile.trainDays ?? [], trainedDates: trainedDates(sessions), workoutAt: profile.remindAt?.workout,
    wakeAt: profile.wakeAt, sleepAt: profile.sleepAt, aim: profile.plan?.aim, areas: profile.plan?.areas, favorites: prefs.favorites, booked: prefs.booked, days,
  };
}

/** Home: the best class at Na'im today, if there is one worth going to. */
export function useBestClass(enabled: boolean): Fit | null {
  const { profile, sessions } = useApp();
  const prefs = usePrefs();
  const { data } = useClasses(prefs.branch, enabled);
  return useMemo(() => {
    if (!enabled || !profile || !data) return null;
    const f = fitClasses(data.classes, fitContext(profile, sessions, prefs, 1));
    return f[0] && f[0].score >= 2.5 ? f[0] : null;
  }, [enabled, profile, sessions, prefs, data]);
}

const pill = (state: string) =>
  state === 'full' || state === 'cancelled' ? { background: 'rgba(255,107,74,.15)', color: '#FF6B4A' }
    : state === 'few' ? { background: 'rgba(255,176,32,.18)', color: '#d97706' }
    : state === 'open' ? { background: 'rgba(63,185,132,.15)', color: '#16a34a' }
    : { background: 'rgba(127,127,127,.15)', color: 'var(--muted)' };

export function NaimClassesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => { if (open) trackOnce('classes-open'); }, [open]);
  const { profile, sessions } = useApp();
  const prefs = usePrefs();
  const { data, error, loading, reload } = useClasses(prefs.branch, open);
  const today = ilToday();
  const [day, setDay] = useState(today);
  const [kind, setKind] = useState<ClassKind | 'all'>('all');
  const [openId, setOpenId] = useState<number | null>(null);
  const [ask, setAsk] = useState<NaimClass | null>(null);
  const now = Date.now();

  const ctx = profile ? fitContext(profile, sessions, prefs, 2) : null;
  const fits = useMemo(() => (data && ctx ? fitClasses(data.classes, ctx).slice(0, 3) : []), [data, ctx?.trainedDates.join(), prefs]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = useMemo(() => Array.from({ length: 8 }, (_, i) => ilToday(now + i * 864e5)), [today]); // eslint-disable-line react-hooks/exhaustive-deps
  const ofDay = (data?.classes ?? []).filter((c) => c.date === day);
  const kinds = [...new Set(ofDay.map((c) => classify(c.name).kind))];
  const shown = ofDay.filter((c) => kind === 'all' || classify(c.name).kind === kind);
  const upcoming = shown.filter((c) => !['past'].includes(spot(c, now).state));
  const branch = branchOf(prefs.branch);

  const book = (c: NaimClass, member = prefs.member) => {
    if (member === undefined) { setAsk(c); return; }
    if (prefs.member === undefined) track(member ? 'naim-member' : 'naim-nonmember'); // asked once: how many users are members
    const k = classify(c.name).kind;
    setPrefs({ member, booked: { ...prefs.booked, [k]: (prefs.booked[k] ?? 0) + 1 } });
    setAsk(null);
    track(member ? 'class-book' : 'class-trial');
    window.open(bookUrl(c, member), '_blank', 'noopener');
  };
  const fav = (c: NaimClass) => {
    const key = classKey(c);
    setPrefs({ favorites: prefs.favorites.includes(key) ? prefs.favorites.filter((x) => x !== key) : [key, ...prefs.favorites] });
  };
  const dayLabel = (d: string) => (d === today ? 'היום' : d === days[1] ? 'מחר' : `${DAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${Number(d.slice(8))}.${Number(d.slice(5, 7))}`);
  const updatedMin = data ? Math.max(0, Math.round((now - data.updated) / 60_000)) : 0;

  return (
    <Sheet open={open} onClose={onClose} title="שיעורים בנעים">
      <div className="space-y-4" aria-label="שיעורים בנעים">
        <div className="flex items-end gap-2">
          <label className="flex-1 min-w-0"><span className="text-xs muted">סניף</span>
            <select className="field mt-0.5 !min-h-[46px]" value={prefs.branch} onChange={(e) => { setPrefs({ branch: Number(e.target.value) }); setOpenId(null); setKind('all'); }} aria-label="סניף">
              {BRANCHES.map((b) => <option key={b.id} value={b.id}>{b.he}</option>)}
            </select>
          </label>
          <button className="w-[46px] h-[46px] rounded-2xl well grid place-items-center shrink-0" onClick={reload} aria-label="רענן"><RefreshCw size={18} className={loading ? 'animate-spin' : ''} /></button>
        </div>
        {data && <p className="text-[11px] muted -mt-2">{data.offline ? '⚠️ אין חיבור — מוצג המצב האחרון שנשמר. ' : ''}מקומות פנויים לפי מערכת נעים · עודכן {updatedMin < 1 ? 'עכשיו' : `לפני ${updatedMin} דק׳`}</p>}

        {error && !data && (
          <div className="card p-4 space-y-2 text-center">
            <p className="font-bold">לא הצלחנו לטעון את השיעורים כרגע</p>
            <p className="text-sm muted">אפשר לנסות שוב, או לפתוח את מערכת השעות של נעים.</p>
            <div className="flex gap-2"><button className="btn btn-ghost flex-1 !min-h-[44px]" onClick={reload}>נסה שוב</button>
              <a className="btn btn-primary flex-1 !min-h-[44px]" href={TIMETABLE} target="_blank" rel="noopener noreferrer" onClick={() => track('timetable-open')}>מערכת השעות</a></div>
          </div>
        )}
        {!data && !error && <div className="space-y-2" aria-busy>{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-2xl well animate-pulse" />)}</div>}

        {data && (
          <>
            <section aria-label="מתאים לך" className="space-y-2">
              <h3 className="font-extrabold">✨ מתאים לך</h3>
              {fits.length === 0 && <p className="text-sm muted">היום ומחר אין שיעור שמתאים במיוחד לשגרה שלך{prefs.branch !== 21511 ? '' : ''} — אפשר לעבור על כל השיעורים למטה.</p>}
              {fits.map((f) => {
                const s = spot(f.c, now);
                const { kind: k } = classify(f.c.name);
                return (
                  <div key={f.c.id} className="rounded-2xl p-3 space-y-2" style={{ background: 'rgba(255,176,32,.10)', border: '1.5px solid rgba(255,176,32,.45)' }}>
                    <div className="flex items-start gap-2.5">
                      <span className="text-2xl leading-none" aria-hidden>{KIND_HE[k].icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="font-extrabold">{title(f.c.name)}</div>
                        <div className="text-sm"><b>{f.when === 'today' ? 'היום' : 'מחר'} <span className="ltr">{f.c.start}</span></b>{f.c.coach ? <span className="muted"> · {f.c.coach}</span> : null}</div>
                        <p className="text-sm muted mt-0.5 leading-snug">{f.why}</p>
                        {f.flag && <p className="text-xs font-bold mt-0.5" style={{ color: s.state === 'full' ? '#FF6B4A' : '#d97706' }}>{f.flag}</p>}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button className="btn btn-primary flex-1 !min-h-[44px]" onClick={() => book(f.c)}>{s.state === 'full' ? 'לרשימת המתנה' : 'להירשם'}</button>
                      <a className="btn btn-ghost !min-h-[44px] !px-3" href={calendarUrl(f.c, branch.he)} target="_blank" rel="noopener noreferrer" onClick={() => track('class-cal')} aria-label="הוסף ליומן גוגל"><CalendarPlus size={18} /></a>
                    </div>
                    {ask?.id === f.c.id && <MemberAsk onPick={(m) => book(f.c, m)} />}
                  </div>
                );
              })}
            </section>

            <section aria-label="כל השיעורים" className="space-y-2">
              <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1" role="tablist" aria-label="יום">
                {days.map((d) => <button key={d} role="tab" aria-selected={day === d} className={`chip !min-h-[38px] text-sm whitespace-nowrap ${day === d ? 'chip-on' : ''}`} onClick={() => { setDay(d); setKind('all'); setOpenId(null); }}>{dayLabel(d)}</button>)}
              </div>
              {kinds.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1" aria-label="סוג שיעור">
                  <button className={`chip !min-h-[34px] text-xs ${kind === 'all' ? 'chip-on' : ''}`} aria-pressed={kind === 'all'} onClick={() => setKind('all')}>הכל</button>
                  {kinds.map((k) => <button key={k} className={`chip !min-h-[34px] text-xs whitespace-nowrap ${kind === k ? 'chip-on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_HE[k].icon} {KIND_HE[k].he}</button>)}
                </div>
              )}
              {upcoming.length === 0 && <p className="text-sm muted py-3 text-center">{ofDay.length ? 'כל השיעורים של היום כבר הסתיימו.' : 'אין שיעורים ביום הזה בסניף.'}</p>}
              <ul className="space-y-1.5">
                {upcoming.map((c) => {
                  const s = spot(c, now);
                  const off = s.state === 'cancelled' || s.state === 'started';
                  const isFav = prefs.favorites.includes(classKey(c));
                  const clash = ctx ? clashText(c, ctx) : undefined;
                  const exp = openId === c.id;
                  return (
                    <li key={c.id} className={`rounded-2xl well ${off ? 'opacity-55' : ''}`}>
                      <div className="flex items-center gap-2 p-2.5">
                        <button className="flex-1 min-w-0 flex items-center gap-2.5 text-right" onClick={() => setOpenId(exp ? null : c.id)} aria-expanded={exp} disabled={off}>
                          <span className="ltr font-black text-[15px] w-12 shrink-0 text-center">{c.start}</span>
                          <span className="flex-1 min-w-0">
                            <span className={`block font-bold leading-tight truncate ${s.state === 'cancelled' ? 'line-through' : ''}`}>{title(c.name)}</span>
                            <span className="block text-xs muted truncate">{c.coach}{clash ? <span style={{ color: '#d97706' }}> · {clash}</span> : null}</span>
                          </span>
                          <span className="text-[11px] font-bold rounded-full px-2 py-1 whitespace-nowrap" style={pill(s.state)}>{s.state === 'open' && c.max ? `${s.left} פנויים` : spotHe(s, c).replace(' · אפשר להיכנס להמתנה', '')}</span>
                        </button>
                        <button className="w-10 h-10 grid place-items-center shrink-0" onClick={() => fav(c)} aria-label={isFav ? 'הסר ממועדפים' : 'הוסף למועדפים'} aria-pressed={isFav}>
                          <Star size={19} fill={isFav ? '#FFB020' : 'none'} color={isFav ? '#FFB020' : 'currentColor'} />
                        </button>
                      </div>
                      {exp && !off && (
                        <div className="px-2.5 pb-2.5 space-y-2">
                          <p className="text-xs muted"><span className="ltr">{c.start}–{c.end}</span> · {KIND_HE[classify(c.name).kind].he} · {spotHe(s, c)}</p>
                          <div className="flex gap-2">
                            <button className="btn btn-primary flex-1 !min-h-[44px]" onClick={() => book(c)}>{s.state === 'full' ? 'לרשימת המתנה' : 'להירשם'}</button>
                            <a className="btn btn-ghost !min-h-[44px] !px-3" href={calendarUrl(c, branch.he)} target="_blank" rel="noopener noreferrer" onClick={() => track('class-cal')} aria-label="הוסף ליומן גוגל"><CalendarPlus size={18} /></a>
                          </div>
                          {ask?.id === c.id && <MemberAsk onPick={(m) => book(c, m)} />}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}

        <div className="flex items-center justify-between gap-2 text-sm pt-1">
          {prefs.member !== undefined
            ? <button className="underline muted min-h-[40px]" onClick={() => setPrefs({ member: !prefs.member })}>{prefs.member ? 'רשום כמנוי · לשנות' : 'לא מנוי · לשנות'}</button>
            : <span />}
          <a className="flex items-center gap-1 underline text-amber-500 min-h-[40px]" href={TIMETABLE} target="_blank" rel="noopener noreferrer" onClick={() => track('timetable-open')}>מערכת השעות המלאה <ExternalLink size={14} /></a>
        </div>
        <p className="text-[11px] muted">ההרשמה עצמה נעשית במערכת של נעים (Arbox). השיעורים המומלצים נבחרים לפי ימי האימון, השעות והמטרה שלך — וכל שיעור שתסמן בכוכב יעלה ראשון.</p>
      </div>
    </Sheet>
  );
}

function MemberAsk({ onPick }: { onPick: (member: boolean) => void }) {
  return (
    <div className="rounded-xl p-2.5 space-y-2" style={{ background: 'rgba(127,127,127,.12)' }} role="group" aria-label="יש לך מנוי בנעים?">
      <p className="text-sm font-bold">יש לך מנוי בנעים?</p>
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1 !min-h-[42px] text-sm" onClick={() => onPick(true)}>כן — להירשם לשיעור</button>
        <button className="btn btn-ghost flex-1 !min-h-[42px] text-sm" onClick={() => onPick(false)}>עוד לא — שיעור ניסיון</button>
      </div>
      <p className="text-[11px] muted">נזכור את התשובה. אפשר לשנות בתחתית המסך.</p>
    </div>
  );
}
