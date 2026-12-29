import { track } from '../lib/analytics';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, ScanBarcode, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CAT_HE, FOOD_BY_ID, isLiquid, servings, withEggUnit, type FoodCat, type FoodItem } from '../content/foods';
import { BROWSE, searchFoods } from '../lib/foodSearch';
import { aiLeftText, analyzeByName, analyzeLabel, photoToJpeg, useAiLeft } from '../lib/foodAI';
import { catalogSearch, catFromName, fromCatalog, sharePiece, shareProduct, sharedLookup, type CatalogHit, type ShareSource } from '../lib/products';
import { IDEA_FOR } from '../content/meals';
import { MealIdeas } from './MealIdeas';
import { db, type MealId } from '../data/db';
import { GLASS_ML, portion } from '../engine/nutrition';
import { addEntry, MEALS, r0, r1, useAllFoods } from '../lib/nutri';
import { atOn, clockOf, getDayClock, mealAt, nutritionDay, typicalTime } from '../engine/timing';
import type { FoodEntry } from '../data/db';
import { hasRealName, lookupBarcode } from '../lib/off';
import { cropBand, getDetector, makeConfirmer, readFromPhoto, tuneCamera, validFoodCode } from '../lib/barcode';
import { uid } from '../lib/store';
import { countText, pieceOf, pieceWords, teachPiece, type Piece } from '../lib/pieces';
import { Counter, PieceHelp } from './PieceCount';
import { Chips, NumField, Sheet } from './ui';

type Mode = 'ideas' | 'search' | 'quick' | 'recent' | 'saved' | 'scan' | 'custom';

/** Which food categories come first in the list for each meal (when nothing is typed). */
const CAT_ORDER: Record<MealId, FoodCat[]> = {
  breakfast: ['dairy', 'grains', 'fruit', 'drinks', 'protein', 'fats', 'veg', 'dishes', 'snacks', 'legumes', 'alcohol'],
  lunch: ['dishes', 'protein', 'grains', 'veg', 'legumes', 'fats', 'dairy', 'fruit', 'drinks', 'snacks', 'alcohol'],
  dinner: ['dishes', 'protein', 'dairy', 'grains', 'veg', 'legumes', 'fats', 'fruit', 'drinks', 'alcohol', 'snacks'],
  snacks: ['snacks', 'fruit', 'dairy', 'drinks', 'alcohol', 'fats', 'grains', 'protein', 'veg', 'legumes', 'dishes'],
};

function MacroLine({ kcal, p, c, f }: { kcal: number; p: number; c: number; f: number }) {
  return (
    <span className="text-xs muted">
      <b className="text-amber-300 ltr">{r0(kcal)}</b> קק״ל · חלבון <span className="ltr">{r1(p)}</span> · פחמ׳ <span className="ltr">{r1(c)}</span> · שומן <span className="ltr">{r1(f)}</span>
    </span>
  );
}

/** "When did you eat it?" — now by default; any time of the food day, so the day, the meal and the advice follow it. */
function WhenRow({ stamp, custom, onTime }: { stamp: number; custom: boolean; onTime: (t: string | null) => void }) {
  const [edit, setEdit] = useState(false);
  return (
    <div className="flex items-center gap-2 text-sm">
      <span aria-hidden>🕐</span><span className="muted">מתי אכלת?</span>
      {edit ? (
        <>
          <input type="time" className="field !min-h-[38px] !py-1 !w-auto text-center ltr" defaultValue={clockOf(stamp)} autoFocus aria-label="שעת האכילה"
            onChange={(e) => e.target.value && onTime(e.target.value)} />
          {custom && <button className="underline muted min-h-[36px]" onClick={() => { onTime(null); setEdit(false); }}>עכשיו</button>}
        </>
      ) : (
        <button className="chip !min-h-[36px] !py-1 !px-3" onClick={() => setEdit(true)} aria-label={`שעת האכילה ${clockOf(stamp)}, לחץ לשינוי`}>
          {custom ? <span className="ltr">{clockOf(stamp)}</span> : <>עכשיו · <span className="ltr">{clockOf(stamp)}</span></>} ✎
        </button>
      )}
    </div>
  );
}

