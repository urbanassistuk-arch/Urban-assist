'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@urban-assist/ui';
import type { CatalogKind } from '@/lib/admin-catalog';

export function CatalogImageUploader({ kind, id }: { kind: CatalogKind; id: string }) {
  const router = useRouter();
  const [status, setStatus] = React.useState<string | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);

  async function upload(file: File) {
    setIsUploading(true);
    setStatus(null);
    const formData = new FormData();
    formData.set('kind', kind);
    formData.set('id', id);
    formData.set('file', file);

    try {
      const response = await fetch('/api/services/media', { method: 'POST', body: formData });
      const payload = (await response.json().catch(() => null)) as
        { error?: string } | { url?: string } | null;
      if (!response.ok) {
        setStatus(
          `Upload failed: ${payload && 'error' in payload ? (payload.error ?? 'try again') : 'try again'}`,
        );
        return;
      }
      setStatus('Image uploaded.');
      router.refresh();
    } catch {
      setStatus('Upload failed: try again.');
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="file"
        accept="image/webp,image/png,image/jpeg"
        disabled={isUploading}
        aria-label={`Upload ${kind} image`}
        className="max-w-[230px] cursor-pointer text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-surface-sunk file:px-2 file:py-1 file:text-xs file:font-semibold"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }}
      />
      {isUploading ? <span className="text-[11px] text-muted">Uploading…</span> : null}
      {status ? (
        <span className="text-[11px] text-muted" role="status">
          {status}
        </span>
      ) : null}
    </div>
  );
}
