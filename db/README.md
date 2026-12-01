# Database Schema & Initialization (`db/`)

MySQL 8.4 relational schema, least-privilege application user bootstrap, and reference documentation for the Hotel CRM database.

## Files

- [schema.sql](./schema.sql) — Idempotent DDL (`CREATE TABLE IF NOT EXISTS`) defining all 7 InnoDB tables (`utf8mb4` / `utf8mb4_unicode_ci`), constraints, foreign keys, and indexes.
- [init-app-user.sh](./init-app-user.sh) — Docker MySQL entrypoint / standalone shell script that provisions the least-privilege application user (`hotel_crm_app` by default).
- [../backend/src/db/seed-demo.js](../backend/src/db/seed-demo.js) — Idempotent synthetic demo data seeder (3 accounts, 8 rooms, 5 date-relative reservations).

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    users {
        VARCHAR(64) username PK
        VARCHAR(255) email UK
        VARCHAR(255) password
        TIMESTAMP createdAt
    }

    roles {
        VARCHAR(64) username PK, FK
        VARCHAR(16) role "CHECK IN ('BASE','ADMIN')"
    }

    userinfo {
        VARCHAR(64) username PK, FK
        VARCHAR(32) phone
        VARCHAR(100) surname
        VARCHAR(100) firstName
    }

    sessions {
        CHAR(64) tokenHash PK
        VARCHAR(64) username FK
        DATETIME createdAt
        DATETIME lastActivityAt
        DATETIME expiresAt "CHECK expiresAt > createdAt"
    }

    roominformation {
        INT ID PK
        INT placesInRoom "CHECK > 0"
        VARCHAR(64) roomType
        INT roomCost "CHECK > 0"
    }

    rooms {
        INT roomNumber PK "CHECK > 0"
        INT numberOfRooms "CHECK > 0"
        INT roomArea "CHECK > 0"
        VARCHAR(500) description
        INT roomInformationID UK, FK
    }

    roomreservation {
        INT ID PK
        VARCHAR(64) usernameID FK
        INT roomNumberID FK
        DATE startDate
        DATE endDate "CHECK endDate > startDate"
        INT numberOfPeople "CHECK > 0"
        TIMESTAMP createdAt
    }

    users ||--|| roles : "has role (1:1)"
    users ||--o| userinfo : "has contact profile (1:0..1)"
    users ||--o{ sessions : "owns sessions (1:N)"
    users ||--o{ roomreservation : "makes bookings (1:N)"
    roominformation ||--|| rooms : "describes room (1:1)"
    rooms ||--o{ roomreservation : "reserved in (1:N)"
```

---

## Tables, Constraints & Indexes

| Table | Primary Key | `UNIQUE` Constraints | `CHECK` Constraints | Foreign Keys | Secondary Indexes |
| --- | --- | --- | --- | --- | --- |
| `users` | `username` | `uq_users_email` (`email`) | — | — | — |
| `roles` | `username` | — | `chk_roles_role`: `role IN ('BASE', 'ADMIN')` | `fk_roles_user` → `users(username)` (`ON DELETE CASCADE`) | — |
| `userinfo` | `username` | — | — | `fk_userinfo_user` → `users(username)` (`ON DELETE CASCADE`) | — |
| `roominformation` | `ID` (`AUTO_INCREMENT`) | — | `chk_roominformation_places`: `placesInRoom > 0`<br>`chk_roominformation_cost`: `roomCost > 0` | — | — |
| `rooms` | `roomNumber` | `uq_rooms_room_information_id` (`roomInformationID`) | `chk_rooms_number`: `roomNumber > 0`<br>`chk_rooms_count`: `numberOfRooms > 0`<br>`chk_rooms_area`: `roomArea > 0` | `fk_rooms_room_information` → `roominformation(ID)` (`ON DELETE RESTRICT`) | — |
| `roomreservation` | `ID` (`AUTO_INCREMENT`) | — | `chk_roomreservation_people`: `numberOfPeople > 0`<br>`chk_roomreservation_dates`: `endDate > startDate` | `fk_roomreservation_user` → `users(username)` (`ON DELETE RESTRICT`)<br>`fk_roomreservation_room` → `rooms(roomNumber)` (`ON DELETE RESTRICT`) | `idx_res_room_dates (roomNumberID, startDate, endDate)`<br>`idx_res_user (usernameID)` |
| `sessions` | `tokenHash` (`CHAR(64)`) | — | `chk_sessions_expires`: `expiresAt > createdAt` | `fk_sessions_user` → `users(username)` (`ON DELETE CASCADE`) | `idx_sessions_username (username)`<br>`idx_sessions_expires (expiresAt)` |

### Design Notes

- **Strict `1:1` `rooms` ↔ `roominformation`**: Enforced at the schema level by `UNIQUE (roomInformationID)` on `rooms` plus `ON DELETE RESTRICT` so metadata rows cannot be shared across rooms or silently orphaned.
- **Half-open stay interval integrity**: `chk_roomreservation_dates` guarantees every stored reservation spans at least 1 night (`endDate > startDate`). Overlap checks in the backend use `startDate < requestedEndDate AND endDate > requestedStartDate` backed by `idx_res_room_dates`, allowing back-to-back check-out/check-in on the same day.
- **Explicit parent/child deletion ordering**: Because `roomreservation` uses `ON DELETE RESTRICT`, admin deletions (`DELETE /api/admin/users` and `DELETE /api/admin/rooms`) run inside InnoDB transactions that validate safety invariants first and explicitly delete dependent rows in FK-safe order (`sessions` → `roomreservation` → `userinfo` → `roles` → `users`, or past `roomreservation` → `rooms` → `roominformation`).

---

## Least-Privilege Application User (`init-app-user.sh`)

In Docker Compose ([compose.yaml](../compose.yaml)), `./db/schema.sql` and `./db/init-app-user.sh` are mounted into `/docker-entrypoint-initdb.d/` as `01-schema.sql` and `02-app-user.sh`.

`init-app-user.sh` enforces:

1. **No root runtime usage**: Rejects `DB_USER=root` and requires a non-empty `DB_PASSWORD`.
2. **Identifier validation**: Validates `DB_NAME`, `DB_USER`, and `DB_USER_HOST` against strict allowlists before interpolating SQL.
3. **Minimal DML-only grants**: Runs `REVOKE ALL PRIVILEGES, GRANT OPTION` followed by:
   ```sql
   GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_crm`.* TO 'hotel_crm_app'@'%';
   ```
   The application runtime user cannot execute `DROP`, `ALTER`, `CREATE`, `GRANT`, or access other schemas.

> Note: `docker-entrypoint-initdb.d` runs only when the `mysql_data` volume is initialized for the first time. If you change `DB_USER` or `DB_PASSWORD` after initialization, re-create the volume (`docker compose down -v`) or run `db/init-app-user.sh` manually against the running MySQL instance.

---

## Demo Seed Idempotency & Production Guard

The seeder ([seed-demo.js](../backend/src/db/seed-demo.js)) populates synthetic demo data inside a single transaction and is safe to run repeatedly:

- **Users (`users`, `roles`, `userinfo`)**: Uses `INSERT ... ON DUPLICATE KEY UPDATE` (updating email, bcrypt hash, role, and profile fields for `demo_guest`, `demo_guest2`, and `demo_admin`).
- **Rooms (`rooms`, `roominformation`)**: Locks existing `rooms` rows with `SELECT ... FOR UPDATE` and updates both `roominformation` and `rooms` in place, or inserts a paired `roominformation` + `rooms` record for new room numbers (8 synthetic rooms: `101`, `102`, `201`, `202`, `203`, `301`, `302`, `401`).
- **Reservations (`roomreservation`)**: Computes dates relative to the current calendar date in `HOTEL_TIME_ZONE` (`Europe/Kyiv`) (`-10..-7`, `+2..+5`, `+6..+9`, `+12..+15`, `+3..+7` days) and upserts by `(usernameID, roomNumberID, startDate, endDate)`.
- **Production safeguard**: `assertSeedAllowed()` throws and refuses to run if `NODE_ENV=production` unless `ALLOW_DEMO_SEED=true` is explicitly set.
