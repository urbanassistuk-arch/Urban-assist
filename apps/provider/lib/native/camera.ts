/**
 * apps/provider/lib/native/camera.ts
 *
 * Feature F08: Native Camera Document & Proof Capture Bridge
 *
 * Provides hardware-enforced camera capture for KYC verification documents
 * and job completion Proof-of-Work (PoW). Eliminates Chromium WebView Active
 * Mixed Content blocks under the HTTPS Hosted Shell via in-memory base64-to-Blob decoding.
 */

import {
  Camera,
  CameraResultType,
  CameraSource,
  CameraDirection,
  type Photo,
} from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { compressImage } from '../compress-image';

export interface NativeCaptureOptions {
  /**
   * Source for image acquisition. Defaults to 'camera'.
   */
  source?: 'camera' | 'photos' | 'prompt';

  /**
   * Compression quality. Accepts either 0-100 (Capacitor format) or 0.0-1.0 (Canvas format).
   * Defaults to 80 (0.8).
   */
  quality?: number;

  /**
   * Maximum edge dimension in pixels for proportional resizing. Defaults to 1600.
   */
  maxEdge?: number;

  /**
   * Strict anti-fraud switch. When false, forces live hardware shutter (CameraSource.Camera),
   * blocking gallery and album pickers for Proof-of-Work and KYC verification. Defaults to false.
   */
  allowGalleryForProofOfWork?: boolean;

  /**
   * Camera lens direction ('front' for KYC selfies, 'rear' for documents & PoW). Defaults to 'rear'.
   */
  direction?: 'front' | 'rear';

  /**
   * Target maximum file size in bytes. Defaults to 1,200,000 bytes (1.2 MB).
   */
  targetMaxBytes?: number;

  /**
   * Filename prefix for the resulting File instance. Defaults to 'capture_'.
   */
  prefix?: string;
}

/**
 * Validates whether the camera hardware or fallback capture interface is available.
 */
export async function isCameraAvailable(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    if (Capacitor.isNativePlatform()) {
      const permissions = await Camera.checkPermissions();
      return permissions.camera !== 'denied';
    }
    return typeof document !== 'undefined';
  } catch {
    return false;
  }
}

/**
 * Pure in-memory base64 decoder converting directly to a Uint8Array byte buffer.
 * Bypasses network fetch and Chromium mixed-content restrictions under HTTPS Hosted Shell.
 */
export function base64ToBytes(base64Data: string): Uint8Array {
  const clean = base64Data.replace(/^data:[a-z/]+;base64,/, '').trim();
  if (!clean) {
    throw new Error('Base64 payload is empty');
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(clean)) {
    throw new Error('Base64 string contains invalid characters');
  }

  if (typeof atob === 'function') {
    const binaryStr = atob(clean);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  } else if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(clean, 'base64');
    return new Uint8Array(buf);
  }
  throw new Error('No base64 decoder available in current runtime');
}

/**
 * Converts a base64 string directly into a Blob in JavaScript memory.
 */
export function base64ToBlob(base64Data: string, mimeType: string = 'image/jpeg'): Blob {
  const bytes = base64ToBytes(base64Data);
  return new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
}

/**
 * Graceful web/desktop fallback using an invisible HTML file input with environment capture.
 */
function captureWebFallback(options: NativeCaptureOptions): Promise<File | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    if (options.direction === 'front') {
      input.capture = 'user';
    } else {
      input.capture = 'environment';
    }
    input.style.display = 'none';

    let resolved = false;
    const cleanup = () => {
      if (document.body.contains(input)) {
        document.body.removeChild(input);
      }
    };

    input.onchange = async () => {
      if (resolved) return;
      resolved = true;
      const file = input.files?.[0] ?? null;
      cleanup();
      if (!file) {
        resolve(null);
        return;
      }

      try {
        const qualityNorm = options.quality !== undefined
          ? (options.quality <= 1 ? options.quality : options.quality / 100)
          : 0.8;
        const compressed = await compressImage(file, {
          maxEdge: options.maxEdge ?? 1600,
          quality: qualityNorm,
          minBytes: 400_000,
        });
        resolve(compressed);
      } catch {
        resolve(file);
      }
    };

    input.oncancel = () => {
      if (resolved) return;
      resolved = true;
      cleanup();
      resolve(null);
    };

    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Primary camera bridge function. Captures an image via native hardware lens (or web fallback),
 * converts in-memory to prevent mixed content, and compresses to target dimensions and file size.
 */
export async function captureNativeImage(
  options: NativeCaptureOptions = {}
): Promise<File | null> {
  const {
    source = 'camera',
    quality = 80,
    maxEdge = 1600,
    allowGalleryForProofOfWork = false,
    direction = 'rear',
    targetMaxBytes = 1_200_000,
    prefix = 'capture_',
  } = options;

  if (Capacitor.isNativePlatform()) {
    try {
      // Anti-fraud shutter enforcement: strictly lock to hardware Camera unless explicitly permitted
      const selectedSource = (!allowGalleryForProofOfWork && source === 'camera')
        ? CameraSource.Camera
        : source === 'photos' && allowGalleryForProofOfWork
          ? CameraSource.Photos
          : source === 'prompt' && allowGalleryForProofOfWork
            ? CameraSource.Prompt
            : CameraSource.Camera;

      const selectedDirection = direction === 'front'
        ? CameraDirection.Front
        : CameraDirection.Rear;

      const capacitorQuality = quality <= 1
        ? Math.round(quality * 100)
        : Math.min(100, Math.max(1, Math.round(quality)));

      const photo: Photo = await Camera.getPhoto({
        quality: capacitorQuality,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: selectedSource,
        direction: selectedDirection,
        correctOrientation: true,
        saveToGallery: false,
      });

      if (!photo.base64String) {
        return null;
      }

      const format = photo.format || 'jpeg';
      const mimeType = `image/${format}`;
      const blob = base64ToBlob(photo.base64String, mimeType);
      const filename = `${prefix}${Date.now()}.${format === 'jpeg' ? 'jpg' : format}`;
      const rawFile = new File([blob], filename, { type: mimeType });

      const canvasQuality = quality <= 1 ? quality : quality / 100;
      let finalFile = await compressImage(rawFile, {
        maxEdge,
        quality: canvasQuality,
        minBytes: 400_000,
      });

      // Defensive size capping if output exceeds 1.2MB
      if (finalFile.size > targetMaxBytes) {
        finalFile = await compressImage(finalFile, {
          maxEdge: Math.min(maxEdge, 1280),
          quality: 0.65,
          minBytes: 0,
        });
      }

      return finalFile;
    } catch (error: any) {
      const message = error?.message?.toLowerCase() || '';
      if (message.includes('cancel') || message.includes('cancelled') || message.includes('canceled')) {
        return null;
      }
      throw error;
    }
  }

  // Web and desktop fallback
  return captureWebFallback(options);
}
