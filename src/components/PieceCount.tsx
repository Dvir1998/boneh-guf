import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import type { FoodItem } from '../content/foods';
import { db } from '../data/db';
import { track } from '../lib/analytics';
import { countText, pieceSizes, teachPiece, weightInName, type Piece } from '../lib/pieces';
import { sharePiece } from '../lib/products';
import { NumField } from './ui';

/** "How many did you eat?" — big − / + around the number, and one tap for the usual counts. */
export function Counter({ value, onChange, piece }: { value: number; onChange: (v: number) => void; piece: Piece }) {
  const step = (d: number) => onChange(Math.max(0.5, Math.round((value + d) * 2) / 2 || 0.5));
  return (
    <div className="space-y-2.5">
      <div className="text-lg font-extrabold text-center">כמה {piece.pl} אכלת?</div>
      <div className="flex items-center justify-center gap-4">
        <button className="btn btn-ghost !w-14 !h-14 !p-0" aria-label="פחות" onClick={() => step(value > 1 ? -1 : -0.5)}><Minus /></button>
        <input className="field !w-24 text-center text-3xl font-black" dir="ltr" type="number" inputMode="decimal" min={0} step={0.5} aria-label={`כמה ${piece.pl}`} value={value || ''}
          onChange={(e) => onChange(Math.max(0, Math.min(200, Number(e.target.value) || 0)))} />
        <button className="btn btn-ghost !w-14 !h-14 !p-0" aria-label="יותר" onClick={() => step(value < 1 ? 0.5 : 1)}><Plus /></button>
      </div>
      <div className="flex gap-2 justify-center flex-wrap" role="group" aria-label="כמות מהירה">
        {[0.5, 1, 2, 3, 4, 5].map((v) => <button key={v} className={`chip !px-3.5 ${value === v ? 'chip-on' : ''}`} aria-pressed={value === v} onClick={() => onChange(v)}>{v === 0.5 ? 'חצי' : <span className="ltr">{v}</span>}</button>)}
      </div>
    </div>
  );
}

const FROM: Record<Piece['src'], string> = {
  taught: 'לפי ספירה מהאריזה', brand: 'לפי המשקל שהיצרן מפרסם', name: 'לפי מספר היחידות שכתוב על המוצר', est: 'הערכה, כי על הברקוד לא כתוב כמה שוקלת יחידה',
};

/** Where one unit's weight came from, and the way to make it exact: count the package once and everyone gets it. */
export function PieceHelp({ food, piece, base, onSize, onTeach }: { food: FoodItem; piece: Piece; base: Piece; onSize: (g: number) => void; onTeach: (p: Piece) => void }) {
  const [open, setOpen] = useState(false);
  const known = food.unit && food.unit.g >= 5 && /אריזה/.test(food.unit.he) ? food.unit.g : weightInName(food.he) ?? undefined;
  const [pack, setPack] = useState<number | undefined>(known);
  const [count, setCount] = useState<number>();
  const [one, setOne] = useState<number>();
  const taught = teachPiece(base, one ? { one } : { pack, count });
  const odd = taught && base.src === 'est' && (taught.g > base.g * 4 || taught.g < base.g / 4);
  const save = async () => {
    if (!taught) return;
    const saved = await db.myFoods.get(food.id);
    // keep it for next time, with the package weight if we just learned it
    await db.myFoods.put({ ...(saved ?? food), piece: taught, ...(!food.unit && pack ? { unit: { he: 'אריזה', g: pack } } : {}) });
    if (food.barcode && !odd) void sharePiece(food.barcode, taught.g);
    track('piece-taught');
    onTeach(taught); setOpen(false);
  };
  return (
    <div className="rounded-2xl well p-3 space-y-2 text-sm">
      <p>{countText(1, piece)} ≈ <b className="ltr">{piece.g}</b> ג׳ <span className={piece.src === 'est' ? 'text-amber-300' : 'muted'}>· {FROM[piece.src]}</span></p>
      {base.src === 'est' && (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="גודל היחידה">
          {pieceSizes(base).map((s) => (
            <button key={s.l} className={`chip !min-h-[44px] !px-1 flex flex-col items-center justify-center text-xs ${piece.g === s.g ? 'chip-on' : ''}`} aria-pressed={piece.g === s.g} onClick={() => onSize(s.g)}><b>{s.l}</b><span><span className="ltr">{s.g}</span> ג׳</span></button>
          ))}
        </div>
      )}
      {!open ? (
        <button className="underline min-h-[40px] text-right" onClick={() => setOpen(true)}>{piece.src === 'est' ? '🎯 רוצה מדויק? ספור פעם אחת כמה יש באריזה' : 'המשקל לא נכון? תקן'}</button>
      ) : (
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-2">
            <NumField label={`כמה ${base.pl} באריזה?`} step={1} value={count} onChange={(v) => { setCount(v); setOne(undefined); }} />
            <NumField label="משקל האריזה" suffix="ג׳" step={10} value={pack} onChange={(v) => { setPack(v); setOne(undefined); }} />
          </div>
          <NumField label="או: כמה שוקלת אחת? (אם שקלת או כתוב)" suffix="ג׳" step={1} value={one} onChange={setOne} />
          {taught && <p>יוצא <b className="ltr">{taught.g}</b> ג׳ ל{base.he}{odd ? <span className="text-amber-300">. זה רחוק מהרגיל, בדוק שוב את המספרים.</span> : ''}</p>}
          <button className="btn btn-primary w-full !min-h-[44px]" disabled={!taught} onClick={save}>שמור</button>
          {food.barcode && <p className="text-xs muted">נשמר גם למאגר המשותף, בלי שום פרט עליך, כדי שכל מי שסורק את המוצר יקבל את המשקל הנכון.</p>}
        </div>
      )}
    </div>
  );
}
