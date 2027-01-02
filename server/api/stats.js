// סט נעים — the numbers page: how many people came from each channel and what they did. Totals only.
import { rpc, sbReady } from '../lib/sb.js';

export const CHANNELS = {
  ig: 'אינסטגרם (פוסט/ביו)', igs: 'אינסטגרם סטורי', igr: 'אינסטגרם רילס', fb: 'פייסבוק', fbg: 'קבוצות פייסבוק', tt: 'טיקטוק',
  wa: 'וואטסאפ', wag: 'קבוצות וואטסאפ', naim: 'סטודיו נעים (מודעת QR)', naimwa: 'סטודיו נעים (וואטסאפ)', naimig: 'סטודיו נעים (אינסטגרם)',
  qr: 'קוד QR', share: 'שיתוף מחבר', direct: 'ישיר / לא ידוע',
};
const COLS = [['new', 'נכנסו לראשונה'], ['install', 'התקינו'], ['onboarding-done', 'סיימו הרשמה'], ['workout-finish', 'אימונים שהסתיימו'], ['open', 'פתיחות (יום־מכשיר)']];

/** Usage blocks: label + the events in each, totalled over the whole period, every channel together. */
export const USAGE = [
  ['פעילים', [['wau', 'מכשירים פעילים (שבועי, סכום השבועות)'], ['mau', 'מכשירים פעילים (חודשי, סכום החודשים)']]],
  ['סטודיו נעים', [['classes-open', 'פתחו שיעורים (יום־מכשיר)'], ['class-book', 'לחצו הרשמה לשיעור'], ['class-trial', 'לחצו שיעור ניסיון'], ['class-cal', 'הוסיפו ליומן'], ['timetable-open', 'פתחו מערכת שעות'], ['naim-member', 'מנויים'], ['naim-nonmember', 'לא מנויים'], ['machine-view', 'צפו בהסבר מכונה']]],
  ['אימון ומאמן', [['cam-open', 'הפעלות מאמן מצלמה'], ['cam-set', 'סטים עם מאמן מצלמה'], ['fix-view', 'צפו במאמן מתקן טעות'], ['water', 'כוסות מים באימון'], ['plan-start', 'התחילו תהליך אישי'], ['program-own', 'העלו תוכנית משלהם'], ['food-log', 'רשמו אוכל (יום־מכשיר)'], ['move-log', 'רשמו תנועה חופשית'], ['piece-log', 'רשמו אוכל ביחידות'], ['piece-taught', 'לימדו משקל יחידה'], ['steps-log', 'הכניסו צעדים'], ['health-send', 'שלחו לאפליקציית הבריאות'], ['resto-open', 'פתחו "אכלתי במסעדה"'], ['resto-menu', 'תפריטים שנקראו'], ['resto-log', 'ארוחות מסעדה שנרשמו'], ['resto-build', 'מנות שהורכבו']]],
  ['חוזרים', [['ret-d1', 'חזרו למחרת'], ['ret-w1', 'חזרו אחרי שבוע'], ['ret-m1', 'חזרו אחרי חודש']]],
  ['מסכים (פתיחות ביום)', [['scr-workout', 'אימון'], ['scr-nutrition', 'תזונה'], ['scr-library', 'תרגילים'], ['scr-progress', 'התקדמות'], ['scr-settings', 'הגדרות']]],
  ['פיצ\'רים', [['workout-finish', 'אימונים שהסתיימו'], ['quick-workout', 'אימון מהיר'], ['ai-photo', 'צילום ארוחה'], ['ai-photo-fix', 'תיקון צילום במילים'], ['backup-on', 'הפעילו גיבוי'], ['explainer-open', 'פתחו סרטון הסבר'], ['explainer-done', 'צפו עד הסוף']]],
  ['סריקות ברקוד', [['scan-shared', 'זוהה מהמאגר שלנו'], ['scan-catalog', 'זוהה מקבצי הרשתות + AI'], ['search-catalog', 'נבחר מהסופר בחיפוש'], ['scan-off', 'זוהה מ־Open Food Facts'], ['scan-ai', 'שם בלבד, הושלם ב־AI'], ['scan-unknown', 'לא זוהה'], ['scan-taught', 'לימדו מוצר חדש']]],
  ['מכשירים (פתיחות ביום)', [['os-ios', 'אייפון'], ['os-android', 'אנדרואיד'], ['os-other', 'מחשב / אחר']]],
  ['מתי מתאמנים', [['hr-morning', 'בוקר 5–11'], ['hr-noon', 'צהריים 11–16'], ['hr-evening', 'ערב 16–21'], ['hr-night', 'לילה']]],
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** rows [{day,k,n}] → { byChannel: {src: {ev: n}}, byDay: {day: {ev: n}} } */
export function summarize(rows) {
  const byChannel = {}, byDay = {}, health = {}, missed = {};
  for (const { day, k, n } of rows) {
    const i = k.lastIndexOf(':');
    const ev = k.slice(0, i), src = k.slice(i + 1);
    if (ev === 'ai') { (byDay[day] ??= {})[`ai:${src}`] = n; continue; }
    if (ev === 'miss') { missed[src] = (missed[src] ?? 0) + n; continue; }
    if (ev === 'health-ok' || ev === 'health-fail') { ((health[day] ??= {})[src] ??= { ok: 0, fail: 0 })[ev === 'health-ok' ? 'ok' : 'fail'] += n; continue; }
    const c = (byChannel[src] ??= {}), d = (byDay[day] ??= {});
    c[ev] = (c[ev] ?? 0) + n;
    d[ev] = (d[ev] ?? 0) + n;
  }
  return { byChannel, byDay, health, missed };
}

const HEALTH_HE = { ai: 'צילום AI', barcodes: 'מאגר ברקודים', backup: 'גיבוי לענן' };
/** The latest day's daily check, as a coloured line per feature. */
function healthHtml(health) {
  const day = Object.keys(health).sort().pop();
  if (!day) return '<p class="s">בדיקת התקינות היומית עוד לא רצה.</p>';
  const items = Object.entries(health[day]).map(([k, v]) => {
    const good = v.fail === 0;
    return `<span class="h ${good ? 'g' : 'b'}">${good ? '✓' : '✗'} ${esc(HEALTH_HE[k] ?? k)}</span>`;
  }).join('');
  return `<div class="health"><b>בדיקת תקינות (${esc(day)})</b>${items}</div>`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sbReady()) return res.status(503).send('not configured');
  const days = Math.min(365, Math.max(1, Number(req.query?.days) || 30));
  const rows = await rpc('stats', { days }).catch(() => null);
  if (!rows) return res.status(502).send('store');
  const { byChannel, byDay, health, missed } = summarize(rows);
  if (req.query?.format === 'json') return res.status(200).json({ days, byChannel, byDay, health, missed });
  const missTop = Object.entries(missed).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 25);

  const chans = Object.entries(byChannel).sort((a, b) => (b[1].new ?? 0) - (a[1].new ?? 0));
  const tot = Object.fromEntries(COLS.map(([k]) => [k, chans.reduce((s, [, v]) => s + (v[k] ?? 0), 0)]));
  const dayRows = Object.entries(byDay).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 21);
  const td = (n) => `<td>${n ? n.toLocaleString('he-IL') : '·'}</td>`;
  const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>סט נעים · מספרים</title>
