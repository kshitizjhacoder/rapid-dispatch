-- 007: vehicles (ambulances)
-- condition    = physical state (active / breakdown)
-- availability = booked or not  (available / busy)
-- They are kept separate: a vehicle can break down whether or not it is booked.
-- A vehicle can be dispatched when: condition = 'active' AND availability = 'available'
-- AND it has a current driver in vehicle_drivers.

CREATE TYPE vehicle_type         AS ENUM ('BLS', 'ALS');
CREATE TYPE vehicle_condition    AS ENUM ('active', 'breakdown');
CREATE TYPE vehicle_availability AS ENUM ('available', 'busy');

CREATE TABLE vehicles (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_number text NOT NULL UNIQUE,
  type                vehicle_type NOT NULL,
  condition           vehicle_condition NOT NULL DEFAULT 'active',
  availability        vehicle_availability NOT NULL DEFAULT 'available',
  lat                 double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng                 double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  odometer_km         numeric(10,1) NOT NULL DEFAULT 0 CHECK (odometer_km >= 0),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- finding dispatchable vehicles
CREATE INDEX vehicles_dispatch_idx ON vehicles (availability, condition);

-- admin history search by vehicle number: ILIKE '%ea12%'
CREATE INDEX vehicles_registration_trgm_idx ON vehicles USING gin (registration_number gin_trgm_ops);

CREATE TRIGGER vehicles_set_updated_at
  BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
