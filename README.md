# RapidDispatch

Ambulance booking and dispatch for one city. A user books an ambulance. The dispatcher sees every request on a live board with a fleet map. The system suggests the nearest suitable ambulance (ALS first for critical cases), the dispatcher confirms it, and the trip moves through its statuses until it is completed. SMS notifications go out through a queue.

- **Backend:** Node.js 24, TypeScript (strict), Express 5, PostgreSQL 16 with plain SQL (`pg`), zod, JWT. Tests use Vitest and Supertest.
- **Frontend:** React 19, Vite, TypeScript (strict), Tailwind 4, TanStack Query, React Router, Leaflet. Tests use Vitest and Testing Library.
- **Tests:** 257 backend tests (unit and integration against real Postgres) and 53 frontend tests.

---

## Demo

**Sign in with a one-time code** (test mode shows the code on screen)

![Create account and sign in with OTP](docs/demo/01-sign-in-otp.gif)

**Dispatch board:** waiting bookings, live fleet map, nearest-ambulance suggestion and Confirm

![Dispatch board with fleet map and suggestion](docs/demo/02-dispatch-board.gif)

**Moving trips through their statuses:** en route, at pickup, to hospital, completed

![Advancing trip statuses](docs/demo/03-trip-status.gif)

**Booking history:** search by vehicle number or driver name, with filters

![Booking history search](docs/demo/04-history-search.gif)

The GIFs are sped up 1.5 to 2 times.

---

## Run it

Requires Docker Desktop.

```bash
docker compose up --build
```

| What | Where |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:4000 (`GET /health`) |
| Postgres | `localhost:5433` (user / password / db: `rapid` / `rapid` / `rapid_dispatch`) |

On first start the API migrates and seeds the database. Postgres is mapped to host port **5433**, because 5432 is often taken by a local install. Copy `.env.example` to `.env` to change any port.

### Demo accounts

Login is by mobile number and a one-time code. No SMS provider is configured, so the API runs in **OTP test mode**: the code appears on screen in a yellow "Test mode" box and is also printed in the API log.

| Role | Mobile number |
|---|---|
| Dispatcher (admin) | `9000000000` |
| Users | `9876543200` to `9876543209` |

You can also create a new user account from the sign-in page.

### Try the full flow

Use a normal browser window for a user and a private window for the admin; each window keeps one session.

1. **User** (`9876543200`): book an ambulance. Choose an area and **Critical**, then **Request ambulance**. The right side shows a live tracker.
2. **Admin** (`9000000000`): the booking appears under *Waiting for ambulance* within 3 s. The panel suggests the nearest ALS ambulance and the map draws a line to it. Press **Confirm**.
3. **User**: the tracker shows the ambulance, the driver and an ETA countdown.
4. **Admin**: press **Mark en route**, **Mark at pickup**, **Mark to hospital** and **Mark completed**. The user's timeline follows each step.
5. **SMS log**: run `docker compose logs api | grep SMS` to see the "assigned" and "completed" messages written by the consumer.

To reset the demo data, run `docker compose down -v`, then `docker compose up --build`.

### Run without Docker (development)

```bash
docker compose up -d postgres                          # database only

cd backend && npm install && npm run db:setup && npm run dev    # API on :4000
cd frontend && npm install && npm run dev                       # web on :5173
```

### Tests

```bash
cd backend  && npm test    # needs the Postgres container; uses a separate rapid_dispatch_test database
cd frontend && npm test    # no database; fetch is mocked
```

`npm run typecheck` runs strict `tsc` in either folder.

---

## What it does

**User**
- Signs up with name, email, mobile, address and area, then verifies the mobile number with an OTP. Signs in with mobile and OTP.
- Books an ambulance: patient name and phone, one of 10 preset pickup areas, a hospital (the nearest one is pre-selected), and priority **Critical / High / Medium** (API values `critical` / `urgent` / `normal`).
- Tracks the trip live. The tracker shows the status headline, an ETA countdown, the ambulance and driver (tap to call), a map, Google Maps links and a timestamped timeline.
- Can cancel only while the booking is still waiting.
- **My bookings** lists the user's own bookings, with filters and pages.

