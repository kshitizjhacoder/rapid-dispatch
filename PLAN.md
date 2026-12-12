# RapidDispatch: Build Plan

An ambulance booking and dispatch app. Users sign up and log in with an OTP, then raise bookings. Admins see every booking and vehicle on a live map. For each booking the system suggests the nearest suitable ambulance, and an admin confirms the assignment. Trips then move through a strict status flow.

**Status of this plan:** sections 1–7 are **agreed**. Sections 8 onwards are **drafts**, to be reviewed topic by topic.

---

## 1. Scope

### 1.1 Core (from the assignment brief)
- Bookings with priority, a strict status flow, and a timestamp for every status change.
- Assign the nearest available ambulance. A critical booking gets an ALS ambulance when one is free.
- One ambulance can never be assigned to two bookings, even with concurrent clicks.
- When a booking is assigned or completed, an event goes to a queue, and a separate consumer "sends" an SMS (logged).
- A dispatcher board with live updates, a booking form, and assign/advance actions with clear errors.
- TypeScript strict mode, PostgreSQL via Docker Compose (one command), automated tests, and a README.

### 1.2 Added scope (our decisions)
| # | Feature | Decision |
|---|---|---|
| 1 | Accounts | Sign up with name, email, phone and address. Login is by phone and OTP. |
| 2 | SMS OTP | Generated and verified in the backend. No SMS provider: in test mode the OTP is shown or logged. |
| 3 | Map | **Leaflet + OpenStreetMap** (free, no key), plus an "Open in Google Maps" deep link that works on web and mobile. |
| 4 | Coordinates | **10 preset locations** with fixed coordinates, so no paid geocoding. |
| 5 | Fleet | **52 vehicles**: 40 busy (red), 10 available (blue), 2 broken down (grey). |
| 6 | Nearest ambulance | When a booking is raised, the single nearest suitable ambulance is **highlighted**, and the **admin confirms** the assignment. |
| 7 | Priority | `critical`, `urgent`, `normal` (as in the brief), labelled Critical, High and Medium in the UI. |
| 8 | History | Users see only their own bookings. Admins see every booking, paginated and searchable by vehicle number or driver name. |
| 9 | Drivers | A `drivers` table, mapped to vehicles through `vehicle_drivers`, which keeps assignment history. |
| 10 | Vehicles | Registration number, condition (`active` or `breakdown`), and kilometres travelled (odometer). |
| 11 | Admins | Seeded. Signup always creates a normal `user`. |

---

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| API | Node.js + **Express** + TypeScript (strict) | Small and widely known; every line is explainable |
| Database | **PostgreSQL 16** | Required by the brief; row locks and partial unique indexes give race safety |
| Database access | **Plain SQL with `pg`** | Transactions and locking are explicit; no ORM behaviour to defend |
| Migrations | Numbered `.sql` files, **one per entity**, run by a small TypeScript runner that tracks a `schema_migrations` table | Easy to read; no extra tooling |
| Validation | **zod** | Typed request schemas; field-level 400 errors |
| Auth | OTP + **JWT** (HS256, short-lived) | Stateless; no sessions table |
| Queue | An **`EventQueue` interface**, with `InMemoryQueue` as the default and `SqsQueue` included | Runs free with no AWS account; swapped by an environment variable |
| Frontend | **React + Vite + TypeScript (strict) + Tailwind CSS** | Fast dev server; utility CSS for colour-coded status |
| Frontend data | **TanStack Query** (`refetchInterval` for polling) + **react-router** | Built-in polling, caching and mutation states |
| Map | **react-leaflet** + OpenStreetMap tiles | Free; no API key or billing |
| Tests | **Vitest** + **supertest** | Native TypeScript; tests run against the real Express app and Postgres |
| Infra | **Docker Compose**: `postgres`, `api`, `web` | `docker compose up --build` starts everything |

---

## 3. Repository layout

