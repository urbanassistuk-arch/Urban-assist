import { describe, expect, it } from 'vitest';
import { extensionForMime } from './image';

describe('extensionForMime', () => {
  it('derives image extensions from MIME, never the filename', () => {
    expect(extensionForMime('image/jpeg')).toBe('jpg');
    expect(extensionForMime('image/png')).toBe('png');
    expect(extensionForMime('image/webp')).toBe('webp');
  });

  it('rejects HTML and other non-allowlisted types', () => {
    expect(extensionForMime('text/html')).toBeNull();
    expect(extensionForMime('application/x-sh')).toBeNull();
    expect(extensionForMime('')).toBeNull();
  });

  it('gates PDF behind allowPdf (avatars vs KYC)', () => {
    expect(extensionForMime('application/pdf')).toBeNull();
    expect(extensionForMime('application/pdf', true)).toBe('pdf');
  });
});