function Amount({ food, onAdd, onBack, meal, onMeal, estimate, onExact, when }: { food: FoodItem; onAdd: (grams: number, more: boolean, amt?: string) => void; onBack: () => void; meal: MealId; onMeal: (m: MealId) => void; estimate?: boolean; onExact?: () => void; when?: React.ReactNode }) {
  const liquid = isLiquid(food);
  // a scanned package: count what is inside it (3 cookies), not only whole packages
  const [taught, setTaught] = useState<Piece | null>(null);
  const [size, setSize] = useState<number | null>(null);
  const found = useMemo(() => taught ?? (food.barcode || food.piece ? pieceOf(food) : null), [food, taught]);
  const piece: Piece | null = found && (found.src === 'est' && size ? { ...found, g: size } : found);
  const packG = food.unit?.g ?? 0;
  const bigPack = !!food.barcode && packG > (liquid ? 600 : 250);
  const servs = [...(piece ? [{ he: piece.he, g: piece.g }] : []), ...(liquid && bigPack ? [{ he: 'כוס', g: GLASS_ML }] : []), ...servings(food)];
  const gUnit = liquid ? 'מ״ל' : 'גרם';
  // -1 = grams / ml; otherwise the index of the serving
  // a big package with nothing to count in it (flour, cheese) starts in grams: nobody eats the whole bag by default
  const byGrams = !servs.length || (!piece && !liquid && bigPack && servings(food).length === 1);
  const [su, setSu] = useState(byGrams ? -1 : 0);
  const [qty, setQty] = useState<number | undefined>(byGrams ? 100 : 1);
  const counting = !!piece && su === 0;
  const grams = su >= 0 ? (qty ?? 0) * servs[su].g : qty ?? 0;
  const amt = counting && piece && qty ? countText(qty, piece) : undefined;
  const m = portion(food.per100, grams);
  const alc = food.alc ? Math.round((food.alc * grams) / 10) / 10 : 0;
  // counting comes first: how many, what it adds up to, and only then which meal
  const mealRow = (
      <div>
        <div className="text-sm muted mb-1.5">לאיזו ארוחה?</div>
        <div className="flex gap-1.5 flex-wrap" role="group" aria-label="לאיזו ארוחה להוסיף">
          {MEALS.map((x) => (
            <button key={x.id} className={`chip !min-h-[40px] !py-1.5 text-sm ${meal === x.id ? 'chip-on' : ''}`} aria-pressed={meal === x.id} onClick={() => onMeal(x.id)}>{x.icon} {x.he}</button>
          ))}
        </div>
        {when && <div className="mt-2">{when}</div>}
      </div>
  );
  return (
    <div className="space-y-4">
      <button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm" onClick={onBack}>→ חזרה לרשימה</button>
      {estimate && (
        <div className="rounded-2xl p-3 text-sm flex items-center gap-2" style={{ background: 'rgba(255,199,44,.14)', border: '1px solid rgba(255,199,44,.5)' }}>
          <span className="flex-1">✨ זיהיתי לפי השם, הערכים הם הערכה של מוצר כזה. רוצה מדויק? צלם את טבלת הערכים.</span>
          {onExact && <button className="btn btn-ghost !min-h-[36px] !py-1 !px-2.5 text-xs shrink-0" onClick={onExact}><Camera size={15} /> צלם</button>}
        </div>
      )}
      <div>
        <div className="text-xl font-extrabold">{food.he}</div>
        <div className="text-xs muted">ל־100 {liquid ? 'מ״ל' : 'גרם'}: <MacroLine {...food.per100} /></div>
      </div>
      {!piece && mealRow}
      <div className="flex gap-1.5 flex-wrap" role="group" aria-label="איך למדוד">
        {servs.map((u, i) => (
          <button key={u.he + i} className={`chip !min-h-[40px] !py-1.5 text-sm ${su === i ? 'chip-on' : ''}`} aria-pressed={su === i}
            onClick={() => { setSu(i); setQty(1); }}>{u.he} <span className="muted ltr">({u.g})</span></button>
        ))}
        <button className={`chip !min-h-[40px] !py-1.5 text-sm ${su === -1 ? 'chip-on' : ''}`} aria-pressed={su === -1}
          onClick={() => { setSu(-1); setQty(su >= 0 ? servs[su].g : 100); }}>{liquid ? 'מ״ל' : 'גרמים'}</button>
      </div>
      {counting && piece ? (
        <>
          <Counter value={qty ?? 0} onChange={setQty} piece={piece} />
          <PieceHelp food={food} piece={piece} base={found!} onSize={setSize} onTeach={(p) => { setTaught(p); setSize(null); }} />
        </>
      ) : <NumField label={su >= 0 ? `כמה? (${servs[su].he})` : `כמה ${gUnit}?`} step={su >= 0 ? 0.5 : 10} value={qty} onChange={setQty} />}
      {!counting && <div className="flex gap-2 flex-wrap">
        {(su >= 0 ? [0.5, 1, 2, 3] : liquid ? [100, 250, 330, 500] : [50, 100, 150, 200, 250]).map((v) => (
          <button key={v} className={`chip ${qty === v ? 'chip-on' : ''}`} onClick={() => setQty(v)}><span className="ltr">{v}</span></button>
        ))}
      </div>}
      <div className="rounded-2xl bg-black/25 p-3 text-center">
        <div className="text-3xl font-black text-amber-300 ltr">{m.kcal}</div>
        <div className="text-xs muted">קק״ל · {counting && piece && (qty ?? 0) > 0 ? <>{countText(qty ?? 0, piece)} × <span className="ltr">{piece.g}</span> ג׳ = </> : ''}<span className="ltr">{grams < 20 ? r1(grams) : r0(grams)}</span> {gUnit}{counting && piece?.src === 'est' ? ' (בערך)' : ''}</div>
        <div className="flex justify-center gap-4 mt-2 text-sm"><span>חלבון <b className="ltr">{r1(m.p)}</b></span><span>פחמ׳ <b className="ltr">{r1(m.c)}</b></span><span>שומן <b className="ltr">{r1(m.f)}</b></span></div>
        {alc > 0 && <div className="text-xs muted mt-1.5">🍺 אלכוהול <b className="ltr">{alc}</b> ג׳ (<span className="ltr">{Math.round(alc * 7)}</span> מהקלוריות)</div>}
      </div>
      {piece && mealRow}
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1 text-lg" disabled={!grams} onClick={() => onAdd(grams, false, amt)}>הוסף ✓</button>
        <button className="btn btn-ghost !px-3" disabled={!grams} onClick={() => onAdd(grams, true, amt)}>הוסף ועוד משהו ＋</button>
      </div>
    </div>
  );
}

