-- 008: vehicle_drivers
-- Maps drivers to vehicles, keeping the history of who drove what.
-- unassigned_at IS NULL means the mapping is current.

CREATE TABLE vehicle_drivers (
  id            bigserial PRIMARY KEY,
  vehicle_id    uuid NOT NULL REFERENCES vehicles(id),
  driver_id     uuid NOT NULL REFERENCES drivers(id),
  assigned_at   timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz,
  CHECK (unassigned_at IS NULL OR unassigned_at > assigned_at)
);

-- a vehicle has at most one current driver
CREATE UNIQUE INDEX vehicle_drivers_current_vehicle_uq
  ON vehicle_drivers (vehicle_id) WHERE unassigned_at IS NULL;

-- a driver is on at most one vehicle at a time
CREATE UNIQUE INDEX vehicle_drivers_current_driver_uq
  ON vehicle_drivers (driver_id) WHERE unassigned_at IS NULL;
