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
