-- Applied to the live project 2026-10-01 via the Supabase MCP (version 20261001023035).
-- pg_trgm for the admin search indexes (supabase/manual/202609300003). The
-- extension itself is transactional; the CREATE INDEX CONCURRENTLY statements
-- are run separately because they cannot execute inside a transaction.
create extension if not exists pg_trgm with schema extensions;
