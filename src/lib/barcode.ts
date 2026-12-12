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
