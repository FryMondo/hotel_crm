# Frontend Application (`frontend/`)

Vue 3 Single-Page Application (Vue CLI 5, Vue Router 4, custom CSS design system) served in production by unprivileged Nginx (`nginxinc/nginx-unprivileged:1.27-alpine`) with reverse proxying to `/api/*`.

## Directory Structure

```text
frontend/
├── public/
│   ├── index.html                 # HTML shell (lang="uk", Manrope Google Font)
│   └── pictures/                  # Hotel, room, and social icon assets served statically
├── src/
│   ├── main.js                    # App entry point, global base.css import, Vue Router mount
│   ├── App.vue                    # App shell with skip-to-content link, AppHeader, and router-view
│   ├── api/
│   │   └── client.js              # Fetch wrapper (credentials: 'include'), ApiError, Ukrainian error code mapping
│   ├── composables/
│   │   └── useSession.js          # Reactive session store (status, user, initSession deduplication, login/register/logout)
│   ├── router/
│   │   └── router.js              # 9 lazy-loaded routes + catch-all redirect + auth/role guards + document.title sync
│   ├── components/
│   │   └── AppHeader.vue          # Sticky responsive navigation bar with mobile menu drawer & role badge
│   └── pages/
│       ├── HomePage.vue           # Landing page, hero, photo carousels, hotel info & map
│       ├── RoomsPage.vue          # Room catalog + ADMIN create/edit/batch-delete controls
│       ├── ReservationPage.vue    # Live date-range availability search & booking form
│       ├── ReservedRooms.vue      # Guest reservation list + ID-scoped booking modification form
│       ├── AdditionalInfo.vue     # Authenticated guest contact profile form
│       ├── LoginPage.vue          # Email/password sign-in + conditional 1-click demo login when DEMO_MODE=true
│       ├── RegistrationPage.vue   # Guest self-registration (BASE role)
│       ├── AllUsers.vue           # ADMIN user directory, batch role toggle & batch user deletion
│       ├── FAQ.vue                # Accessible accordion covering booking rules & DEMO_MODE
│       ├── styles/                # Page-scoped stylesheets
│       └── validation/
│           └── allValidation.js   # Europe/Kyiv date helpers & client-side form validators
├── nginx.conf                     # SPA fallback, /api/ proxy (X-Forwarded-Proto preserved), security headers, cache rules, /health
├── vue.config.js                  # Local devServer proxy (/api -> http://localhost:3000)
└── Dockerfile                     # Multi-stage Node 22 build -> nginx-unprivileged:1.27-alpine
```

---

## Navigation & Session State Flow

`router.beforeEach` ensures the reactive session state is resolved via `GET /api/auth/me` before rendering protected or admin-only routes. Concurrent calls to `initSession()` share a single in-flight promise (`initPromise`).

```mermaid
flowchart TD
    Nav["Route Navigation (to)"] --> CheckState{"sessionState.status<br/>idle or loading?"}
    CheckState -->|Yes| Init["useSession.initSession()<br/>GET /api/auth/me (cookie)"]
    CheckState -->|No| AuthCheck
    Init -->|200 OK + user| SetAuth["status = authenticated<br/>user = { username, email, role }"]
    Init -->|401 / error| SetGuest["status = guest<br/>user = null"]
    SetAuth --> AuthCheck
    SetGuest --> AuthCheck

    AuthCheck{"to.meta.requiresAuth<br/>and not authenticated?"}
    AuthCheck -->|Yes| RedirLogin["Redirect to /login<br/>?redirect=to.fullPath"]
    AuthCheck -->|No| AdminCheck{"to.meta.requiresAdmin<br/>and role !== 'ADMIN'?"}
    AdminCheck -->|Yes| RedirHome["Redirect to /"]
    AdminCheck -->|No| Render["Render Target Page<br/>& update document.title"]
```

---

## UX, Date Validation & Accessibility

- **Hotel-Timezone Stay Dates (`Europe/Kyiv`)**: [allValidation.js](./src/pages/validation/allValidation.js) computes `getHotelTodayIso()` using `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' })` rather than browser-local midnight or UTC, enforcing `startDate >= hotelToday` and `endDate > startDate` (minimum 1 night) consistently with the backend.
- **Live Availability & Conflict Preservation**: On `/reservation`, changing valid dates automatically queries `GET /api/rooms/available` (with request sequence tracking to discard stale out-of-order responses) and calculates stay nights and estimated total cost. If a `409 RESERVATION_CONFLICT` occurs on submit, form selections remain intact.
- **Centralized API Error Handling**: [client.js](./src/api/client.js) sends all requests with `credentials: 'include'`, parses structured `{ error: { code, message, details } }` responses into `ApiError`, and maps backend error codes to localized Ukrainian messages.
- **Accessibility (a11y) & Responsive Design**:
  - Skip link (`#main-content`), semantic `<main>`/`<header>`/`<nav>` landmarks, `aria-current="page"`, and `:focus-visible` outlines (`--color-focus`).
  - Form inputs bind `aria-invalid` and `aria-describedby` to inline error messages and hints, and focus moves to the first invalid field on failed submit.
  - Status/error banners use `role="status"` (`aria-live="polite"`) or `role="alert"`; FAQ items implement `aria-expanded` / `aria-controls` / `hidden`.
  - Respects `@media (prefers-reduced-motion: reduce)` (disables smooth scroll, transitions, and HomePage auto-carousel rotation), applies `font-variant-numeric: tabular-nums` on tables/prices/dates, and supports viewports down to `360px` without horizontal page overflow.

---

## Full UI Gallery

All screenshots below were captured from the live Docker Compose stack seeded with synthetic demo data (`DEMO_MODE=true`).

### Public & Guest Authentication Pages

| Home (`/`)                            | Login (`/login`)                        |
| ------------------------------------- | --------------------------------------- |
| ![Home Page](../docs/images/home.png) | ![Login Page](../docs/images/login.png) |

| Registration (`/registration`)                        | FAQ (`/FAQ`)                        |
| ----------------------------------------------------- | ----------------------------------- |
| ![Registration Page](../docs/images/registration.png) | ![FAQ Page](../docs/images/faq.png) |

### Room Catalog & Booking Flow

| Rooms Catalog (`/rooms`)                   | Room Reservation (`/reservation`)                   |
| ------------------------------------------ | --------------------------------------------------- |
| ![Rooms Catalog](../docs/images/rooms.png) | ![Reservation Page](../docs/images/reservation.png) |

| My Reservations (`/reserved`)                   | Guest Profile (`/additional`)                |
| ----------------------------------------------- | -------------------------------------------- |
| ![My Reservations](../docs/images/reserved.png) | ![Guest Profile](../docs/images/profile.png) |

### Administrator Views (`demo_admin`)

| Admin Room Management (`/rooms`)               | User Management (`/allUsers`)                  |
| ---------------------------------------------- | ---------------------------------------------- |
| ![Admin Rooms](../docs/images/rooms-admin.png) | ![Admin Users](../docs/images/admin-users.png) |

### Mobile Views (`360px` Viewport)

| Mobile Home (`/`)                              | Mobile Rooms (`/rooms`)                          |
| ---------------------------------------------- | ------------------------------------------------ |
| ![Mobile Home](../docs/images/mobile-home.png) | ![Mobile Rooms](../docs/images/mobile-rooms.png) |
