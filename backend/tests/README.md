# Backend Test Suite (`backend/tests/`)

Automated Jest + Supertest unit, configuration, and real MySQL 8.4 integration/concurrency test suite for the Hotel CRM backend.

## Test Pyramid Overview

| Suite                                                                | Type                                | Target / Coverage                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [unit/stayDates.test.js](./unit/stayDates.test.js)                   | Unit                                | `parseCalendarDate`, `getHotelToday` across `Europe/Kyiv` UTC midnight and DST boundaries, `addDaysToIsoDate` across leap days/year boundaries, `validateStayRange`, `validateGuests`.                                                                                                                                                                                                    |
| [config/env.test.js](./config/env.test.js)                           | Unit                                | Fail-fast validation of required `DB_*` variables, default config values, invalid `PORT` rejection.                                                                                                                                                                                                                                                                                       |
| [db/seed-demo.test.js](./db/seed-demo.test.js)                       | Unit                                | `assertSeedAllowed` production guard (`ALLOW_DEMO_SEED=true`), `Europe/Kyiv` date offset math, synthetic `@hotel-demo.example.test` dataset invariants.                                                                                                                                                                                                                                   |
| [health.test.js](./health.test.js)                                   | App / Mocked DB                     | `trust proxy` setting, `/health/live`, `/api/health/live`, `/health/ready`, and `/api/health/ready`.                                                                                                                                                                                                                                                                                      |
| [integration/authAndRbac.test.js](./integration/authAndRbac.test.js) | MySQL 8.4 Integration               | Registration/email normalization, bcrypt 72-byte UTF-8 guard, SHA-256 session storage, `HttpOnly` cookie flags & rotation, live DB role lookup, session expiry & cleanup, CORS/CSRF Origin checks, rate limiting (`429`), malformed JSON error sanitization, full guest/`BASE`/`ADMIN` RBAC matrix, `DEMO_MODE=true/false`, concurrent registrations/room creation/mutual admin demotion. |
| [integration/bookings.test.js](./integration/bookings.test.js)       | MySQL 8.4 Integration & Concurrency | Half-open `[startDate, endDate)` overlap cases across `GET /api/rooms/available` and `POST /api/reservations`, adjacent bookings, capacity limits, ID-scoped editing (`ID <> ?`), strict owner policy (including blocking `ADMIN` edits on other guests' bookings with `404`), INT32 ID bounds, and real parallel concurrency races.                                                      |

---

## Isolated Test Database Requirements & `*_test` Guard

Integration suites connect to a real MySQL 8.4 database using [helpers/testDb.js](./helpers/testDb.js).

- **Mandatory `*_test` guard**: `assertTestDatabaseName(dbName)` rejects any database name that does not end with `_test` (e.g. `hotel_crm` throws immediately), protecting development or demo databases from accidental truncation.
- **Automatic schema bootstrap**: `createTestPool()` checks whether all 7 required tables exist and applies `db/schema.sql` automatically if missing.
- **Per-test isolation**: `beforeEach` calls `resetDatabase(pool, dbName)` to clear all 7 tables cleanly between test cases.
- **Serial execution (`--runInBand`)**: Because integration suites share the `hotel_crm_test` database and clear tables between cases, always run Jest with `--runInBand` so suites execute sequentially while individual test cases still issue parallel `Promise.all(...)` HTTP requests to test real MySQL concurrency.

### Default Test DB Configuration (`getTestConfig`)

| Environment Variable | Default in `testDb.js` | Notes                                    |
| -------------------- | ---------------------- | ---------------------------------------- |
| `DB_HOST`            | `127.0.0.1`            | Hostname of MySQL 8.4 instance           |
| `DB_PORT`            | `3307`                 | Matches `compose.dev.yaml` loopback port |
| `DB_NAME`            | `hotel_crm_test`       | Must end with `_test`                    |
| `DB_USER`            | `root`                 | Or a user with full test DB privileges   |
| `DB_PASSWORD`        | `test_root_password`   | Password for `DB_USER`                   |
| `HOTEL_TIME_ZONE`    | `Europe/Kyiv`          | Time zone for hotel stay date checks     |

---

## Running the Tests

### Option 1: Using an Ephemeral Docker MySQL 8.4 Container (Recommended)

```bash
# 1. Start a clean MySQL 8.4 test container on port 3308
docker run -d --rm --name hotel_crm_test_db \
  -p 127.0.0.1:3308:3306 \
  -e MYSQL_ROOT_PASSWORD=test_root_password \
  -e MYSQL_DATABASE=hotel_crm_test \
  mysql:8.4

# 2. Wait until MySQL is ready, then run all tests
cd backend
DB_HOST=127.0.0.1 DB_PORT=3308 DB_NAME=hotel_crm_test DB_USER=root DB_PASSWORD=test_root_password npm test -- --runInBand

# 3. Stop the temporary test container
docker stop hotel_crm_test_db
```

On Windows PowerShell:

```powershell
$env:DB_HOST="127.0.0.1"; $env:DB_PORT="3308"; $env:DB_NAME="hotel_crm_test"; $env:DB_USER="root"; $env:DB_PASSWORD="test_root_password"
cd backend
npm test -- --runInBand
```

### Option 2: Using a Local MySQL 8.4 Instance

Create an isolated `hotel_crm_test` schema, apply `db/schema.sql`, set `DB_HOST`, `DB_PORT`, `DB_NAME=hotel_crm_test`, `DB_USER`, and `DB_PASSWORD`, and run:

```bash
cd backend
npm test -- --runInBand
```

---

## What the Concurrency Tests Verify

Instead of mocking SQL drivers, [integration/bookings.test.js](./integration/bookings.test.js) and [integration/authAndRbac.test.js](./integration/authAndRbac.test.js) fire real concurrent HTTP requests over `Promise.all` against MySQL 8.4 InnoDB transactions:

1. **2-way overlapping booking race**: Two simultaneous `POST /api/reservations` requests for overlapping intervals on room `101` resolve strictly to `[201, 409]` (`RESERVATION_CONFLICT`), followed by a SQL self-join check confirming zero overlapping pairs in `roomreservation`.
2. **5-way concurrent burst**: Five simultaneous overlapping `POST /api/reservations` requests on room `102` serialize via `SELECT ... FOR UPDATE` into `[201, 409, 409, 409, 409]` with zero overlapping rows persisted.
3. **Mixed `PATCH` vs `POST` reservation race**: Moving an existing reservation (`PATCH /api/reservations/:id`) concurrently with a new overlapping `POST /api/reservations` serializes cleanly (`200 + 409` or `409 + 201`) with zero overlaps.
4. **Mixed `PATCH /api/rooms/:roomNumber` capacity shrink vs `POST /api/reservations` race**: Shrinking room `102` from 4 places to 2 concurrently with a 4-guest booking resolves safely (`200 + 400` or `409 ROOM_CAPACITY_CONFLICT + 201`), verified by a SQL query asserting zero reservations with `numberOfPeople > placesInRoom`.
5. **Auth & Admin concurrency**: 6 parallel distinct registrations succeed (`201`) without gap-lock deadlocks; 4 parallel duplicate registrations resolve to `[201, 409, 409, 409]`; 4 parallel duplicate `POST /api/rooms` requests resolve to `[201, 409, 409, 409]` with zero orphaned `roominformation` rows; and 2 admins concurrently attempting to demote each other resolve to `[200, 403]` while preserving exactly 1 `ADMIN`.
