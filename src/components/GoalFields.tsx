import { GOAL_HE, isTeen, proteinWeight, LEVEL_HE, LIFESTYLE_HE, rateRange, type Energy, type Goal, type Lifestyle } from '../engine/nutrition';
import type { Profile } from '../engine/model';
import { energyFor, targetsFor } from '../lib/nutri';
import { Chips, NumField } from './ui';

type Set = <K extends keyof Profile>(k: K, v: Profile[K]) => void;
const sgn = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}`;

/** Sex, daily activity and training frequency — everything the calorie math needs besides age/height/weight. */
export function BodyFields({ p, set }: { p: Profile; set: Set }) {
  const perWeek = p.trainDays?.length || p.trainPerWeek || 0;
  return (
    <div className="space-y-3">
      <div>
        <div className="muted text-sm mb-2">מין <span className="text-xs">(הגוף של גברים ונשים שורף אחרת)</span></div>
        <Chips label="מין" value={p.sex ?? ('' as 'male')} onChange={(v) => set('sex', v)} options={[{ v: 'male', l: 'גבר' }, { v: 'female', l: 'אישה' }]} />
      </div>
      <div>
        <div className="muted text-sm mb-2">איך נראה היום שלך, חוץ מהאימון?</div>
        <Chips label="פעילות יומית" value={p.lifestyle ?? ('' as Lifestyle)} onChange={(v) => set('lifestyle', v)}
          options={(Object.keys(LIFESTYLE_HE) as Lifestyle[]).map((v) => ({ v, l: LIFESTYLE_HE[v] }))} />
      </div>
      {!p.trainDays?.length && (
        <div>
          <div className="muted text-sm mb-2">כמה אימונים בשבוע, בערך?</div>
          <Chips label="אימונים בשבוע" value={perWeek} onChange={(v) => set('trainPerWeek', v)}
            options={[1, 2, 3, 4, 5, 6].map((v) => ({ v, l: <span className="ltr">{v === 6 ? '6+' : v}</span> }))} />
        </div>
      )}
    </div>
  );
}

function hint(goal: Goal, e: Energy, p: Profile): string {
  const [lo, hi] = rateRange(goal, p.weightKg, p.age);
  if (e.teenCutBlocked) return 'בגיל ההתבגרות הגוף עוד גדל, ולכן לא מורידים קלוריות בלי רופא/ה או דיאטנית. היעד הוא לשמור על המשקל, להתאמן ולאכול טוב — וככה הגוף משתנה לבד עם הגדילה.';
  if (goal === 'cut') return `גירעון של ${Math.abs(e.goalDelta)} קק״ל ביום (כ־0.5% ממשקל הגוף בשבוע). יעד: לרדת ${Math.abs(hi)}–${Math.abs(lo)} ק״ג בשבוע ולשמור על השריר — חלבון גבוה ואימוני כוח חובה.`;
  if (goal === 'bulk') return `עודף מתון של ${e.goalDelta} קק״ל ביום. יעד: לעלות ${lo}–${hi} ק״ג בשבוע — ככה רוב העלייה היא שריר.`;
  return 'אוכלים כמו שהגוף שורף. המשקל נשאר, הכוח והשריר ממשיכים להשתפר.';
}

/** Goal chips + optional target weight — shared by onboarding and settings. */
export function GoalFields({ p, set }: { p: Profile; set: Set }) {
  const goal = p.goal ?? 'bulk';
  const ready = p.age >= 12 && p.heightCm > 100 && p.weightKg > 25;
  const e = ready ? energyFor(p) : null;
  return (
    <div className="space-y-2">
      <div className="muted text-sm">מה המטרה שלך עכשיו?</div>
      <Chips value={goal} onChange={(v: Goal) => set('goal', v)} options={(Object.keys(GOAL_HE) as Goal[]).map((g) => ({ v: g, l: GOAL_HE[g] }))} />
      {e && <p className="text-xs muted">{hint(goal, e, p)}</p>}
      <NumField label="משקל יעד (לא חובה)" suffix="ק״ג" step={0.5} value={p.targetKg} onChange={(v) => set('targetKg', v || undefined)} />
    </div>
  );
}

/** The calorie target, step by step, in plain Hebrew — so the number can be trusted (or questioned). */
export function EnergyExplain({ p, open = false }: { p: Profile; open?: boolean }) {
  const e = energyFor(p);
  const t = targetsFor(p);
  const teen = isTeen(p.age);
  const train = p.trainDays?.length || p.trainPerWeek || 3;
  const rows: [string, string, string?][] = teen
    ? [
        ['כמה הגוף שורף ביום, כולל הגדילה', `${e.maintenance}`, `נוסחת האקדמיה הלאומית האמריקנית (NASEM 2023) לגילאי 3–18, לפי גיל, גובה, משקל ו${LEVEL_HE[e.level]}`],
        ...(e.goalDelta ? [['תוספת לבניית שריר', sgn(e.goalDelta)] as [string, string]] : []),
      ]
    : [
        ['שריפה במנוחה (BMR)', `${e.bmr}`, `נוסחת Mifflin–St Jeor לפי מין, גיל (${p.age}), גובה (${p.heightCm}) ומשקל (${p.weightKg}). ${(p.sex ?? 'male') === 'female' ? 'אצל אישה היא נותנת כ־166 קק״ל פחות מאשר לגבר באותו גוף, כי בממוצע יש לנשים פחות מסת שריר' : 'אצל גבר היא נותנת כ־166 קק״ל יותר מאשר לאישה באותו גוף, כי בממוצע יש לגברים יותר מסת שריר'}`],
        [`× ${LEVEL_HE[e.level]}`, `${e.maintenance}`, `${p.lifestyle ? LIFESTYLE_HE[p.lifestyle] : LIFESTYLE_HE.sitting} + ${train} אימונים בשבוע. זה מה שהגוף שורף ביום — במספר הזה המשקל נשאר`],
        ...(e.goalDelta ? [[e.goalDelta < 0 ? 'גירעון לחיטוב' : 'עודף לבניית שריר', sgn(e.goalDelta)] as [string, string]] : []),
      ];
  if (e.adjust) rows.push(['תיקון מהבדיקות השבועיות', sgn(e.adjust), 'לפי איך שהמשקל שלך זז בפועל']);
  const protRefW = proteinWeight({ heightCm: p.heightCm, weightKg: p.weightKg });
  const protPerKg = teen ? Math.min(p.proteinPerKg ?? 2, 1.8) : (p.proteinPerKg ?? 2);
  const floored = e.kcal === e.floor && e.maintenance + e.goalDelta + e.adjust < e.floor;
  return (
    <details className="rounded-2xl bg-black/20 p-3" open={open}>
      <summary className="font-bold cursor-pointer">🧮 איך חישבנו את <span className="ltr">{e.kcal}</span> קק״ל?</summary>
      <ul className="mt-2 space-y-1.5 text-sm">
        {rows.map(([a, b, c]) => (
          <li key={a}><div className="flex justify-between gap-2"><span>{a}</span><b className="ltr">{b}</b></div>{c && <div className="text-xs muted">{c}</div>}</li>
        ))}
        {floored && <li className="text-xs text-amber-300">היעד לא יורד מתחת ל־<span className="ltr">{e.floor}</span> — {teen ? 'בגיל גדילה' : 'מתחת לשריפה במנוחה'} זה כבר לא בריא.</li>}
        <li className="flex justify-between gap-2 border-t border-white/10 pt-1.5"><span className="font-bold">היעד היומי</span><b className="ltr text-amber-300">{e.kcal}</b></li>
        <li className="text-xs muted space-y-0.5">
          <div><b>חלבון <span className="ltr">{t.p}</span> ג׳</b> — {protRefW !== p.weightKg ? <>לפי <span className="ltr">{protRefW}</span> ק״ג (המשקל ב־BMI 25), כי חלבון נקבע לפי השריר ולא לפי השומן</> : <><span className="ltr">{protPerKg}</span> ג׳ לכל ק״ג משקל גוף</>}. הטווח שהמחקר ממליץ לבניית שריר: 1.6–2.2 ג׳ לק״ג, לגברים ולנשים כאחד.</div>
          <div><b>שומן <span className="ltr">{t.f}</span> ג׳</b> — רבע מהקלוריות ולא פחות מ־0.6 ג׳ לק״ג, חשוב לאיזון ההורמונלי.</div>
          <div><b>פחמימות <span className="ltr">{t.c}</span> ג׳</b> — כל השאר: הדלק לאימונים.</div>
        </li>
        <li className="text-xs muted">אף נוסחה לא קולעת לכל אדם — הטעות הרגילה היא כ־10% לכל כיוון. לכן האפליקציה עוקבת אחרי השקילות שלך ומציעה כל שבוע תיקון קטן, עד שהיעד מדויק לגוף שלך.</li>
        {teen && <li className="text-xs text-amber-300">מתחת לגיל 19: בלי דיאטות. אם יש שאלה על משקל — לרופא/ת המשפחה או לדיאטנית.</li>}
      </ul>
    </details>
  );
}
