export interface CompressImageOptions {
  maxEdge?: number;
  quality?: number;
  minBytes?: number;
}

export function fitWithin(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  if (width <= maxEdge && height <= maxEdge) {
    return { width, height };
  }
  if (width >= height) {
    const scale = maxEdge / width;
    return { width: maxEdge, height: Math.round(height * scale) };
  } else {
    const scale = maxEdge / height;
    return { width: Math.round(width * scale), height: maxEdge };
  }
}

export async function compressImage(
  file: File,
  options: CompressImageOptions = {},
): Promise<File> {
  const { maxEdge = 1600, quality = 0.8, minBytes = 600_000 } = options;

  if (file.size < minBytes) {
    return file;
  }

  try {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
      return file;
    }

    const bitmap = await createImageBitmap(file);
    try {
      const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.drawImage(bitmap, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', quality);
      });

      if (!blob) return file;

      const newName = file.name.includes('.')
        ? file.name.replace(/\.[^/.]+$/, '.jpg')
        : `${file.name}.jpg`;
      return new File([blob], newName, { type: 'image/jpeg' });
    } finally {
      if (typeof (bitmap as ImageBitmap).close === 'function') {
        (bitmap as ImageBitmap).close();
      }
    }
  } catch {
    return file;
  }
}

/** Upload budget for a proof-of-work photo on a weak mobile link. */
export const FIELD_PHOTO_TARGET_BYTES = 400_000;

/**
 * Completion-photo compression for poor signal: always re-encode (no size
 * floor), 1280px q0.7 — 1024px when the device asks to save data — and one
 * harder pass if the result is still over ~400KB. Never returns a file larger
 * than the input. KYC documents keep compressImage's legibility defaults.
 */
export async function compressFieldPhoto(
  file: File,
  saveData: boolean = typeof navigator !== 'undefined' &&
    Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData),
): Promise<File> {
  let out = await compressImage(file, { maxEdge: saveData ? 1024 : 1280, quality: 0.7, minBytes: 0 });
  if (out.size > FIELD_PHOTO_TARGET_BYTES) {
    out = await compressImage(out, { maxEdge: 1024, quality: 0.5, minBytes: 0 });
  }
  return out.size < file.size ? out : file;
}
