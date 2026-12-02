import { exportAll, setMeta } from '../data/db';

export const backupName = () => `boneh-guf-backup-${new Date().toISOString().slice(0, 10)}.json`;

/** True when the phone can hand the file straight to Drive / WhatsApp / email via the share sheet. */
export function canShareFile(): boolean {
  try {
    const f = new File(['{}'], 'x.json', { type: 'application/json' });
    return !!navigator.canShare?.({ files: [f] });
  } catch { return false; }
}

/**
 * Make a backup. `share`: open the phone's share sheet (save to Drive, send to yourself on WhatsApp);
 * otherwise (or if sharing is unsupported) download the file. Returns how it was delivered, or null if cancelled.
 */
export async function makeBackup(share: boolean): Promise<'shared' | 'downloaded' | null> {
  const json = await exportAll();
  const name = backupName();
  if (share && canShareFile()) {
    const file = new File([json], name, { type: 'application/json' });
    try {
      await navigator.share({ files: [file], title: 'גיבוי בונה גוף', text: 'גיבוי של האימונים והתזונה — לשחזור: הגדרות ← שחזר מקובץ' });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
    await setMeta('lastBackup', Date.now());
    return 'shared';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  await setMeta('lastBackup', Date.now());
  return 'downloaded';
}

/** Whether the browser promised not to clear our storage. */
export async function isPersisted(): Promise<boolean> {
  try { return !!(await navigator.storage?.persisted?.()); } catch { return false; }
}
