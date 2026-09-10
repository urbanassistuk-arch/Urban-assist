-- Platform-enforced upload limits: storage rejects mismatched Content-Type and
-- oversize bodies at upload time, so this is server-side validation without a
-- route. avatars stays public (product needs plain URLs); with the image-only
-- allowlist a text/html upload can no longer be served from the public origin.
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = '{image/jpeg,image/png,image/webp}' where id = 'avatars';
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = '{image/jpeg,image/png,image/webp,application/pdf}' where id = 'provider_documents';