<style>body{font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif;background:#FFF4E8;color:#1E2447;margin:0;padding:20px}
h1{margin:0 0 4px;font-size:26px}p.s{margin:0 0 18px;opacity:.7}
.cards{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px}.c{background:#fff;border-radius:16px;padding:12px 16px;min-width:120px;box-shadow:0 2px 8px #1e244714}
.c b{display:block;font-size:28px;color:#FF6B4A}.c span{font-size:13px}
table{border-collapse:collapse;width:100%;background:#fff;border-radius:16px;overflow:hidden;margin-bottom:20px;box-shadow:0 2px 8px #1e244714}
th,td{padding:9px 10px;text-align:center;font-size:14px;border-bottom:1px solid #f1e6da}th{background:#1E2447;color:#fff;font-weight:600}
td:first-child,th:first-child{text-align:right}tr.t td{font-weight:700;background:#FFC72C33}h2{font-size:18px;margin:18px 0 8px}
.wrap{overflow-x:auto}.usage{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-bottom:6px}
.u{background:#fff;border-radius:16px;padding:12px 14px;box-shadow:0 2px 8px #1e244714}.u b{display:block;margin-bottom:6px}
.row{display:grid;grid-template-columns:110px 1fr 40px;align-items:center;gap:8px;font-size:14px;margin:4px 0}
.row i{display:block;height:10px;border-radius:6px;background:#FF6B4A;min-width:2px}.row em{font-style:normal;font-weight:700;text-align:left}.health{background:#fff;border-radius:16px;padding:10px 14px;margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.h{padding:4px 10px;border-radius:999px;font-weight:700;font-size:14px}.h.g{background:#d9f7e6;color:#11643a}.h.b{background:#ffd9d2;color:#9c2410}</style></head><body>
<h1>סט נעים · מספרים</h1><p class="s">${days} הימים האחרונים · ספירה אנונימית, בלי עוגיות ובלי מידע אישי</p>
${healthHtml(health)}
<div class="cards">${COLS.slice(0, 4).map(([k, l]) => `<div class="c"><b>${(tot[k] ?? 0).toLocaleString('he-IL')}</b><span>${l}</span></div>`).join('')}</div>
<h2>לפי ערוץ</h2><div class="wrap"><table><tr><th>ערוץ</th>${COLS.map(([, l]) => `<th>${l}</th>`).join('')}</tr>
${chans.map(([src, v]) => `<tr><td>${esc(CHANNELS[src] ?? src)}</td>${COLS.map(([k]) => td(v[k])).join('')}</tr>`).join('')}
<tr class="t"><td>סה״כ</td>${COLS.map(([k]) => td(tot[k])).join('')}</tr></table></div>
<h2>איך משתמשים</h2><div class="usage">${USAGE.map(([title, items]) => {
  const vals = items.map(([k]) => chans.reduce((s2, [, v]) => s2 + (v[k] ?? 0), 0));
  const max = Math.max(1, ...vals);
  return `<div class="u"><b>${esc(title)}</b>${items.map(([, l], i) => `<div class="row"><span>${esc(l)}</span><i style="width:${Math.round((vals[i] / max) * 100)}%"></i><em>${vals[i].toLocaleString('he-IL')}</em></div>`).join('')}</div>`;
}).join('')}</div>
<p class="s">"חזרו למחרת" מתוך מי שנכנס לראשונה יום קודם: זה המדד הכי חשוב. מחזירות של 25% ומעלה זה סימן טוב.</p>
<h2>ברקודים שנסרקו ולא זוהו</h2>${missTop.length ? `<p class="s">כל מוצר כאן כדאי ללמד פעם אחת (צילום התווית) — ומאותו רגע הוא מזוהה אצל כולם.</p><div class="wrap"><table><tr><th>ברקוד</th><th>כמה פעמים</th></tr>${missTop.map(([c, n]) => `<tr><td dir="ltr">${esc(c)}</td><td>${n}</td></tr>`).join('')}</table></div>` : '<p class="s">עוד אין.</p>'}
<h2>לפי יום</h2><div class="wrap"><table><tr><th>יום</th><th>חדשים</th><th>התקנות</th><th>פתיחות</th><th>צילומי AI</th></tr>
${dayRows.map(([d, v]) => `<tr><td>${esc(d)}</td>${td(v.new)}${td(v.install)}${td(v.open)}${td(v['ai:all'])}</tr>`).join('')}</table></div>
</body></html>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
}
