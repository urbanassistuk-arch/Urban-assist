// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

let mockIsNative = true;
let mockPhotoResult: { base64String?: string; format?: string } | null = null;
let mockLastOptions: any = null;
let mockShouldThrowCancellation = false;

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => mockIsNative),
  },
}));

vi.mock('@capacitor/camera', () => ({
  CameraSource: {
    Prompt: 'PROMPT',
    Camera: 'CAMERA',
    Photos: 'PHOTOS',
  },
  CameraDirection: {
    Rear: 'REAR',
    Front: 'FRONT',
  },
  CameraResultType: {
    Uri: 'uri',
    Base64: 'base64',
    DataUrl: 'dataUrl',
  },
  Camera: {
    checkPermissions: vi.fn(async () => ({ camera: 'granted', photos: 'granted' })),
    requestPermissions: vi.fn(async () => ({ camera: 'granted', photos: 'granted' })),
    getPhoto: vi.fn(async (options: any) => {
      mockLastOptions = options;
      if (mockShouldThrowCancellation) {
        throw new Error('User cancelled photos app');
      }
      return (
        mockPhotoResult ?? {
          base64String: 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          format: 'jpeg',
        }
      );
    }),
  },
}));

import {
  captureNativeImage,
  isCameraAvailable,
  base64ToBytes,
  base64ToBlob,
} from './camera';

describe('Feature F08: Native Camera Bridge', () => {
  beforeEach(() => {
    mockIsNative = true;
    mockPhotoResult = null;
    mockLastOptions = null;
    mockShouldThrowCancellation = false;
  });

  it('detects camera availability correctly on native platform', async () => {
    expect(await isCameraAvailable()).toBe(true);
  });

  it('decodes base64 strings into Uint8Array in memory without network requests', () => {
    const sample = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const bytes = base64ToBytes(sample);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(0);
    expect(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])).toBe('GIF8');
  });

  it('throws descriptive error on empty or invalid base64 payloads', () => {
    expect(() => base64ToBytes('')).toThrow('Base64 payload is empty');
    expect(() => base64ToBytes('   ')).toThrow('Base64 payload is empty');
    expect(() => base64ToBytes('***INVALID_CHARS***')).toThrow('Base64 string contains invalid characters');
  });

  it('converts base64 directly to Blob with proper MIME type', () => {
    const sample = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const blob = base64ToBlob(sample, 'image/gif');
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('image/gif');
  });

  it('enforces hardware Camera source for Proof-of-Work when allowGalleryForProofOfWork is false', async () => {
    const file = await captureNativeImage({
      source: 'camera',
      allowGalleryForProofOfWork: false,
    });

    expect(file).not.toBeNull();
    expect(mockLastOptions.source).toBe('CAMERA');
    expect(mockLastOptions.resultType).toBe('base64');
  });

  it('permits photo album selection only when allowGalleryForProofOfWork is explicitly true', async () => {
    await captureNativeImage({
      source: 'photos',
      allowGalleryForProofOfWork: true,
    });

    expect(mockLastOptions.source).toBe('PHOTOS');
  });

  it('gracefully handles user cancellation by returning null without throwing', async () => {
    mockShouldThrowCancellation = true;
    const file = await captureNativeImage();
    expect(file).toBeNull();
  });

  it('respects camera direction option for KYC selfies', async () => {
    await captureNativeImage({ direction: 'front' });
    expect(mockLastOptions.direction).toBe('FRONT');
  });
});