/** Log calories/protein directly — for a restaurant meal or anything not worth creating a food for. */
function QuickAdd({ onAdd }: { onAdd: (name: string, m: { kcal: number; p: number; c: number; f: number }) => void }) {
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | undefined>();
  const [p, setP] = useState<number | undefined>();
  const [c, setC] = useState<number | undefined>();
  const [f, setF] = useState<number | undefined>();
  return (
    <div className="space-y-3">
      <p className="text-sm muted">לארוחה במסעדה או כשאתה יודע רק את המספרים — בלי לחפש מוצר.</p>
      <input className="field" placeholder="מה אכלת? (לא חובה)" value={name} onChange={(e) => setName(e.target.value)} aria-label="שם הארוחה" />
      <NumField label="קלוריות" suffix="קק״ל" step={10} value={kcal} onChange={setKcal} />
      <NumField label="חלבון" suffix="ג׳" step={1} value={p} onChange={setP} />
      <div className="grid grid-cols-2 gap-2">
        <NumField label="פחמימות (לא חובה)" suffix="ג׳" step={1} value={c} onChange={setC} />
        <NumField label="שומן (לא חובה)" suffix="ג׳" step={1} value={f} onChange={setF} />
      </div>
      <button className="btn btn-primary w-full text-lg" disabled={!kcal && !p}
        onClick={() => onAdd(name.trim() || 'הוספה מהירה', { kcal: kcal ?? 0, p: p ?? 0, c: c ?? 0, f: f ?? 0 })}>הוסף ✓</button>
    </div>
  );
}

function Scanner({ onCode, onNoCode }: { onCode: (code: string) => void; onNoCode: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState<'starting' | 'live' | 'reading' | 'confirming'>('starting');
  const [torch, setTorch] = useState<boolean | null>(null);
  const torchTrack = useRef<MediaStreamTrack | null>(null);
  const [manual, setManual] = useState('');
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setSlow(true), 7000); return () => clearTimeout(t); }, []);
  const cb = useRef(onCode);
  cb.current = onCode;
  const camOk = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  useEffect(() => {
    if (!camOk) { setErr('אין גישה למצלמה בדפדפן הזה — צלם תמונה של הברקוד או הקלד את המספר.'); return; }
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    (async () => {
      try {
        // high resolution: on iPhone Pro the main lens can't focus very close, so the code is read from further away
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        const v = video.current;
        if (!v || stopped) return;
        v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.muted = true; // iOS shows black without these
        v.srcObject = stream;
        await v.play();
        const track = stream.getVideoTracks()[0];
        if (track) tuneCamera(track).then((t) => { if (!stopped) setTorch(t.torch ? false : null); torchTrack.current = track; });
        const det = await getDetector();
        if (stopped) return;
        setStatus('live');
        const confirm = makeConfirmer(2, 6);
        const canvas = document.createElement('canvas');
        let n = 0;
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            if (video.current.readyState >= 2) {
              // alternate: the enlarged guide-box band (small / far codes) and the whole frame (code outside the box)
              const src = n++ % 3 === 2 ? video.current : cropBand(video.current, canvas) ?? video.current;
              const r = await det.detect(src);
              const code = r.find((x) => validFoodCode(x.rawValue))?.rawValue ?? null;
              const ok = confirm(code);
              if (code && !ok) setStatus('confirming');
              if (ok) { navigator.vibrate?.(60); stopped = true; cb.current(ok); return; }
            }
          } catch { /* frame not ready */ }
          timer = window.setTimeout(tick, 120);
        };
        tick();
      } catch (e) {
        const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        setErr(denied
          ? 'אין הרשאה למצלמה. באייפון: הגדרות ← ספארי ← מצלמה ← "אפשר". או צלם תמונה של הברקוד למטה.'
          : 'המצלמה לא נפתחה — צלם תמונה של הברקוד או הקלד את המספר.');
      }
    })();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [camOk]);

  const fromPhoto = async (f: File) => {
    setStatus('reading'); setErr('');
    try {
      const code = await readFromPhoto(f);
      if (code) { cb.current(code); return; }
      setErr('לא הצלחתי לקרוא את הברקוד מהתמונה. צלם שוב קרוב יותר, ישר ובאור טוב — או הקלד את המספר.');
    } catch { setErr('לא הצלחתי לקרוא את התמונה — הקלד את המספר שמתחת לברקוד.'); }
    setStatus('live');
  };

  return (
    <div className="space-y-3">
      {!err && (
        <div className="relative">
          <video ref={video} className="w-full rounded-2xl bg-black aspect-[4/3] object-cover" muted playsInline autoPlay aria-label="מצלמה לסריקת ברקוד" />
          <div className="absolute inset-x-[12%] top-1/2 -translate-y-1/2 h-[34%] rounded-xl border-2 border-amber-300/90 pointer-events-none" aria-hidden />
          {(status === 'starting' || status === 'reading') && <div className="absolute inset-0 grid place-items-center text-white text-sm" role="status">{status === 'reading' ? 'קורא את התמונה…' : 'פותח מצלמה…'}</div>}
          {status === 'confirming' && <div className="absolute bottom-2 inset-x-0 text-center text-white text-sm font-bold drop-shadow" role="status">קולט… החזק יציב רגע</div>}
          {torch !== null && (
            <button className="absolute top-2 left-2 rounded-full px-3 py-1.5 text-sm font-bold" style={{ background: torch ? '#FFC72C' : 'rgba(0,0,0,.55)', color: torch ? '#1E2447' : '#fff' }}
              onClick={async () => { const t = !torch; await torchTrack.current?.applyConstraints({ advanced: [{ torch: t } as MediaTrackConstraintSet] }).catch(() => {}); setTorch(t); }}>🔦 {torch ? 'כבה פנס' : 'פנס'}</button>
          )}
        </div>
      )}
      {!err && <p className="text-sm muted text-center">{slow
        ? 'לא נקלט? בפחית ובבקבוק — סובב כך שהקווים של הברקוד יעמדו לאורך, לא מעוקלים. התרחק קצת ותן לו להתפקס.'
        : 'שים את הברקוד בתוך המסגרת, במרחק של כ־20 ס״מ'}</p>}
      {err && <p className="text-sm text-amber-300" role="alert">{err}</p>}
      <button className="btn btn-ghost w-full" onClick={() => photo.current?.click()}><Camera size={18} /> לא נסרק? צלם תמונה של הברקוד</button>
      <input ref={photo} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) fromPhoto(f); e.target.value = ''; }} />
      <div className="flex gap-2">
        <input className="field" dir="ltr" inputMode="numeric" placeholder="או הקלד את מספר הברקוד" value={manual} onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))} aria-label="מספר ברקוד"
          enterKeyHint="search" onKeyDown={(e) => { if (e.key === 'Enter' && manual.length >= 8) onCode(manual); }} />
        <button className="btn btn-ghost" disabled={manual.length < 8} onClick={() => onCode(manual)}>חפש</button>
      </div>
      {slow && <button className="btn btn-ghost w-full" onClick={onNoCode}>📸 עזוב את הברקוד — צלם את המוצר ואמלא לבד</button>}
    </div>
  );
}

