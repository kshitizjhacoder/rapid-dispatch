# RapidDispatch: Build Plan

Ambulance booking and dispatch for Hyderabad: an Express + TypeScript API, a Next.js dispatcher board and PostgreSQL, started with one `docker compose up`.

**Deadline:** Mon, 14 Dec 2026, end of day IST. **Effort budget:** 4–6 hours.

---

## 1. Stack decisions

| Area | Choice | Why |
|---|---|---|
| API | **Express** + TypeScript (strict) | Small and widely known; every line is easy to explain and change live |
| Database access | **Plain SQL with `pg`** | Locking and transactions are explicit and visible; no ORM magic to defend |
| Validation | **zod** | Typed request schemas → clear 400 errors with field details |
| Queue | **`EventQueue` interface** → `InMemoryQueue` (default) + `SqsQueue` (included, swap via env) | No paid AWS needed to run; business logic depends on an interface, not on a vendor |
| Frontend | **Next.js** (App Router) + TypeScript (strict) | Required React/Next; client-side polling for live updates |
| Tests | **Vitest** + **supertest** | Native TS, fast; supertest drives the real Express app |
| Infra | **Docker Compose**: `postgres`, `api`, `web` | One command to run everything |

---

## 2. Repository layout

```
rapid-dispatch/
├── docker-compose.yml
├── README.md
├── PLAN.md
├── backend/
│   ├── Dockerfile
│   ├── package.json, tsconfig.json (strict), vitest.config.ts
│   ├── migrations/
│   │   └── 001_init.sql
│   ├── src/
│   │   ├── server.ts              # boots app, runs consumer (memory mode)
│   │   ├── app.ts                 # createApp(deps) → Express app (testable)
│   │   ├── config.ts              # env parsing (DATABASE_URL, QUEUE_DRIVER, ...)
│   │   ├── db/
│   │   │   ├── pool.ts            # pg Pool + withTransaction() helper
│   │   │   ├── migrate.ts         # runs migrations/*.sql, tracks schema_migrations
│   │   │   └── seed.ts            # 12 ambulances around Hyderabad (idempotent)
│   │   ├── domain/
│   │   │   ├── types.ts           # Booking, Ambulance, Status, Priority...
│   │   │   ├── statusMachine.ts   # pure: canTransition, nextStatus
│   │   │   ├── geo.ts             # pure: haversineKm, etaMinutes
│   │   │   └── assignment.ts      # pure: rankAmbulances(booking, candidates)
│   │   ├── repositories/
│   │   │   ├── bookingRepo.ts
│   │   │   └── ambulanceRepo.ts
│   │   ├── services/
│   │   │   └── bookingService.ts  # create, list, get, assign, changeStatus
│   │   ├── routes/
│   │   │   ├── bookings.ts
│   │   │   ├── ambulances.ts
│   │   │   └── summary.ts         # bonus
│   │   ├── validation/schemas.ts
│   │   ├── http/errors.ts         # HttpError + error middleware
│   │   ├── queue/
│   │   │   ├── EventQueue.ts      # interface + BookingEvent types
│   │   │   ├── InMemoryQueue.ts
│   │   │   ├── SqsQueue.ts
│   │   │   └── index.ts           # createQueue(config) factory
│   │   └── consumer/
│   │       ├── notificationHandler.ts  # event → SMS text → log
│   │       └── sqsWorker.ts            # standalone long-poll process (SQS mode)
│   └── tests/
│       ├── unit/        # statusMachine, assignment, geo, schemas, handler
│       └── integration/ # API + Postgres: assign race, status rules, release
└── frontend/
    ├── Dockerfile
    ├── package.json, tsconfig.json (strict)
    └── src/
        ├── app/page.tsx           # dispatcher board
        ├── components/            # Board, BookingCard, CreateBookingForm, AmbulancePanel, ErrorBanner
        └── lib/api.ts             # typed fetch client
```

---

## 3. Data model (`001_init.sql`)

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE ambulance_type   AS ENUM ('BLS', 'ALS');
CREATE TYPE ambulance_status AS ENUM ('available', 'busy');
CREATE TYPE booking_priority AS ENUM ('critical', 'urgent', 'normal');
CREATE TYPE booking_status   AS ENUM ('requested', 'assigned', 'en_route',
                                      'at_pickup', 'to_hospital', 'completed', 'cancelled');

