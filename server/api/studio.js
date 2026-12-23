// סט נעים — the usage report for the studio: totals only, nothing about any person. Opened with a private link (?k=…).
import { createHash } from 'node:crypto';
import { rpc, sbReady } from '../lib/sb.js';

const LOCK = 'daf7486e494e9830719db5b9c2cfb46176b8b78410434ca74a91a06acc5e4325'; // sha256 of the link's key; the key itself is never in the code
const ok = (k) => typeof k === 'string' && createHash('sha256').update(k).digest('hex') === LOCK;
export const SINCE = '2026-12-23'; // the day the detailed counting started

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Sunday-based week, as the phones count it. */
export const weekOf = (day) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); };
const heDate = (d) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}`;

/** rows [{day,k,n}] → per-day totals per event (all channels together) */
export function perDay(rows) {
  const out = {};
  for (const { day, k, n } of rows) {
    const ev = k.slice(0, k.lastIndexOf(':'));
    if (k.endsWith(':qatest')) continue; // the checks I run against the live server never count
    if (!ev || ev === 'ai' || ev === 'miss' || ev.startsWith('health') || ev.startsWith('ip')) continue;
    (out[day] ??= {})[ev] = (out[day][ev] ?? 0) + n;
  }
  return out;
}

export function report(days, today) {
  const sum = (evs, from = '0000', to = '9999') => Object.entries(days).filter(([d]) => d >= from && d <= to)
    .reduce((t, [, v]) => t + evs.reduce((a, e) => a + (v[e] ?? 0), 0), 0);
  const d30 = new Date(Date.parse(today + 'T12:00:00Z') - 29 * 864e5).toISOString().slice(0, 10);
  const thisWeek = weekOf(today), lastWeek = weekOf(new Date(Date.parse(thisWeek + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10));
  const weekEnd = (w) => new Date(Date.parse(w + 'T12:00:00Z') + 6 * 864e5).toISOString().slice(0, 10);
  const weeks = [...new Set(Object.keys(days).map(weekOf))].sort().slice(-12);
  const newAll = sum(['new']);
  return {
    activeWeek: sum(['wau'], thisWeek, weekEnd(thisWeek)),
    activeLastWeek: sum(['wau'], lastWeek, weekEnd(lastWeek)),
    activeMonth: sum(['mau'], today.slice(0, 7) + '-01', today),
    workouts30: sum(['workout-finish'], d30), bookings30: sum(['class-book'], d30), trials30: sum(['class-trial'], d30),
    classesOpen30: sum(['classes-open'], d30), camSets30: sum(['cam-set'], d30), camOpen30: sum(['cam-open'], d30),
    machine30: sum(['machine-view'], d30), new30: sum(['new'], d30), installs30: sum(['install'], d30),
    members: sum(['naim-member']), nonMembers: sum(['naim-nonmember']),
    retW1: newAll ? Math.round((100 * sum(['ret-w1'])) / newAll) : null, retM1: newAll ? Math.round((100 * sum(['ret-m1'])) / newAll) : null, newAll,
    current: thisWeek,
    weeks: weeks.map((w) => ({ w, active: sum(['wau'], w, weekEnd(w)), workouts: sum(['workout-finish'], w, weekEnd(w)), bookings: sum(['class-book', 'class-trial'], w, weekEnd(w)), cam: sum(['cam-set'], w, weekEnd(w)) })),
  };
}

function bars(weeks, key, color, current) {
  const max = Math.max(1, ...weeks.map((x) => x[key]));
  const W = 560, H = 140, TOP = 22, bw = Math.max(8, Math.floor(W / Math.max(1, weeks.length)) - 10);
  return `<svg viewBox="0 0 ${W} ${H + TOP + 30}" class="chart" role="img">${weeks.map((x, i) => {
    const h = Math.round((x[key] / max) * H), xx = W - (i + 1) * (bw + 10), part = x.w === current; // RTL: oldest on the right
    return `<rect x="${xx}" y="${TOP + H - h}" width="${bw}" height="${Math.max(h, 2)}" rx="5" fill="${color}" opacity="${part ? 0.4 : 1}"/>`
      + `<text x="${xx + bw / 2}" y="${TOP + H - h - 6}" text-anchor="middle" class="v">${x[key] || ''}</text>`
      + `<text x="${xx + bw / 2}" y="${TOP + H + 16}" text-anchor="middle" class="l">${part ? 'השבוע' : heDate(x.w)}</text>`
      + (part ? `<text x="${xx + bw / 2}" y="${TOP + H + 28}" text-anchor="middle" class="l">(חלקי)</text>` : '');
  }).join('')}</svg>`;
}

export function page(r, today) {
  const card = (n, label, sub = '') => `<div class="k"><div class="n">${n === null ? '—' : esc(n)}</div><div class="kl">${esc(label)}</div>${sub ? `<div class="ks">${esc(sub)}</div>` : ''}</div>`;
  const memberPct = r.members + r.nonMembers ? Math.round((100 * r.members) / (r.members + r.nonMembers)) : null;
  const empty = !r.weeks.length;
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>סט נעים — נתוני שימוש</title><style>
:root{--bg:#0E1430;--card:#18204a;--line:#2a346b;--txt:#eef1ff;--mut:#a9b1d9;--hot:#FF6B4A;--g:#22c55e;--b:#60a5fa}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--txt);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Rubik,Arial,sans-serif}
main{max-width:980px;margin:0 auto;padding:28px 18px 48px}h1{font-size:28px;margin:0 0 4px}h2{font-size:19px;margin:30px 0 12px}
.sub{color:var(--mut);margin:0 0 22px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,44%),1fr));gap:12px}
.k{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px}.n{font-size:38px;font-weight:900;line-height:1.1}
.kl{font-weight:700;margin-top:4px}.ks{color:var(--mut);font-size:13px;margin-top:2px}.g4{grid-template-columns:repeat(auto-fit,minmax(min(200px,44%),1fr))}.hot .n{color:var(--hot)}.g .n{color:var(--g)}
.box{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px}.chart{width:100%;height:auto}.chart .v{fill:var(--txt);font-size:12px;font-weight:700}.chart .l{fill:var(--mut);font-size:11px}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(400px,100%),1fr));gap:12px}.note{color:var(--mut);font-size:13px;line-height:1.6}
.pill{display:inline-block;background:#24306a;border-radius:99px;padding:3px 10px;font-size:13px;margin-inline-end:6px}
.empty{background:#22305f;border-radius:14px;padding:14px;margin-bottom:18px}@media print{body{background:#fff;color:#000}.k,.box{border-color:#ccc;background:#fff}}
</style></head><body><main>
<h1>סט נעים · נתוני שימוש</h1>
<p class="sub">אפליקציית אימונים חינמית למתאמני סטודיו נעים · מעודכן ${esc(heDate(today))} · <span class="pill">🔒 אנונימי לגמרי</span></p>
${empty ? `<div class="empty">הספירה המפורטת התחילה ב־${heDate(SINCE)}. המספרים יתמלאו ככל שהשבועות יעברו.</div>` : ''}
<div class="grid">
${card(r.activeWeek, 'פעילים השבוע', `שבוע שעבר: ${r.activeLastWeek}`)}
${card(r.activeMonth, 'פעילים החודש', 'מכשירים שונים שפתחו את האפליקציה')}
${card(r.workouts30, 'אימונים שהושלמו', '30 הימים האחרונים')}
<div class="k hot"><div class="n">${r.bookings30 + r.trials30}</div><div class="kl">לחיצות להרשמה לשיעור</div><div class="ks">מנויים ${r.bookings30} · שיעורי ניסיון ${r.trials30} · 30 יום</div></div>
${card(r.camSets30, 'סטים עם מאמן מצלמה', `${r.camOpen30} הפעלות · 30 יום`)}
${card(r.machine30, 'צפיות בהסברי מכונות', 'המכונות של הסטודיו · 30 יום')}
</div>
<h2>שבוע אחרי שבוע</h2>
<div class="two"><div class="box"><b>מכשירים פעילים</b>${bars(r.weeks, 'active', '#60a5fa', r.current)}</div><div class="box"><b>אימונים שהושלמו</b>${bars(r.weeks, 'workouts', '#22c55e', r.current)}</div>
<div class="box"><b>לחיצות להרשמה לשיעורים</b>${bars(r.weeks, 'bookings', '#FF6B4A', r.current)}</div><div class="box"><b>סטים עם מאמן מצלמה</b>${bars(r.weeks, 'cam', '#a78bfa', r.current)}</div></div>
<h2>מי המשתמשים וכמה נשארים</h2>
<div class="grid g4">
${card(memberPct === null ? null : memberPct + '%', 'מנויים בסטודיו', `מתוך מי שענה (${r.members + r.nonMembers})`)}
<div class="k g"><div class="n">${r.retW1 === null ? '—' : r.retW1 + '%'}</div><div class="kl">חזרו אחרי שבוע</div><div class="ks">מתוך ${r.newAll} שנכנסו לראשונה</div></div>
<div class="k g"><div class="n">${r.retM1 === null ? '—' : r.retM1 + '%'}</div><div class="kl">חזרו אחרי חודש</div><div class="ks">מתוך ${r.newAll} שנכנסו לראשונה</div></div>
${card(r.new30, 'נכנסו לראשונה', `${r.installs30} התקינו למסך הבית · 30 יום`)}
</div>
<h2>איך זה נמדד</h2>
<p class="note">כל טלפון סופר את עצמו: פעם בשבוע ופעם בחודש כשהאפליקציה נפתחת ("פעילים"), ופעולות כמו סיום אימון או לחיצה על הרשמה לשיעור נספרות כשהן קורות. נשמרים רק סכומים יומיים — בלי שמות, בלי מספרי טלפון, בלי מזהים ובלי כתובות IP. אי אפשר לדעת מהנתונים מי עשה מה. "לחיצה להרשמה" היא מעבר מהאפליקציה לדף ההרשמה של הסטודיו בארבוקס (ההרשמה עצמה נעשית שם). הספירה המפורטת התחילה ב־${heDate(SINCE)}; מכשיר שחוסם מעקב באמצעות דפדפן או תוסף לא נספר, ולכן המספרים הם הערכה מינימלית.</p>
</main></body></html>`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (!ok(req.query?.k)) return res.status(404).send('Not found');
  if (!sbReady()) return res.status(503).send('not configured');
  const rows = await rpc('stats', { days: 120 }).catch(() => null);
  if (!rows) return res.status(502).send('store');
  const today = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10); // Israel
  const r = report(perDay(rows), today);
  if (req.query?.format === 'json') return res.status(200).json(r);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(page(r, today));
}
