-- ============================================================================
-- 20260519000000_00_extensions.sql
-- Required PostgreSQL extensions for EduFlow schema.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md
-- Issue:  #15 — Database Schema & Supabase Setup
-- Notes:  pgcrypto provides gen_random_uuid(); citext is unused here but kept
--         available for case-insensitive matches if added later.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

-- Make extension functions reachable from the public schema without prefixing.
-- (Supabase already sets extra_search_path = ["public", "extensions"] in config.toml.)
