<div align="center">
    <img src="/Frontend/public/tagride-logo.png" height="100px" >
</div>

# TagRide — Full Stack Ride Booking Application

TagRide — *Tag Along. Ride Easy.* — provides **passenger rides** and **small-parcel motorcycle delivery**. Its React frontend includes the public marketing website at `/`, rider and driver web flows, and the staff-only Backend Office at `/office`; the native Android app supports rider, driver, and sender flows. The applications share an Express API backed by PostgreSQL.


---


---

## 📚 Table of Contents

1. [Tech Stack](#tech-stack)
2. [Features](#features)
3. [Screenshots](#screenshots)
4. [Quick Start](#quick-start)
5. [Distributed Runtime (Phase 2)](#distributed-runtime-phase-2)
6. [Quality, CI/CD & Operations (Phase 5)](#quality-cicd--operations-phase-5)
7. [Environment Variables](#environment-variables)
8. [Contributing](#contributing)
9. [License](#license)

---

## ⚙️ Tech Stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=html,css,js,react,nodejs,express,mongo,tailwind,gcp,npm,vercel,git,gmail,postman&perline=7" />
</p>

| **Category**       | **Technologies / Tools**                                              |
| ------------------ | --------------------------------------------------------------------- |
| **Frontend**       | HTML, CSS, React.js, Tailwind CSS, Leaflet (OpenStreetMap)            |
| **Backend**        | Node.js, Express.js, PostgreSQL, Socket.IO, NodeMailer, OpenStreetMap (Nominatim + OSRM) |
| **Distributed Runtime** | Redis 7 (Socket.IO adapter, GEO driver index, shared rate limits), Docker Compose |
| **Authentication** | JWT (JSON Web Token), bcryptjs (bcrypt-compatible hashes)             |
| **Deployment**     | Vercel, Render, Docker Compose (PostgreSQL/Redis/GIS)                 |
| **Dev Tools**      | Postman, npm, Nodemon, ESLint, Custom Logger                          |


---

## ✨ Features

### 🔐 Authentication & Authorization

- Secure email/password login with full form validation
- Email verification and logout functionality
- Forgot and change password support
- Role-based access control (User and Driver)
- Session handling and route protection (unauthorized access is blocked)

### 🧑🏻 User Management

- Edit personal profile details (name, email, phone)
- Ride history tracking
- Form validation for all user inputs

### 📍 Location & Mapping

- Pickup and destination selection with address auto-complete
- Real-time location tracking on interactive maps
- Route visualization with distance and estimated time calculation

### 🚖 Ride Booking System

- Passenger ride categories are separate from motorcycle parcel delivery
- Live ride status updates: Pending, Accepted, Ongoing, Completed, Cancelled
- Concurrency control: A ride request can only be accepted by one driver
- Automatic ride cancellation after timeout
- Accurate fare estimation based on distance and time

### 🌐 Public website and Backend Office

- Responsive TagRide marketing website at `/` describes passenger rides and small-parcel delivery, with locally bundled vehicle artwork and no third-party image dependency.
- The Android app bundles matching passenger-car and delivery-motorcycle artwork for authentication, ride booking, and delivery mode.
- Rider and driver account flows remain available through their existing routes.
- Driver signup leads into an in-person vehicle and identity review. The `/verification-centers` directory lets drivers search by city and state and currently includes a clearly labeled fictional Ikeja demo address for testing only; it is not a real location and must be replaced before launch. A real centre must confirm the biometric method and obtain consent. The signup app does not collect biometric samples.
- This is onboarding guidance only: server-side driver verification gating and a staff approval workflow are not implemented yet.
- Staff sign in to the role-protected Backend Office web app at `/office`; it is separate from public-facing content.

### 🔄 Real-Time Updates

- Socket-based updates for ride status and live locations
- Real-time in-app chat between rider and driver
- Chat messages are stored in the database with timestamps
- Access control ensures only assigned rider and driver can view the conversation

### 👨‍✈️ Driver (Driver) Interface

- Accept or reject incoming ride requests
- Real-time updates for trip progress
- Role-specific access to ride-related actions

### 🧰 System Utilities

- Custom logger to persist frontend and backend logs in the database
- Force reset feature to clear all local app data and recover from unstable states
- Popup alert system for immediate feedback (success, error, warning)

---

## 🖼️ Screenshots

<details>
<summary>Authentication</summary>

![User Auth](./Frontend/public/screens/user-auth.png)

</details>

<details>
<summary>Sidebar Navigation</summary>

![Sidebar](./Frontend/public/screens/sidebar.png)

</details>

<details>
<summary>User Module</summary>

![User Module](./Frontend/public/screens/user-module.png)

</details>

<details>
<summary>Driver Module</summary>

![Driver Module](./Frontend/public/screens/driver-module.png)

</details>

---

## ⚡ Quick Start

### 📁 Project Structure

```

📂 Backend      // Node.js + Express server
📂 Frontend     // React.js application
📂 TagRide-Android  // Android rider app (Kotlin + Compose)

```

### 1. Open the Project

```bash
cd TagRide
```

### 2. Install Dependencies

#### Frontend

```bash
cd Frontend
npm install
```

#### Backend

```bash
cd ../Backend
npm install
```

### 3. Run the Application

#### Frontend (React + Vite)

```bash
npm run dev
```

#### Backend (Node.js + Express)

```bash
npm run dev
```

### 4. Open the App

- **Frontend**: [http://localhost:5173](http://localhost:5173)
- **Backend**: [http://localhost:3000](http://localhost:3000)

---

## 🔀 Distributed Runtime (Phase 2)

The backend runs stateless and can be scaled to multiple instances. PostgreSQL is
the source of truth for accounts, rides, deliveries, and Backend Office data.
Redis carries real-time fan-out, the driver geo index, and shared rate-limit
counters; the application falls back to local in-memory behavior when Redis is
unavailable.

### Local infrastructure (Docker Compose)

```bash
REDIS_PORT=6380 docker compose up -d redis postgres
```

Set `POSTGRES_PASSWORD` in the repository-root `.env` before starting Compose.
`REDIS_PORT` avoids colliding with another Redis already bound to 6379. For
direct local backend runs, set `DATABASE_URL` and `REDIS_URL` in `Backend/.env`.

### Self-hosted GIS (optional, production)

```bash
# Download a regional extract into gis/data (defaults to a small Andorra extract)
./gis/scripts/download-region.sh https://download.geofabrik.de/africa/<region>-latest.osm.pbf
./gis/scripts/prepare-osrm.sh
NOMINATIM_PASSWORD=<secret> docker compose --profile gis up -d
```

For local development, set `OSRM_BASE_URL=http://localhost:5000` and
`NOMINATIM_BASE_URL=http://localhost:8080` in `Backend/.env`. Production
requires explicit HTTPS GIS endpoints; do not expose the public demo services
as a production dependency. See
[`gis/README.md`](./gis/README.md) for extract sizes and resource expectations.
Nominatim is used in place of Photon (roadmap permits either) to avoid an extra
Elasticsearch deployment.

### Runtime behavior

| Concern | With Redis | Without Redis |
| --- | --- | --- |
| Socket events | `@socket.io/redis-adapter` broadcasts to every instance | per-process only |
| Driver discovery | `GEOADD`/`GEOSEARCH` index (`drivers:geo`) | PostgreSQL account/location lookup |
| Rate limiting | shared `rate-limiter-flexible` counters | per-process memory limiter |
| Dispatch state | `dispatch:notified:*` / `dispatch:declined:*` sets (15 min TTL) | in-memory maps |

Dispatch rules: nearby active drivers of the requested vehicle type, excluding
drivers already notified or who declined; acceptance window clamped to 15–30 s
(`DISPATCH_ACCEPT_WINDOW_MS`, default 20 s); a 10 s sweeper re-dispatches expired
pending rides. Driver sockets receive `new-ride` with `dispatch.expiresAt`, may
emit `decline-ride` (ack `{ok, declined}`), and the winning driver triggers
`ride-taken` for the rest. Ride/driver status is claimed atomically in
PostgreSQL, so two instances can never assign the same ride.

`GET /ride/get-fare` now returns `{ fare, distanceTime, polyline }`; the polyline
is OSRM's encoded route geometry (precision 5) and the web app decodes it to draw
real road trajectories. The polyline is persisted on the ride and replayed in
`ride-started`.

Redis going down mid-flight is non-fatal: the adapter publish is guarded, REST
and dispatch fall back to in-process operation, and the client reconnects automatically. Reboot
the backend to re-enable the Socket.IO adapter after a startup without Redis;
rate limiting and geo lookup re-bind on their next attempt.

---

## 🧪 Quality, CI/CD & Operations (Phase 5)

### Tests

```bash
cd Backend
npm test                  # unit + health + integration + concurrency
npm run test:health       # liveness/readiness/metrics contract
npm run test:integration  # legacy fixtures need MongoDB; database-backed runtime needs PostgreSQL
```

The integration test fixture still uses MongoDB models and connects to
`MONGODB_TEST_URL` (default `mongodb://127.0.0.1:27017/tagride_phase5_test`).
The PostgreSQL runtime also requires `DATABASE_URL` and an initialized schema.
The fixture must be migrated to PostgreSQL before the MongoDB test dependency
can be removed.

### Health and observability

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Liveness: process up, uptime, request id. Does not query PostgreSQL. |
| `GET /ready` | Readiness: 503 until PostgreSQL is connected; reports `degraded` when Redis is down. |
| `GET /metrics` | Prometheus text: request counters by route/status, duration sum, memory, PostgreSQL/Redis gauges. Optional `METRICS_TOKEN` bearer gate. |

Every response carries `X-Request-Id` (client-supplied values are accepted only
when they match `[A-Za-z0-9._-]{1,100}`, otherwise a UUID is generated).
SIGINT/SIGTERM stop sweepers, drain HTTP, and close Redis and PostgreSQL.

### Containers

```bash
docker compose up -d redis postgres                  # infrastructure only (dev)
docker compose --profile app up -d --build           # API + web + infra
```

- API: `Backend/Dockerfile` (Node 20 LTS, non-root, `/health` healthcheck; pure-JS bcryptjs keeps the image build dependency-free).
- Web: `Frontend/Dockerfile` (Vite build served by nginx with SPA fallback).
- Ports are bound to loopback by default: `API_PORT` (3035), `WEB_PORT` (3030), `REDIS_PORT` (6380).
- `VITE_SERVER_URL` is baked at build time; set it to a browser-reachable API URL.
- `ENVIRONMENT` and `NODE_ENV` must both be `production` for a deployment. Startup
  then requires a non-local `DATABASE_URL`, 32+ character `JWT_SECRET` and
  separate 32+ character `OFFICE_JWT_SECRET`, `METRICS_TOKEN`, explicit HTTPS
  `CLIENT_URL` and GIS endpoints, and SMTP settings.
- Production web builds require an HTTPS `VITE_SERVER_URL`; Android release
  builds require `-Ptagride.apiBaseUrl=https://<production-api>`.
- Configure `VITE_CURRENCY=NGN` and `VITE_LOCALE=en-NG` for the confirmed Lagos
  launch market; Android supports matching Gradle properties
  `-Ptagride.currencyCode=NGN -Ptagride.localeTag=en-NG`.

### Backend Office

The staff portal is served by the Frontend at `/office/login`; its API is under
`/office`. It has no public staff registration. Provision accounts explicitly
against the intended database with `npm run office:create-staff` from `Backend`,
using `OFFICE_BOOTSTRAP_DATABASE_URL`, `OFFICE_BOOTSTRAP_NAME`,
`OFFICE_BOOTSTRAP_EMAIL`, `OFFICE_BOOTSTRAP_PASSWORD`,
`OFFICE_BOOTSTRAP_CONFIRM=CREATE_STAFF_ACCOUNT`, and optionally
`OFFICE_BOOTSTRAP_ROLE`. Do not put these credentials in source control or
command arguments. Use a unique random `OFFICE_JWT_SECRET`, separate from
`JWT_SECRET`. For Docker Compose, set it in the repository-root `.env`; Compose
passes it to the API container.

The initial office surface currently provides role-gated sign-in, operational
counts, and a read-only failed-delivery support queue. Courier approvals,
case assignment/resolution, editable service/pricing controls, staff management,
and broader operations are not yet implemented.

### CI and load testing

`.github/workflows/ci.yml` runs backend tests against database and Redis services,
frontend lint/build, and both Docker image builds. Add branch protection to make
it a merge gate.

```bash
npm run load:smoke    # dependency-free: CONCURRENCY=25 DURATION_MS=10000
```

For ramp/soak runs, install k6 and provide credentials through the environment
(never commit them):

```bash
k6 run -e BASE_URL=http://localhost:3035 -e RIDER_EMAIL=... -e RIDER_PASSWORD=... Backend/loadtest/k6-load.js
k6 run -e BASE_URL=http://localhost:3035 -e VUS=50 -e DURATION=30m Backend/loadtest/k6-soak.js
```

Local smoke result: 44,397 requests in 10 s (≈4,437 rps), 100% HTTP 200,
p50 5.4 ms / p95 8.2 ms / p99 14.3 ms on the health endpoint.

### Still open in Phase 5

Coverage is not yet measured against the 80% target; Android unit/instrumentation
tests and the 1000-rider / 250-driver k6 scenario have not been run; Sentry,
Prometheus/Grafana, Kubernetes/ECS manifests, 24-hour soak, backup-restore
drills, and account export/deletion/compliance flows remain outstanding.

---

## 🌐 Environment Variables

Create `.env` files in both `Frontend/` and `Backend/` directories.
`.env.example` files are already present in the folders. The repository root
`.env` only feeds Docker Compose (e.g. `REDIS_PORT`).

### Frontend `.env`

```env
VITE_SERVER_URL=http://localhost:3000
VITE_ENVIRONMENT=development
VITE_RIDE_TIMEOUT=90000
```

### Backend `.env`

```env
PORT=3000
CLIENT_URL=http://localhost:5173
NODE_ENV=development
ENVIRONMENT=development
DATABASE_URL=postgresql://postgres:<your-password>@127.0.0.1:5432/TagRide
# Used only by the one-time MongoDB-to-PostgreSQL migration.
MONGODB_DEV_URL=mongodb://127.0.0.1:27017/tagride
JWT_SECRET=<your-jwt-secret>
OFFICE_JWT_SECRET=<a-separate-random-secret-of-at-least-32-characters>
METRICS_TOKEN=<at-least-32-character-random-token-in-production>
# OpenStreetMap services — no API key needed. Override to self-host in production.
NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org
OSRM_BASE_URL=https://router.project-osrm.org
OSRM_FALLBACK_BASE_URL=https://routing.openstreetmap.de/routed-car
OSM_USER_AGENT=TagRide/1.0 (local development)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=465
MAIL_USER=<your-mail-account>
MAIL_PASS=<your-mail-password>
# Redis — omit REDIS_URL to run single-instance with in-memory fallbacks.
REDIS_URL=redis://127.0.0.1:6379
REDIS_KEY_PREFIX=tagride:
# Dispatch and driver freshness
DISPATCH_ACCEPT_WINDOW_MS=20000
DISPATCH_SWEEP_INTERVAL_MS=10000
DRIVER_LOCATION_TTL_MS=90000
RATE_LIMIT_DISABLED=false
# Optional bearer token for GET /metrics
# METRICS_TOKEN=
MAIL_USER=<your-gmail-id>
MAIL_PASS=<your-app-password>
```

---

## 🤝 Contributing

We welcome community contributions! To contribute:

1. Star this repository
2. Fork this repository
3. Create a new branch (`git checkout -b feature/YourFeature`)
4. Commit your changes (`git commit -m 'Add your feature description...'`)
5. Push to the branch (`git push origin feature/YourFeature`)
6. Create a Pull Request

---

## 📝 License

This project is licensed under the [MIT License](LICENSE).

---

**Ready to contribute? Let’s build something amazing together.**
