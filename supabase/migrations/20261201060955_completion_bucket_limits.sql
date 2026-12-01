-- Enforce size and image MIME limits on the legacy 'completion' bucket
-- matching 'completion-photos' (Phase 2.4). The bucket has 0 objects and is
-- already locked down (public = false, no policies); dropping it later with
-- DELETE requires interactive SQL confirmation outside MCP.
update storage.buckets
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'completion';
