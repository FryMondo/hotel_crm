# Backend Service (`backend/`)

Express 4 REST API providing session-cookie authentication, role-based access control, transactional room reservations with InnoDB row locking, guest profile management, and administrative operations.

## Architecture & Directory Layout

```text
backend/
├── src/
│   ├── app.js                     # Express app factory: security middleware, health probes, route mounting, error handlers
│   ├── server.js                  # Env bootstrap, DB pool init, HTTP server, graceful SIGINT/SIGTERM shutdown
│   ├── config/
│   │   └── env.js                 # Fail-fast environment variable loader & validator
│   ├── db/
│   │   ├── pool.js                # mysql2/promise pool (DATE as string, connection limits, keep-alive)
│   │   └── seed-demo.js           # Idempotent synthetic demo data seeder with production guard
│   ├── middleware/
│   │   ├── auth.js                # Cookie parsing, session lookup (attachSession), requireAuth, requireAdmin
│   │   └── security.js            # CORS allowlist, CSRF Origin/Referer guard, security headers, rate limiter, DEMO_MODE guard, error handler
│   ├── routes/
│   │   ├── auth.js                # /api/auth/{register,login,me,logout}
│   │   ├── rooms.js               # /api/rooms and /api/rooms/:roomNumber
│   │   ├── reservations.js        # /api/rooms/available, /api/reservations, /api/me/reservations, /api/reservations/:id
│   │   ├── profile.js             # /api/me/profile
│   │   └── admin.js               # /api/admin/{users,roles,rooms}
│   ├── services/
│   │   ├── reservationService.js  # Half-open availability search & SELECT ... FOR UPDATE booking transactions
│   │   ├── sessionService.js      # 256-bit token generation, SHA-256 hashing, DB session lookup/revocation/cleanup
│   │   └── stayDates.js           # Calendar date parser, Europe/Kyiv today helper, stay range & integer validators
│   └── utils/
│       └── errors.js              # Structured AppError class
└── tests/                         # Jest + Supertest unit and MySQL 8.4 integration suites (see tests/README.md)
```

---

## Cookie Authentication Lifecycle

Sessions are stored server-side in MySQL (`sessions` table). Only a 32-byte random hex token is sent to the browser inside an `HttpOnly`, `SameSite=Lax` cookie; the database stores its SHA-256 digest (`tokenHash`).

```mermaid
sequenceDiagram
    actor Client
    participant Auth as Auth Router (/api/auth)
    participant MW as attachSession Middleware
    participant DB as MySQL 8.4

    Client->>Auth: POST /api/auth/login { email, password }
    Auth->>DB: SELECT user + role by email
    DB-->>Auth: user record (bcrypt hash)
    Auth->>Auth: bcrypt.compare() (constant-time fallback if missing)
    Auth->>DB: BEGIN -> revoke prior cookie token -> INSERT SHA-256(token) -> COMMIT
    Auth-->>Client: 200 OK + Set-Cookie: hotel_crm_sid (HttpOnly, SameSite=Lax)

    Client->>MW: GET /api/auth/me (Cookie: hotel_crm_sid=...)
    MW->>DB: SELECT session JOIN users JOIN roles WHERE tokenHash=SHA256(token) AND expiresAt > UTC_TIMESTAMP()
    DB-->>MW: active user + live DB role
    MW->>DB: UPDATE sessions SET lastActivityAt = UTC_TIMESTAMP() (throttled: once per 5 min)
    MW-->>Auth: req.auth = { username, email, role }
    Auth-->>Client: 200 OK { user }

    Client->>Auth: POST /api/auth/logout
    Auth->>DB: DELETE FROM sessions WHERE tokenHash = SHA256(token)
    Auth-->>Client: 204 No Content + Clear-Cookie
```

---

## Concurrent Booking Protection (`SELECT ... FOR UPDATE`)

Every booking creation (`POST /api/reservations`) and edit (`PATCH /api/reservations/:id`) executes inside an InnoDB transaction that locks the room row and any overlapping reservation rows before inserting or updating. Availability checks and conflict detection use identical half-open `[startDate, endDate)` logic: `existing.startDate < requested.endDate AND existing.endDate > requested.startDate`.

```mermaid
sequenceDiagram
    participant G1 as Guest A Request
    participant G2 as Guest B Request (Concurrent)
    participant Svc as reservationService.js
    participant DB as MySQL 8.4 (InnoDB)

    par Simultaneous requests for Room 101 on overlapping dates
        G1->>Svc: POST /api/reservations
        G2->>Svc: POST /api/reservations
    end

    Svc->>DB: [Tx 1] BEGIN
    Svc->>DB: [Tx 2] BEGIN
    Svc->>DB: [Tx 1] SELECT ... FROM rooms WHERE roomNumber = 101 FOR UPDATE
    DB-->>Svc: [Tx 1] Row lock acquired (placesInRoom check passes)
    Svc->>DB: [Tx 2] SELECT ... FROM rooms WHERE roomNumber = 101 FOR UPDATE (waits for Tx 1 lock)

    Svc->>DB: [Tx 1] SELECT ID FROM roomreservation WHERE roomNumberID = 101 AND startDate < ? AND endDate > ? FOR UPDATE
    DB-->>Svc: [Tx 1] 0 conflicts
    Svc->>DB: [Tx 1] INSERT INTO roomreservation (...)
    Svc->>DB: [Tx 1] COMMIT
    Svc-->>G1: 201 Created { reservation }

    DB-->>Svc: [Tx 2] Lock granted after Tx 1 commit
    Svc->>DB: [Tx 2] SELECT ID FROM roomreservation WHERE roomNumberID = 101 AND startDate < ? AND endDate > ? FOR UPDATE
    DB-->>Svc: [Tx 2] 1 overlapping row found
    Svc->>DB: [Tx 2] ROLLBACK
    Svc-->>G2: 409 Conflict { error: { code: "RESERVATION_CONFLICT" } }
```

