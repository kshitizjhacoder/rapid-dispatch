-- 006: drivers
-- Ambulance drivers. They are linked to vehicles through vehicle_drivers (008).

CREATE TABLE drivers (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text NOT NULL CHECK (length(name) BETWEEN 2 AND 100),
  phone          text NOT NULL UNIQUE CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  license_number text NOT NULL UNIQUE,
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- admin history search by driver name: ILIKE '%ravi%'
CREATE INDEX drivers_name_trgm_idx ON drivers USING gin (name gin_trgm_ops);

CREATE TRIGGER drivers_set_updated_at
  BEFORE UPDATE ON drivers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
