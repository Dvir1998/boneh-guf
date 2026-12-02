import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId } from '../content/types';

export type Load = 'none' | 'low' | 'on' | 'over';
export interface HomeStatus {
  load: Load;
  /** Marker position on the path bar, 0 (too light) … 1 (overload). Zones: [0,.2) light, [.2,.8] on track, (.8,1] overload. */
  pos: number;
  headline: string;
  body: string;
  /** Muscles to train today: recovered, under their weekly target, highest priority first. */
  focus: MuscleId[];
  /** Muscles still fatigued (readiness < 0.5), most tired first. */
  tired: MuscleId[];
}

/** "גב רחב וחזה" / "גב רחב, חזה וכתפיים" */
export function heList(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} ו${xs[xs.length - 1]}`;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function homeStatus(o: {
  weekly: Record<MuscleId, number>;
  ready: Record<MuscleId, number>;
  streak: number;
  female?: boolean;
}): HomeStatus {
  const g = (m: string, f: string) => (o.female ? f : m);
  let lo = 0, hi = 0, got = 0, total = 0;
  for (const m of MUSCLE_IDS) {
    const [l, h] = MUSCLES[m].weekly;
    lo += l; hi += h; got += Math.min(o.weekly[m], h); total += o.weekly[m];
  }
  const score = got / lo;
  const tired = MUSCLE_IDS.filter((m) => (o.ready[m] ?? 1) < 0.5).sort((a, b) => o.ready[a] - o.ready[b]);
  const overSpill = MUSCLE_IDS.some((m) => o.weekly[m] > MUSCLES[m].weekly[1] * 1.3);
  const focus = MUSCLE_IDS
    .filter((m) => (o.ready[m] ?? 1) >= 0.75)
    .map((m) => ({ m, need: MUSCLES[m].priority * (1 - clamp(o.weekly[m] / MUSCLES[m].weekly[0])) }))
    .filter((x) => x.need > 0)
    .sort((a, b) => b.need - a.need)
    .slice(0, 2)
    .map((x) => x.m);
  const focusHe = heList(focus.map((m) => MUSCLES[m].he));
  const streakTxt = o.streak >= 2 ? ` ${o.streak} ימים ברצף — ${g('שמור', 'שמרי')} על הקצב.` : '';
  const today = focus.length ? ` היום ${g('תן', 'תני')} עבודה ל${focusHe}.` : '';

  if (total < 0.5) {
    return { load: 'none', pos: 0.04, focus, tired,
      headline: g('בוא נתחיל את השבוע', 'בואי נתחיל את השבוע'),
      body: `לא נרשמו אימונים ב־7 הימים האחרונים. אימון אחד היום מכניס ${g('אותך', 'אותך')} למסלול.${today}` };
  }
  if (tired.length >= 4 || overSpill) {
    const t = heList(tired.slice(0, 3).map((m) => MUSCLES[m].he));
    return { load: 'over', pos: clamp(0.84 + (tired.length - 4) * 0.03, 0.82, 0.97), focus, tired,
      headline: 'הגוף צריך קצת מנוחה',
      body: `${t ? `${t} עדיין עייפים. ` : 'נפח האימונים השבוע גבוה מהמומלץ. '}היום עדיף אימון קל, מתיחות, או לעבוד על שריר אחר.` };
  }
  if (score < 0.6) {
    return { load: 'low', pos: clamp((score / 0.6) * 0.2, 0.04, 0.19), focus, tired,
      headline: 'אפשר להגביר קצת',
      body: `השבוע ${g('עשית', 'עשית')} ${Math.round(total)} סטים מתוך כ־${lo} שמומלצים לבניית מסה.${streakTxt}${today}` };
  }
  return { load: 'on', pos: clamp(0.2 + ((score - 0.6) / (hi / lo - 0.6)) * 0.6, 0.2, 0.8), focus, tired,
    headline: g('אתה במסלול הנכון', 'את במסלול הנכון'),
    body: `הגוף מתאושש טוב ורמת העומס מצוינת.${streakTxt}${today}` };
}

/** The equipment planned for this weekday in Settings, if any (only for planned training days). */
export function plannedPlace(p: { trainDays?: number[]; dayPlace?: Partial<Record<number, 'home' | 'gym'>> }, d: Date): 'home' | 'gym' | undefined {
  const wd = d.getDay();
  if (!p.trainDays?.includes(wd)) return undefined;
  return p.dayPlace?.[wd];
}
