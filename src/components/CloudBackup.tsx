import { track } from '../lib/analytics';
import { useEffect, useState } from 'react';
import { backupNow, BACKUP_URL, codeId, disableCloud, enableCloud, getCloud, restoreCloud, validCode, type CloudState } from '../lib/cloudBackup';
import { fmtDate } from '../lib/store';

const mb = (n?: number) => (!n ? '' : n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`);

async function shareCode(code: string) {
  const text = `קוד השחזור של סט נעים (לגיבוי בענן):\n${code}\n\nבטלפון חדש: מסך הפתיחה ← "עוברים מטלפון אחר?" ← "יש לי קוד גיבוי".`;
  try { if (navigator.share) { await navigator.share({ title: 'קוד גיבוי — סט נעים', text }); return 'shared'; } } catch (e) { if ((e as Error).name === 'AbortError') return null; }
  try { await navigator.clipboard.writeText(code); return 'copied'; } catch { return null; }
}

/** Settings card: turn on automatic encrypted backup, see the code, back up now, or delete the cloud copy. */
export function CloudBackupCard() {
  const [st, setSt] = useState<CloudState | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [fresh, setFresh] = useState(false);
  const [show, setShow] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const reload = async () => setSt(await getCloud());
  useEffect(() => { void reload(); }, []);
  if (!st) return null;

  const run = async (label: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(label); setMsg('');
    try { await fn(); if (ok) setMsg(ok); } catch (e) { setMsg(`❌ ${e instanceof Error && /[א-ת]/.test(e.message) ? e.message : 'לא הצלחתי להגיע לשרת — נסה שוב כשיש אינטרנט.'}`); }
    setBusy(''); await reload();
  };

  return (
    <div className="rounded-2xl p-3 well space-y-2.5" aria-label="גיבוי אוטומטי לענן">
      <div className="font-extrabold">☁️ גיבוי אוטומטי לענן</div>
      {!st.on ? (
        <>
          <p className="text-sm muted">פעם ביום הטלפון שומר עותק <b>מוצפן</b> של כל הנתונים. ההצפנה נעשית בטלפון עם קוד שרק לך יש — גם אנחנו לא יכולים לקרוא אותו. טלפון נאבד או הוחלף? מקלידים את הקוד וכל הנתונים חוזרים.</p>
          <button className="btn btn-primary w-full" disabled={!!busy} onClick={() => run('מפעיל ומגבה…', async () => { await enableCloud(); track('backup-on'); setFresh(true); setShow(true); })}>
            {busy || 'הפעל גיבוי אוטומטי'}
          </button>
        </>
      ) : (
        <>
          {fresh && (
            <div className="rounded-xl p-3 space-y-2" style={{ background: 'rgba(255,176,32,.14)', border: '2px solid #ffb020' }} role="alert">
              <b>⚠️ שמור את קוד השחזור עכשיו</b>
              <p className="text-sm">בלי הקוד אי אפשר לפתוח את הגיבוי — גם לא אנחנו. שלח אותו לעצמך בוואטסאפ או שמור בפתקים.</p>
            </div>
          )}
          <div className="flex items-center gap-2">
            <code dir="ltr" className="flex-1 text-center font-mono font-bold tracking-wider rounded-xl bg-black/25 px-2 py-2 text-[15px]">
              {show ? st.code : '••••-••••-••••-••••-••••'}
            </code>
            <button className="btn btn-ghost !min-h-[40px] !px-3 text-sm" onClick={() => setShow((s) => !s)} aria-label={show ? 'הסתר קוד' : 'הצג קוד'}>{show ? 'הסתר' : 'הצג'}</button>
          </div>
          <button className="btn btn-ghost w-full" onClick={async () => { const r = await shareCode(st.code!); if (r) { setFresh(false); setMsg(r === 'copied' ? '✓ הקוד הועתק — הדבק אותו בפתקים או בוואטסאפ לעצמך.' : '✓ נשלח.'); } }}>
            📤 שלח את הקוד לעצמי
          </button>
          <p className="text-sm">
            {st.last ? <>גיבוי אחרון לענן: <b>{fmtDate(st.last, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</b> <span className="muted ltr">{mb(st.lastSize)}</span></> : 'עוד לא גובה.'}
            {' '}<span className="muted">· מתעדכן לבד פעם ביום כשפותחים את האפליקציה</span>
          </p>
          {st.error && <p className="text-sm text-amber-300">{st.error}</p>}
          <button className="btn btn-ghost w-full" disabled={!!busy} onClick={() => run('מגבה…', backupNow, '✅ גובה עכשיו.')}>{busy || 'גבה עכשיו'}</button>
          <div className="flex gap-2">
            <button className="btn btn-ghost flex-1 !min-h-[40px] text-sm" onClick={() => run('', disableCloud, 'הגיבוי האוטומטי כבוי. העותק האחרון נשאר בענן.')}>כבה</button>
            <button className="btn btn-ghost flex-1 !min-h-[40px] text-sm" onClick={() => setConfirmDel(true)}>מחק מהענן</button>
          </div>
          {confirmDel && (
            <div className="rounded-xl p-3 space-y-2 bg-black/25" role="alertdialog" aria-label="מחיקת הגיבוי מהענן">
              <p className="text-sm">למחוק את הגיבוי מהענן? אי אפשר לבטל. הנתונים בטלפון לא נמחקים.</p>
              <div className="flex gap-2">
                <button className="btn btn-danger flex-1" onClick={() => { setConfirmDel(false); void run('מוחק…', async () => { await fetch(`${BACKUP_URL}?id=${await codeId(st.code!)}`, { method: 'DELETE' }); await disableCloud(); }, 'הגיבוי נמחק מהענן והגיבוי האוטומטי כבוי.'); }}>כן, מחק</button>
                <button className="btn btn-ghost flex-1" onClick={() => setConfirmDel(false)}>ביטול</button>
              </div>
            </div>
          )}
        </>
      )}
      {msg && <p className="text-sm" role="status">{msg}</p>}
    </div>
  );
}

/** Restore from the cloud with the recovery code — on a new phone or after a reset. */
export function RestoreWithCode({ onRestored }: { onRestored: () => Promise<void> | void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    setBusy(true); setMsg('מוריד ופותח את הגיבוי…');
    try {
      const r = await restoreCloud(code);
      setMsg(`✅ שוחזרו ${r.count} אימונים וכל הנתונים. הגיבוי האוטומטי ממשיך מהטלפון הזה.`);
      if (r.hasProfile) await onRestored();
    } catch (e) { setMsg(`❌ ${e instanceof Error ? e.message : 'השחזור נכשל.'}`); }
    setBusy(false);
  };
  return (
    <div className="space-y-2">
      <label className="block text-sm"><span className="muted">קוד השחזור (20 תווים)</span>
        <input className="field mt-1 text-center font-mono tracking-wider" dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      <button className="btn btn-primary w-full" disabled={busy || !validCode(code)} onClick={go}>{busy ? 'משחזר…' : 'שחזר מהענן'}</button>
      {msg && <p className="text-sm" role="status">{msg}</p>}
    </div>
  );
}