```
rapid-dispatch/
├── docker-compose.yml
├── README.md
├── PLAN.md
├── backend/
│   ├── Dockerfile
│   ├── package.json, tsconfig.json (strict), vitest.config.ts
│   ├── db/
│   │   ├── migrations/              # one file per entity, applied in order
│   │   │   ├── 001_extensions_and_functions.sql
│   │   │   ├── 002_locations.sql
│   │   │   ├── 003_hospitals.sql
│   │   │   ├── 004_users.sql
│   │   │   ├── 005_otp_codes.sql
│   │   │   ├── 006_drivers.sql
│   │   │   ├── 007_vehicles.sql
│   │   │   ├── 008_vehicle_drivers.sql
│   │   │   ├── 009_bookings.sql
│   │   │   └── 010_booking_status_history.sql
│   │   └── seeds/                   # deterministic seed data
│   └── src/
│       ├── server.ts                # starts the HTTP server and the in-memory consumer
│       ├── app.ts                   # createApp(deps): Express app, testable
│       ├── config.ts                # env parsing with zod
│       ├── db/                      # pool, withTransaction(), migrate.ts, seed.ts
│       ├── entities/                # TypeScript row types, one per table
│       ├── domain/                  # pure logic: statusMachine, geo, ranking, otp
│       ├── repositories/            # SQL per entity
│       ├── services/                # auth, booking, assignment, vehicle
│       ├── routes/                  # auth, bookings, vehicles, lookups, summary
│       ├── middleware/              # auth (JWT), requireRole, error handler
│       ├── validation/              # zod schemas
│       ├── queue/                   # EventQueue, InMemoryQueue, SqsQueue, factory
│       └── consumer/                # notificationHandler, sqsWorker
│   └── tests/
│       ├── unit/
│       └── integration/
└── frontend/
    ├── Dockerfile, vite.config.ts, tailwind.config.ts, tsconfig.json (strict)
    └── src/
        ├── main.tsx, App.tsx (routes)
        ├── api/                     # typed fetch client + TanStack Query hooks
        ├── auth/                    # token storage, AuthContext, ProtectedRoute
        ├── pages/                   # Signup, Login, Book, MyBookings, AdminBoard, AdminHistory
        └── components/              # Map, BookingCard, StatusBadge, ErrorBanner, ...
```

---

## 4. Database design *(agreed)*

### 4.1 Entity overview

```
locations ─┐
           ├─< users ─< bookings >─ hospitals
           │                 │  │
           │                 │  └─< booking_status_history
           │                 │
drivers ─< vehicle_drivers >─ vehicles
   └──────────────< bookings (driver snapshot) >───┘
```

| Table | Purpose |
|---|---|
| `locations` | 10 preset addresses with fixed coordinates, used for signup addresses and booking pickups |
| `hospitals` | Destination hospitals with coordinates, used for distance, odometer and the map |
| `users` | Users and admins (`role`) |
| `otp_codes` | Hashed one-time codes for signup and login |
| `drivers` | Ambulance drivers |
| `vehicles` | Ambulances: type, condition, availability, position and odometer |
| `vehicle_drivers` | Driver ↔ vehicle mapping, with history |
| `bookings` | Booking requests and trips |
| `booking_status_history` | One row per status change, with a timestamp and who made the change |

### 4.2 Enums
| Enum | Values |
|---|---|
| `user_role` | `user`, `admin` |
| `otp_purpose` | `signup`, `login` |
| `vehicle_type` | `BLS`, `ALS` |
| `vehicle_condition` | `active`, `breakdown` |
| `vehicle_availability` | `available`, `busy` |
| `booking_priority` | `critical`, `urgent`, `normal` |
| `booking_status` | `requested`, `assigned`, `en_route`, `at_pickup`, `to_hospital`, `completed`, `cancelled` |

### 4.3 Tables

**`locations`**: `id serial PK`, `name text UNIQUE`, `address text`, `lat`, `lng` (range-checked).

**`hospitals`**: `id serial PK`, `name text UNIQUE`, `address text`, `lat`, `lng`.

