-- 002: locations
-- Preset areas with fixed coordinates. They supply lat/lng for user addresses and
-- booking pickups, so no paid geocoding API is needed.

CREATE TABLE locations (
  id      serial PRIMARY KEY,
  name    text NOT NULL UNIQUE,
  address text NOT NULL,
  lat     double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng     double precision NOT NULL CHECK (lng BETWEEN -180 AND 180)
);
