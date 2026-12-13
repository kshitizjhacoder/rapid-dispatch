-- 009: bookings
-- Status flow: requested → assigned → en_route → at_pickup → to_hospital → completed
-- cancelled is allowed from requested, assigned, en_route and at_pickup.
-- The transition rules live in the service (domain/statusMachine.ts); the
-- database guards the invariants below.

CREATE TYPE booking_priority AS ENUM ('critical', 'urgent', 'normal');
CREATE TYPE booking_status   AS ENUM (
  'requested', 'assigned', 'en_route', 'at_pickup', 'to_hospital', 'completed', 'cancelled'
);

CREATE TABLE bookings (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id),          -- who raised it
  patient_name       text NOT NULL CHECK (length(patient_name) BETWEEN 2 AND 100),
  patient_phone      text NOT NULL CHECK (patient_phone ~ '^\+91[6-9][0-9]{9}$'),
  pickup_location_id integer REFERENCES locations(id),            -- preset used, if any
  pickup_address     text NOT NULL,                               -- snapshot at booking time
  pickup_lat         double precision NOT NULL CHECK (pickup_lat BETWEEN -90 AND 90),
  pickup_lng         double precision NOT NULL CHECK (pickup_lng BETWEEN -180 AND 180),
  hospital_id        integer NOT NULL REFERENCES hospitals(id),
  priority           booking_priority NOT NULL,
  status             booking_status NOT NULL DEFAULT 'requested',
  vehicle_id         uuid REFERENCES vehicles(id),
  driver_id          uuid REFERENCES drivers(id),                 -- snapshot at assignment
  to_pickup_km       numeric(6,2) CHECK (to_pickup_km >= 0),      -- vehicle → pickup (road-adjusted)
  to_hospital_km     numeric(6,2) CHECK (to_hospital_km >= 0),    -- pickup → hospital (road-adjusted)
  eta_minutes        integer CHECK (eta_minutes >= 0),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  -- A 'requested' booking has no vehicle yet.
  CONSTRAINT bookings_requested_unassigned
    CHECK (status <> 'requested' OR (vehicle_id IS NULL AND driver_id IS NULL)),

  -- Past 'requested' (except a cancel before assignment), a vehicle and driver must be set.
  CONSTRAINT bookings_assigned_has_vehicle
    CHECK (status IN ('requested', 'cancelled') OR (vehicle_id IS NOT NULL AND driver_id IS NOT NULL))
);

-- Race-safety backstop: a vehicle can be on at most one active booking.
-- Even if application logic had a bug, two active bookings for one vehicle
-- would fail with a unique violation.
CREATE UNIQUE INDEX bookings_one_active_per_vehicle_uq
  ON bookings (vehicle_id)
  WHERE status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital');

-- dispatcher board: active bookings, critical first, oldest first
CREATE INDEX bookings_board_idx   ON bookings (status, priority, created_at);
-- "my bookings" history
CREATE INDEX bookings_user_idx    ON bookings (user_id, created_at DESC);
-- admin history joins / search
CREATE INDEX bookings_vehicle_idx ON bookings (vehicle_id);
CREATE INDEX bookings_driver_idx  ON bookings (driver_id);
CREATE INDEX bookings_created_idx ON bookings (created_at DESC);

CREATE TRIGGER bookings_set_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
