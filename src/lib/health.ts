/**
 * What a web app can honestly do with the phone's health data. Apple gives Health access to native apps only,
 * so the bridge is the Shortcuts app: it copies the step count for us to paste, and can log a workout we hand it.
 */
export const SHORTCUT_NAME = 'סט נעים';

export const isIOS = (ua = navigator.userAgent, touch = navigator.maxTouchPoints ?? 0) => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);

/** A step count out of whatever was copied: "8,214", "8214.0", "צעדים: 8214". Null when it can't be one. */
export function readSteps(text: string): number | null {
  const t = text.trim();
  if (!t || t.length > 200) return null;
  const nums = (t.match(/\d{1,3}(?:[,\u202f\u00a0 ]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g) ?? []).map((x) => Math.round(Number(x.replace(/[,\u202f\u00a0 ]/g, ''))));
  if (nums.length !== 1) return null;
  return nums[0] > 0 && nums[0] <= 200000 ? nums[0] : null;
}

export const shortcutUrl = (minutes: number) => `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${Math.max(1, Math.round(minutes))}`;