**Dispatcher (admin)**
- **Board:**
  - The number of waiting bookings, the fleet split (10 available, 40 on trips, 2 broken down in the seed) and today's average minutes to pickup.
  - The queue of active bookings grouped by status, critical first.
  - A live map of all 52 ambulances (blue = available, red = on a trip, grey = broken down).
- **Selected booking:** shows the suggested ambulance and its distance, ETA and driver. **Confirm** assigns it. Further buttons move the trip to the next status or cancel it. If another dispatcher takes the ambulance first, the panel says so and offers the next nearest at once.
- **Fleet:** clicking an ambulance on the map shows its driver, odometer and a Google Maps link, and lets the admin mark it broken down or back in service.
- **History:** every booking, searchable by **vehicle number or driver name**, with status and priority filters and pages.

Everything live is polled every 3 s, and the app refetches straight after any action.

---

## API

All responses are JSON. Every error has the same shape: `{ "error": { "code", "message", "details?" } }`. The `code` is stable for the client to check, and the `message` is safe to show to a user.

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/health` | public | Liveness and database check |
| GET | `/locations`, `/hospitals` | public | Preset pickup areas and destinations |
| POST | `/auth/signup` | public | Create a user and send an OTP |
| POST | `/auth/login` | public | Send an OTP to a registered phone (also used to resend) |
| POST | `/auth/verify-otp` | public | Exchange the OTP for a JWT |
| GET | `/auth/me` | signed in | Current user |
| POST | `/bookings` | signed in | Create a booking |
| GET | `/bookings` | signed in | Users get their own; admins get all. Accepts `?status=a,b&priority=&q=&page=&limit=&sort=recent\|priority` |
| GET | `/bookings/:id` | owner or admin | Booking plus status history. Another user's booking returns 404, not 403 |
| GET | `/bookings/:id/suggestion` | admin | The nearest suitable ambulance |
| POST | `/bookings/:id/assign` | admin | `{ vehicleId? }` assigns the confirmed vehicle (or the nearest if none is given) |
| PATCH | `/bookings/:id/status` | admin; user may cancel own | `{ status }` moves to the next status or `cancelled` |
| GET | `/vehicles` (alias `/ambulances`) | admin | Fleet with map status, driver and counts |
| PATCH | `/vehicles/:id/condition` | admin | `{ condition: active \| breakdown }`. Refused while the vehicle is on a trip |
| GET | `/summary/daily?date=` | admin | Bookings per status and average minutes to pickup (Asia/Kolkata) |

Main error codes:
- 400 `VALIDATION_ERROR` (with `details[]` of field and message)
- 401 `TOKEN_EXPIRED`
- 403 `FORBIDDEN`
- 404 `BOOKING_NOT_FOUND`
- 409 `INVALID_TRANSITION` (with `from`, `to` and `allowed`)
- 409 `VEHICLE_UNAVAILABLE` (with a fresh suggestion)
- 409 `BOOKING_NOT_ASSIGNABLE`, `ALS_REQUIRED`, `NO_AMBULANCE_AVAILABLE`
- 429 `OTP_RATE_LIMITED`, `OTP_LOCKED`

---

## Design choices

### Status flow
```
requested → assigned → en_route → at_pickup → to_hospital → completed
cancelled is allowed from: requested, assigned, en_route, at_pickup
```
- **One rule table:** a single table in `backend/src/domain/statusMachine.ts` holds the allowed moves. Every other move returns **409** with the allowed next states; a unit test checks all 49 from/to pairs.
- **Assignment:** `assigned` can only be reached through the assign endpoint, because it needs a vehicle.
- **History:** every change writes a row to `booking_status_history` with a timestamp and the user who made it.
- **When a trip ends:** the vehicle is released, its odometer goes up by the distance driven, and its position moves to the hospital (or to the pickup, if it was cancelled on the way).

### Never two bookings for one ambulance
Assignment runs in one transaction (`backend/src/services/assignmentService.ts`):
1. `SELECT … FOR UPDATE` on the booking. A booking cannot be assigned twice, and anything not `requested` returns 409.
2. An atomic claim: `UPDATE vehicles SET availability='busy' WHERE id=$1 AND availability='available' AND condition='active' RETURNING …`. When two dispatchers race for the same vehicle, Postgres makes the second `UPDATE` wait. It then re-checks the `WHERE`, matches 0 rows, and gets **409 `VEHICLE_UNAVAILABLE`** together with the next-best suggestion.
3. **Safety net:** a partial unique index (one active booking per vehicle) stops a double assignment at database level, even if a code path were wrong.

Integration tests fire concurrent assigns and check that exactly one request succeeds.

### Choosing the ambulance
- **Distance:** haversine distance × 1.3 road factor.
- **ETA:** at 25 km/h.
- **Critical** bookings get the nearest **ALS** while one is free; otherwise the nearest BLS, with an "ALS fallback" flag shown to the dispatcher. Other priorities get the nearest of any type.
- **Dispatchable vehicles:** only vehicles that are active, available and have a current driver.
- **Confirmation:** the system **suggests and the dispatcher confirms**, instead of auto-assigning. A human stays in the loop, and the race handling above covers two dispatchers at once.

### Events and the queue
- **Events:** `booking.assigned` and `booking.completed` are published **after the transaction commits**, so a rolled-back change never sends an SMS. A failed publish is logged and does not fail the request.
- **Interface:** the code depends only on an `EventQueue` interface (`backend/src/queue/`), which has two implementations:
  - **`InMemoryQueue` (default):** asynchronous delivery, so the API response never waits on it. Each event gets up to 3 attempts, then goes to a dead-letter list, and the queue is drained on shutdown. The consumer runs inside the API process.
  - **`SqsQueue`:** sends to AWS SQS. A separate worker (`npm run consumer`) long-polls and deletes a message only after it is handled. It is unit-tested with a fake client but **not run against real AWS**, to avoid cost. Switch with `QUEUE_DRIVER=sqs` and `SQS_QUEUE_URL` (`SQS_ENDPOINT` also works with LocalStack).
- **Why this split:** the brief asks for a queue and a separate consumer, but a paid AWS account shouldn't be needed to run the project. The interface keeps the business code the same for both, and the swap is a config change.
- **Consumer:** builds the SMS text and logs it (`ConsoleSmsSender`). A real SMS provider would only need a new `SmsSender`.

### Auth and OTP
- **OTP storage:** OTPs are stored as **HMAC-SHA256 hashes** and compared in constant time.
- **OTP rules:** a code lasts 5 minutes, works once, allows 5 attempts and can be resent after 60 s.
- **Attempt counting:** a wrong attempt is *returned* from the transaction rather than thrown, so the attempt counter is saved instead of rolled back.
- **Concurrency:** requests for the same phone are serialised with a Postgres advisory lock.
- **Sessions:** a JWT (HS256, 8 h) holds the user id and role. Signup always creates a normal user; admins are seeded.
- **Production safety:** the app refuses to start in production with the development secrets.

### Data
- **Migrations:** plain SQL, one file per table, applied in order by a small runner that holds an advisory lock so two starts can't race.
- **Demo data:** seeded once and deterministic (`setseed`); it is all made up.
- **Drivers:** a `vehicle_drivers` mapping table keeps assignment history. Each booking stores the driver **at assignment time**, so history and search stay correct after reassignments.
- **Search:** trigram indexes support history search by vehicle number and driver name (`ILIKE '%…%'`).
- **Places:** 10 preset pickup areas with fixed coordinates stand in for paid geocoding.

### Frontend
- **Data fetching:** server state lives in TanStack Query, with cache keys in one file. The session and theme live in small zustand stores, and history filters live in the URL.
- **API client:** one fetch client maps API errors to typed `ApiError`s and signs the user out on a 401. Screens read `error.code` to show the right message, for example the next-nearest ambulance on a 409.
- **Map tiles:** Leaflet with **Esri World Street Map** tiles, which work without a key. `tile.openstreetmap.org` blocks app traffic and CARTO now asks for a key. `VITE_MAP_TILE_URL` switches providers. Every map item also has an "Open in Google Maps" link.
- **Design:** `design/frontend-design.html` is the clickable prototype the UI was built from.

---

## Deployment

The plan is the **web app on Vercel**, the **API on Render** and **Postgres on Neon**, all on free tiers. The API isn't a good fit for Vercel functions: it runs the SMS consumer in-process and migrates the database on start, and serverless functions freeze between requests.

1. **Database (Neon):** create a project and copy the connection string. It should end in `?sslmode=require`.
2. **API (Render):** choose *New → Blueprint* and pick this repository. It reads [render.yaml](render.yaml) and builds `backend/Dockerfile`. Enter:
   - `DATABASE_URL`: the Neon string.
   - `CORS_ORIGIN`: your Vercel URL, for example `https://rapid-dispatch.vercel.app`, with no trailing slash.

   The JWT and OTP secrets are generated for you. On first start the API migrates and seeds Neon. Check `https://<api>.onrender.com/health`.