**`users`**
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | `gen_random_uuid()` |
| name | text | 2–100 characters |
| email | text | unique on `lower(email)` |
| phone | text | unique; stored normalised as `+91XXXXXXXXXX` (CHECK regex) |
| address | text | free-text address line |
| location_id | int FK → locations | the preset area that supplies coordinates |
| role | user_role | default `user` |
| phone_verified_at | timestamptz | set on the first successful OTP verify |
| created_at, updated_at | timestamptz | |

**`otp_codes`**
| Column | Type | Notes |
|---|---|---|
| id | bigserial PK | |
| phone | text | |
| purpose | otp_purpose | |
| code_hash | text | `sha256(code + OTP_SECRET)`; the plain code is never stored |
| expires_at | timestamptz | created_at + 5 min |
| attempts | smallint | locked after 5 wrong attempts |
| consumed_at | timestamptz | single use |
| created_at | timestamptz | index `(phone, created_at DESC)` |

**`drivers`**: `id uuid PK`, `name`, `phone UNIQUE`, `license_number UNIQUE`, `is_active bool`, timestamps. Trigram index on `name` for search.

**`vehicles`**
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| registration_number | text UNIQUE | e.g. `TS09EA1234`; trigram index for search |
| type | vehicle_type | |
| condition | vehicle_condition | `active` or `breakdown` (physical state) |
| availability | vehicle_availability | `available` or `busy` (booked or not), **kept separate from condition** |
| lat, lng | double precision | current position |
| odometer_km | numeric(10,1) | ≥ 0; increases when a trip ends |
| created_at, updated_at | timestamptz | |

**`vehicle_drivers`**: `id`, `vehicle_id FK`, `driver_id FK`, `assigned_at`, `unassigned_at` (NULL means current).
- Partial unique index on `vehicle_id WHERE unassigned_at IS NULL`: one current driver per vehicle.
- Partial unique index on `driver_id WHERE unassigned_at IS NULL`: one current vehicle per driver.

**`bookings`**
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users | who raised it |
| patient_name, patient_phone | text | the caller is not always the patient |
| pickup_location_id | int FK → locations (nullable) | the preset used, if any |
| pickup_address, pickup_lat, pickup_lng | | snapshot at booking time |
| hospital_id | int FK → hospitals | destination |
| priority | booking_priority | |
| status | booking_status | default `requested` |
| vehicle_id | uuid FK → vehicles | set on assign |
| driver_id | uuid FK → drivers | **snapshot** of the driver at assign time |
| to_pickup_km, to_hospital_km | numeric(6,2) | road-adjusted distances |
| eta_minutes | int | ETA to pickup |
| created_at, updated_at | timestamptz | |

Constraints and indexes:
- `CHECK (status IN ('requested','cancelled') OR (vehicle_id IS NOT NULL AND driver_id IS NOT NULL))`
- **`one_active_booking_per_vehicle`**: a unique `(vehicle_id)` index `WHERE status IN ('assigned','en_route','at_pickup','to_hospital')`. This is the database-level race-safety backstop.
- Indexes: `(status, priority, created_at)` for the board, `(user_id, created_at DESC)` for user history, `(vehicle_id)`, `(driver_id)`.

**`booking_status_history`**: `id`, `booking_id FK`, `from_status` (NULL for the first row), `to_status`, `changed_by FK → users` (NULL for system), `changed_at`. Index `(booking_id, changed_at)`.

**Shared:** extensions `pgcrypto` and `pg_trgm`. A `set_updated_at()` trigger function maintains `updated_at` on `users`, `drivers`, `vehicles` and `bookings`.

### 4.4 Migration files
One file per entity, each creating the entity's enums, table, constraints, indexes and triggers. The files are applied in numeric order, inside a transaction each, and recorded in `schema_migrations`.

---

## 5. Seed data *(agreed)*

The seed is deterministic: a fixed-seed random generator gives every run the same positions. It is idempotent: `ON CONFLICT DO NOTHING` and natural keys make it safe to re-run.

