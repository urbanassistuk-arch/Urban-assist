import { NextResponse } from 'next/server';
import { isUuid } from '@urban-assist/utils';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../lib/admin-auth';
import {
  CATALOG_KINDS,
  MEDIA_MAX_BYTES,
  uploadServiceMedia,
  type CatalogKind,
} from '../../../../lib/admin-catalog';

export const dynamic = 'force-dynamic';

// Catalogue image upload (PR5). multipart/form-data: kind (category|subcategory|sku),
// id (uuid), file. The bytes are sniffed for a real image type, stored in the
// public service-media bucket by the service role, and the row's image_url is
// set to the public URL. Returns { url }.
export async function POST(req: Request) {
  try {
    const { db, user } = await requireAdminPermission('can_manage_bookings');

    const form = await req.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: 'invalid_form' }, { status: 400 });
    const kind = String(form.get('kind') ?? '');
    const id = String(form.get('id') ?? '');
    const file = form.get('file');
    if (!(CATALOG_KINDS as readonly string[]).includes(kind) || !isUuid(id)) {
      return NextResponse.json({ error: 'invalid_target' }, { status: 400 });
    }
    if (!(file instanceof File)) return NextResponse.json({ error: 'file_required' }, { status: 400 });
    if (file.size > MEDIA_MAX_BYTES) return NextResponse.json({ error: 'file_too_large' }, { status: 413 });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await uploadServiceMedia(db, user, kind as CatalogKind, id, bytes);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ url: result.url });
  } catch (error: any) {
    const status = getAuthErrorStatus(error) ?? 500;
    return NextResponse.json({ error: error?.message ?? 'upload_failed' }, { status });
  }
}
