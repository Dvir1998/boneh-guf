import { forceUpdate, newerVersion } from '../lib/update';
import { ArrowRight, Download, Share2, Upload } from 'lucide-react';
import { canShareFile, isPersisted, makeBackup, restoreBackup } from '../lib/backupFile';
import { IosInstallCard } from '../components/PhoneMove';
import { useEffect, useRef, useState } from 'react';
import { ExplainerButton, ExplainerPlayer } from '../components/Explainer';
import { DumbbellEditor } from '../components/DumbbellEditor';
import { Chips, NumField, Sheet } from '../components/ui';
import { EQUIP_HE } from '../content/muscles';
import type { Equip } from '../content/types';
import { db, getMeta } from '../data/db';
import type { Profile } from '../engine/model';
import { fmtDate, useApp } from '../lib/store';
import { useInstall } from '../lib/install';
import { targetsFor } from '../lib/nutri';
import { ReminderSettings } from '../components/ReminderSettings';
import { Credits } from '../components/Credits';
import { Avatar, AvatarPicker } from '../components/Avatar';
import { BodyFields, EnergyExplain, GoalFields } from '../components/GoalFields';
import { CloudBackupCard, RestoreWithCode } from '../components/CloudBackup';
import { aiLeftText, DAILY_LIMIT, useAiLeft } from '../lib/foodAI';
import { GYM_EQUIP, HOME_EQUIP } from './Onboarding';
import { GYMS, GYM_PHOTOS, MACHINES } from '../content/gyms';
import type { MachineId } from '../content/types';
import { applyGym } from '../lib/gym';
import { THEME_LABEL, useTheme, type ThemeMode } from '../lib/theme';
import { COACH_IDS, COACHES, coachOf, poseSrc } from '../lib/coach';
import { previewVoice } from '../lib/voice';

