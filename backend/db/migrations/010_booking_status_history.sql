-- 010: booking_status_history
-- One row per status change, which gives a timestamp for every step of a booking.
-- The first row of each booking has from_status = NULL and to_status = 'requested'.

CREATE TABLE booking_status_history (
  id          bigserial PRIMARY KEY,
  booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_status booking_status,
  to_status   booking_status NOT NULL,
  changed_by  uuid REFERENCES users(id),        -- NULL for system or seed changes
  changed_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (from_status IS DISTINCT FROM to_status)
);

CREATE INDEX booking_status_history_booking_idx
  ON booking_status_history (booking_id, changed_at);

-- daily summary: e.g. average time from requested to at_pickup
CREATE INDEX booking_status_history_to_status_idx
  ON booking_status_history (to_status, changed_at);
