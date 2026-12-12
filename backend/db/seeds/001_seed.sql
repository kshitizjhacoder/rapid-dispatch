-- Seed data (all made up). Deterministic: setseed() makes random() return the same
-- sequence every run, so vehicle positions and odometers are reproducible.
-- Intended to run once on an empty database (the seed runner checks this).
--
-- Fleet: 52 vehicles
--   #1–40  busy       (each with one active booking)            → red on the map
--   #41–50 available  (4 of them ALS)                           → blue
--   #51–52 breakdown  (availability 'available', never dispatched) → grey
-- Bookings: 40 active + 15 completed + 5 cancelled + 3 requested = 63

BEGIN;

SELECT setseed(0.42);

-- ───────────────────────── locations (10 preset areas) ─────────────────────────
INSERT INTO locations (id, name, address, lat, lng) VALUES
  (1,  'Gachibowli',    'Gachibowli Main Road, Gachibowli',       17.4401, 78.3489),
  (2,  'Hitech City',   'Cyber Towers Road, Hitech City',         17.4435, 78.3772),
  (3,  'Kukatpally',    'KPHB Colony, Kukatpally',                17.4948, 78.3996),
  (4,  'Secunderabad',  'SD Road, Secunderabad',                  17.4399, 78.4983),
  (5,  'Ameerpet',      'Ameerpet X Roads, Ameerpet',             17.4375, 78.4482),
  (6,  'Banjara Hills', 'Road No. 12, Banjara Hills',             17.4156, 78.4347),
  (7,  'LB Nagar',      'LB Nagar Ring Road, LB Nagar',           17.3457, 78.5522),
  (8,  'Uppal',         'Uppal Main Road, Uppal',                 17.4058, 78.5591),
  (9,  'Mehdipatnam',   'Rythu Bazar Road, Mehdipatnam',          17.3950, 78.4400),
  (10, 'Dilsukhnagar',  'Dilsukhnagar Main Road, Dilsukhnagar',   17.3688, 78.5247);
SELECT setval('locations_id_seq', (SELECT max(id) FROM locations));

-- ───────────────────────── hospitals (6, made-up names) ────────────────────────
INSERT INTO hospitals (id, name, address, lat, lng) VALUES
  (1, 'CareWell Hospital',          'Madhapur',   17.4483, 78.3915),
  (2, 'Lifeline Multispeciality',   'Somajiguda', 17.4239, 78.4610),
  (3, 'Sunrise General Hospital',   'Kondapur',   17.4622, 78.3568),
  (4, 'Greenfield Hospital',        'Malakpet',   17.3750, 78.5000),
  (5, 'Northstar Medical Centre',   'Kompally',   17.5360, 78.4850),
  (6, 'Riverside Hospital',         'Attapur',    17.3700, 78.4300);
SELECT setval('hospitals_id_seq', (SELECT max(id) FROM hospitals));

-- ───────────────────────── users (1 admin + 10 users) ──────────────────────────
INSERT INTO users (id, name, email, phone, address, location_id, role, phone_verified_at) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Dispatch Admin', 'admin@rapiddispatch.test', '+919000000000', 'Control Room, Ameerpet', 5, 'admin', now());

INSERT INTO users (id, name, email, phone, address, location_id, role, phone_verified_at)
SELECT
  ('a0000000-0000-0000-0000-0000000001' || lpad(i::text, 2, '0'))::uuid,
  (ARRAY['Asha Rao','Vikram Reddy','Priya Sharma','Rahul Verma','Sneha Iyer',
         'Arjun Nair','Kavya Menon','Rohit Gupta','Meera Joshi','Karan Mehta'])[i],
  'user' || i || '@rapiddispatch.test',
  '+9198765432' || lpad((i - 1)::text, 2, '0'),
  'House ' || (10 + i) || ', ' || l.name,
  l.id,
  'user',
  now()
FROM generate_series(1, 10) AS i
JOIN locations l ON l.id = i;