| Data | Count | Details |
|---|---|---|
| Locations | 10 | Gachibowli, Hitech City, Kukatpally, Secunderabad, Ameerpet, Banjara Hills, LB Nagar, Uppal, Mehdipatnam, Dilsukhnagar |
| Hospitals | 6 | Made-up names placed in real areas |
| Users | 1 admin + 10 users | Phone-verified; made-up names and numbers |
| Drivers | 52 | One current mapping per vehicle |
| Vehicles | 52 | Random points in the city area, about 15 ALS and 37 BLS |
| → busy | 40 | Each has a matching **active booking** (spread across `assigned` → `to_hospital`) with history rows |
| → available | 10 | Includes at least 3 ALS, so the critical-gets-ALS rule can be demonstrated |
| → breakdown | 2 | `condition = breakdown`, `availability = available`; never suggested |
| Bookings | 63 | 40 active (10 each in `assigned`, `en_route`, `at_pickup`, `to_hospital`), 15 completed, 5 cancelled, 3 `requested` (ready to assign in a demo) |
| Status history | 249 | A full chain per booking, 3 min per step, starting `NULL → requested` |

The seed lives in `backend/db/seeds/001_seed.sql` and uses `setseed()` with `random()`. Fixed ids (`a…` users, `d…` drivers, `e…` vehicles, `b…` bookings) make the rows easy to reference in tests.

---

## 6. Domain rules *(agreed)*

### 6.1 Status flow
```
requested → assigned → en_route → at_pickup → to_hospital → completed
cancelled ← allowed from: requested, assigned, en_route, at_pickup
```
- Any other move returns **409 `INVALID_TRANSITION`**, with `from`, `to` and `allowed[]`.
- `assigned` is only reachable through the assign endpoint, because it needs a vehicle.
- `completed` and `cancelled` are terminal.

### 6.2 Which vehicles can be dispatched
A vehicle can be dispatched when `condition = 'active'` AND `availability = 'available'` AND it has a current `vehicle_drivers` row.

### 6.3 Ranking (suggesting the nearest ambulance)
- Distance is haversine (straight-line) km multiplied by a **1.3 road factor**.
- **Critical:** the nearest ALS. If no ALS can be dispatched, the nearest BLS.
- **Urgent and normal:** the nearest of any type.
- ETA is `ceil(road_km / 25 km/h × 60)` minutes.

### 6.4 When a trip ends
| Event | Vehicle | Odometer |
|---|---|---|
| `completed` | → `available`; position moves to the hospital | `+ to_pickup_km + to_hospital_km` |
| `cancelled` from `requested` | (no vehicle) | n/a |
| `cancelled` from `assigned` | → `available`; position unchanged | +0 |
| `cancelled` from `en_route` or `at_pickup` | → `available`; position moves to the pickup | `+ to_pickup_km` |

### 6.5 History
- **Users:** `WHERE user_id = :me`, newest first, paginated.
- **Admins:** all bookings, paginated, with filters `status` and `priority`, and `q`, which runs `ILIKE` on `vehicles.registration_number` and `drivers.name` (the snapshot driver), using the trigram indexes.

---

## 7. Concurrency *(agreed)*

The **assign** operation runs in one transaction:
```
BEGIN
  SELECT … FROM bookings WHERE id = $1 FOR UPDATE           -- 404 / 409 if not 'requested'
  -- target = the vehicleId the admin confirmed, or the top-ranked suggestion
  UPDATE vehicles SET availability = 'busy'
   WHERE id = $target AND availability = 'available' AND condition = 'active'
   RETURNING …                                              -- atomic claim
  -- 0 rows → ROLLBACK, 409 VEHICLE_UNAVAILABLE (+ a fresh suggestion)
  UPDATE bookings SET status = 'assigned', vehicle_id, driver_id, distances, eta
  INSERT INTO booking_status_history …
COMMIT
→ publish booking.assigned (after commit)
```
- If two admins claim the same vehicle at once, Postgres makes the second `UPDATE` wait. It then re-checks the `WHERE`, matches 0 rows, and that admin gets a 409.
- Locking the booking row (`FOR UPDATE`) stops the same booking from being assigned twice.
- The partial unique index `one_active_booking_per_vehicle` is a second guarantee at database level.
- Status changes also lock the booking row, so two concurrent PATCHes can't both apply.