export function Settings() {
  const { profile, saveProfile, setTab, reload } = useApp();
  const [p, setP] = useState<Profile | null>(profile);
  const [msg, setMsg] = useState('');
  const [explainer, setExplainer] = useState(false);
  const [lastBackup, setLastBackup] = useState<number | null>(null);
  const [reset, setReset] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const install = useInstall();
  const theme = useTheme();
  const [avatarOpen, setAvatarOpen] = useState(false);

  const [persisted, setPersisted] = useState(false);
  useEffect(() => { getMeta<number>('lastBackup').then(setLastBackup); isPersisted().then(setPersisted); }, []);
  if (!p) return null;

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v });
  const toggle = (k: 'homeEquip' | 'gymEquip', q: Equip) => set(k, p[k].includes(q) ? p[k].filter((x) => x !== q) : [...p[k], q]);
  const dirty = JSON.stringify(p) !== JSON.stringify(profile);

  const doExport = async (share: boolean) => {
    try {
      const how = await makeBackup(share);
      if (!how) return;
      setLastBackup(Date.now());
      setMsg(how === 'shared' ? '✅ הגיבוי נשלח. ודא שבחרת דרייב/וואטסאפ לעצמך.' : '✅ הגיבוי ירד לתיקיית ההורדות. העבר אותו גם לדרייב או לוואטסאפ לעצמך — אם הטלפון ילך לאיבוד, ההורדות הולכות איתו.');
    } catch { setMsg('❌ הגיבוי לא הצליח. נסה "הורד קובץ".'); }
  };
  const doImport = async (f: File) => {
    const r = await restoreBackup(f);
    if (r.ok) { await reload(); setMsg(`✅ שוחזרו ${r.count} אימונים`); } else setMsg(`❌ ${r.error} — שום דבר לא השתנה.`);
  };

  const stale = !lastBackup || Date.now() - lastBackup > 7 * 864e5;

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center gap-2">
        <button className="btn btn-ghost !min-h-0 !p-2" onClick={() => setTab('today')} aria-label="חזרה"><ArrowRight size={20} /></button>
        <h1 className="text-2xl font-extrabold">הגדרות</h1>
      </div>
      <ExplainerButton onPlay={() => setExplainer(true)} />
      <button className="btn btn-ghost w-full !min-h-[48px]" onClick={() => setTab('plan')}>🗺️ התהליך שלי</button>
      <ExplainerPlayer open={explainer} onClose={() => setExplainer(false)} />

      <section className="card p-4 space-y-3">
        <div className="section-title">פרופיל</div>
        <div className="flex items-end gap-3">
          <button onClick={() => setAvatarOpen(true)} aria-label="החלף תמונת פרופיל" className="rounded-full relative avatar-btn">
            <Avatar profile={profile ?? p} size={64} ring="var(--cream)" />
            <span className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full grid place-items-center text-xs chip-on" aria-hidden>✎</span>
          </button>
          <label className="block flex-1"><span className="text-sm muted">שם</span><input className="field mt-1" value={p.name} onChange={(e) => set('name', e.target.value)} /></label>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <NumField label="גיל" value={p.age || undefined} onChange={(v) => set('age', v ?? 0)} />
          <NumField label="גובה" suffix="ס״מ" value={p.heightCm} onChange={(v) => set('heightCm', v ?? 0)} />
          <NumField label="משקל" suffix="ק״ג" step={0.1} value={p.weightKg} onChange={(v) => set('weightKg', v ?? 0)} />
        </div>
        <Chips value={p.experience} onChange={(v) => set('experience', v)} options={[{ v: 'beginner', l: 'מתחיל' }, { v: 'intermediate', l: 'בינוני' }, { v: 'advanced', l: 'מתקדם' }]} />
      </section>

      <section className="card p-4 space-y-3">
        <div className="section-title">🎨 מראה</div>
        <Chips label="ערכת צבעים" value={theme.mode} onChange={(m: ThemeMode) => theme.setMode(m)}
          options={(['auto', 'light', 'dark'] as ThemeMode[]).map((m) => ({ v: m, l: THEME_LABEL[m] }))} />
        <p className="text-xs muted">{theme.mode === 'auto' ? 'בהיר ביום, כהה מהשקיעה עד הזריחה. השמיים במסך הבית תמיד זזים עם השעה.' : 'נשמר בטלפון הזה בלבד.'}</p>
        <div className="text-sm muted">המאמן/ת באימון</div>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="בחירת מאמן">
          {COACH_IDS.map((c) => {
            const on = coachOf(p) === c;
            return (
              <button key={c} type="button" aria-pressed={on} onClick={() => { set('coach', c); previewVoice(c); }}
                className={`rounded-2xl p-2 flex items-center gap-2 border-2 text-right ${on ? 'border-amber-400 bg-amber-400/15' : 'border-transparent well'}`}>
                <img src={poseSrc(c, 'encourage')} alt="" className="h-20 w-auto shrink-0" loading="lazy" />
                <span className="min-w-0"><span className="font-extrabold block">{COACHES[c].he}</span><span className="text-xs muted block">{COACHES[c].kind}</span></span>
              </button>
            );
          })}
        </div>
        <p className="text-xs muted" aria-live="polite">{COACHES[coachOf(p)].blurb} לחיצה על מאמן משמיעה את הקול שלו.</p>
      </section>

      <section className="card p-4 space-y-3">
        <div className="section-title">🍽️ מטרה ותזונה</div>
        <GoalFields p={p} set={set} />
        <BodyFields p={p} set={set} />
        <div>
          <div className="text-sm muted mb-1">חלבון לכל ק״ג משקל גוף</div>
          <Chips value={p.proteinPerKg ?? 2} onChange={(v) => set('proteinPerKg', v)} options={[1.6, 1.8, 2, 2.2].map((v) => ({ v, l: <span className="ltr">{v}</span> }))} />
        </div>
        <NumField label="קריאטין ביום" suffix="ג׳" value={p.creatineG ?? 5} onChange={(v) => set('creatineG', v ?? 5)} />
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm muted">קם בערך<input type="time" className="field mt-1 text-center ltr" value={p.wakeAt ?? '07:30'} onChange={(e) => e.target.value && set('wakeAt', e.target.value)} aria-label="שעת קימה" /></label>
          <label className="text-sm muted">הולך לישון<input type="time" className="field mt-1 text-center ltr" value={p.sleepAt ?? '23:30'} onChange={(e) => e.target.value && set('sleepAt', e.target.value)} aria-label="שעת שינה" /></label>
        </div>
        <p className="text-xs muted">משמש לתזמון הארוחות. אוכל אחרי חצות ועד השינה נספר ליום שלפני.</p>
        <p className="text-sm">יעד יומי: <b className="ltr">{targetsFor(p).kcal}</b> קק״ל · <b className="ltr">{targetsFor(p).p}</b> ג׳ חלבון
          {(p.kcalAdjust ?? 0) !== 0 && <> · כולל תיקון של <span className="ltr">{p.kcalAdjust! > 0 ? '+' : ''}{p.kcalAdjust}</span> <button className="underline" onClick={() => set('kcalAdjust', 0)}>אפס</button></>}</p>
        {p.age >= 12 && <EnergyExplain p={p} />}
        <AiUsageLine />
      </section>

      <section className="card p-4 space-y-3">
        <div className="section-title">🏠 ציוד בבית</div>
        <Chips value={p.homeEquip} onChange={(q) => toggle('homeEquip', q)} options={HOME_EQUIP.map((q) => ({ v: q, l: EQUIP_HE[q] }))} />
        {p.homeEquip.includes('dumbbells') && <DumbbellEditor value={p.dumbbells} onChange={(v) => set('dumbbells', v)} />}
      </section>

      <section className="card p-4 space-y-3">
        <div className="section-title">🏋️ חדר הכושר שלי</div>
        <Chips value={p.gymId ?? ''} onChange={(id) => setP(applyGym(p, id))} options={GYMS.map((g) => ({ v: g.id, l: g.he }))} />
        {p.gymMachines ? (
          <>
            <p className="text-sm muted">האימונים בחדר הכושר נבנים רק מהמכשירים המסומנים. נשבר מכשיר או הוסיפו חדש? סמן כאן.</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(MACHINES) as MachineId[]).map((m) => (
                <button key={m} className={`chip !min-h-[38px] !py-1 text-sm ${p.gymMachines!.includes(m) ? 'chip-on' : ''}`} aria-pressed={p.gymMachines!.includes(m)}
                  onClick={() => set('gymMachines', p.gymMachines!.includes(m) ? p.gymMachines!.filter((x) => x !== m) : [...p.gymMachines!, m])}>{MACHINES[m].he}</button>
              ))}
            </div>
            {p.gymId === 'naim' && (
              <div className="grid grid-cols-3 gap-2">
                {GYM_PHOTOS.map((ph) => (
                  <figure key={ph.file}><img src={`./gym/${ph.file}.webp`} alt={ph.he} className="w-full aspect-square object-cover rounded-xl" loading="lazy" /><figcaption className="text-[11px] muted text-center">{ph.he}</figcaption></figure>
                ))}
              </div>
            )}
          </>
        ) : <button className="btn btn-ghost w-full" onClick={() => set('gymMachines', Object.keys(MACHINES) as MachineId[])}>סמן אילו מכונות יש במכון שלי</button>}
        <div className="text-sm muted">ציוד כללי:</div>
        <Chips value={p.gymEquip} onChange={(q) => toggle('gymEquip', q)} options={GYM_EQUIP.map((q) => ({ v: q, l: EQUIP_HE[q] }))} />
      </section>

      <ReminderSettings p={p} set={set} />

      <section className="card p-4 space-y-3">
        <div className="section-title">⏱ זמני מנוחה</div>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="תרגילים מורכבים" suffix="שנ׳" step={15} value={p.restSec.compound} onChange={(v) => set('restSec', { ...p.restSec, compound: v ?? 120 })} />
          <NumField label="תרגילי בידוד" suffix="שנ׳" step={15} value={p.restSec.isolation} onChange={(v) => set('restSec', { ...p.restSec, isolation: v ?? 75 })} />
        </div>
      </section>

      {dirty && <button className="btn btn-primary w-full sticky bottom-24 z-10" onClick={() => saveProfile(p)}>שמור שינויים</button>}

      <section className={`card p-4 space-y-3 ${stale ? '!border-amber-400 border-2' : ''}`}>
        <div className="section-title">💾 גיבוי</div>
        <CloudBackupCard />
        <p className="text-sm muted">ואפשר גם קובץ גיבוי ידני.
          {lastBackup ? <> גיבוי אחרון: <b>{fmtDate(lastBackup)}</b>.</> : <> עוד לא גיבית.</>}</p>
        {canShareFile() && <button className="btn btn-primary w-full" onClick={() => doExport(true)}><Share2 size={18} /> שלח גיבוי לדרייב / וואטסאפ</button>}
        <div className="flex gap-2">
          <button className={`btn ${canShareFile() ? 'btn-ghost' : 'btn-primary'} flex-1`} onClick={() => doExport(false)}><Download size={18} /> הורד קובץ</button>
          <button className="btn btn-ghost flex-1" onClick={() => file.current?.click()}><Upload size={18} /> שחזר מקובץ</button>
          <input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
        </div>
        {msg && <p className="text-sm" role="status">{msg}</p>}
        <details className="text-sm rounded-2xl well p-3">
          <summary className="font-bold cursor-pointer">📲 עוברים לטלפון חדש (גם מאנדרואיד לאייפון)</summary>
          <ol className="list-decimal pr-5 mt-2 space-y-1 muted">
            <li>כאן, בטלפון הישן: <b>שלח גיבוי</b> לעצמך בוואטסאפ, במייל או לדרייב.</li>
            <li>בטלפון החדש: פתח את הקישור של האפליקציה. באייפון — בספארי ← שיתוף ⬆️ ← <b>"הוספה למסך הבית"</b>, ופתח מהאייקון.</li>
            <li>שמור את קובץ הגיבוי בטלפון החדש (באייפון: פתח את הקובץ ← שיתוף ← "שמירה בקבצים").</li>
            <li>במסך הפתיחה לחץ <b>"עוברים מטלפון אחר?"</b> ובחר את הקובץ. הכל חוזר: אימונים, תזונה, תמונות, משקולות, פלייליסט ועיצוב.</li>
          </ol>
          <p className="text-xs muted mt-2">באייפון חשוב לשחזר רק אחרי שפתחת מהאייקון — הנתונים בספארי ובאייקון נפרדים.</p>
          <p className="font-bold mt-3">יש לך קוד גיבוי מהענן? שחזר ישר מכאן:</p>
          <RestoreWithCode onRestored={() => location.reload()} />
        </details>
        <p className="text-xs muted">{persisted ? '🔒 הדפדפן סימן את הנתונים כקבועים ולא ימחק אותם לבד כשחסר מקום.' : 'טיפ: התקנת האפליקציה למסך הבית מגינה על הנתונים ממחיקה אוטומטית של הדפדפן.'}</p>
      </section>

      <IosInstallCard compact />
      {install.canInstall && <button className="btn btn-ghost w-full" onClick={install.prompt}>📲 התקן כאפליקציה בטלפון</button>}

      <section className="card p-4 space-y-2">
        <div className="section-title">אודות</div>
        <Credits />
        <p className="text-sm font-bold">עדכון אחרון של האפליקציה בטלפון: <span className="ltr">{__BUILD__}</span></p>
        <UpdateButton />
        <p className="text-sm muted">סט נעים · גרסה 10.37 (חדש: 🤝 "המאמן מתקן אותך": בכל תרגיל עם בדיקת טכניקה, המאמן שלכם מראה בתלת־ממד את הטעויות הנפוצות, ניגש, מתקן עם היד ומסביר בקול; במצלמה הוא מסמן על הגוף לאן להזיז, חוגג כשתיקנתם וזוכר את הטעות לפעם הבאה; קודם: 🎙️ כל שבעת המאמנים מדברים עכשיו בקול מוקלט, באימון ובמצלמה, גם רז וליה; קודם: 🍪 סורקים ברקוד ובוחרים כמה עוגיות, כדורים או בורגרים אכלתם, והאפליקציה מחשבת את הגרמים לבד; קודם: 🤸 "זזתי היום": כמה סטים בבית והליכה נרשמים במשפט אחד ונספרים לשרירים, לרצף ולהתקדמות, עם צעדים מהטלפון; קודם: 🎙️ אלון, נועה, צביקה, שקד ומוטי מדברים עכשיו כל אחד בקול מוקלט משלו בכל האימון ובמאמן המצלמה; קודם: 🔗 קישורי תפריט נפתחים גם באתרים כמו טאביט, שטוענים את המנות רק אחרי פתיחת הדף; אתר שלא נפתח מקבל כפתור לפתיחה בטלפון ולהעלאת צילום מסך ארוך או PDF; קודם: 🔧 "הרכיבו בעצמכם" — 19 סוגי מנות ממסעדות עם כל הרכיבים, הגבינות, הרטבים, התוספות והשתייה; כותבים או מכתיבים והאפליקציה מסמנת לבד; עובד גם מתוך התפריט וגם אחרי צילום מנה, בלי AI ובלי אינטרנט; קודם: 🍽️ "אכלתי במסעדה" — מצלמים את התפריט או את ה־QR שעל השולחן, בוחרים מה הזמנתם וכותבים מה עוד, והאפליקציה מחשבת לפי מנה של מסעדה; מיון התפריט לפי הכי חלבוני או הכי קליל; תפריט שמישהו כבר קרא נטען בחינם; קודם: 📊 ספירה אנונימית מורחבת ללוח הנתונים;  🎙️ אלון מדבר במצלמה בקול שלו; 🎥 מאמן מצלמה משודרג — ספירה 3-2-1 בלי לגעת בטלפון, מד עומק חי, זווית על המפרק, זיהוי סוף סט וכרטיס סיכום ששומר לבד, דיבור שלא קוטע את עצמו; קודם: 💧 "שתיתי כוס מים" בלחיצה אחת באמצע האימון ובמנוחה בין סטים; קודם: ✏️ תיקון צילום מנה — לוחצים על רכיב ומחליפים אותו, כותבים גרמים מדויקים, מוסיפים מה שפוספס או מתארים במילים ומנתחים שוב; האפליקציה זוכרת את התיקונים שלך; קודם: 🛡️ מאמן המצלמה לא שופט כשהוא לא בטוח — חשוך, רחוק, טלפון עקום או רועד: רק סופר ואומר מה לשפר; כויל על 1,628 תמונות בתנאים קשים; קודם: 📷 מצלמה בכל תרגיל באימון — בדיקת טכניקה ב־80 תרגילים ומראה עם ספירת חזרות בכל השאר; קודם: 📷 מאמן מצלמה — מסמן על הגוף בירוק ובאדום, אומר את התיקון בקול וסופר חזרות, ב־8 תרגילים; קודם: 🚀 עדכונים אוטומטיים — האפליקציה מתעדכנת לבד ברגע שלא מפריע, ולא באמצע אימון; קודם: 🏋️ שיעורים בנעים — מערכת השעות החיה בתוך האפליקציה, מקומות פנויים, שיעור שמתאים לך היום והרשמה בלחיצה; קודם: 🗺️ התהליך באורך שלך — לפי היעד, הקצב הבריא או תאריך שאתה עובד אליו; חיטוב ארוך מתחלק לפרקים; קודם: 📋 "יש לי תוכנית משלי" — מדביקים טקסט, מצלמים תמונה או בונים ידנית, והאפליקציה מריצה את התוכנית עם העמסה הדרגתית בטווח החזרות שלך; קודם: 🗺️ התהליך שלי — תהליך אישי של 90 יום: מטרה, מסלול לפי מותניים וגובה, יעדים, צעד בכל שבוע, יום אכילה לדוגמה שמגיע ליעד, צ׳ק־אין שבועי ומאמן ששם לב; קודם: ⏰ "מה נכון עכשיו" — תזמון ארוחות לפי השעה, האימון והשינה; שעה לכל ארוחה; אוכל אחרי חצות נספר ליום שלפני; מצב "יוצא הערב" עם תקציב שתייה; משוב מיד אחרי רישום; קודם: חיפוש מוצרים מהסופר לפי מותג וסוג — "טונה טעמן", "חלב טרה", "קורנפלקס תלמה" — מוצג מיד אחרי ההתאמות הראשונות, עד 30 מוצרים; ביצים לפי "גדול/בינוני" על האריזה; קודם: מסך בית מסודר — כפתור "נעים פתוח/סגור" למעלה, כרטיס סטים חכם שמראה מה הכי חסר, והשבוע שלי בעמוד התקדמות; קודם: כמעט 100 אלף מוצרים מהסופרים — סריקה מזהה כמעט כל מוצר, וחיפוש "מוצרים מהסופר"; קודם: כרטיס סטודיו נעים במסך הבית — שעות פתיחה, הרשמה לשיעורים, וואטסאפ וניווט; קודם: סריקה מהירה ומדויקת יותר (קוראת ברקוד קטן ורחוק יותר, מאשרת פעמיים לפני שבוחרת מוצר, פנס באנדרואיד), כפתור הסריקה בראש חלון ההוספה, ביצים לפי הגודל שעל האריזה; קודם: עיפרון לעריכת אוכל שכבר נרשם והעברה בין ארוחות, בחירת ארוחה גם אחרי סריקה, וסרטון ההסבר כבר במסך הראשון; קודם: סרטון הסבר של 2 דקות עם קריינות, והסבר מלא איך מחושבות הקלוריות; בכל תרגיל בחדר הכושר רואים לאיזה מכשיר ללכת, עם תמונה מהסטודיו; שרת חזק יותר לגיבויים ולמאגר הברקודים; גיבוי אוטומטי מוצפן לענן עם קוד שחזור, סיכום שבועי במסך הבית, מונה צילומי AI, מאגר ברקודים משותף; 156 מזונות ומשקאות חדשים — בירות, יינות, קוקטיילים וקפה, חיפוש שמבין טעויות ומנות כמו שליש וחצי ליטר; קודם: צלם את המנה וקבל ניתוח, סריקת ברקוד גם באייפון, מאמן שמופיע במנוחה עם בדיחות ועובדות, נגן מוזיקה באימון, מעבר לטלפון חדש; קודם: שם ומיתוג חדשים: סט נעים; תחזית יעד: מתי תגיע למשקל היעד לפי הקצב שלך; כפתורי הוספה נקיים בתזונה; מקרבי ירך: מכונה, כבל, גומייה ושכיבה על הצד; 7 מאמנים עם קול אנושי משלהם: אלון, נועה, הסמל צביקה, שקד, מוטי, ליה ורז, תמונות מכשירים מנעים, מסך אימון חדש, משקל במתח ומקבילים, שמיים חיים, מאמן באימון, מפת שרירים, התקדמות ושיאים, תזונה חדשה). תמונות תרגילים: free-exercise-db (נחלת הכלל). ההמלצות באפליקציה כלליות ואינן ייעוץ רפואי או תזונתי.</p>
        <p className="text-xs muted">סטטיסטיקה אנונימית, בשרת של סט נעים: נספרים רק ביקורים ופעולות כלליות כמו "התחיל אימון". בלי שם, בלי נתוני אימון, בלי עוגיות.</p>
        <button className="btn btn-danger w-full" onClick={() => setReset(1)}>איפוס כל הנתונים</button>
      </section>

      {profile && <AvatarPicker open={avatarOpen} onClose={() => setAvatarOpen(false)} profile={profile} onSave={(a) => { saveProfile({ ...profile, avatar: a }); setP({ ...p, avatar: a }); }} />}

      <Sheet open={reset > 0} onClose={() => setReset(0)} title="איפוס כל הנתונים">
        <p className="mb-4">{reset === 1 ? 'כל האימונים, הפרופיל וההגדרות יימחקו מהטלפון. מומלץ לגבות קודם.' : 'בטוח? אי אפשר לבטל את זה.'}</p>
        <div className="flex gap-2">
          <button className="btn btn-danger flex-1" onClick={async () => {
            if (reset === 1) { setReset(2); return; }
            await db.delete(); location.reload();
          }}>{reset === 1 ? 'המשך' : 'כן, מחק הכל'}</button>
          <button className="btn btn-ghost flex-1" onClick={() => setReset(0)}>ביטול</button>
        </div>
      </Sheet>
    </div>
  );
}

