# Hotel CRM — Room Catalog & Booking Management System

[![CI](https://github.com/FryMondo/hotel_crm/actions/workflows/ci.yml/badge.svg)](https://github.com/FryMondo/hotel_crm/actions/workflows/ci.yml)

Full-stack hotel booking and room management CRM built with **Vue 3**, **Express 4**, and **MySQL 8.4**, containerized with **Docker Compose**. Designed for reliable concurrent room reservations, strict role-based and owner-scoped access control, and clean deployment for live demonstrations.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Vue 3 (`3.2`), Vue Router 4, Vue CLI 5, custom CSS design system (`Manrope`), Nginx (`nginx-unprivileged:1.27-alpine`) |
| **Backend** | Node.js 22, Express 4 (`4.21`), `mysql2/promise`, `bcrypt`, `cors`, `dotenv` |
| **Database** | MySQL 8.4 (InnoDB, `utf8mb4_unicode_ci`, `CHECK` & `UNIQUE` constraints, least-privilege runtime user) |
| **Testing & Quality** | Jest 29, Supertest 7, ESLint 9, Prettier 3, OpenAPI 3.1.0 (`docs/openapi.yaml`) |
| **Infrastructure & CI** | Docker, Docker Compose (`compose.yaml`, `compose.dev.yaml`), GitHub Actions (`.github/workflows/ci.yml`) |

---

## System Architecture

```mermaid
flowchart LR
    Browser["Browser (Vue 3 SPA)"] -->|HTTP :8080| Nginx["Nginx Container (frontend:8080)<br/>Static SPA + /api/* Reverse Proxy"]
    Nginx -->|"Static HTML/JS/CSS/Pictures"| Browser
    Nginx -->|"proxy_pass /api/*"| Backend["Express 4 API (backend:3000)<br/>app_net + db_net"]
    Backend -->|"mysql2 Pool (SELECT/INSERT/UPDATE/DELETE)"| DB["MySQL 8.4 (db:3306)<br/>internal db_net + mysql_data volume"]
    Seed["One-Shot Seeder (seed)<br/>node src/db/seed-demo.js"] -->|"Idempotent Synthetic Data"| DB
```

---

## UI Preview

| Room Catalog (`/rooms`) | Booking with Live Availability (`/reservation`) |
| --- | --- |
| ![Room Catalog](docs/images/rooms.png) | ![Room Reservation](docs/images/reservation.png) |

| My Reservations (`/reserved`) |
| --- |
| ![My Reservations](docs/images/reserved.png) |

---

## Key Engineering Highlights

- **Server-Side `HttpOnly` Sessions in MySQL**: Authentication issues 256-bit random tokens stored as SHA-256 hashes in the `sessions` table (`HttpOnly`, `SameSite=Lax`, `Secure` in production/HTTPS), with session rotation on login/registration and live role lookups from MySQL on every request.
- **RBAC (`BASE` / `ADMIN`) & Owner-Scoped Mutations**: Admin routes are protected by `requireAuth` + `requireAdmin`; guest profile and reservation mutations derive identity exclusively from `req.auth.username` (`PATCH /api/reservations/:id` enforces strict ownership even against admins).
- **Concurrency-Safe Booking with Half-Open `[startDate, endDate)` Intervals**: Stay dates are validated against `HOTEL_TIME_ZONE` (`Europe/Kyiv`), and both `POST /api/reservations` and `PATCH /api/reservations/:id` run inside InnoDB transactions locking room and overlapping reservation rows with `SELECT ... FOR UPDATE` to prevent double bookings.
- **`DEMO_MODE` & Production Seed Safeguards**: When `DEMO_MODE=true`, all admin mutation endpoints (`POST /api/rooms`, `PATCH /api/rooms/:roomNumber`, `POST /api/admin/roles`, `DELETE /api/admin/users`, `DELETE /api/admin/rooms`) return `403 DEMO_MODE_RESTRICTED`. A lightweight public `GET /api/meta` endpoint exposes `{ demoMode }` so the UI shows demo notices and 1-click demo login buttons only when `DEMO_MODE=true`. The demo seeder refuses to run when `NODE_ENV=production` unless `ALLOW_DEMO_SEED=true` is explicitly set.
- **Least-Privilege Database Access & Reproducible Compose Stack**: Docker MySQL initialization creates `hotel_crm_app` with only `SELECT, INSERT, UPDATE, DELETE` privileges on `hotel_crm.*`, isolates `db` on an internal Docker network (`db_net`), and runs healthchecked startup ordering (`db` → `seed` → `backend` → `frontend`).
- **Real MySQL 8.4 Integration & Concurrency Tests**: Jest + Supertest suites run against a real MySQL 8.4 instance (`*_test` DB guard), verifying 2-way and 5-way parallel booking races, `PATCH` vs `POST` races, capacity shrink races, CSRF/CORS guards, and rate limiting.

---

## Project Evolution

Originally built as a university coursework project in 2023 (baseline commit `b7d1840`), this repository was modernized on the `chore/portfolio-preparation` branch into a production-structured full-stack application: replacing unauthenticated `localStorage`-based identity with MySQL-backed `HttpOnly` sessions, fixing SQL/concurrency race conditions and half-open stay date math, hardening Docker/Nginx/CORS/CSRF boundaries, and adding a real MySQL 8.4 integration test suite, OpenAPI 3.1 contract, and CI pipeline.

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/FryMondo/hotel_crm.git
cd hotel_crm
```

### 2. Configure Environment Variables

**Linux / macOS / Git Bash:**

```bash
cp .env.example .env
```

**Windows Command Prompt (`cmd.exe`):**

```cmd
copy .env.example .env
```

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

Key environment variables in [`.env.example`](.env.example):

| Variable | Default | Purpose |
| --- | --- | --- |
| `DEMO_MODE` | `true` | Blocks admin mutations (`403 DEMO_MODE_RESTRICTED`) and enables 1-click demo login when `true` |
| `FRONTEND_BIND` | `127.0.0.1` | Host interface bound by the `frontend` container port mapping |
| `FRONTEND_PORT` | `8080` | Host port mapped to Nginx (`http://localhost:8080`) |
| `DB_HOST` | `127.0.0.1` | MySQL host for local dev (Docker Compose overrides to `db`) |
| `DB_PORT` | `3306` | MySQL port for local dev (`compose.dev.yaml` also exposes `DB_DEV_PORT=3307`) |
| `DB_NAME` | `hotel_crm` | Application schema name |
| `DB_USER` | `hotel_crm_app` | Least-privilege MySQL application user |
| `DB_PASSWORD` | `change_me` | Password for `DB_USER` (change before exposing publicly) |
| `MYSQL_ROOT_PASSWORD` | `change_me_root` | MySQL root password used during Docker DB initialization |
| `PUBLIC_ORIGIN` | `http://localhost:8080` | Allowed CORS/CSRF origin(s), comma-separated |
| `TRUST_PROXY` | `1` | Trusted reverse-proxy hop count for Express (`1` behind Nginx; `2` behind Caddy + Nginx) |
| `HOTEL_TIME_ZONE` | `Europe/Kyiv` | Time zone for hotel calendar date validation |
| `SESSION_COOKIE_NAME` | `hotel_crm_sid` | Name of the `HttpOnly` session cookie |
| `SESSION_TTL_HOURS` | `24` | Session lifetime in hours |
| `ALLOW_DEMO_SEED` | `false` | Must be `true` to permit `seed-demo.js` when `NODE_ENV=production` |

---

### Option A: Docker Compose (Recommended)

```bash
docker compose up --build --wait
```

What happens automatically on startup:

1. `db` (`mysql:8.4`) initializes `hotel_crm`, executes [`db/schema.sql`](db/schema.sql), and runs [`db/init-app-user.sh`](db/init-app-user.sh) to provision `hotel_crm_app` with DML-only grants (`SELECT, INSERT, UPDATE, DELETE`).
2. `seed` builds the backend image and runs `node src/db/seed-demo.js` idempotently once `db` is healthy.
3. `backend` starts Express on internal port `3000` after `seed` succeeds and passes `/health/ready`.
4. `frontend` serves the compiled Vue SPA via Nginx and proxies `/api/*` to `backend:3000`.

Open the application at **`http://localhost:8080`**.

To also expose MySQL on `127.0.0.1:3307` for local SQL inspection, run:

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build --wait
```

To stop the stack (keep `mysql_data` volume) or reset everything including the volume:

```bash
docker compose down
# or reset database volume:
docker compose down -v
```

---

### Option B: Local Development (Without Docker)

1. **Create a local MySQL 8.4 database and apply the schema (from the repository root `hotel_crm/`):**

   **Linux / macOS / Git Bash (`mysql` CLI in `PATH`):**

   ```bash
   mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS hotel_crm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   mysql -u root -p hotel_crm < db/schema.sql
   ```

   **Windows (PowerShell / MySQL Workbench):**
   If mysql is not in your PATH (common on Windows), run the queries via MySQL Workbench instead:
   1. Connect as root and run:
      ```sql
      CREATE DATABASE IF NOT EXISTS hotel_crm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
      ```
   2. Open `db/schema.sql` (File → Open SQL Script), select the `hotel_crm` schema, and execute it.

    Or, if using PowerShell with `mysql.exe` (note that `<` is reserved in PowerShell, so pipe via `Get-Content`):
   ```powershell
    & "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p -e "CREATE DATABASE IF NOT EXISTS hotel_crm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
    Get-Content db/schema.sql -Raw | & "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p hotel_crm
    ```

   Create a least-privilege application user matching `DB_USER` and `DB_PASSWORD` in `.env` (for example using `db/init-app-user.sh` or granting `SELECT, INSERT, UPDATE, DELETE` on `hotel_crm.*`).

2. **Install backend dependencies, seed demo data, and start the API server:**

   ```bash
   cd backend
   npm install
   npm run seed:demo
   npm start
   ```

   The backend reads `.env` from the repository root and listens on `PORT` (default `3000`).

3. **In a second terminal, install frontend dependencies and start Vue devServer:**

   ```bash
   cd frontend
   npm install
   npm run serve
   ```

   Open **`http://localhost:8080`** (Vue devServer proxies `/api/*` to `http://localhost:3000` via [`frontend/vue.config.js`](frontend/vue.config.js)).

---

## Demo Credentials & `DEMO_MODE` Restrictions

The synthetic demo dataset ([`backend/src/db/seed-demo.js`](backend/src/db/seed-demo.js)) creates 3 accounts, 8 rooms (`101`–`401`), and 5 date-relative reservations:

| Username | Email | Password | Role |
| --- | --- | --- | --- |
| `demo_guest` | `guest@hotel-demo.example.test` | `DemoGuest123!` | `BASE` |
| `demo_guest2` | `guest2@hotel-demo.example.test` | `DemoGuest234!` | `BASE` |
| `demo_admin` | `admin@hotel-demo.example.test` | `DemoAdmin123!` | `ADMIN` |

When `DEMO_MODE=true`:

- The public `GET /api/meta` endpoint returns `{ "demoMode": true }` (with `Cache-Control: no-store`).
- The `/login` page displays a **1-click quick demo login** section with buttons for `demo_guest` and `demo_admin` (this section is completely hidden when `DEMO_MODE=false`).
- Guests can register, sign in, browse rooms, search availability, create and edit their own reservations, and update their own profile.
- Administrators can view `/rooms` and `/allUsers`, while all admin write operations—creating or editing rooms (`POST /api/rooms`, `PATCH /api/rooms/:roomNumber`), changing user roles (`POST /api/admin/roles`), deleting users (`DELETE /api/admin/users`), and deleting rooms (`DELETE /api/admin/rooms`)—are blocked server-side with `403 DEMO_MODE_RESTRICTED`, and corresponding controls are disabled immediately with informational banners in the UI.

> **Live Demo:** _Deployment link will be added here after hosting setup (Oracle Cloud ARM64 + Caddy HTTPS)._

---

## Testing & Quality

```bash
# Frontend lint, formatting, and production build
cd frontend
npm run lint
npm run prettier
npm run build

# Backend lint, formatting, and unit + real MySQL 8.4 integration tests
cd ../backend
npm run lint
npm run prettier
npm test -- --runInBand   # Requires isolated *_test MySQL 8.4 DB (see backend/tests/README.md)

# Docker Compose validation
cd ..
docker compose config --quiet
```

---

## Documentation Map

- [Frontend Architecture & Full UI Gallery](frontend/README.md) — Vue router guards, session flow, a11y/UX notes, and screenshots of all 9 pages + mobile (`360px`) views.
- [Backend Architecture](backend/README.md) — Sequence diagrams for cookie auth and `SELECT ... FOR UPDATE` booking transactions, RBAC matrix, and error envelope.
- [Backend Tests](backend/tests/README.md) — Test pyramid, `*_test` database guard, MySQL 8.4 test execution, and concurrency test coverage.
- [Database Schema & Security](db/README.md) — Mermaid ERD for all 7 tables, constraints, indexes, least-privilege MySQL user bootstrap, and idempotent seeding.
- [OpenAPI 3.1.0 Contract](docs/openapi.yaml) — Machine-readable specification for all `/api/*` and `/health/*` routes.
- [GitHub Actions CI](.github/workflows/ci.yml) — Automated frontend, backend (with `mysql:8.4` service), and Docker Compose checks.

---

## Known Limitations & Future Improvements

- **Rate limiting storage**: Auth rate limiting in `backend/src/middleware/security.js` is in-memory per Node process (suitable for single-instance deployment; multi-replica scaling would require Redis or a shared store).
- **No online payment / email verification**: Booking confirmation does not integrate a payment gateway or SMTP email delivery.
- **No guest reservation cancellation endpoint**: Guests can view and modify existing bookings (`PATCH /api/reservations/:id`), while deletion of bookings is not exposed to guests.
- **Automated frontend E2E tests**: Backend integration & concurrency tests are comprehensive, while frontend currently uses ESLint/Prettier/build checks rather than a Playwright E2E suite.
