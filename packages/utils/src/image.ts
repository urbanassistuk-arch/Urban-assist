/**
 * Client-side avatar downscale before upload.
 *
 * handleAvatarUpload used to accept up to 5MB and upload the raw phone photo,
 * which then renders in a 40px circle — and messages lists render many of
 * them. Downsizing at the source fixes every current and future consumer;
 * Supabase Storage transformations would be the alternative but are
 * paid-plan dependent.
 *
 * Zero dependencies: canvas decode → fit within `maxDim` square-ish bounds →
 * JPEG/WebP re-encode. Falls back to the original File when the platform
 * can't do any of that (SSR, tests, exotic browsers) so callers never break.
 */
export async function downscaleImage(
  file: File,
  maxDim = 256,
  quality = 0.82,
): Promise<File> {
  try {
    if (typeof document === 'undefined' || !file.type.startsWith('image/')) return file;
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    if (scale >= 1 && file.size < 512 * 1024) {
      bitmap.close();
      return file; // already small enough; don't re-encode
    }
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (!blob) throw new Error('encode failed');
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  }
}

/**
 * Extension derived from the client-declared MIME type, never the filename.
 * A `shell.php.jpg` or `x.html` renamed to `.jpg` keeps its real
 * `file.type`, so deriving from the name lets a mismatched upload through
 * client checks (the bucket allowlist is the backstop). Returns null for
 * anything outside the allowlist so callers reject with the existing toast.
 */
const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function extensionForMime(mime: string, allowPdf = false): string | null {
  const ext = MIME_EXT[mime.toLowerCase()] ?? null;
  if (!ext) return null;
  if (ext === 'pdf' && !allowPdf) return null;
  return ext;
}
