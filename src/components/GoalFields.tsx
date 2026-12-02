import { GOAL_HE, type Goal } from '../engine/nutrition';
import type { Profile } from '../engine/model';
import { Chips, NumField } from './ui';

const HINT: Record<Goal, string> = {
  bulk: 'עודף קלורי מתון (+300 ביום). יעד: לעלות 0.15–0.3 ק״ג בשבוע — רוב העלייה שריר.',
  maintain: 'אוכלים כמו שהגוף שורף. המשקל נשאר, הכוח והשריר ממשיכים להשתפר.',
  cut: 'גירעון מתון (‎−400 ביום). יעד: לרדת 0.25–0.7 ק״ג בשבוע ולשמור על השריר — חלבון גבוה ואימוני כוח חובה.',
};

/** Goal chips + optional target weight — shared by onboarding and settings. */
export function GoalFields({ p, set }: { p: Profile; set: <K extends keyof Profile>(k: K, v: Profile[K]) => void }) {
  const goal = p.goal ?? 'bulk';
  return (
    <div className="space-y-2">
      <div className="muted text-sm">מה המטרה שלך עכשיו?</div>
      <Chips value={goal} onChange={(v: Goal) => set('goal', v)} options={(Object.keys(GOAL_HE) as Goal[]).map((g) => ({ v: g, l: GOAL_HE[g] }))} />
      <p className="text-xs muted">{HINT[goal]}</p>
      <NumField label="משקל יעד (לא חובה)" suffix="ק״ג" step={0.5} value={p.targetKg} onChange={(v) => set('targetKg', v || undefined)} />
    </div>
  );
}
