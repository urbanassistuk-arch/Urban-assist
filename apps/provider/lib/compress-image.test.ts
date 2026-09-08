// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { compressImage, fitWithin } from './compress-image';

describe('fitWithin', () => {
  it('scales landscape dimensions down to maxEdge', () => {
    const { width, height } = fitWithin(2000, 1000, 1600);
    expect(width).toBe(1600);
    expect(height).toBe(800);
  });

  it('scales portrait dimensions down to maxEdge', () => {
    const { width, height } = fitWithin(1000, 2000, 1600);
    expect(width).toBe(800);
    expect(height).toBe(1600);
  });

  it('does not upscale dimensions already within maxEdge', () => {
    const { width, height } = fitWithin(1200, 800, 1600);
    expect(width).toBe(1200);
    expect(height).toBe(800);
  });

  it('handles square images exactly at or above maxEdge', () => {
    const { width, height } = fitWithin(2000, 2000, 1600);
    expect(width).toBe(1600);
    expect(height).toBe(1600);
  });
});

describe('compressImage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the original below minBytes without processing', async () => {
    const smallFile = new File(['small content'], 'small.jpg', { type: 'image/jpeg' });
    Object.defineProperty(smallFile, 'size', { value: 500_000, configurable: true });

    const result = await compressImage(smallFile, { minBytes: 600_000 });
    expect(result).toBe(smallFile);
  });

  it('returns the original when a stubbed createImageBitmap rejects', async () => {
    const largeFile = new File(['large content'], 'photo.png', { type: 'image/png' });
    Object.defineProperty(largeFile, 'size', { value: 1_000_000, configurable: true });

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockRejectedValue(new Error('Bitmap decode error')),
    );

    const result = await compressImage(largeFile, { minBytes: 600_000 });
    expect(result).toBe(largeFile);
  });

  it('compresses to jpeg and updates file extension when canvas succeeds', async () => {
    const largeFile = new File(['large content'], 'photo.png', { type: 'image/png' });
    Object.defineProperty(largeFile, 'size', { value: 1_000_000, configurable: true });

    const mockBitmap = {
      width: 2400,
      height: 1200,
      close: vi.fn(),
    };
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(mockBitmap));

    const mockBlob = new Blob(['compressed-jpeg'], { type: 'image/jpeg' });
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        const canvas = originalCreateElement('canvas');
        canvas.getContext = vi.fn().mockReturnValue({
          drawImage: vi.fn(),
        } as unknown as CanvasRenderingContext2D);
        canvas.toBlob = vi.fn((callback: (blob: Blob | null) => void) => {
          callback(mockBlob);
        }) as unknown as typeof canvas.toBlob;
        return canvas;
      }
      return originalCreateElement(tagName);
    });

    const result = await compressImage(largeFile, { maxEdge: 1600, quality: 0.8, minBytes: 600_000 });
    expect(result).not.toBe(largeFile);
    expect(result.name).toBe('photo.jpg');
    expect(result.type).toBe('image/jpeg');
    expect(mockBitmap.close).toHaveBeenCalled();
  });
});