---

## Access Control & `DEMO_MODE` Matrix

| Endpoint                                                    | Guest (Unauthenticated) | `BASE` (Authenticated)           | `ADMIN` (`DEMO_MODE=false`)             | `ADMIN` (`DEMO_MODE=true`)              |
| ----------------------------------------------------------- | ----------------------- | -------------------------------- | --------------------------------------- | --------------------------------------- |
| `GET /health/live`, `GET /health/ready` (+ `/api/health/*`) | Allowed                 | Allowed                          | Allowed                                 | Allowed                                 |
| `GET /api/meta`                                             | Allowed (`no-store`)    | Allowed (`no-store`)             | Allowed (`no-store`)                    | Allowed (`no-store`)                    |
| `POST /api/auth/register`, `POST /api/auth/login`           | Allowed (rate limited)  | Allowed (rotates session)        | Allowed (rotates session)               | Allowed (rotates session)               |
| `POST /api/auth/logout`                                     | Allowed (`204`)         | Allowed (`204`)                  | Allowed (`204`)                         | Allowed (`204`)                         |
| `GET /api/auth/me`                                          | `401`                   | Allowed                          | Allowed                                 | Allowed                                 |
| `GET /api/rooms`, `GET /api/rooms/available`                | Allowed                 | Allowed                          | Allowed                                 | Allowed                                 |
| `GET /api/me/profile`, `PUT /api/me/profile`                | `401`                   | Owner only (`req.auth.username`) | Owner only (`req.auth.username`)        | Owner only (`req.auth.username`)        |
| `GET /api/me/reservations`, `POST /api/reservations`        | `401`                   | Owner only (`req.auth.username`) | Owner only (`req.auth.username`)        | Owner only (`req.auth.username`)        |
| `PATCH /api/reservations/:id`                               | `401`                   | Owner only (`404` otherwise)     | Owner only (`404` even for others' IDs) | Owner only (`404` even for others' IDs) |
| `POST /api/rooms`, `PATCH /api/rooms/:roomNumber`           | `401`                   | `403 FORBIDDEN`                  | Allowed                                 | `403 DEMO_MODE_RESTRICTED`              |
| `GET /api/admin/users`                                      | `401`                   | `403 FORBIDDEN`                  | Allowed (excludes `password`)           | Allowed (excludes `password`)           |
| `POST /api/admin/roles`                                     | `401`                   | `403 FORBIDDEN`                  | Allowed (self & last-admin guarded)     | `403 DEMO_MODE_RESTRICTED`              |
| `DELETE /api/admin/users`                                   | `401`                   | `403 FORBIDDEN`                  | Allowed (self & last-admin guarded)     | `403 DEMO_MODE_RESTRICTED`              |
| `DELETE /api/admin/rooms`                                   | `401`                   | `403 FORBIDDEN`                  | Allowed (blocks active/future stays)    | `403 DEMO_MODE_RESTRICTED`              |

---

## Unified Error Format & Codes

All API errors return JSON in a consistent envelope without stack traces or SQL internals:

```json
{
  "error": {
    "code": "RESERVATION_CONFLICT",
    "message": "Room is already reserved for the selected dates.",
    "details": { "field": "startDate" }
  }
}
```

(`details` is optional and included when field-level or missing-item context is relevant.)

Key domain & security error codes:

- `400`: `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_DATE`, `DATE_IN_PAST`, `INVALID_DATE_RANGE`, `CAPACITY_EXCEEDED`
- `401`: `UNAUTHORIZED`, `INVALID_CREDENTIALS`
- `403`: `FORBIDDEN`, `DEMO_MODE_RESTRICTED`, `CORS_ORIGIN_DENIED`, `CSRF_ORIGIN_DENIED`, `CSRF_ORIGIN_REQUIRED`
- `404`: `NOT_FOUND`, `ROOM_NOT_FOUND`, `RESERVATION_NOT_FOUND`, `USER_NOT_FOUND`
- `409`: `USER_ALREADY_EXISTS`, `ROOM_ALREADY_EXISTS`, `RESERVATION_CONFLICT`, `ROOM_CAPACITY_CONFLICT`, `ROOM_HAS_ACTIVE_RESERVATIONS`, `SELF_ROLE_CHANGE_FORBIDDEN`, `SELF_DELETE_FORBIDDEN`, `LAST_ADMIN_REQUIRED`
- `413`: `PAYLOAD_TOO_LARGE`
- `429`: `RATE_LIMIT_EXCEEDED` (includes `Retry-After` header)
- `500`: `INTERNAL_SERVER_ERROR`

---

## API Contract & Further Reading

- Full **OpenAPI 3.1.0** specification with request/response schemas and examples: [../docs/openapi.yaml](../docs/openapi.yaml)
- Test suite documentation and MySQL 8.4 integration setup: [tests/README.md](./tests/README.md)
- Database schema and least-privilege setup: [../db/README.md](../db/README.md)