---

## 8. Auth and OTP *(built: `feat/auth`)*

**Endpoints**

| Endpoint | Body | Result |
|---|---|---|
| `POST /auth/signup` | `{ name, email, phone, address, locationId }` | 201 `{ user, otp }`: an unverified user and a `signup` OTP |
| `POST /auth/login` | `{ phone }` | 200 `{ otp }`: a `login` OTP |
| `POST /auth/verify-otp` | `{ phone, code }` | 200 `{ token, tokenType, expiresInSeconds, user }` |
| `GET /auth/me` | (Bearer token) | 200 `{ user }` |

- `otp` is `{ message, phone, expiresInSeconds, resendAfterSeconds, devOtp? }`.
- The first successful verify sets `phone_verified_at`.

**Input handling**
- Phones are accepted as `9876543210`, `09876…`, `91…`, `+91…` or with spaces and dashes, and stored as `+91XXXXXXXXXX`.
- Emails are trimmed and lower-cased.
- Unknown fields are rejected, for example `"role": "admin"`.

**OTP rules**
- 6 digits from `crypto.randomInt`, zero-padded.
- Stored as `HMAC-SHA256(OTP_SECRET, "phone:code")` and compared in constant time.
- Valid for 5 minutes, single use.
- After 5 wrong attempts the code locks.
  - The attempt counter is committed even when the request fails: the error is returned from the transaction rather than thrown, so a rollback can't undo the count.
- At most one code every 60 s per phone.
  - A `pg_advisory_xact_lock` per phone means parallel requests can't bypass this.
- A new code expires older unused ones.
- Verify locks the newest code with `FOR UPDATE`, so 5 parallel verifies with the right code give exactly one token.
- SMS goes out only **after commit**, through the `SmsSender` interface. `ConsoleSmsSender` logs `[SMS → +91 98xxxxxx10] …`, standing in for a provider.

**Test mode:** with `OTP_TEST_MODE=true`, responses include `devOtp`. With `false`, the code only reaches the SMS sender, which is the server log.

**JWT**
- HS256, with `sub` = user id and `role`, valid for 8 hours, sent as `Authorization: Bearer`.
- `requireAuth` pins the algorithm and validates the payload. `requireRole('admin')` returns 403.

**Error codes**

| Status | Code |
|---|---|
| 400 | `VALIDATION_ERROR` (with per-field `details`) |
| 400 | `INVALID_LOCATION` |
| 400 | `OTP_NOT_FOUND`, `OTP_EXPIRED`, `INVALID_OTP` (`details.attemptsLeft`) |
| 401 | `UNAUTHENTICATED`, `INVALID_TOKEN`, `TOKEN_EXPIRED` |
| 403 | `FORBIDDEN` |
| 404 | `USER_NOT_FOUND` |
| 409 | `USER_ALREADY_EXISTS` (per-field `details`) |
| 429 | `OTP_RATE_LIMITED` (`details.retryAfterSeconds`), `OTP_LOCKED` |

**Trade-off:** login returns 404 for an unknown phone. That tells a caller whether a number is registered, which is acceptable for a dispatch tool and clearer for users. A public app would return a generic 200 instead.

**Local database port:** Docker Postgres is mapped to host port **5433**, because 5432 is often taken by a locally installed PostgreSQL.

---

## 9. REST API *(built: feat/bookings, feat/assignment, feat/status, feat/vehicles)*

