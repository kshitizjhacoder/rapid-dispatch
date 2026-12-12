-- 003: hospitals
-- Booking destinations. Coordinates are used for trip distance, the odometer
-- and where a vehicle ends up after a completed trip.

CREATE TABLE hospitals (
  id      serial PRIMARY KEY,
  name    text NOT NULL UNIQUE,
  address text NOT NULL,
  lat     double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng     double precision NOT NULL CHECK (lng BETWEEN -180 AND 180)
);