3. **Web (Vercel):** choose *Add New → Project*, import the repository, set **Root Directory** to `frontend`, and add the environment variable `VITE_API_URL=https://<api>.onrender.com`. Deploy. [frontend/vercel.json](frontend/vercel.json) handles client-side routes.
4. If the Vercel URL differs from the `CORS_ORIGIN` you guessed, update it on Render.

Notes:
- **Cold starts:** Render's free service sleeps after 15 minutes idle, so the first request then takes about a minute.
- **OTP test mode:** the deployed demo keeps test mode on, so codes are shown on screen. Turn `OTP_TEST_MODE` off once a real SMS provider is connected.

---

## Project layout

```
docker-compose.yml        postgres + api + web
render.yaml               API deployment (Render)
PLAN.md                   the full design plan, section by section
design/                   clickable HTML prototype of the UI
backend/
  db/migrations/          001–010, one per table
  db/seeds/               deterministic demo data
  src/
    domain/               pure rules: status machine, geo, ranking, OTP, trip end
    repositories/         SQL per table
    services/             auth, bookings, assignment, status, publish-after-commit
    routes/ middleware/ validation/ http/
    queue/                EventQueue, InMemoryQueue, SqsQueue
    consumer/             notification handler, SQS worker
  tests/unit, tests/integration
frontend/
  src/
    api/                  fetch client, query client, cache keys
    services/             one file per API area
    hooks/                queries and mutations, countdown, filters in the URL
    pages/                auth, booking, bookings (user), dispatch, history (admin)
    components/           ui kit, common, map, booking, dispatch, auth, layout
    stores/               session and theme (zustand)
    constants/ helpers/ types/ utils/ routes/ layout/ loaders/
  tests/
```