-- ───────────────────────── drivers (52) ────────────────────────────────────────
INSERT INTO drivers (id, name, phone, license_number)
SELECT
  ('d0000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid,
  (ARRAY['Ravi','Suresh','Mahesh','Ramesh','Srinivas','Venkat','Naresh','Prakash',
         'Anil','Kiran','Raju','Ganesh','Sai'])[1 + (i - 1) % 13]
    || ' ' ||
  (ARRAY['Kumar','Reddy','Rao','Goud','Naidu','Yadav','Chary'])[1 + (i - 1) % 7],
  '+9180000000' || lpad(i::text, 2, '0'),
  'TS-DL-2026-' || lpad(i::text, 4, '0')
FROM generate_series(1, 52) AS i;

-- ───────────────────────── vehicles (52) ───────────────────────────────────────
-- Random positions inside the city bounding box.
INSERT INTO vehicles (id, registration_number, type, condition, availability, lat, lng, odometer_km)
SELECT
  ('e0000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid,
  'TS09EA' || (1000 + i),
  CASE
    WHEN i <= 40 AND i % 4 = 0           THEN 'ALS'   -- 10 busy ALS
    WHEN i IN (41, 44, 47, 50, 51)       THEN 'ALS'   -- 4 available ALS + 1 breakdown ALS
    ELSE 'BLS'
  END::vehicle_type,
  CASE WHEN i > 50 THEN 'breakdown' ELSE 'active' END::vehicle_condition,
  CASE WHEN i <= 40 THEN 'busy' ELSE 'available' END::vehicle_availability,
  round((17.33 + random() * 0.19)::numeric, 5)::double precision,   -- lat 17.33–17.52
  round((78.33 + random() * 0.24)::numeric, 5)::double precision,   -- lng 78.33–78.57
  round((5000 + random() * 75000)::numeric, 1)
FROM generate_series(1, 52) AS i;

-- ───────────────────────── vehicle_drivers (current mapping 1:1) ───────────────
INSERT INTO vehicle_drivers (vehicle_id, driver_id, assigned_at)
SELECT
  ('e0000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid,
  ('d0000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid,
  now() - ((30 + i) || ' days')::interval
FROM generate_series(1, 52) AS i;

-- ───────────────────────── bookings ────────────────────────────────────────────
-- Helper for straight-line distance, used only while seeding.
CREATE OR REPLACE FUNCTION pg_temp.road_km(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
RETURNS numeric AS $$
  SELECT round((1.3 * 2 * 6371 * asin(sqrt(
           power(sin(radians(lat2 - lat1) / 2), 2) +
           cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
         )))::numeric, 2)
$$ LANGUAGE sql IMMUTABLE;

-- Ordered status list, used to build each booking's history chain.
CREATE TEMP TABLE status_order (pos int PRIMARY KEY, status booking_status) ON COMMIT DROP;
INSERT INTO status_order VALUES
  (1, 'requested'), (2, 'assigned'), (3, 'en_route'), (4, 'at_pickup'), (5, 'to_hospital'), (6, 'completed');

-- Seed plan, one row per booking: which vehicle, the final status, and how far along the chain it got.
CREATE TEMP TABLE seed_bookings (
  n int PRIMARY KEY, id uuid, user_n int, vehicle_n int, location_id int, hospital_id int,
  priority booking_priority, final_status booking_status, reached_pos int, created_at timestamptz
) ON COMMIT DROP;

-- 40 active bookings on vehicles 1–40, statuses spread across assigned → to_hospital
INSERT INTO seed_bookings
SELECT i, ('b0000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid,
       1 + (i - 1) % 10, i, 1 + (i - 1) % 10, 1 + (i - 1) % 6,
       (ARRAY['critical','urgent','normal'])[1 + (i - 1) % 3]::booking_priority,
       (ARRAY['assigned','en_route','at_pickup','to_hospital'])[1 + (i - 1) % 4]::booking_status,
       2 + (i - 1) % 4,
       now() - ((15 + i * 2) || ' minutes')::interval
FROM generate_series(1, 40) AS i;

-- 15 completed (past days) on available vehicles 41–50, cycling
INSERT INTO seed_bookings
SELECT 40 + i, ('b0000000-0000-0000-0000-0000000000' || lpad((40 + i)::text, 2, '0'))::uuid,
       1 + (i - 1) % 10, 41 + (i - 1) % 10, 1 + (i + 3) % 10, 1 + (i + 1) % 6,
       (ARRAY['critical','urgent','normal'])[1 + i % 3]::booking_priority,
       'completed', 6,
       now() - ((1 + i % 7) || ' days')::interval - ((i * 37) || ' minutes')::interval
FROM generate_series(1, 15) AS i;

-- 5 cancelled: from requested (no vehicle), assigned, en_route, at_pickup, requested
INSERT INTO seed_bookings
SELECT 55 + i, ('b0000000-0000-0000-0000-0000000000' || lpad((55 + i)::text, 2, '0'))::uuid,
       1 + (i + 4) % 10,
       CASE WHEN i IN (1, 5) THEN NULL ELSE 40 + i END,
       1 + (i + 6) % 10, 1 + i % 6,
       'normal', 'cancelled',
       (ARRAY[1, 2, 3, 4, 1])[i],      -- last status reached before cancel
       now() - ((2 + i) || ' days')::interval
FROM generate_series(1, 5) AS i;

-- 3 fresh requested bookings, waiting for an admin to assign
INSERT INTO seed_bookings
SELECT 60 + i, ('b0000000-0000-0000-0000-0000000000' || lpad((60 + i)::text, 2, '0'))::uuid,
       i, NULL, (ARRAY[2, 7, 4])[i], (ARRAY[1, 4, 2])[i],
       (ARRAY['critical','urgent','normal'])[i]::booking_priority,
       'requested', 1,
       now() - ((4 - i) || ' minutes')::interval
FROM generate_series(1, 3) AS i;

INSERT INTO bookings (id, user_id, patient_name, patient_phone, pickup_location_id, pickup_address,
                      pickup_lat, pickup_lng, hospital_id, priority, status, vehicle_id, driver_id,
                      to_pickup_km, to_hospital_km, eta_minutes, created_at, updated_at)
SELECT
  sb.id,
  u.id,
  'Patient ' || sb.n,
  '+9197000000' || lpad(sb.n::text, 2, '0'),
  l.id, l.address, l.lat, l.lng,
  h.id,
  sb.priority,
  sb.final_status,
  CASE WHEN sb.reached_pos >= 2 THEN v.id END,
  CASE WHEN sb.reached_pos >= 2 THEN vd.driver_id END,
  CASE WHEN sb.reached_pos >= 2 THEN pg_temp.road_km(v.lat, v.lng, l.lat, l.lng) END,
  CASE WHEN sb.reached_pos >= 2 THEN pg_temp.road_km(l.lat, l.lng, h.lat, h.lng) END,
  CASE WHEN sb.reached_pos >= 2 THEN ceil(pg_temp.road_km(v.lat, v.lng, l.lat, l.lng) / 25 * 60)::int END,
  sb.created_at,
  -- updated_at = time of the last status change (the chain below is 3 min per step)
  sb.created_at + ((sb.reached_pos - 1 + CASE WHEN sb.final_status = 'cancelled' THEN 1 ELSE 0 END) * 3
                   || ' minutes')::interval
FROM seed_bookings sb
JOIN users u      ON u.id = ('a0000000-0000-0000-0000-0000000001' || lpad(sb.user_n::text, 2, '0'))::uuid
JOIN locations l  ON l.id = sb.location_id
JOIN hospitals h  ON h.id = sb.hospital_id
LEFT JOIN vehicles v ON v.id = ('e0000000-0000-0000-0000-0000000000' || lpad(sb.vehicle_n::text, 2, '0'))::uuid
LEFT JOIN vehicle_drivers vd ON vd.vehicle_id = v.id AND vd.unassigned_at IS NULL;

-- ───────────────────────── booking_status_history ──────────────────────────────
-- Chain each booking from NULL → requested → … up to the last status it reached,
-- 3 minutes apart. Cancelled bookings get a final '→ cancelled' row.
INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, changed_at)
SELECT sb.id,
       prev.status,
       so.status,
       CASE WHEN so.pos = 1 THEN u.id ELSE 'a0000000-0000-0000-0000-000000000001'::uuid END,
       sb.created_at + ((so.pos - 1) * 3 || ' minutes')::interval
FROM seed_bookings sb
JOIN users u ON u.id = ('a0000000-0000-0000-0000-0000000001' || lpad(sb.user_n::text, 2, '0'))::uuid
JOIN status_order so ON so.pos <= sb.reached_pos
LEFT JOIN status_order prev ON prev.pos = so.pos - 1;

INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, changed_at)
SELECT sb.id, so.status, 'cancelled', 'a0000000-0000-0000-0000-000000000001'::uuid,
       sb.created_at + (sb.reached_pos * 3 || ' minutes')::interval
FROM seed_bookings sb
JOIN status_order so ON so.pos = sb.reached_pos
WHERE sb.final_status = 'cancelled';

COMMIT;