Error shape: `{ "error": { "code", "message", "details"? } }`. Codes: 400 validation, 401 unauthenticated, 403 wrong role or not the owner, 404, 409 conflict or invalid transition, 429 rate limit.

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/auth/signup` | public | Create the user and send an OTP |
| POST | `/auth/login` | public | Send a login OTP |
| POST | `/auth/verify-otp` | public | Verify the OTP and get a JWT |
| GET | `/auth/me` | auth | The current user |
| GET | `/locations` | public | The 10 presets (for the signup and booking forms) |
| GET | `/hospitals` | public | Hospitals |
| POST | `/bookings` | user/admin | Create a booking (`requested`) |
| GET | `/bookings` | auth | User: own bookings. Admin: all, with `status`, `priority`, `q`, `page`, `limit` |
| GET | `/bookings/:id` | owner/admin | Booking + status history + vehicle/driver/hospital (another user's booking returns 404, not 403) |
| GET | `/bookings/:id/suggestion` | admin | The nearest dispatchable vehicle, with distance and ETA |
| POST | `/bookings/:id/assign` | admin | Body `{ vehicleId? }`. Assigns the confirmed vehicle, or the nearest if omitted |
| PATCH | `/bookings/:id/status` | admin (user: cancel own while `requested`) | Body `{ status }`: the next status, or `cancelled` |
| GET | `/vehicles` | admin | All vehicles with availability, condition and current driver (for the map). Filters `availability`, `condition`, `type` |
| GET | `/ambulances` | admin | An alias of `/vehicles`, matching the brief |
| PATCH | `/vehicles/:id/condition` | admin | Mark `breakdown` or `active` (only while not busy) |
| GET | `/summary/daily?date=` | admin | *Bonus:* counts per status, average time from requested to at_pickup |
| GET | `/health` | public | Liveness and database check |

---

## 10. Events and notifications *(built: feat/events)*

```ts
type BookingEvent =
  | { type: 'booking.assigned';  bookingId; patientName; patientPhone; vehicleNumber; driverName; etaMinutes; occurredAt }
  | { type: 'booking.completed'; bookingId; patientName; patientPhone; hospitalName; occurredAt };

interface EventQueue {
  publish(event: BookingEvent): Promise<void>;
  subscribe(handler: (e: BookingEvent) => Promise<void>): () => void;
}
```
- **`InMemoryQueue`** (default, `QUEUE_DRIVER=memory`): handlers run asynchronously, so a response never waits on them. Up to 3 retries, then the error is logged.
- **`SqsQueue`** (`QUEUE_DRIVER=sqs`): `SendMessage`, plus a separate `sqsWorker` process that long-polls and deletes each message after handling it. It works with real SQS or LocalStack (`SQS_ENDPOINT`). It is included and documented but not started by default, to avoid AWS cost.
- **Consumer:** `notificationHandler` builds the SMS text and logs it.
- **Known gap:** events are published after commit and can be lost if the process crashes in between. The fix is a transactional outbox table.

---

## 11. Frontend *(built: 53 tests)*

React + Vite + TypeScript + Tailwind, with react-router, TanStack Query, zustand (session and theme) and react-leaflet. The look follows `design/frontend-design.html`.

| Route | Who | Content |
|---|---|---|
| `/signup` | public | Name, email, phone, address, area (preset dropdown), then an OTP step (test mode shows the OTP) |
| `/login` | public | Phone, then OTP |
| `/book` | user | Booking form (patient, phone, pickup area, hospital, priority), then a booking status page |
| `/my-bookings` | user | Own history, paginated |
| `/admin` | admin | **Board + map**: active-booking columns by status, critical first, colour-coded; map with red, blue and grey vehicle markers; selecting a requested booking highlights the suggested vehicle and shows a "Confirm assign" button; advance and cancel buttons; error banner |
| `/admin/history` | admin | All bookings: search by vehicle number or driver name, status and priority filters, pagination |
| `/bookings/:id` | both | One booking: live tracker, map, driver, status timeline (users only their own) |

- Polling every 3s (`refetchInterval`), and an immediate refetch after any action.
- Each marker popup shows the vehicle, driver, status and an **"Open in Google Maps"** link (`https://www.google.com/maps/search/?api=1&query=lat,lng`).
- Map tiles come from Esri World Street Map, which needs no key (tile.openstreetmap.org blocks app traffic and CARTO now asks for a key). `VITE_MAP_TILE_URL` can switch provider.
- A 409 `VEHICLE_UNAVAILABLE` on assign shows the next-nearest ambulance from the error details at once.
- History filters and the board selection live in the URL.
- Tests: Vitest + Testing Library with a mocked fetch; Leaflet is stubbed in jsdom.
- No ESLint yet: typescript-eslint does not support TypeScript 7; strict `tsc` covers types.