---

## Known gaps and next steps

- **Driver app:** today the dispatcher moves each trip through its statuses. Next would be a driver role that sees only its current trip and advances it from a phone, with GPS updates moving the dot on the map.
- **Reliable events:** events are published after commit and could be lost if the process dies in between. A transactional outbox table, a real dead-letter queue on SQS, and the consumer as a Lambda would fix this.
- **SMS provider:** no real provider is connected, for OTPs or notifications (for example MSG91, Twilio or SNS).
- **Distance and ETA:** the ETA is set at assignment and is straight-line based. Road routing (OSRM) and real geocoding would replace the 10 presets and the 1.3 road factor.
- **Live updates:** the app polls every 3 s; WebSockets or SSE would push updates instead.
- **ALS reserve policy:** prefer BLS for non-critical bookings so ALS units stay free for critical ones.
- **Sessions and auditing:** refresh tokens and token revocation; an audit log of dispatcher actions; rate limiting on public endpoints.
- **Frontend linting:** ESLint for the frontend once typescript-eslint supports TypeScript 7. Strict `tsc` covers type safety for now.
- **End-to-end tests:** Playwright tests in a real browser. The frontend tests stub the map.

---

## AI usage

I built this with **Claude Code (Anthropic)** as a pair programmer. I set the requirements and made the product and stack decisions: Express with plain SQL, React + Vite, an in-memory queue with an SQS version, ALS first for critical bookings, dispatcher confirmation, preset areas and the fleet mix. I reviewed the plan section by section before any code was written.

Claude drafted most of the SQL, backend, frontend, tests and this README from that plan, one feature branch at a time. Each branch had to pass strict type checks and the test suites (now 257 backend + 53 frontend) before it was merged.

I checked the behaviour by hand in the browser. That caught problems the tests couldn't see: the dispatcher map had collapsed to zero height because of a CSS class conflict, and the map tile provider started requiring an API key. Both were then fixed.

The parts where a plausible-looking answer can still be wrong have their own tests: concurrent assignment races, OTP attempt counting and lockout, and every status from/to pair.