CREATE TABLE ambulances (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_number text UNIQUE NOT NULL,
  type           ambulance_type NOT NULL,
  lat            double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng            double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  status         ambulance_status NOT NULL DEFAULT 'available',
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE bookings (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_name         text NOT NULL,
  phone                text NOT NULL,
  pickup_lat           double precision NOT NULL,
  pickup_lng           double precision NOT NULL,
  destination_hospital text NOT NULL,
  priority             booking_priority NOT NULL,
  status               booking_status NOT NULL DEFAULT 'requested',
  ambulance_id         uuid REFERENCES ambulances(id),
  eta_minutes          integer,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- "timestamps for each status change"
CREATE TABLE booking_status_history (
  id          bigserial PRIMARY KEY,
  booking_id  uuid NOT NULL REFERENCES bookings(id),
  from_status booking_status,          -- NULL for the initial 'requested'
  to_status   booking_status NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now()
);

-- Backstop: an ambulance can be on at most one active booking, enforced by the DB.
CREATE UNIQUE INDEX one_active_booking_per_ambulance
  ON bookings (ambulance_id)
  WHERE status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital');

CREATE INDEX bookings_status_priority_idx ON bookings (status, priority, created_at);
CREATE INDEX history_booking_idx ON booking_status_history (booking_id, changed_at);
```

**Seed:** 12 ambulances (about 5 ALS, 7 BLS) spread across Hyderabad: Gachibowli, Hitech City, Kukatpally, Secunderabad, Ameerpet, Banjara Hills, LB Nagar, Uppal, Mehdipatnam, Dilsukhnagar, Kondapur and Begumpet. Vehicle numbers are made up, like `TS09EA1234`. `ON CONFLICT (vehicle_number) DO NOTHING` makes the seed safe to re-run.

---

## 4. API contract

Error shape for every 4xx/5xx: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details"?: [...] } }`

| Method | Path | Success | Errors |
|---|---|---|---|
| POST | `/bookings` | 201 booking | 400 validation |
| GET | `/bookings?status=requested,assigned&priority=critical&page=1&limit=20` | 200 `{ data, page, limit, total }` | 400 bad filter |
| GET | `/bookings/:id` | 200 booking + `history[]` + ambulance | 400 bad uuid, 404 |
| POST | `/bookings/:id/assign` | 200 booking (with ambulance, ETA) | 404, 409 not `requested`, 409 `NO_AMBULANCE_AVAILABLE` |
| PATCH | `/bookings/:id/status` body `{ "status": "en_route" }` | 200 booking | 400, 404, 409 invalid transition |
| GET | `/ambulances?status=available` | 200 list | 400 |
| GET | `/summary/daily?date=2026-12-13` *(bonus)* | 200 counts per status, average minutes from requested to at_pickup | 400 |

**Validation rules (POST /bookings):**
- `patientName`: 2–100 characters
- `phone`: Indian mobile, `^(\+91)?[6-9]\d{9}$`
- `pickup.lat`/`pickup.lng`: valid ranges
- `destinationHospital`: 2–200 characters
- `priority`: one of the enum values

Unknown fields are rejected.

**Sorting:** lists are ordered by priority (critical → urgent → normal), then `created_at` ascending, so the oldest critical booking comes first.

---

## 5. Status rules (`statusMachine.ts`, pure and fully unit-tested)

```
requested → assigned → en_route → at_pickup → to_hospital → completed
cancelled ← allowed from: requested, assigned, en_route, at_pickup
```

- `PATCH /status` accepts only **the next status** or `cancelled`. Everything else returns **409** `INVALID_TRANSITION`, with `from`, `to` and `allowed[]` in `details`.
- `assigned` cannot be set via PATCH (409, "use POST /bookings/:id/assign") because it needs an ambulance.
- `completed` and `cancelled` are terminal.
- In the **same transaction**, moving to `completed` or `cancelled` sets the ambulance back to `available` and updates its location to the pickup point or the hospital (left simple: the pickup point).
- Each change locks the booking row (`SELECT … FOR UPDATE`) so two concurrent PATCHes can't both apply.

---

## 6. Assignment and concurrency (the core logic)

**Ranking (pure, `assignment.ts`):** given a booking and the candidate ambulances, return them ordered by preference.
- **Critical:** ALS ambulances by haversine distance, then BLS by distance as a fallback, used only when no ALS is free.
- **Urgent/normal:** all available ambulances by distance, nearest first.

**Transaction (`bookingService.assign`):**
```
BEGIN
  SELECT * FROM bookings WHERE id = $1 FOR UPDATE      -- 404 / 409 if not 'requested'
  SELECT * FROM ambulances WHERE status = 'available'  -- candidates (no lock)
  ranked = rankAmbulances(booking, candidates)
  for amb in ranked:
    UPDATE ambulances SET status = 'busy'
      WHERE id = amb.id AND status = 'available'       -- atomic claim
      RETURNING id
    if a row came back → claimed; break
  if none claimed → ROLLBACK, 409 NO_AMBULANCE_AVAILABLE
  UPDATE bookings SET status='assigned', ambulance_id, eta_minutes
  INSERT INTO booking_status_history (...)
COMMIT
publish BookingAssigned event (after commit)
```

**Why this is race-safe:** when two transactions try to claim the same ambulance, Postgres makes the second `UPDATE` wait for the first to commit, then re-checks `status = 'available'`. It now matches 0 rows, so the second dispatcher moves on to the next-nearest ambulance. The partial unique index is a second, database-level guarantee. Locking the booking row prevents assigning the *same booking* twice.

**ETA (bonus):** `etaMinutes = ceil(distanceKm / 25 km/h × 60)`, using an assumed average city speed and a ×1.3 road-winding factor applied to the straight-line distance. It's stored on the booking and included in the SMS.

---

## 7. Events and notifications

```ts
type BookingEvent =
  | { type: 'booking.assigned';  bookingId; patientName; phone; vehicleNumber; etaMinutes; occurredAt }
  | { type: 'booking.completed'; bookingId; patientName; phone; destinationHospital; occurredAt };

interface EventQueue {
  publish(event: BookingEvent): Promise<void>;
  subscribe(handler: (e: BookingEvent) => Promise<void>): () => void; // returns stop()
}
```

| Driver | `QUEUE_DRIVER` | Behaviour |
|---|---|---|
| `InMemoryQueue` | `memory` (default) | In-process FIFO. Handlers run asynchronously (`setImmediate`) so the HTTP response never waits on them. A failed handler is logged and retried up to 3 times. |
| `SqsQueue` | `sqs` | `SendMessage` to `SQS_QUEUE_URL`. `sqsWorker.ts` is a separate process that long-polls `ReceiveMessage` (20s wait) and `DeleteMessage`s on success. Works with real SQS or LocalStack (`SQS_ENDPOINT`). Not run by default. |

**Consumer:** `notificationHandler` builds the SMS text and logs it, for example:
`[SMS → +91 98xxxxxx21] Hi Ravi, ambulance TS09EA1234 is on the way. ETA ~7 min. – RED.Health`

**Known gap for the README:** events are published *after* commit. If the process dies in between, the event is lost. The fix is a transactional **outbox table**, which is the first item on "next steps".

---

## 8. Dispatcher page (Next.js)

- **Board:** columns for `requested`, `assigned`, `en_route`, `at_pickup` and `to_hospital` (active statuses only). Cards are sorted critical first, with colour-coded priority (red, amber, grey) and a status badge. Each card shows the patient, phone, hospital, ambulance, ETA and time since request.
- **Actions per card:** **Assign** (in `requested`), **Advance → next status** (labelled, for example "Mark at pickup"), and **Cancel** (where allowed). Buttons are disabled while their request is in flight.
- **Errors:** API error messages appear in a dismissible banner or inline on the card, for example "No ambulance available" or "Invalid transition requested → completed".
- **Create form:** patient name, phone, hospital (dropdown of made-up Hyderabad hospitals plus free text), priority, and pickup lat/lng with preset area buttons (for example "Gachibowli") so values don't have to be typed. Validation errors from the API are shown per field.
- **Ambulance panel:** list with type and availability, showing counts like "7 / 12 available".
- **Live updates:** polls `/bookings?status=<active>` and `/ambulances` every 3s, and refetches right away after any action.

---

## 9. Testing plan (Vitest)

**Unit (no DB):**
- `statusMachine`: a table-driven test of **every** `from × to` pair (7×7), so each allowed move passes and every other move fails. Covers cancel from each pre-`to_hospital` status, and no cancel from `to_hospital` or `completed`.
- `assignment.rankAmbulances`: nearest wins; a critical booking gets ALS even when a BLS is closer; a critical booking falls back to BLS when no ALS is free; a non-critical booking simply gets the nearest; empty input gives an empty result.
- `geo`: haversine against known distances; ETA rounding.
- `schemas`: valid and invalid booking payloads.
- `notificationHandler`: produces the expected SMS text per event type.

**Integration (real Postgres `rapid_dispatch_test`, supertest):**
- Create → assign → advance through every status → completed, and the ambulance is available again.
- Cancel frees the ambulance; cancelling at `to_hospital` returns 409.
- An invalid PATCH returns 409, and the database is unchanged.
- **Race:** with only one ambulance available, two concurrent assigns on two bookings give exactly one 200 and one 409, and the database has the ambulance on exactly one booking.
- **Race:** two concurrent assigns on the *same* booking give one 200 and one 409.
- Events are published on assign and complete (in-memory queue spy).
- Validation returns 400 with field details; an unknown id returns 404.

---

## 10. Docker Compose

```
services:
  postgres  (postgres:16-alpine, healthcheck, volume)
  api       (depends_on postgres healthy; runs migrate → seed → start; :4000)
  web       (Next.js; NEXT_PUBLIC_API_URL=http://localhost:4000; :3000)
```

`docker compose up --build` brings up everything. Tests use `npm test` in `backend/` against the compose Postgres, with the test database created by an init script.

---

## 11. Build order (one commit or more per step; small, readable history)

| # | Step | Est. |
|---|---|---|
| 0 | Plan (this document) | n/a |
| 1 | Backend scaffold: TS strict, Express, config, `/health`, error middleware, Vitest | 20m |
| 2 | Compose Postgres, migration runner, `001_init.sql`, seed | 30m |
| 3 | `statusMachine` + `geo` + `assignment` (pure) **with unit tests** | 40m |
| 4 | Bookings: create, list (filters + pagination), get with history | 40m |
| 5 | Assign transaction + race-safety integration tests | 45m |
| 6 | PATCH status + ambulance release + tests | 30m |
| 7 | `EventQueue`, `InMemoryQueue`, `SqsQueue`, notification consumer, `sqsWorker` | 35m |
| 8 | `GET /ambulances`, daily summary (bonus), ETA | 20m |
| 9 | Frontend: scaffold, API client, board, card actions, polling | 60m |
| 10 | Frontend: create form, error display, ambulance panel | 30m |
| 11 | Dockerfiles for api and web, one-command run verified from a clean clone | 20m |
| 12 | README: run steps, design notes, queue choice, known gaps, next steps, AI usage note | 25m |

**Total: about 6.5h.** If time runs short, cut the daily summary and the ambulance panel first. Status rules, assignment, tests, events and the board are non-negotiable.

**Git flow:** `plan` → merge to `main`. Then use one short-lived branch per phase (`feat/backend-core`, `feat/assignment`, `feat/events`, `feat/frontend`, `chore/docker-readme`), each merged to `main`.

---

## 12. Out of scope, and next steps for the README

- Transactional outbox for guaranteed event delivery.
- Real SMS provider (behind the same handler); dead-letter queue for SQS.
- Notification consumer as an AWS Lambda (skipped to avoid AWS cost).
- Vercel deployment (would need a hosted API and database).
- Auth for dispatchers, audit of who changed what.
- Live ambulance GPS updates; road-network ETA (OSRM or Google) instead of straight-line distance.
- Keep ALS free for critical calls by preferring BLS for normal bookings (a policy decision to confirm with the business).
- WebSockets or SSE instead of polling.

---

## 13. Open decisions (confirm before building)

1. **Non-critical bookings and ALS:** the plan uses the strict reading, where the nearest ambulance of any type is assigned. The alternative prefers BLS to keep ALS free for critical calls.
2. **PATCH body:** the plan uses `{ "status": "<target>" }`, which is explicit and allows cancel. The alternative is `{ "action": "advance" | "cancel" }`.
3. **Ambulance location after a trip:** the plan uses the simple approach of moving it to the pickup point. The alternative is the hospital location, which would need hospital coordinates.