---

## 12. Testing *(built: 257 tests)*

**Unit (no database)**
- Status machine: every `from × to` pair (7×7) is checked against the allowed set.
- Ranking: critical gets ALS even when a BLS is nearer; falls back to BLS when no ALS is free; non-critical gets the nearest; breakdown and driverless vehicles are excluded; an empty list gives no suggestion.
- Geo: haversine against known distances, road factor, ETA rounding.
- OTP: hash and verify, expiry, attempt limit, single use.
- Odometer and trip-end rules (table in §6.4).
- zod schemas: valid and invalid payloads.
- Notification text per event.

**Integration (real Postgres, supertest)**
- Signup → OTP → verify → JWT; wrong OTP; expired OTP; resend rate limit.
- Full lifecycle: create → suggest → assign → … → completed. The vehicle is available again, the odometer has increased, and it sits at the hospital.
- Cancel rules at each status; 409 from `to_hospital`.
- **Race:** one dispatchable vehicle and two concurrent assigns give exactly one 200 and one 409.
- **Race:** the same booking assigned twice concurrently gives one 200 and one 409.
- Authorization: a user can't assign or see others' bookings (403); a non-admin can't list vehicles.
- Admin search by registration number and driver name; pagination totals.
- Events published on assign and complete (queue spy).

---

## 13. Docker Compose *(built)*

```
postgres  postgres:16-alpine, healthcheck, named volume
api       depends_on postgres (healthy); runs migrate → seed → start; port 4000
web       Vite build served by nginx; VITE_API_URL=http://localhost:4000; port 5173
```
`docker compose up --build` starts everything. The web app is at http://localhost:5173. Tests run with `npm test` in `backend/` and `frontend/`; the backend's use a separate `rapid_dispatch_test` database.

---

## 14. Build order and git flow

Each step is its own branch, merged into `main`, with small commits.

| # | Branch | Step |
|---|---|---|
| 0 | `plan` | This plan |
| 1 | `feat/db-schema` | Migrations (one per entity), Compose Postgres, deterministic seed data |
| 2 | `feat/backend-scaffold` | Express, config, error handling, migration + seed runner, entity types, Vitest |
| 4 | `feat/domain` | Status machine, geo, ranking, OTP helpers, with unit tests |
| 5 | `feat/auth` | Signup, login, OTP, JWT, roles |
| 6 | `feat/bookings` | Create, list (user/admin + search), get with history |
| 7 | `feat/assignment` | Suggestion, assign transaction, race tests |
| 8 | `feat/status` | PATCH status, trip-end rules, odometer |
| 9 | `feat/events` | Queue interface, in-memory, SQS, consumer |
| 10 | `feat/vehicles` | Vehicle list and condition update, summary (bonus) |
| 11 | `feat/frontend-*` | Scaffold, auth, booking + tracker, my bookings (user), dispatch board + map, admin history (admin) |
| 11b | `chore/frontend-docker` | nginx image for the web app, `web` service in Compose |
| 12 | `chore/docker-readme` | Dockerfiles, one-command run, README, AI-usage note |

If time runs short, cut first: the daily summary, the vehicle condition endpoint and the `/admin/history` filters (search stays).

---

## 15. Known gaps and next steps (for the README)
- Transactional outbox for guaranteed event delivery; a dead-letter queue on SQS.
- A real SMS provider for OTPs and notifications.
- The notification consumer as an AWS Lambda (skipped to avoid cost).
- Real geocoding and road-network ETA (OSRM) instead of presets and straight-line distance.
- Live GPS updates from vehicles; WebSockets or SSE instead of polling.
- Refresh tokens and logout or revocation; an audit log of admin actions.
- A policy to keep ALS ambulances free for critical calls (prefer BLS for normal bookings).
