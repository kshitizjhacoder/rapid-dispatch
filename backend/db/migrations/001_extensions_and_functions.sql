-- 001: shared extensions and helper functions used by later migrations.

-- gen_random_uuid() for uuid primary keys
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- trigram indexes for fast ILIKE '%text%' search (admin history)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keeps updated_at current on every UPDATE. Attached per table with a trigger.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
