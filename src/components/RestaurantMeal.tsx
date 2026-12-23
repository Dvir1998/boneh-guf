import { Camera, Link2, Minus, Plus, QrCode, Search, Utensils, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chips, Sheet } from './ui';
import { PlateReview } from './PlateReview';
import { getMeta, setMeta } from '../data/db';
import { track } from '../lib/analytics';
import { aiLeftText, foodAIStatus, photoToJpeg, useAiLeft, type PlateResult } from '../lib/foodAI';
import { readQrFromPhoto } from '../lib/barcode';
import {
  analyzeOrder, findMenus, loadMenu, menuLinkFrom, quickItems, readMenuLink, readMenuPhotos, recentMenus, rememberMenu, sections, viewDishes,
  type Dish, type Menu, type MenuHit, type Picked, type Sort,
} from '../lib/menu';
import { norm } from '../lib/foodSearch';

type Step = 'start' | 'menu' | 'review';
const r0 = (n: number) => Math.round(n);
const EMPTY: Menu = { name: '', cuisine: '', dishes: [] };

/** "I ate at a restaurant": menu (photo / QR / shared) → pick what you ordered + say the rest → editable estimate → diary. */
export function RestaurantMeal({ date }: { date: string }) {
  const aiLeft = useAiLeft();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('start');
  const [consent, setConsent] = useState<boolean | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [menu, setMenu] = useState<Menu>(EMPTY);
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<MenuHit[]>([]);
  const [link, setLink] = useState('');
  const [mq, setMq] = useState('');
  const [section, setSection] = useState('');
  const [sort, setSort] = useState<Sort>('menu');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [plate, setPlate] = useState<{ b64: string; url: string } | null>(null);
  const [res, setRes] = useState<PlateResult | null>(null);
  const [resKey, setResKey] = useState(0);
  const [fromMenuOnly, setFromMenuOnly] = useState(false);
  const menuIn = useRef<HTMLInputElement>(null);
  const qrIn = useRef<HTMLInputElement>(null);
  const plateIn = useRef<HTMLInputElement>(null);
  const recents = useMemo(() => (open ? recentMenus() : []), [open, step]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { getMeta<boolean>('aiConsent').then((v) => setConsent(!!v)); }, []);
  // shared menus by restaurant name, as the person types (debounced; nothing is sent under 2 letters)
  useEffect(() => {
    if (step !== 'start' || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => { findMenus(q).then(setHits); }, 350);
    return () => clearTimeout(t);
  }, [q, step]);

  const start = () => {
    setOpen(true); setStep('start'); setErr(''); setBusy(''); setMenu(EMPTY); setName(''); setQ(''); setLink(''); setMq(''); setSection(''); setSort('menu');
    setQty({}); setNote(''); setPlate(null); setRes(null); setFromMenuOnly(false);
    track('resto-open');
    foodAIStatus();
  };
  const okConsent = () => { setConsent(true); setMeta('aiConsent', true); };

  const showMenu = (m: Menu, how: 'new' | 'shared' | 'local') => {
    setMenu(m); setName(m.name || name || q.trim()); setStep('menu'); setErr('');
    if (m.dishes.length) rememberMenu({ ...m, name: m.name || name || q.trim() });
    if (how === 'new') track('resto-menu');
  };
  const run = async (label: string, fn: () => Promise<void>) => {
    setErr(''); setBusy(label);
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש — נסו שוב.'); }
    setBusy('');
  };

  // menu photos: up to 3 pages (or screenshots of the menu site). Bigger than plate photos — small print must stay readable.
  const onMenuPhotos = (files: FileList) => run('קורא את התפריט… (עד חצי דקה)', async () => {
    const list = [...files].slice(0, 3);
    const imgs = await Promise.all(list.map((f) => photoToJpeg(f, 1600).then((x) => x.b64)));
    const m = await readMenuPhotos(imgs, name || q.trim());
    if (m.notMenu) throw new Error('לא זיהיתי תפריט בתמונה. צלמו את דף התפריט ישר, באור טוב, כשהטקסט חד.');
    // more pages of a menu that is already open are added to it
    const merged = step === 'menu' && menu.dishes.length ? mergeLocal(menu, m) : m;
    showMenu(merged, 'new');
  });
  const onQr = (f: File) => run('קורא את קוד ה־QR…', async () => {
    const raw = await readQrFromPhoto(f).catch(() => null);
    if (!raw) throw new Error('לא מצאתי קוד QR בתמונה. צלמו אותו מקרוב, שימלא את רוב התמונה.');
    const url = menuLinkFrom(raw);
    if (!url) throw new Error('הקוד הזה לא מוביל לאתר. צלמו את התפריט עצמו במקום.');
    setLink(url);
    await openLink(url);
  });
  const openLink = async (url: string) => {
    setBusy('פותח את התפריט מהאתר… (עד חצי דקה)');
    const m = await readMenuLink(url);
    if (m.notMenu || !m.dishes.length) throw new Error('באתר הזה לא מצאתי תפריט. צלמו מסך של התפריט באתר והעלו אותו.');
    showMenu(m, m.cached ? 'shared' : 'new');
  };
  const onLink = () => run('פותח את התפריט מהאתר…', async () => {
    const url = menuLinkFrom(link);
    if (!url) throw new Error('זה לא נראה כמו קישור. הדביקו את כל הכתובת, למשל https://…');
    await openLink(url);
  });
  const openShared = (h: MenuHit) => run('טוען את התפריט…', async () => {
    const m = await loadMenu(h.k);
    if (!m?.dishes.length) throw new Error('לא הצלחתי לטעון את התפריט הזה. צלמו אותו במקום.');
    showMenu({ ...m, cached: true }, 'shared');
  });
  const onPlate = (f: File) => run('מכין את התמונה…', async () => { setPlate(await photoToJpeg(f)); });

  const picked: Picked[] = menu.dishes.filter((d) => (qty[d.name] ?? 0) > 0).map((d) => ({ dish: d, qty: qty[d.name] }));
  const quick = quickItems(picked);
  const quickKcal = quick.reduce((a, x) => a + x.kcal, 0);
  const canAsk = picked.length > 0 || note.trim().length >= 3;

  const ask = (extra = '') => run('מחשב את הארוחה… (כמה שניות)', async () => {
    const r = await analyzeOrder({ restaurant: name, picked, note: [note.trim(), extra].filter(Boolean).join('. '), image: plate?.b64 });
    if (r.notFood || !r.items.length) throw new Error('לא הצלחתי להבין מה אכלתם. כתבו את זה במילים פשוטות, למשל: "שניצל עם צ\'יפס וקולה".');
    track('resto-ai');
    setRes(r); setResKey((k) => k + 1); setFromMenuOnly(false); setStep('review');
  });
  const fromMenu = () => {
    setRes({ notFood: false, dish: picked.map((x) => x.dish.name).join(' + ').slice(0, 60), items: quick, questions: [], note: '' });
    setResKey((k) => k + 1); setFromMenuOnly(true); setStep('review');
  };

  const sec = sections(menu.dishes);
  const shown = viewDishes(menu.dishes, mq, section, sort);
  const localHits = q.trim() ? recents.filter((m) => norm(m.name).includes(norm(q))) : recents;
  const title = step === 'start' ? '🍽️ אכלתי במסעדה' : step === 'menu' ? `🍽️ ${name || 'מה הזמנת?'}` : `🍽️ ${res?.dish || name || 'הארוחה'}`;

  return (
    <>
      <button className="card w-full p-3.5 text-right flex items-center gap-3" onClick={start}>
        <span className="w-11 h-11 rounded-2xl grid place-items-center shrink-0 text-white" style={{ background: 'linear-gradient(135deg,#7C5CFF,#FF6B9A)' }} aria-hidden><Utensils size={22} /></span>
        <span className="flex-1"><b>אכלתי במסעדה</b><br /><span className="text-sm muted">מצלמים את התפריט או סורקים את ה־QR, בוחרים מה הזמנתם — והאפליקציה מחשבת</span></span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        {busy && <p className="text-center font-bold py-3" role="status">{busy}</p>}
        {err && <p className="text-amber-300 mb-3" role="alert">{err}</p>}

        {step === 'start' && !busy && (
          <div className="space-y-3">
            {!consent && (
              <div className="rounded-2xl well p-3 text-sm space-y-1.5">
                <p>התפריט (או מה שתכתבו) נשלח לניתוח במודל AI של Google ‏(Gemini). תפריטים הם מידע ציבורי, ולכן תפריט שקראנו נשמר אצלנו בשם המסעדה — כדי שהבא בתור לא יצטרך לצלם שוב. שום דבר לא נשמר בשמכם.</p>
                <p className="muted">זו הערכה: מסעדות כמעט לא מפרסמות ערכים, ולכן הדיוק תלוי בפרטים שתכתבו.</p>
                <button className="btn btn-primary w-full" onClick={okConsent}>הבנתי</button>
              </div>
            )}
            {consent && (
              <>
                <label className="block">
                  <span className="text-sm muted">באיזו מסעדה אתם?</span>
                  <div className="relative mt-1">
                    <input className="field !pr-9" value={q} onChange={(e) => { setQ(e.target.value); setName(e.target.value); }} placeholder="שם המסעדה (לא חובה)" maxLength={50} />
                    <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 muted" aria-hidden />
                  </div>
                </label>
                {(localHits.length > 0 || hits.length > 0) && (
                  <div className="space-y-1.5">
                    {localHits.slice(0, 4).map((m) => (
                      <button key={`l-${m.key || m.name}`} className="w-full rounded-2xl well p-2.5 text-right flex items-center gap-2" onClick={() => showMenu(m, 'local')}>
                        <span className="flex-1 min-w-0 truncate"><b>{m.name || 'תפריט'}</b> <span className="text-xs muted">· היה כאן לאחרונה · {m.dishes.length} מנות</span></span>
                      </button>
                    ))}
                    {hits.filter((h) => !localHits.some((m) => m.key === h.k)).slice(0, 5).map((h) => (
                      <button key={h.k} className="w-full rounded-2xl well p-2.5 text-right flex items-center gap-2" onClick={() => openShared(h)}>
                        <span className="flex-1 min-w-0 truncate"><b>{h.name}</b> <span className="text-xs muted">· תפריט מוכן · {h.n} מנות</span></span>
                        <span className="text-xs text-emerald-300 shrink-0">בחינם</span>
                      </button>
                    ))}
                  </div>
                )}

                <button className="btn btn-primary w-full !justify-start gap-3" onClick={() => menuIn.current?.click()} disabled={aiLeft <= 0}>
                  <Camera size={20} /> <span className="text-right"><b>צלמו את התפריט</b><br /><span className="text-xs font-normal opacity-90">עד 3 עמודים, או צילומי מסך מאתר התפריט</span></span>
                </button>
                <button className="btn btn-ghost w-full !justify-start gap-3" onClick={() => qrIn.current?.click()} disabled={aiLeft <= 0}>
                  <QrCode size={20} /> <span className="text-right"><b>צלמו את ה־QR שעל השולחן</b><br /><span className="text-xs muted font-normal">נפתח את התפריט מהאתר שלהם</span></span>
                </button>
                <div className="flex gap-2">
                  <input className="field flex-1 ltr" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="או הדביקו קישור לתפריט" aria-label="קישור לתפריט" />
                  <button className="btn btn-ghost shrink-0" onClick={onLink} disabled={!link.trim() || aiLeft <= 0} aria-label="פתח את הקישור"><Link2 size={18} /></button>
                </div>
                <button className="w-full text-right text-sm py-2" onClick={() => { setMenu(EMPTY); setName(q.trim()); setStep('menu'); }}>
                  ✍️ <b>אין תפריט?</b> <span className="muted">פשוט כתבו מה אכלתם</span>
                </button>
                <p className={`text-xs ${aiLeft ? 'muted' : 'text-amber-300'}`}>🤖 {aiLeftText(aiLeft)} · תפריט שכבר נקרא לא נספר</p>
              </>
            )}
          </div>
        )}

        {step === 'menu' && !busy && (
          <div className="space-y-3">
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="שם המסעדה" maxLength={50} aria-label="שם המסעדה" />
            {menu.dishes.length > 0 ? (
              <>
                <p className="text-xs muted">{menu.dishes.length} מנות{menu.cuisine ? ` · ${menu.cuisine}` : ''}{menu.cached ? ' · תפריט שמישהו כבר קרא — לא עלה לכם צילום 🎉' : ''}. בחרו מה הזמנתם:</p>
                <input className="field" value={mq} onChange={(e) => setMq(e.target.value)} placeholder="חיפוש בתפריט…" aria-label="חיפוש בתפריט" />
                <Chips value={sort} onChange={setSort} options={[{ v: 'menu', l: 'לפי התפריט' }, { v: 'protein', l: '💪 הכי חלבוני' }, { v: 'light', l: '🪶 הכי קליל' }]} />
                {sec.length > 1 && (
                  <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
                    <button className={`chip shrink-0 ${!section ? 'chip-on' : ''}`} onClick={() => setSection('')}>הכול</button>
                    {sec.map((x) => <button key={x} className={`chip shrink-0 ${section === x ? 'chip-on' : ''}`} onClick={() => setSection(section === x ? '' : x)}>{x}</button>)}
                  </div>
                )}
                <ul className="space-y-1.5">
                  {shown.slice(0, 80).map((d) => <DishRow key={d.name} d={d} n={qty[d.name] ?? 0} set={(v) => setQty((o) => ({ ...o, [d.name]: Math.max(0, Math.min(6, v)) }))} />)}
                  {!shown.length && <li className="text-sm muted text-center py-3">לא מצאתי במנות. אפשר לכתוב את זה למטה במילים.</li>}
                </ul>
                <button className="text-sm muted underline" onClick={() => menuIn.current?.click()} disabled={aiLeft <= 0}>חסר עמוד? צלמו עוד עמוד מהתפריט</button>
              </>
            ) : (
              <p className="text-sm muted">כתבו מה אכלתם, כמה שיותר מדויק — מנה, תוספות, שתייה, וכמה אכלתם מזה.</p>
            )}

            <label className="block">
              <span className="font-bold text-sm">{menu.dishes.length ? 'עוד משהו? תוספות, שתייה, שינויים' : 'מה אכלתם?'}</span>
              <textarea className="field mt-1.5 !min-h-[70px]" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder={menu.dishes.length ? 'למשל: עם צ\'יפס וקולה זירו, בלי רוטב, אכלתי חצי' : 'למשל: המבורגר 250 גרם בלחמנייה, צ\'יפס, קולה זירו'} />
            </label>

            {plate ? (
              <div className="flex items-center gap-2 rounded-2xl well p-2">
                <img src={plate.url} alt="המנה שהגיעה" className="w-14 h-14 rounded-xl object-cover" />
                <span className="flex-1 text-sm">צילום המנה יעזור לדייק כמויות</span>
                <button className="p-1.5 muted" aria-label="הסר את צילום המנה" onClick={() => setPlate(null)}><X size={16} /></button>
              </div>
            ) : (
              <button className="w-full text-right text-sm" onClick={() => plateIn.current?.click()}>📸 <b>המנה כבר הגיעה?</b> <span className="muted">צלמו אותה — זה מדייק את הכמויות</span></button>
            )}

            <div className="sticky bottom-0 pt-2 pb-1 space-y-2" style={{ background: 'var(--card-solid)' }}>
              {picked.length > 0 && <p className="text-xs muted text-center">בחרתם {picked.reduce((a, x) => a + x.qty, 0)} מנות · לפי התפריט בערך <span className="ltr">{r0(quickKcal)}</span> קק״ל</p>}
              <button className="btn btn-primary w-full text-lg" disabled={!canAsk || aiLeft <= 0} onClick={() => ask()}>חשב את הארוחה</button>
            </div>
            {picked.length > 0 && <button className="btn btn-ghost w-full" onClick={fromMenu}>הוסף לפי ההערכה מהתפריט (בלי AI, חינם)</button>}
            <button className="text-sm muted underline w-full min-h-[36px]" onClick={() => setStep('start')}>תפריט אחר</button>
          </div>
        )}

        {step === 'review' && res && (
          <div className="space-y-3">
            <PlateReview key={resKey} res={res} date={date} prefix="🍽️" busy={!!busy}
              onReanalyze={(h) => ask(h)} fixLabel="מה לא נכון?" fixPlaceholder="למשל: הצ'יפס היה בטטה, השתייה הייתה רגילה ולא זירו" fixInvite="כתבו מה לא נכון ואחשב מחדש"
              onRetake={() => setStep('menu')} retakeLabel="חזרה לתפריט"
              footnote={fromMenuOnly ? 'לפי ההערכה מהתפריט בלבד. "חשב את הארוחה" מוסיף את מה שכתבתם (תוספות, שתייה, כמויות).' : 'מסעדות מגישות מנות גדולות ושמנות מבבית — ההערכה כבר לוקחת את זה בחשבון.'}
              onSaved={() => { track('resto-log'); setOpen(false); }} />
          </div>
        )}
      </Sheet>

      <input ref={menuIn} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = e.target.files; if (f?.length) onMenuPhotos(f); e.target.value = ''; }} />
      <input ref={qrIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onQr(f); e.target.value = ''; }} />
      <input ref={plateIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onPlate(f); e.target.value = ''; }} />
    </>
  );
}