function UpdateButton() {
  const [msg, setMsg] = useState('');
  return (
    <div>
      <button className="btn btn-ghost w-full" onClick={async () => {
        setMsg('בודק…');
        try { if (await newerVersion()) { setMsg('יש גרסה חדשה — מעדכן…'); await forceUpdate(); } else setMsg('יש לך את הגרסה הכי חדשה ✓'); }
        catch { setMsg('אין חיבור לאינטרנט — נסה שוב כשיש רשת.'); }
      }}>🔄 בדוק אם יש עדכון</button>
      {msg && <p className="text-sm text-center mt-1" role="status">{msg}</p>}
    </div>
  );
}

function AiUsageLine() {
  const left = useAiLeft();
  return (
    <div className="rounded-2xl bg-black/20 p-3 text-sm">
      <div className="flex justify-between"><span>📸 צילומי AI היום (מנה, תווית, זיהוי מוצר)</span><b className="ltr">{DAILY_LIMIT - left}/{DAILY_LIMIT}</b></div>
      <div className="h-2 rounded-full bg-white/10 mt-2 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${((DAILY_LIMIT - left) / DAILY_LIMIT) * 100}%`, background: left ? '#FFC72C' : '#FF6B4A' }} /></div>
      <p className="text-xs muted mt-1.5">{aiLeftText(left)}. המונה מתאפס בחצות. חיפוש וסריקת ברקוד של מוצר מוכר לא נספרים.</p>
    </div>
  );
}