function CustomFood({ initial, initialSource, onSaved, onSearch }: { initial?: Partial<FoodItem>; initialSource?: ShareSource; onSaved: (f: FoodItem) => void; onSearch: () => void }) {
  const [name, setName] = useState(initial?.he ?? '');
  const [m, setM] = useState({ kcal: initial?.per100?.kcal || undefined, p: initial?.per100?.p || undefined, c: initial?.per100?.c || undefined, f: initial?.per100?.f || undefined } as Record<string, number | undefined>);
  const [unitName, setUnitName] = useState(initial?.unit?.he ?? '');
  const [unitG, setUnitG] = useState<number | undefined>(initial?.unit?.g);
  const [cat, setCat] = useState<FoodCat>(initial?.cat ?? 'dishes');
  const [barcode, setBarcode] = useState(initial?.barcode);
  const [ai, setAi] = useState<{ busy?: boolean; msg?: string; err?: string }>({});
  const [source, setSource] = useState<ShareSource>(initialSource ?? 'manual');
  const [piece, setPiece] = useState<Piece | undefined>(initial?.piece);
  const aiLeft = useAiLeft();
  const cam = useRef<HTMLInputElement>(null);
  const liquid = cat === 'drinks' || cat === 'alcohol';
  const ok = name.trim() && m.kcal !== undefined;
  const fromLabel = async (file: File) => {
    setAi({ busy: true });
    try {
      const { b64 } = await photoToJpeg(file, 1400); // a label needs sharper text than a plate
      const r = await analyzeLabel(b64);
      if (r.notProduct) { setAi({ err: 'לא ראיתי מוצר או טבלת ערכים בתמונה — צלם שוב, קרוב ובאור טוב.' }); return; }
      if (r.name && !name.trim()) setName(r.name);
      setM({ kcal: r.per100.kcal, p: r.per100.p, c: r.per100.c, f: r.per100.f });
      if (r.liquid) setCat('drinks');
      if (r.size > 0 && !unitG) { setUnitName(r.liquid ? (r.size <= 355 ? 'פחית / בקבוק קטן' : 'בקבוק') : 'אריזה'); setUnitG(r.size); }
      if (r.barcode && !barcode) setBarcode(r.barcode);
      if (r.pieceG > 0 || (r.pieces > 1 && r.size > 0)) {
        const [he, pl] = pieceWords({ he: r.name || name, cat: r.liquid ? 'drinks' : cat });
        setPiece(teachPiece({ he, pl }, r.pieceG > 0 ? { one: r.pieceG } : { pack: r.size, count: r.pieces }) ?? undefined);
      }
      setSource(r.source);
      setAi({ msg: r.source === 'label' ? '✓ הועתק מטבלת הערכים — תעיף מבט שהמספרים נכונים ושמור.'
        : r.source === 'known' ? 'זיהיתי את המוצר ומילאתי את הערכים הרגילים שלו. לדיוק מלא — צלם גם את טבלת הערכים.'
        : 'זו הערכה לפי סוג המוצר. לדיוק — צלם את טבלת הערכים בגב האריזה.' });
    } catch (e) { setAi({ err: e instanceof Error ? e.message : 'הניתוח נכשל — אפשר למלא ידנית.' }); }
  };
  const save = async () => {
    const food: FoodItem = {
      id: initial?.id ?? `my-${uid()}`, he: name.trim(), cat, src: initial?.src ?? 'custom', barcode,
      per100: { kcal: m.kcal ?? 0, p: m.p ?? 0, c: m.c ?? 0, f: m.f ?? 0 },
      unit: unitName.trim() && unitG ? { he: unitName.trim(), g: unitG } : undefined, ...(piece ? { piece } : {}),
    };
    await db.myFoods.put(food);
    if (food.barcode && piece) void sharePiece(food.barcode, piece.g);
    if (food.barcode) { void shareProduct(food, source); track('scan-taught'); }
    onSaved(food);
  };
  return (
    <div className="space-y-3">
      <button className="btn btn-primary w-full" disabled={ai.busy || aiLeft <= 0} onClick={() => cam.current?.click()}>
        <Camera size={18} /> {ai.busy ? 'קורא את התווית…' : 'צלם את המוצר או טבלת הערכים — ואמלא לבד'}
      </button>
      <p className={`text-xs text-center ${aiLeft ? 'muted' : 'text-amber-300'}`}>📸 {aiLeftText(aiLeft)}{aiLeft <= 0 ? ' · אפשר עדיין להקליד ידנית' : ''}</p>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) fromLabel(f); e.target.value = ''; }} />
      {ai.msg && <p className="text-sm text-emerald-300" role="status">{ai.msg}</p>}
      {ai.err && <p className="text-sm text-amber-300" role="alert">{ai.err}</p>}
      <p className="text-sm muted">או העתק מהתווית את הערכים <b>ל-100 {liquid ? 'מ״ל' : 'גרם'}</b>. {barcode ? 'המוצר יישמר עם הברקוד ויזוהה מיד בסריקה הבאה. הוא נכנס גם למאגר המשותף — רק שם המוצר והערכים, בלי שום פרט עליך — כדי שגם אחרים יזהו אותו.' : 'המזון יישמר אצלך לפעם הבאה.'}</p>
      <label className="block"><span className="text-sm muted">שם המזון</span><input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="flex gap-1.5" role="group" aria-label="סוג">
        {([['dishes', '🍽️ אוכל'], ['snacks', '🍫 חטיף'], ['drinks', '🥤 שתייה'], ['alcohol', '🍺 אלכוהול']] as [FoodCat, string][]).map(([c, l]) => (
          <button key={c} className={`chip !min-h-[34px] !py-1 !px-3 text-xs ${cat === c ? 'chip-on' : ''}`} aria-pressed={cat === c} onClick={() => setCat(c)}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumField label="קלוריות" value={m.kcal} onChange={(v) => { setM({ ...m, kcal: v }); setSource('manual'); }} />
        <NumField label="חלבון (ג׳)" step={0.1} value={m.p} onChange={(v) => { setM({ ...m, p: v }); setSource('manual'); }} />
        <NumField label="פחמימות (ג׳)" step={0.1} value={m.c} onChange={(v) => { setM({ ...m, c: v }); setSource('manual'); }} />
        <NumField label="שומן (ג׳)" step={0.1} value={m.f} onChange={(v) => { setM({ ...m, f: v }); setSource('manual'); }} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="text-sm muted">יחידה (לא חובה)</span><input className="field mt-1" placeholder={liquid ? 'למשל: פחית' : 'למשל: חטיף'} value={unitName} onChange={(e) => setUnitName(e.target.value)} /></label>
        <NumField label={liquid ? 'כמה מ״ל ביחידה' : 'משקל היחידה'} suffix={liquid ? 'מ״ל' : 'ג׳'} value={unitG} onChange={setUnitG} />
      </div>
      <button className="btn btn-primary w-full" disabled={!ok} onClick={save}>שמור והמשך</button>
      <button className="btn btn-ghost w-full" onClick={onSearch}>🔎 או חפש לפי שם במאגר</button>
    </div>
  );
}

/** Supermarket products (exact brand and kind) come right after the few best general matches, not after all of them. */
const SHOP_AFTER = 4;

export function AddFood({ open, onClose, date, meal: initialMeal, startMode, startQuery, onLogged }: { open: boolean; onClose: () => void; date: string; meal: MealId; startMode?: Mode; startQuery?: string; onLogged?: (e: FoodEntry) => Promise<string> }) {
  const [meal, setMeal] = useState<MealId>(initialMeal);
  const [when, setWhen] = useState<string | null>(null);
  const { wake } = getDayClock();
  // eaten when: the chosen time; otherwise now (today) or the meal's usual time (a past day)
  const stamp = () => (when ? atOn(date, when) : date === nutritionDay() ? Date.now() : atOn(date, typicalTime(meal, wake)));
  const onTime = (t: string | null) => {
    const before = stamp();
    const next = t ? atOn(date, t) : Date.now();
    setWhen(t);
    // the meal follows the time, unless the user already chose a different meal than the clock would
    const { sleep } = getDayClock();
    if (meal === mealAt(before, wake, sleep)) setMeal(mealAt(next, wake, sleep));
  };
  const whenRow = <WhenRow stamp={stamp()} custom={!!when} onTime={onTime} />;
  /** Log, then let the screen answer with timing feedback ("protein before sleep ✓"). */
  const log = async (e: Omit<FoodEntry, 'id' | 'at'>) => {
    const entry = await addEntry({ ...e, at: stamp() });
    return onLogged ? onLogged(entry).catch(() => '') : Promise.resolve('');
  };
  const [mode, setMode] = useState<Mode>('search');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<FoodCat | null>(null);
  const [added, setAdded] = useState('');
  const [picked, setPicked] = useState<FoodItem | null>(null);
  const [estimate, setEstimate] = useState('');
  const [shop, setShop] = useState<CatalogHit[]>([]);
  const [shopAll, setShopAll] = useState(false);
  const [draft, setDraft] = useState<Partial<FoodItem> | undefined>();
  const [busy, setBusy] = useState('');
  const foods = useAllFoods();
  const recent = useLiveQuery(async () => {
    const all = await db.food.orderBy('date').reverse().limit(200).toArray();
    const seen = new Set<string>();
    return all.sort((a, b) => b.at - a.at).filter((e) => (seen.has(e.name) ? false : (seen.add(e.name), true))).slice(0, 25);
  }, []) ?? [];
  const saved = useLiveQuery(() => db.savedMeals.toArray(), []) ?? [];
  // how often each food was logged lately: what you eat most floats to the top of the search
  const freq = useLiveQuery(async () => {
    const m = new Map<string, number>();
    (await db.food.orderBy('date').reverse().limit(600).toArray()).forEach((e) => { if (e.foodId) m.set(e.foodId, (m.get(e.foodId) ?? 0) + 1); });
    return m;
  }, []);

  useEffect(() => {
    const term = q.trim();
    setShop([]); // never show the previous word's products under a new search
    if (mode !== 'search' || term.length < 2 || !navigator.onLine) return;
    const ac = new AbortController();
    const t = window.setTimeout(() => { catalogSearch(term, ac.signal).then((rows) => { setShop(rows); setShopAll(false); }).catch(() => {}); }, 350);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q, mode]);
  useEffect(() => { if (open) { setMeal(initialMeal); setWhen(null); setMode(startMode ?? 'search'); setPicked(null); setQ(startQuery ?? ''); setCat(null); setAdded(''); setBusy(''); } }, [open, initialMeal, startMode, startQuery]);

  const results = useMemo(() => {
    if (q.trim() || cat) return searchFoods(foods, q, { freq, cat, limit: 80 });
    const order = CAT_ORDER[meal];
    const used = (x: FoodItem) => freq?.get(x.id) ?? 0;
    return [...foods].sort((a, b) => used(b) - used(a) || order.indexOf(a.cat) - order.indexOf(b.cat)).slice(0, 60);
  }, [foods, q, cat, meal, freq]);

  const add = async (food: FoodItem, grams: number, more = false, amt?: string) => {
    const fb = await log({ date, meal, name: food.he, grams, macros: portion(food.per100, grams), foodId: food.id, ...(amt ? { amt } : {}), alc: food.alc ? Math.round(food.alc * grams) / 100 : undefined });
    if (amt) track('piece-log');
    if (!more) { onClose(); return; }
    setPicked(null); setQ(''); setAdded(`${food.he} נוסף ✓ ${fb || '— מה עוד?'}`);
  };

  const [draftSrc, setDraftSrc] = useState<ShareSource | undefined>();
  const toCustom = (d: Partial<FoodItem>, msg: string, src?: ShareSource) => { setDraft(d); setDraftSrc(src); setMode('custom'); setBusy(msg); };
  /** A product we know by name only (supermarket price files / OFF): the AI fills its usual values and we go straight to the amount. */
  const fillByName = async (h: CatalogHit): Promise<boolean> => {
    const ready = fromCatalog(h);
    if (ready) { const f = withEggUnit(ready); await db.myFoods.put(f); setBusy(''); setEstimate(''); setPicked(f); return true; }
    setBusy(`מצאתי: ${h.name}. משלים ערכים…`);
    try {
      const r = await analyzeByName(h.name, h.code); // brand left out: chains often list the distributor, not the maker
      if (r.notProduct || (!(r.per100.kcal > 0) && !r.liquid)) { setBusy(''); return false; }
      const size = h.size && h.size > 0 ? h.size : r.size;
      const f = withEggUnit({
        id: `com-${h.code}`, he: h.name, cat: catFromName(h.name, r.liquid), src: 'community', barcode: h.code, per100: r.per100,
        unit: size > 0 ? { he: r.liquid ? (size <= 355 ? 'פחית / בקבוק קטן' : 'בקבוק') : 'אריזה', g: size } : undefined,
      } as FoodItem);
      await db.myFoods.put(f);
      void shareProduct(f, r.source === 'known' ? 'known' : 'guess');
      setBusy(''); setEstimate(f.id); setPicked(f);
      return true;
    } catch { setBusy(''); return false; }
  };
  const onCode = async (code: string) => {
    const mine = await db.myFoods.where('barcode').equals(code).first();
    if (mine) {
      setPicked(withEggUnit(mine));
      // saved on this phone before anyone counted its units: ask once, in the background, whether somebody has since
      if (!mine.piece && navigator.onLine) void sharedLookup(code).then(async (r) => {
        const piece = r?.food?.piece;
        if (!piece) return;
        await db.myFoods.update(mine.id, { piece });
        setPicked((p) => (p && p.id === mine.id && !p.piece ? { ...p, piece } : p));
      });
      return;
    }
    setBusy('מחפש את המוצר…');
    if (!navigator.onLine) { toCustom({ barcode: code, src: 'custom' }, 'אין חיבור לאינטרנט — אפשר להוסיף ידנית מהתווית.'); return; }
    // 1. the shared database — products other people already taught
    const shared = await sharedLookup(code);
    if (shared?.food) { track('scan-shared'); const f = withEggUnit(shared.food); await db.myFoods.put(f); setBusy(''); setPicked(f); return; }
    // 2. Open Food Facts — real label values when it has them
    let off: Awaited<ReturnType<typeof lookupBarcode>> = null;
    try { off = await lookupBarcode(code); } catch { /* offline or slow — fall through */ }
    if (off?.complete) { track('scan-off'); const f = withEggUnit(shared?.catalog ? { ...off.food, he: shared.catalog.name } : off.food); await db.myFoods.put(f); void shareProduct(f, 'known'); setBusy(''); setPicked(f); return; }
    // 3. the chains' price files know the name → the AI fills this product's usual values, straight to the amount
    if (shared?.catalog) { track('scan-catalog'); if (await fillByName(shared.catalog)) return; }
    // 4. known by name but without values → ask the AI for this product's usual label values
    if (off && hasRealName(off.food)) {
      track('scan-ai');
      if (await fillByName({ code, name: off.food.he, size: off.food.unit?.g ?? 0 })) return;
      toCustom({ ...off.food, src: 'custom' }, `מצאתי: ${off.food.he}, אבל בלי ערכים תזונתיים. צלם את טבלת הערכים ואמלא לבד.`);
      return;
    }
    track('scan-unknown', code);
    toCustom({ barcode: code, src: 'custom' }, 'הברקוד נקרא ✓ אבל המוצר עוד לא מוכר. צלם אותו (או את טבלת הערכים) ואמלא לבד — ומעכשיו הוא יזוהה בסריקה, גם אצל אחרים.');
  };

  const title = `הוסף ל${MEALS.find((m) => m.id === meal)?.he}`;

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {picked ? <Amount key={`${picked.id}:${picked.piece?.g ?? ''}`} food={picked} meal={meal} onMeal={setMeal} when={whenRow} onBack={() => { setPicked(null); setEstimate(''); }} onAdd={(g, more, amt) => add(picked, g, more, amt)}
        estimate={estimate === picked.id} onExact={() => { const f = picked; setPicked(null); setEstimate(''); toCustom({ ...f, src: 'custom' }, 'צלם את טבלת הערכים שעל האריזה — ואעדכן את המוצר לכולם.', 'label'); }} /> : (
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="לאיזו ארוחה">
            {MEALS.map((m) => (
              <button key={m.id} className={`chip shrink-0 !min-h-[36px] !py-1 !px-3 text-sm ${meal === m.id ? 'chip-on' : ''}`} aria-pressed={meal === m.id} onClick={() => setMeal(m.id)}>{m.icon} {m.he}</button>
            ))}
          </div>
          {whenRow}
          {mode !== 'scan' && (
            <button className="w-full rounded-2xl p-3 flex items-center gap-3 text-right" style={{ background: '#FF6B4A', color: '#fff' }} onClick={() => { setMode('scan'); setBusy(''); setDraft(undefined); }}>
              <span className="w-11 h-11 rounded-xl grid place-items-center shrink-0" style={{ background: 'rgba(255,255,255,.2)' }} aria-hidden><ScanBarcode size={24} /></span>
              <span className="flex-1"><b className="text-lg block leading-tight">סרוק ברקוד</b><span className="text-sm opacity-90">הכי מהיר — הערכים נכנסים לבד</span></span>
            </button>
          )}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {([['search', '🔎 חיפוש'], ['ideas', '🍽️ ארוחות'], ['quick', '⚡ מהיר'], ['recent', '🕘 אחרונים'], ['saved', '⭐ ארוחות שמורות'], ['scan', '📷 ברקוד'], ['custom', '✍️ ידני']] as [Mode, string][]).map(([m, l]) => (
              <button key={m} className={`chip shrink-0 !min-h-[40px] !py-1.5 text-sm ${mode === m ? 'chip-on' : ''}`} onClick={() => { setMode(m); setBusy(''); setDraft(undefined); }}>{l}</button>
            ))}
          </div>
          {busy && <p className="text-sm text-amber-300" role="status">{busy}</p>}
          {added && <p className="text-sm font-bold text-emerald-300" role="status">{added}</p>}

          {mode === 'search' && (
            <>
              <div className="relative">
                <Search size={18} className="absolute top-1/2 -translate-y-1/2 right-3 muted" />
                <input className="field !pr-10 !pl-10" placeholder="מה אכלת או שתית? (קפה הפוך, בירה, שקשוקה…)" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" autoFocus />
                {q && <button className="absolute top-1/2 -translate-y-1/2 left-2 muted text-lg px-2" aria-label="נקה חיפוש" onClick={() => setQ('')}>✕</button>}
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="סוג מזון">
                {BROWSE.map((c) => (
                  <button key={c} className={`chip shrink-0 !min-h-[34px] !py-1 !px-3 text-xs ${cat === c ? 'chip-on' : ''}`} aria-pressed={cat === c}
                    onClick={() => setCat(cat === c ? null : c)}>{CAT_HE[c]}</button>
                ))}
              </div>
              {!q.trim() && !cat && recent.length > 0 && (
                <div>
                  <div className="text-xs muted mb-1.5">🕘 שוב אותו דבר? לחיצה אחת ומוסיפים</div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {recent.slice(0, 8).map((e) => (
                      <button key={e.id} className="chip shrink-0 !min-h-[36px] !py-1 !px-3 text-xs" onClick={async () => { const fb = await log({ date, meal, name: e.name, grams: e.grams, macros: e.macros, foodId: e.foodId, alc: e.alc, ...(e.amt ? { amt: e.amt } : {}) }); setAdded(`${e.name} נוסף ✓ ${fb || '— מה עוד?'}`); }}>
                        ＋ {e.name} <span className="muted ltr">{r0(e.macros.kcal)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <ul className="space-y-1.5">
                {results.slice(0, SHOP_AFTER).map((x) => {
                  const u = servings(x)[0];
                  const liq = isLiquid(x);
                  return (
                    <li key={x.id}>
                      <button className="w-full text-right rounded-2xl bg-black/20 px-3 py-2.5" onClick={() => { setAdded(''); setPicked(x); }}>
                        <div className="font-semibold">{x.he} {x.src !== 'usda' && x.src !== 'label' && <span className="text-xs muted">· שלי</span>}</div>
                        <div className="text-xs muted">
                          {u ? <>{u.he} (<span className="ltr">{u.g}</span> {liq ? 'מ״ל' : 'ג׳'}): <b className="text-amber-300 ltr">{r0(portion(x.per100, u.g).kcal)}</b> קק״ל</>
                            : <>ל-100 {liq ? 'מ״ל' : 'ג׳'}: <b className="text-amber-300 ltr">{x.per100.kcal}</b> קק״ל</>}
                          {' · '}חלבון <span className="ltr">{r1(u ? portion(x.per100, u.g).p : x.per100.p)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
                {shop.length > 0 && (
                  <li className="pt-1 pb-1"><div className="text-xs muted mb-1.5">🛒 מוצרים מהסופר — בחר את המותג והסוג המדויק</div>
                    <ul className="space-y-1.5">
                      {shop.slice(0, shopAll ? 30 : 10).map((h) => (
                        <li key={h.code}>
                          <button className="w-full text-right rounded-2xl bg-black/20 px-3 py-2.5" onClick={async () => { setAdded(''); track('search-catalog'); if (!(await fillByName(h))) toCustom({ he: h.name, barcode: h.code, src: 'custom' }, 'לא הצלחתי להשלים ערכים — צלם את טבלת הערכים ואמלא לבד.'); }}>
                            <div className="font-semibold">{h.name}</div>
                            <div className="text-xs muted">{h.per100 ? <>ל-100: <b className="text-amber-300 ltr">{h.per100.kcal}</b> קק״ל · חלבון <span className="ltr">{h.per100.p}</span></> : <>הערכים יושלמו אוטומטית</>}</div>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {shop.length > 10 && !shopAll && <button className="w-full mt-1.5 text-sm underline text-amber-500 min-h-[40px]" onClick={() => setShopAll(true)}>הצג עוד <span className="ltr">{shop.length - 10}</span> מוצרים מהסופר</button>}
                  </li>
                )}
                {results.slice(SHOP_AFTER).map((x) => {
                  const u = servings(x)[0];
                  const liq = isLiquid(x);
                  return (
                    <li key={x.id}>
                      <button className="w-full text-right rounded-2xl bg-black/20 px-3 py-2.5" onClick={() => { setAdded(''); setPicked(x); }}>
                        <div className="font-semibold">{x.he} {x.src !== 'usda' && x.src !== 'label' && <span className="text-xs muted">· שלי</span>}</div>
                        <div className="text-xs muted">
                          {u ? <>{u.he} (<span className="ltr">{u.g}</span> {liq ? 'מ״ל' : 'ג׳'}): <b className="text-amber-300 ltr">{r0(portion(x.per100, u.g).kcal)}</b> קק״ל</>
                            : <>ל-100 {liq ? 'מ״ל' : 'ג׳'}: <b className="text-amber-300 ltr">{x.per100.kcal}</b> קק״ל</>}
                          {' · '}חלבון <span className="ltr">{r1(u ? portion(x.per100, u.g).p : x.per100.p)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
                {!results.length && !shop.length && <li className="muted text-sm p-2">לא מצאתי &quot;{q}&quot;. נסה מילה אחרת, <button className="underline" onClick={() => setMode('scan')}>ברקוד</button>, <button className="underline" onClick={() => setMode('quick')}>מהיר (רק קלוריות)</button> או <button className="underline" onClick={() => { setDraft({ he: q }); setMode('custom'); }}>הוסף ידנית</button>.</li>}
              </ul>
            </>
          )}

          {mode === 'ideas' && (
            <MealIdeas slot={IDEA_FOR[meal]} onAdd={async (idea) => {
              for (const [fid, g] of idea.items) { const f = FOOD_BY_ID[fid]; await log({ date, meal, name: f.he, grams: g, macros: portion(f.per100, g), foodId: fid }); }
              onClose();
            }} />
          )}

          {mode === 'recent' && (
            <ul className="space-y-1.5">
              {!recent.length && <li className="muted text-sm">עוד לא הוספת מזונות.</li>}
              {recent.map((e) => (
                <li key={e.id}>
                  <button className="w-full text-right rounded-2xl bg-black/20 px-3 py-2.5" onClick={async () => { await log({ date, meal, name: e.name, grams: e.grams, macros: e.macros, foodId: e.foodId, alc: e.alc }); onClose(); }}>
                    <div className="font-semibold">{e.name} {e.grams > 0 && <span className="muted text-xs">· {e.amt ? `${e.amt} · ` : ''}<span className="ltr">{r0(e.grams)}</span> ג׳</span>}</div>
                    <MacroLine {...e.macros} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {mode === 'saved' && (
            <ul className="space-y-1.5">
              {!saved.length && <li className="muted text-sm">אין עדיין ארוחות שמורות. במסך התזונה לחץ ⭐ ליד ארוחה כדי לשמור אותה.</li>}
              {saved.map((s) => {
                const tot = s.items.reduce((a, i) => a + i.macros.kcal, 0);
                const pro = s.items.reduce((a, i) => a + i.macros.p, 0);
                return (
                  <li key={s.id} className="flex gap-2">
                    <button className="flex-1 text-right rounded-2xl bg-black/20 px-3 py-2.5" onClick={async () => {
                      for (const i of s.items) await log({ date, meal, ...i });
                      onClose();
                    }}>
                      <div className="font-semibold">{s.name}</div>
                      <div className="text-xs muted">{s.items.map((i) => i.name).join(' + ')} · <b className="text-amber-300 ltr">{r0(tot)}</b> קק״ל · חלבון <span className="ltr">{r0(pro)}</span></div>
                    </button>
                    <button className="btn btn-ghost !min-h-0 !p-2" aria-label={`מחק את ${s.name}`} onClick={() => db.savedMeals.delete(s.id)}><Trash2 size={16} /></button>
                  </li>
                );
              })}
            </ul>
          )}

          {mode === 'quick' && <QuickAdd onAdd={async (name, macros) => { await log({ date, meal, name, grams: 0, macros }); onClose(); }} />}
          {mode === 'scan' && <Scanner onCode={onCode} onNoCode={() => { setDraft({}); setBusy(''); setMode('custom'); }} />}
          {mode === 'custom' && <CustomFood key={JSON.stringify(draft ?? {})} initial={draft} initialSource={draftSrc} onSaved={(f) => { setBusy(''); setPicked(f); }} onSearch={() => { setBusy(''); setMode('search'); }} />}
        </div>
      )}
    </Sheet>
  );
}