function DishRow({ d, n, set }: { d: Dish; n: number; set: (v: number) => void }) {
  return (
    <li className={`rounded-2xl well px-3 py-2 flex items-center gap-2 ${n ? 'ring-2 ring-emerald-400/60' : ''}`}>
      <button className="flex-1 min-w-0 text-right" onClick={() => set(n ? n : 1)} aria-label={`הזמנתי ${d.name}`}>
        <div className="font-semibold leading-tight">{d.name}{d.price > 0 && <span className="muted font-normal text-xs"> · ₪<span className="ltr">{r0(d.price)}</span></span>}</div>
        {d.desc && <div className="text-xs muted line-clamp-2">{d.desc}</div>}
        {d.kcal > 0 && (
          <div className="text-xs mt-0.5">
            <span className={d.stated ? 'text-emerald-300' : 'muted'}>{d.stated ? 'מוצהר בתפריט: ' : '~'}<span className="ltr">{d.kcal}</span> קק״ל · חלבון <span className="ltr">{r0(d.p)}</span> ג׳</span>
          </div>
        )}
      </button>
      {n > 0 ? (
        <div className="flex items-center gap-1 shrink-0">
          <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`פחות ${d.name}`} onClick={() => set(n - 1)}><Minus size={16} /></button>
          <b className="w-5 text-center ltr">{n}</b>
          <button className="btn btn-ghost !min-h-[36px] !p-1.5" aria-label={`עוד ${d.name}`} onClick={() => set(n + 1)}><Plus size={16} /></button>
        </div>
      ) : (
        <button className="btn btn-ghost !min-h-[36px] !p-1.5 shrink-0" aria-label={`הוסף ${d.name}`} onClick={() => set(1)}><Plus size={16} /></button>
      )}
    </li>
  );
}

/** Another page photographed into a menu that is already open: dishes by name, newer read wins. */
function mergeLocal(a: Menu, b: Menu): Menu {
  const by = new Map(a.dishes.map((d) => [d.name, d]));
  for (const d of b.dishes) by.set(d.name, d);
  return { ...a, name: a.name || b.name, cuisine: a.cuisine || b.cuisine, dishes: [...by.values()], key: b.key || a.key, cached: false };
}
