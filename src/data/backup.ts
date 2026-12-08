import type { Profile, Session } from '../engine/model';

export const BACKUP_APP = 'boneh-guf';
export const BACKUP_VERSION = 1;

export const EXTRA_TABLES = ['food', 'myFoods', 'savedMeals', 'weights', 'creatine', 'measures', 'photos', 'water', 'cardio'] as const;
export type ExtraTable = (typeof EXTRA_TABLES)[number];

export interface BackupData {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: number;
  profile: Profile | null;
  sessions: Session[];
  /** Future modules (nutrition, body weight…) live here as named tables. */
  extra?: Record<string, unknown[]>;
  /** Phone-level settings, so a new phone feels the same (theme, saved playlist). */
  settings?: BackupSettings;
}

export interface BackupSettings { theme?: 'auto' | 'light' | 'dark'; music?: string }

/** Keeps only settings we know and trust; anything odd is dropped rather than failing the restore. */
export function cleanSettings(raw: unknown): BackupSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: BackupSettings = {};
  if (r.theme === 'auto' || r.theme === 'light' || r.theme === 'dark') out.theme = r.theme;
  if (typeof r.music === 'string' && r.music.length <= 500 && /^https:\/\/([\w-]+\.)?(youtube\.com|youtu\.be)\//.test(r.music)) out.music = r.music;
  return Object.keys(out).length ? out : undefined;
}

/** Validates a backup file before anything is written. Pure — safe to unit test. */
export function parseBackup(json: string): { ok: true; data: BackupData } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'הקובץ אינו קובץ גיבוי תקין' };
  }
  const d = raw as Partial<BackupData>;
  if (!d || typeof d !== 'object' || d.app !== BACKUP_APP) return { ok: false, error: 'זה לא קובץ גיבוי של סט נעים' };
  if (typeof d.version !== 'number' || d.version > BACKUP_VERSION) return { ok: false, error: 'גרסת גיבוי לא נתמכת — עדכן את האפליקציה' };
  if (!Array.isArray(d.sessions)) return { ok: false, error: 'חסרים אימונים בקובץ' };
  for (const s of d.sessions) {
    if (!s || typeof s.id !== 'string' || typeof s.start !== 'number' || !Array.isArray(s.exercises)) {
      return { ok: false, error: 'נמצא אימון פגום בקובץ' };
    }
  }
  if (d.profile !== null && d.profile !== undefined && typeof d.profile !== 'object') return { ok: false, error: 'פרופיל פגום בקובץ' };
  if (d.extra !== undefined) {
    if (typeof d.extra !== 'object' || d.extra === null) return { ok: false, error: 'נתוני תזונה פגומים בקובץ' };
    for (const [k, v] of Object.entries(d.extra)) {
      if (!EXTRA_TABLES.includes(k as ExtraTable) || !Array.isArray(v)) return { ok: false, error: 'נתוני תזונה פגומים בקובץ' };
    }
    // photos are rendered as <img src>, so only accept real image data URLs
    const photos = (d.extra as Record<string, unknown[]>).photos;
    if (photos?.some((p) => !p || typeof (p as { dataUrl?: unknown }).dataUrl !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test((p as { dataUrl: string }).dataUrl))) {
      return { ok: false, error: 'תמונת התקדמות פגומה בקובץ' };
    }
  }
  return { ok: true, data: { app: BACKUP_APP, version: d.version, exportedAt: d.exportedAt ?? 0, profile: d.profile ?? null, sessions: d.sessions, extra: d.extra, settings: cleanSettings(d.settings) } };
}
