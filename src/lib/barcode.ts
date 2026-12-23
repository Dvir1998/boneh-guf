/**
 * Barcode reading that works on every phone.
 * Chrome on Android has a native BarcodeDetector; Safari (every iPhone browser) does not,
 * so there we load ZXing compiled to WebAssembly — served from our own site, never a CDN.
 */
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export const FOOD_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'] as const;

export interface Detector { detect(src: ImageBitmapSource): Promise<{ rawValue: string }[]> }

let cached: Promise<Detector> | null = null;

async function nativeDetector(): Promise<Detector | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const BD = (globalThis as any).BarcodeDetector;
  if (!BD) return null;
  try {
    const supported: string[] = (await BD.getSupportedFormats?.()) ?? [];
    if (!supported.includes('ean_13')) return null;
    return new BD({ formats: [...FOOD_FORMATS] });
  } catch { return null; }
}

/** The best available detector; the WebAssembly one loads only when a phone needs it. */
export function getDetector(): Promise<Detector> {
  cached ??= (async () => {
    const native = await nativeDetector();
    if (native) return native;
    const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
    await prepareZXingModule({
      overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
      fireImmediately: true,
    });
    return new BarcodeDetector({ formats: [...FOOD_FORMATS] });
  })().catch((e) => { cached = null; throw e; });
  return cached;
}

/** A food barcode is 8, 12 or 13 digits with a valid check digit. Rejects half-read codes. */
export function validFoodCode(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  if (![8, 12, 13].includes(d.length) || d !== raw.trim()) return false;
  const digits = d.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Read a barcode from a photo (the phone's own camera app focuses close better than a live preview). */
export async function readFromPhoto(file: Blob): Promise<string | null> {
  const det = await getDetector();
  const bmp = await createImageBitmap(file);
  try {
    const r = await det.detect(bmp);
    return r.find((x) => validFoodCode(x.rawValue))?.rawValue ?? null;
  } finally { bmp.close?.(); }
}

/**
 * Accepts a code only once the same digits were read twice (in a row or within the last few reads).
 * One misread frame — a smudged bar that still passes the check digit — can't pick the wrong product.
 */
export function makeConfirmer(need = 2, window = 6) {
  const seen: string[] = [];
  return (code: string | null): string | null => {
    seen.push(code ?? '');
    if (seen.length > window) seen.shift();
    if (!code) return null;
    return seen.filter((c) => c === code).length >= need ? code : null;
  };
}

/** The guide-box band of a video frame, scaled up, so small or distant codes get enough pixels per bar. */
export function cropBand(v: HTMLVideoElement, canvas: HTMLCanvasElement): HTMLCanvasElement | null {
  const w = v.videoWidth, h = v.videoHeight;
  if (!w || !h) return null;
  const sx = Math.round(w * 0.08), sw = Math.round(w * 0.84);
  const sy = Math.round(h * 0.25), sh = Math.round(h * 0.5);
  const scale = Math.min(2, 1600 / sw);
  canvas.width = Math.round(sw * scale); canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** iPhone Pro / Android: continuous focus and a little zoom, so the phone can stay far enough to focus. Best effort. */
export async function tuneCamera(track: MediaStreamTrack): Promise<{ torch: boolean }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const caps: any = (track as any).getCapabilities?.() ?? {};
  const adv: Record<string, unknown>[] = [];
  if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) adv.push({ focusMode: 'continuous' });
  if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max >= 1.5) adv.push({ zoom: Math.min(caps.zoom.max, 2) });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const a of adv) await track.applyConstraints({ advanced: [a as any] }).catch(() => {});
  return { torch: !!caps.torch };
}

let qrCached: Promise<Detector> | null = null;
/** A QR-code reader (menus on restaurant tables). Native where the phone has one, ZXing otherwise. */
export function getQrDetector(): Promise<Detector> {
  qrCached ??= (async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const BD = (globalThis as any).BarcodeDetector;
    if (BD) {
      try { if (((await BD.getSupportedFormats?.()) ?? []).includes('qr_code')) return new BD({ formats: ['qr_code'] }); } catch { /* fall through */ }
    }
    const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
    await prepareZXingModule({
      overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
      fireImmediately: true,
    });
    return new BarcodeDetector({ formats: ['qr_code'] });
  })().catch((e) => { qrCached = null; throw e; });
  return qrCached;
}

/** The text of the first QR code in a photo, or null. */
export async function readQrFromPhoto(file: Blob): Promise<string | null> {
  const det = await getQrDetector();
  const bmp = await createImageBitmap(file);
  try { return (await det.detect(bmp))[0]?.rawValue ?? null; } finally { bmp.close?.(); }
}
