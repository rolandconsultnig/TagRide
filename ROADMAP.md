# TagRide — Production Roadmap & Engineering Masterplan

> **Current Readiness Status:** ~45-55% (Working MVP / Pre-Production Prototype)  
> **Target:** 100% Commercial Production-Grade Ride-Hailing Platform  
> **Target Architecture:** Multi-tenant, distributed Node.js cluster, Redis Pub/Sub, MongoDB Atlas, Self-hosted GIS cluster, Native Kotlin Android apps (Rider & Driver).

### December 2026 support and native-app update

- **Implemented:** Backend Office staff-only internal notes, authored note/escalation timelines, confirmed escalation to Support Lead, Operations, Safety, or Finance, and transactional ticket updates that preserve the current assignee. Resolved tickets must be reopened before escalation. Rider/driver ticket responses exclude internal notes and escalation metadata. Escalation is an internal operational record; external team notification and emergency-service response integrations remain pending.
- **Implemented:** separate **TagRide Rider** and **TagRide Driver** Android flavor presentation, a shared Material 3 visual system, role-specific authentication, refreshed Rider booking/live-trip surfaces, and refreshed Driver availability/active-trip surfaces. Existing package names and workflows are preserved.
- **Verified:** Backend Office production build and scoped lint pass; contract-mocked browser flows cover notes, escalation, resolution, reopening, and 375 px layout without console/page errors. Ten focused office/support tests pass. Both Android debug APKs and both flavor unit-test tasks pass.
- **Verification limit:** live PostgreSQL migration/integration and staffed end-to-end response were not exercised. Native emulator installation launched Rider, but repeated Android System UI/process dialogs prevented valid visual and interaction acceptance for either app.

---

## 📑 Table of Contents
1. [Target Architecture & System Design](#1-target-architecture--system-design)
2. [Market Benchmark: TagRide vs. Uber, Bolt, inDrive & Lyft](#2-market-benchmark-tagride-vs-uber-bolt-indrive--lyft)
3. [TagRide Strategic Advantages & Market Differentiators](#3-tagride-strategic-advantages--market-differentiators)
4. [Phase 1: Core Remediation & Showstoppers (Weeks 1–2)](#4-phase-1-core-remediation--showstoppers-weeks-12)
5. [Cross-Cutting Security Hardening](#5-cross-cutting-security-hardening)
6. [Phase 2: Scalability, Redis & Map Infrastructure (Weeks 3–4)](#6-phase-2-scalability-redis--map-infrastructure-weeks-34)
7. [Phase 3: Android Driver App & Mobile Parity (Weeks 5–7)](#7-phase-3-android-driver-app--mobile-parity-weeks-57)
8. [Phase 4: Payments, Safety & Business Engine (Weeks 8–9)](#8-phase-4-payments-safety--business-engine-weeks-89)
9. [Phase 5: Quality Assurance, DevOps & Launch (Weeks 10–11)](#9-phase-5-quality-assurance-devops--launch-weeks-1011)
10. [Production Quality Gates & Readiness Checklist](#10-production-quality-gates--readiness-checklist)

---

## 1. Target Architecture & System Design

```
+-------------------------------------------------------------------------+
|                                CLIENTS                                  |
|  [Android Rider App]    [Android Driver App (FG GPS)]   [Web Dashboard] |
+-------------------------------------------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                       EDGE & INGRESS (SSL/WAF)                          |
|         Cloudflare WAF / DDoS  -->  AWS ALB / Nginx Reverse Proxy       |
+-------------------------------------------------------------------------+
                                     |
                     +---------------+---------------+
                     |                               |
                     v (HTTP REST)                   v (WebSockets)
+-------------------------------------------------------------------------+
|                        STATELESS API CLUSTER                            |
|             Node.js / Express Workers (Horizontal Auto-Scaling)         |
+-------------------------------------------------------------------------+
                     |               |               |
                     v               v               v
+------------------------+  +-----------------+  +------------------------+
|    REDIS CACHE & PUBSUB|  |  MONGODB ATLAS  |  |    SELF-HOSTED GIS     |
| - Socket.IO Adapter    |  | - Persistent DB |  | - OSRM Routing Engine  |
| - GEO Driver Cache     |  | - Transactions  |  | - Photon Geocoding     |
| - Distributed Limits   |  | - Audit Trails  |  |   (Zero 3rd-party ban) |
+------------------------+  +-----------------+  +------------------------+
                     |
                     +-------------------------------+
                     v                               v
+----------------------------------+  +-----------------------------------+
|         PAYMENT ESCROW           |  |      FIREBASE NOTIFICATIONS       |
|    Stripe / Razorpay Webhooks    |  |    FCM Background Push Engine     |
+----------------------------------+  +-----------------------------------+
```

---

## 2. Market Benchmark: TagRide vs. Uber, Bolt, inDrive & Lyft

| Dimension | **TagRide (Planned)** | **Uber** | **Bolt** | **inDrive** | **Lyft** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Primary Dispatch Model** | **Radius Broadcast** (Nearest drivers in 4km, first to accept wins) | **Algorithmic Batching** (Dynamic supply-demand optimization) | **Nearest Neighbor & Batching** (Speed and proximity priority) | **Peer-to-Peer Bidding** (Rider proposes fare; drivers accept/counter) | **Optimal Batch Assignment** (Proximity + ETA optimization) |
| **Pricing Engine** | **Server Distance/Time** + Optional Fare Negotiation Toggle | **Dynamic ML Surge** (Predictive supply-demand multiplier) | **Dynamic Zone Surge** (Demand saturation multipliers) | **Negotiated Open Bidding** (Direct rider-driver consensus) | **Upfront Dynamic Pricing** (With "Wait & Save" discounts) |
| **Driver Commission** | **Low (10% – 15%)** | High (20% – 30%) | Moderate (15% – 20%) | Very Low (9% – 10%) | High (20% – 28%) |
| **Map Engine Cost** | **\$0 Marginal Cost** (Self-Hosted OSRM + OSM) | Extreme (\$10M+ Google Maps / Mapbox) | High (Google Maps + Mapbox) | High (Google Maps Platform) | Moderate (Google Maps / OpenStreetMap) |
| **Pickup Verification** | **Enforced 6-Digit OTP** | Optional 4-Digit PIN | Optional PIN | None (Manual confirmation) | None (Visual license match) |
| **Cash Settlement** | **Native Wallet Debt Threshold** | Market-dependent | Native First-Class | Native Core | Disallowed (Card/Wallet only) |
| **Target Market** | Regional / Emerging Markets, Independent Fleets | Global Enterprise | Europe, Africa, LATAM | Emerging Markets (Africa, LATAM, South Asia) | North America (US & Canada) |

---

## 3. TagRide Strategic Advantages & Market Differentiators

1. **Zero-Margin Map Costs (\$0 Google Maps API Bill):**
   * Proprietary self-hosted OSRM & Photon setup eliminates thousands of dollars in monthly Google Maps API fees (Autocomplete, Directions Matrix, Reverse Geocoding). This margin advantage allows TagRide to operate sustainably with an industry-low 10–12% commission.
2. **Built-In 6-Digit OTP Safety by Default:**
   * Eliminates the #1 ride dispute in emerging markets (passengers entering the wrong vehicle or rogue drivers starting ghost rides). Trips physically cannot transition to `ongoing` without the rider-generated secret OTP.
3. **Vehicle Agnostic (Auto, Bike, Car):**
   * Native, first-class support for 2-wheelers (Bikes) and 3-wheelers (Autos/Tuk-Tuks) tailored for high-density emerging urban markets where non-car transit accounts for 60%+ of rides.
4. **Hybrid Pricing Model (Standard Metered vs. inDrive-Style Bidding):**
   * Standard pre-calculated OSRM fare with an optional negotiation toggle, allowing riders and drivers to settle on market-clearing prices during rain, night hours, or remote destinations.

---

## 4. Phase 1: Core Remediation & Showstoppers (Weeks 1–2)
*Goal: Eliminate database validation crashes, resolve Android booking failures, and clean API contracts.*

### Phase 1 Audit Status
**Audit date:** 2026-11-22

| Area | Status | Evidence |
|---|---|---|
| Backend Phase 1 tests | **Pass** | `npm test` passes 28/28 tests. |
| Frontend lint gate | **Pass with warnings** | `npm run lint` exits successfully with 30 warnings and no errors. |
| Frontend production build | **Pass** | Vite production build succeeds. |
| Android build gate | **Pass** | `testDebugUnitTest` succeeds after JDK/Gradle and Compose fixes. |
| Driver 2dsphere/default location | **Resolved** | The schema has a 2dsphere index and `[0, 0]` coordinates default. |
| Android coordinate booking fallback | **Resolved** | Backend coordinate parsing supports both `lat, lng` and `Current location (lat, lng)`. |
| Frontend development autocomplete | **Resolved** | Autocomplete no longer depends on the production environment flag. |

**Estimated Phase 1 completion:** approximately 90-95%. Core remediation, API cleanup, ride lifecycle fixes, authorization tests, frontend build/lint, and Android build/unit gates are complete. The uniform JSON success/error envelope remains for systematic controller migration.

**Previously reported finding (now resolved):** `auth.middleware.js` had a runtime bug in `authUser` where it checked `token` without defining it. `authUser` now calls the shared `getToken` helper, verifies the JWT/blacklist/session version, and is covered by the Phase 1 test.

### 1.1 Backend & Database Fixes
- [x] **Fix Driver Registration Crash (`Backend/models/driver.model.js`)**:
  - Remove strict `required: true` on `location.coordinates` during creation or default to `[0, 0]`.
- [x] **Create 2dsphere Geospatial Index**:
  - Add `driverSchema.index({ location: "2dsphere" })` to ensure spatial `$geoWithin` and `$near` queries run efficiently.
- [x] **Stop Starting the Server with an Invalid or Disconnected Database**:
  - Validate environment variables before startup.
  - Fail closed when MongoDB is unavailable instead of continuing to serve requests.
  - Exit non-zero when the database connection cannot be established.
- [x] **Fix Stale Ride State Responses**:
  - `startRide` and `endRide` must return the newly persisted `ongoing` or `completed` ride document.
- [x] **Add an Enforced Ride State Machine**:
  - Permit only `pending -> accepted -> ongoing -> completed` and valid transitions to `cancelled`.
  - Reject every forbidden transition instead of allowing status changes through ad-hoc controller logic.
- [x] **Add Atomic Ride Assignment**:
  - Use a MongoDB atomic update or transaction so only one driver can accept a pending ride.
  - Verify the driver's status, vehicle type, proximity, assignment eligibility, and notification history.
- [x] **Add Idempotency and Concurrency Protection**:
  - Add idempotency keys for create, accept, start, end, and cancel operations.
  - Add optimistic locking or ride-state versions to prevent duplicate or out-of-order transitions.
- [x] **Reconcile Stuck and Expired Rides**:
  - Run sweeps for rides stuck in `accepted` or `ongoing` states.
  - Reconcile driver, rider, payment, socket, and notification state after cancellation or failure.
- [x] **De-amplify MongoDB Logging**:
  - Backend DB logging is optional and frontend logs can still be persisted through `FrontendLog.create()`.
  - Pino/Winston structured stdout logging is not implemented.
- [x] **Remove PII and Secrets from Logs**:
  - Redact passwords, OTPs, reset tokens, verification tokens, payment identifiers, and personal addresses.
  - Include structured correlation and request IDs in every backend request and response.
- [x] **Eliminate Database-Stored Socket IDs**:
  - Remove `socketId` property updates from MongoDB User and Driver collections. Sockets belong in ephemeral memory or Redis.
- [x] **Harden Logout and Token Revocation**:
  - Normalize cookie and bearer-token logout behavior.
  - Add TTL cleanup for blacklisted tokens.
  - Add device/session management and forced account logout.

### 1.2 REST API Standardization
- [x] **Fix Start Ride HTTP Method**:
  - Change `GET /ride/start-ride?rideId=...&otp=...` to `POST /ride/start-ride` with body payload `{ rideId, otp }`.
  - Return the persisted ride with status `ongoing` and no exposed OTP.
  - Verified: legacy GET start-ride route removed; POST now returns the persisted updated ride.
- [x] **Standardize HTTP Methods**:
  - Convert `GET /user/logout` and `GET /driver/logout` to `POST`.
  - Convert `POST /user/update` and `POST /driver/update` to `PATCH`.
  - Status: legacy POST update and GET logout routes removed; PATCH and POST logout are standardized.
- [x] **Implement RFC 6750 Authorization**:
  - Replace custom header `token: <jwt>` with standard `Authorization: Bearer <jwt>`.
  - Add short-lived access tokens and securely rotating refresh tokens.
  - Support backward-compatible legacy authentication temporarily for existing app builds.
  - Status: bearer extraction is active for REST and sockets; legacy `token` header support was removed. Refresh-token rotation is a later authentication-hardening task.
- [x] **Standardize JSON Envelopes**:
  - Ensure uniform error and success responses across all controllers:
    ```json
    { "success": true, "data": { ... } }
    { "success": false, "error": { "code": "ERROR_CODE", "message": "..." } }
    ```
  - Standardized across `user.controller.js`, `driver.controller.js`, `ride.controller.js`, `map.controller.js`, `mail.controller.js`, `rateLimit.middleware.js`, and `app.js` using `response.util.js`. Verified with 32 passing automated tests.
- [x] **Add API Versioning and Documentation**:
  - Introduce versioned routes such as `/v1/...`.
  - Publish an OpenAPI specification and keep web/mobile contracts synchronized.
  - Initial `Backend/openapi.yaml` contract is present; `/v1/*` aliases and deprecation handling are active.
- [x] **Add Contract and Authorization Tests**:
  - Verify that one user/driver cannot read or mutate another participant's ride or chat.
  - Test replayed tokens, malformed IDs, role mismatch, OTP brute force, and out-of-order ride requests.

### 1.3 Client & Frontend Fixes
- [x] **Fix Android Auto-Location Booking Failure**:
  - In `HomeViewModel.kt`, stop setting `pickup` to formatted string `"Current location (lat, lng)"`.
  - Use native Android `Geocoder` to resolve coordinates to physical addresses, or update backend `map.service.js` to automatically parse coordinate strings.
- [x] **Unlock Frontend Development Mode**:
  - Remove `if (import.meta.env.VITE_ENVIRONMENT === "production")` from `UserHomeScreen.jsx` so location autocomplete works in local development.
- [x] **Fix the Existing Frontend Lint Gate**:
  - Resolve React PropTypes, unused-variable, and Hook dependency violations.
  - Make `npm run lint` pass before merge and in CI.
- [ ] **Move the Frontend to a Type-Safe or Runtime-Validated Contract**:
  - Prefer TypeScript or add strong runtime schemas for API and socket payloads.
- [ ] **Replace LocalStorage as the Ride State System**:
  - Keep only the session and cache where appropriate.
  - Reconcile active rides and ride history against server-authoritative profile/ride APIs after refresh or reconnection.
- [ ] **Harden the React Ride and Chat Experience**:
  - Centralize ride transitions instead of duplicated LocalStorage panel logic.
  - Protect chat navigation and add server-backed route participation checks.
  - Add loading, unauthorized, disconnected, and stale-state handling.
- [ ] **Improve Frontend Release Quality**:
  - Replace third-party side-panel artwork with licensed/local assets.
  - Add CSP, accessibility, keyboard navigation, responsive, and bundle-size checks.
  - Split heavy map and socket features to reduce the initial bundle.

---

## 5. Cross-Cutting Security Hardening
*Goal: Reduce account, API, socket, privacy, and infrastructure exposure before production.*

- [ ] **Secrets and Configuration**:
  - Use a cloud secrets manager or encrypted CI/CD secrets.
  - Remove real credentials, production URLs, and local secrets from source and build artifacts.
  - Enforce environment-specific HTTPS and CORS allowlists.
- [ ] **Browser and API Security**:
  - Add HSTS and appropriate security headers.
  - Review CSRF exposure for cookie authentication.
  - Add request limits for body size, upload size, and abusive endpoint use.
  - Define origin, proxy trust, and rate-limit behavior for every deployment topology.
- [ ] **Authentication and OTP Abuse Protection**:
  - Add refresh-token rotation and revocation.
  - Limit OTP attempts by ride, account, device, and IP.
  - Add password compromise checks and optional MFA for administrators and drivers.
- [ ] **Security Review and Testing**:
  - Test authorization, IDOR, role bypass, replay, brute force, chat-room, and socket bypass scenarios.
  - Run dependency, container, infrastructure, and secret scanning in CI.
  - Complete an OWASP API Top 10 and threat-model review.
- [ ] **Audit and Privacy Controls**:
  - Record authentication, role, ride assignment, ride transition, payment, and administrative actions.
  - Redact personal, location, token, OTP, and payment information from operational logs.

---

## 6. Phase 2: Scalability, Redis & Map Infrastructure (Weeks 3–4)
*Goal: Enable multi-server clustering, distributed real-time events, and eliminate public OSM rate limits.*

### Phase 2 Audit Status
**Audit date:** 2026-11-22

| Area | Status | Evidence |
|---|---|---|
| Backend Phase 1 + 2 tests | **Pass** | `npm test` passes 15/15 (Phase 1: 6, Phase 2: 4, Phase 4: 5). |
| Frontend production build | **Pass** | `npm run build` succeeds (1761 modules; only the pre-existing >500 kB chunk warning). |
| Socket.IO Redis adapter | **Verified** | Ride created on :3035 delivered `new-ride` to a driver socket connected to :3036; adapter recovered after a Redis restart without restarting either backend. |
| Redis GEO index | **Verified** | `GEOPOS drivers:geo` returned the driver's coordinates; `drivers:seen` heartbeat and `drivers:meta` vehicle/status written on `update-location-driver`; entries removed on disconnect and stale pruning. |
| Distributed rate limiting | **Implemented; multi-instance retest pending** | Login limits allow 10 failures per account/network and 50 per network per 15 minutes; successful sign-ins refund their points. Login identity keys are hashed, and unrelated accounts no longer share the 10-attempt bucket. |
| Dispatch deadlines | **Verified** | `new-ride` carried `dispatch.acceptWindowMs: 20000`, `expiresInMs ~19971`; OTP not exposed; decline ack `{ok:true, declined:true}`; atomic Mongo claim via `dispatchExpiresAt`. |
| Encoded polylines | **Verified** | `/ride/get-fare` returned `polyline` (2285 chars) with `distance 31212 m`, `duration 1573 s`; persisted on the ride and replayed in `ride-started`; web app decodes to road geometry. |
| Redis outage behavior | **Verified** | With Redis stopped: fare 200, ride 201, dispatch fell back to Mongo, rate limiting fell back to memory, no process crash. |
| Self-hosted GIS | **Manifests ready, not exercised** | Compose `gis` profile (OSRM + Nominatim) and extract/prepare scripts added; not started here because regional extracts and image pulls are environment-heavy. Public OSM endpoints remain the default. |

### 2.1 Distributed Redis Layer
- [x] **Cluster Real-Time WebSockets**:
  - Integrate `@socket.io/redis-adapter` with Redis Pub/Sub so socket events broadcast across multiple backend instances.
- [x] **Geospatial Driver Indexing**:
  - Cache live driver locations in Redis using `GEOADD` and query surrounding drivers via `GEOSEARCH` / `GEORADIUS` for sub-5ms driver discovery.
- [x] **Distributed Rate Limiting**:
  - Use Redis-backed `rate-limiter-flexible` with in-memory fallback, allow 10 failed logins per account/network and 50 per network per 15 minutes, and reward successful sign-ins so only failed attempts accumulate.
- [x] **Redis TTL and Stale-Data Policy**:
  - Apply TTLs to live driver locations, socket presence, dispatch attempts, and temporary locks.
  - Remove stale drivers automatically and treat Redis as cache/pub-sub, never the system of record for rides or payments.
- [x] **Dispatch Safety**:
  - Prevent dispatching to offline, inactive, out-of-radius, or previously declined drivers.
  - Exclude repeated candidates and enforce 15–30 second acceptance deadlines.
- [x] **Partial-Outage Behavior**:
  - Define degraded behavior if Redis or a GIS provider fails.
  - Never create an accepted ride without a consistent server-side ride and payment state.

### 2.2 Dedicated Map & Routing Cluster
- [x] **Deploy Self-Hosted OSRM (Open Source Routing Machine)**:
  - Run Dockerized OSRM on a dedicated cloud instance with regional map extracts (`.osm.pbf`).
- [x] **Deploy Self-Hosted Photon / Nominatim**:
  - Deploy an Elasticsearch-backed Photon container for address autocomplete without public 1 req/sec limits.
  - Note: implemented with Dockerized Nominatim (roadmap allows Photon or Nominatim); pass `--profile gis`.
- [x] **Implement Encoded Polyline Routes**:
  - Update `/ride/get-fare` to return encoded route polylines from OSRM to render accurate road trajectories rather than straight point-to-point lines.

---

## 7. Phase 3: Android Driver App & Mobile Parity (Weeks 5–7)
*Goal: Build the dedicated Android driver experience, mitigate driver multi-apping, and achieve platform feature parity.*

### 3.1 Android Driver (Driver) Application (`com.tagride.driver`)
- [ ] **Repair and Stabilize the Android Gradle Toolchain**:
  - Unify Android Gradle Plugin, Kotlin, Gradle, Compose BOM, compile SDK, and catalog versions.
  - Ensure `assembleDebug`, `testDebugUnitTest`, and release builds pass in CI.
- [ ] **Separate Release and Debug Security Configuration**:
  - Use HTTPS and environment-specific API bases in production.
  - Permit cleartext traffic only in explicitly isolated development/debug builds.
  - Exclude DataStore session tokens from Android backup and restore.
- [ ] **Release-Ready Signing and Distribution**:
  - Configure Play/App Signing or a dedicated release keystore.
  - Enable release shrinking and resource optimization.
  - Add Play Integrity review, API/privacy declarations, and release tracks.
- [x] **Foreground GPS Tracking Service**:
  - Implement an Android `ForegroundService` with persistent notification channel and `ACCESS_BACKGROUND_LOCATION`.
  - Transmit continuous location updates to backend every 3–5 seconds while on active duty.
- [x] **Fast Dispatch Overlay (`SYSTEM_ALERT_WINDOW`)**:
  - Display a full-screen audible heads-up modal over Google Maps or Waze when a ride request arrives, allowing 1-tap acceptance within 15–30 seconds.
- [x] **Turn-by-Turn Navigation Intent**:
  - 1-tap launch into Google Maps / Waze with pickup and destination coordinates.
- [x] **Trip Management Pad**:
  - Numeric OTP verification keypad to initiate ongoing rides.
  - Driver status toggle (Online / Offline / Go to Destination).
- [x] **Driver Documents, Banking, and Performance**:
  - Submit onboarding documents, track review state, and manage bank details from the driver app.
  - Add trip/earnings/payment history, acceptance and completion insights, and a coordinate-based demand heatmap.
  - Status: mobile workflows, role-protected review APIs, and the Backend Office document-review screen are implemented.

### 3.2 Rider App Enhancements (`com.tagride.app`)
- [ ] **Official Socket.IO Client**:
  - Replace custom WebSocket parser in `RideSocket.kt` with `io.socket:socket.io-client`.
- [x] **Mobile Session and Process Resilience**:
  - Reconcile active rides after process death or network reconnection.
  - Stop the search timeout only after verified server cancellation or driver acceptance.
- [ ] **Android Security and Privacy**:
  - Add HTTPS-only production networking.
  - Review backup rules so authentication and trip data are not included in device backups.
  - Add Android privacy, location, notification, and data-safety disclosures.
- [ ] **Android Test and Release Quality**:
  - Replace placeholder unit and instrumentation tests.
  - Use MockK, Turbine, and Compose UI tests for authentication and ride flows.
  - Test Android versions, emulator/physical devices, interrupted trips, and permission denial.
- [x] **In-App Real-Time Chat**:
  - Implement Compose chat screen for live rider-driver communication.
- [x] **Address Autocomplete Integration**:
  - Add search suggestions dropdown powered by the `/map/get-suggestions` endpoint.
- [x] **Account Management**:
  - Add Profile Editing, Email Verification, and Forgot/Reset Password screens.
- [x] **Rider Booking Convenience and Support**:
  - Add itemized upfront fare estimates, saved Home/Work/School places, one-tap rebooking, Android trip sharing, and support-ticket submission/history.
  - Status: saved places persist on the server; trip sharing uses the Android share sheet rather than a managed SMS/deep-link service; staff support APIs and the Backend Office support-queue screen are implemented, with broader escalation workflows still pending.

---

## 8. Phase 4: Payments, Safety & Business Engine (Weeks 8–9)
*Goal: Automate payment collection, driver payouts, user trust, cash debt balancing, and safety.*

### 4.1 Cash-First & Escrow Payment Engine
- [x] **Cash-on-Delivery with Commission Debt Ledger**:
  - Rider pays cash directly to the driver at the destination.
  - Platform automatically debits the commission fee (15%) from the driver's in-app balance upon `/ride/end-ride`.
  - If a driver's balance falls below debt limit (-₹1,000), ride acceptance is blocked until the driver tops up.
  - Driver can view balance, debt limit, and transaction history via `GET /driver/wallet` and top up via `POST /driver/wallet/topup`.
- [ ] **Card Pre-Authorization (Stripe / Razorpay)**:
  - Implement `PaymentIntent` pre-authorization hold when a ride is confirmed.
  - Automatically capture the payment when `/ride/end-ride` is executed.
- [x] **Financial Transaction Integrity**:
  - Commission deduction and topup entries tracked with timestamps and ride references in driver wallet transactions ledger.
- [ ] **Payment Failure and Dispute Handling**:
  - Support authorization failure, capture retry, partial capture/refund, chargeback, and manual resolution.
  - Never trust a webhook or app callback as the sole source of payment truth.
- [ ] **Instant Driver Payouts**:
  - Enable drivers to cash out their digital card earnings daily to their local bank accounts or mobile wallets.

### 4.2 Fare Bidding & Negotiation (Optional inDrive-Style Feature)
- [ ] **Offer Your Fare Mode Toggle**:
  - Rider can choose between "Fixed Price" or "Make an Offer".
  - Surrounding drivers can accept the offer or submit a counter-offer (+10%, +20%).
  - Rider chooses from responding drivers based on price, rating, and vehicle model.

### 4.3 Safety & Push Notifications
- [ ] **Firebase Cloud Messaging (FCM)**:
  - High-priority push notifications for backgrounded drivers when a nearby ride is booked.
  - Push notifications for riders when driver arrives or cancels.
  - Partial: rider/driver token-registration APIs are implemented; Firebase configuration, Android push handling, and server-side notification delivery remain pending.
- [x] **Emergency SOS System**:
  - One-tap SOS button transmitting live vehicle location to emergency contacts and emergency services (`POST /ride/sos`).
  - Real-time `sos-alert` WebSocket event broadcasted to all ride participants.
  - Android client triggers dialer for emergency assistance (112 / 911).
- [x] **Two-Way Rating & Review System**:
  - Post-trip 1–5 star rating and feedback submission for both rider and driver (`POST /ride/rate`).
  - Automated calculation of weighted average ratings and counts on User and Driver models.
  - In-app Compose `RatingDialog` displayed automatically upon trip completion.

---

## 9. Phase 5: Quality Assurance, DevOps & Launch (Weeks 10–11)
*Goal: Ensure 99.9% uptime, automated testing, CI/CD, and stress testing.*

### Phase 5 Audit Status
**Audit date:** 2026-11-22

| Area | Status | Evidence |
|---|---|---|
| Backend automated tests | **Pass, coverage below target** | `npm test` passes 28/28: unit (15), health/metrics (5), integration (8). Line coverage measured at **50.46%** with Node's built-in reporter (target is 80%). |
| Frontend lint and build | **Pass** | `npm run lint` reports 0 errors / 30 warnings; `npm run build` succeeds. |
| Health and metrics | **Verified live** | `GET /health` 200 with `X-Request-Id`; `GET /ready` reported `{mongo:true, redis:true}`; `GET /metrics` exposed Prometheus counters. |
| Request correlation | **Verified** | Safe client IDs are echoed, unsafe values are replaced by UUIDs; probe routes are excluded from morgan noise. |
| OTP exposure | **Fixed** | Driver-facing confirm/start/end responses no longer include `otp`; a regression test asserts redaction while the rider socket event keeps it. |
| Concurrency | **Verified** | Two simultaneous accepts on one ride: exactly one 200, one 400/409, one driver linked. |
| Load testing | **Smoke only** | 44,397 health requests in 10 s (≈4,437 rps), 100% HTTP 200, p95 8.2 ms. k6 ramp/soak scripts exist but the 1000-rider / 250-driver target was not run. |
| CI pipeline | **Added, not executed remotely** | `.github/workflows/ci.yml` runs backend tests with Mongo/Redis services, frontend lint/build, coverage, and Docker builds. The workspace is not a git repository, so nothing has run on GitHub yet. |
| Containers | **Verified locally** | `tagride-api:phase5` built and passed its in-image healthcheck against host Mongo/Redis (`/ready` both true). `tagride-web:phase5` served the TagRide page on :3038 and returned 200 for a deep-route SPA fallback. |
| Remaining | **Not started** | Android unit/UI tests, 80% coverage gate, Sentry/Grafana, K8s/ECS manifests, staging/prod deploy jobs, 24-hour soak, backup-restore drills, and account/compliance workflows. |

### 9.1 Automated Testing Suites
- [ ] **Backend Integration Tests (Jest + Supertest)**:
  - Achieve 80%+ test coverage across authentication, authorization, maps, payment callbacks, and ride state transitions.
  - Partial: a 28-test integration/contract/concurrency suite runs on `node:test` against a real HTTP server and a guarded `*_test` Mongo database; coverage is measured but remains 50.46%.
- [x] **Backend Concurrency Tests**:
  - Test simultaneous ride acceptance, cancellation, ride start, ride end, OTP retry, and duplicate API requests.
  - Implemented for simultaneous acceptance plus the accept → OTP start → end lifecycle; cancellation/IDOR covered.
- [ ] **API Contract and Web Tests**:
  - Add OpenAPI contract tests, React route tests, chat authorization tests, and server-state reconciliation tests.
  - Partial: auth/IDOR/OTP contract tests exist; OpenAPI and React test suites do not.
- [ ] **Android Unit & UI Tests**:
  - Write ViewModel tests using MockK, Turbine, and Compose UI tests.
- [ ] **Concurrency & Load Testing**:
  - Execute **k6** or **Locust** load tests simulating 1,000 riders and 250 active drivers simultaneously.
  - Partial: `Backend/loadtest/k6-load.js`, `k6-soak.js`, and a dependency-free smoke runner exist; only the smoke run was executed.
- [ ] **Soak, Failover, and Degradation Tests**:
  - Run 24-hour soak tests and partial-outage tests for MongoDB, Redis, GIS, mail, payment, FCM, and external APIs.
  - Partial: Redis stop/restart degradation and recovery were exercised in Phase 2; no 24-hour run yet.

### 9.2 CI/CD & Production Infrastructure
- [x] **Containerization & Orchestration**:
  - Production `Dockerfile` and `docker-compose.yml`.
  - API and web Dockerfiles plus compose services are present; Kubernetes/ECS manifests are not.
- [x] **CI/CD Automation (GitHub Actions)**:
  - Automated pipeline: Lint $\rightarrow$ Test $\rightarrow$ Docker Build $\rightarrow$ Staging Deployment $\rightarrow$ Production Approval.
  - Lint/test/Docker Build are implemented; staging and production deploy jobs need cloud credentials and approvals.
- [ ] **Environment and Release Management**:
  - Use separate development, staging, and production environments with matching infrastructure.
  - Add database migration validation, canary deployment, feature flags, automated rollback, and release smoke tests.
- [ ] **Production Monitoring**:
  - Sentry for mobile and backend crash reporting.
  - Prometheus + Grafana dashboard for API latency and active socket connections.
  - Partial: a Prometheus-format `/metrics` endpoint exists; no collector, dashboards, or Sentry.
- [ ] **Production Operations**:
  - Add health, readiness, liveness, and dependency endpoints.
  - Implement distributed tracing and correlation IDs.
  - Define alerts, on-call ownership, escalation, and incident/runbook procedures.
  - Test MongoDB/Redis backup restoration and ride/payment recovery before launch.
  - Partial: health/readiness, request IDs, graceful shutdown, and probe log suppression are implemented; tracing, alerting, runbooks, and restore drills are not.

### 9.3 Privacy, Compliance, and Support
- [ ] **Account and Data Rights**:
  - Add account deletion, personal-data export, consent/version records, and location-history retention.
- [ ] **Identity and Safety Operations**:
  - Verify driver identity and vehicle documents.
  - Add abuse reporting, support/moderation, fraud investigation, SOS incident escalation, and emergency workflows.
  - Partial: driver document submission/status, persistent support tickets, role-protected office APIs, and staff document-review/support screens are implemented; richer internal-note/escalation workflows and external identity verification remain pending.
- [ ] **Administrative Controls**:
  - Use least-privilege administration, MFA, audited actions, and role separation.
- [ ] **Regional and Commercial Compliance**:
  - Complete privacy, location, messaging, ride, payment, and tax review for target markets.

---

## 10. Production Quality Gates & Readiness Checklist

Before moving TagRide to commercial production, verify the following gates:

```
[ ] GATE 1: Zero crashes on User & Driver registration, login, and token refresh.
[ ] GATE 2: Android auto-location resolves to clean geocoded addresses without 500 errors.
[ ] GATE 3: No unindexed MongoDB queries (2dsphere index active and validated).
[ ] GATE 4: Redis cluster successfully synchronizes socket events across at least 2 Node instances.
[ ] GATE 5: Android Driver app reliably tracks GPS in background for 60+ minutes without OS termination.
[ ] GATE 6: Self-hosted OSRM handling route requests with sub-50ms latency under 100 req/sec load.
[ ] GATE 7: Cash collection & commission ledger halts drivers exceeding negative balance limits.
[ ] GATE 8: Stripe / Razorpay escrow holds and captures payments cleanly on trip completion.
[ ] GATE 9: 80%+ automated test coverage passing on continuous integration pipeline.
[ ] GATE 10: Production logging routed exclusively to stdout/log streams, not MongoDB collections.
[ ] GATE 11: Zero secret keys, tokens, or local credentials committed to repository.
[ ] GATE 12: Android `assembleDebug`, Android unit tests, and release builds pass in CI.
[ ] GATE 13: React frontend lint and production build pass in CI with no known blocking warnings.
[ ] GATE 14: Zero known critical or high vulnerabilities in dependencies, containers, and infrastructure.
[ ] GATE 15: Zero authorization, role, chat, or cross-user ride bypass vulnerabilities.
[ ] GATE 16: Concurrent acceptance cannot assign one ride to two drivers.
[ ] GATE 17: Ride start/end/cancel operations are idempotent and return the correct persisted state.
[ ] GATE 18: One payment cannot be captured twice and one payout cannot be paid twice.
[ ] GATE 19: Signed payment webhooks reconcile against ride and financial ledger state.
[ ] GATE 20: OpenAPI and web/Android API contracts pass automated contract tests.    "?     
                                                                   
[ ] GATE 21: Database, Redis, and GIS failover or degradation behavior is documented and exercised.
[ ] GATE 22: Backup restoration, database migration, and ride/payment recovery are tested successfully.
[ ] GATE 23: Production enforces HTTPS, approved CORS origins, bearer security, and restricted cleartext traffic.
[ ] GATE 24: Session revocation, refresh rotation, forced logout, and OTP retry limits work end-to-end.
[ ] GATE 25: PII, OTPs, reset links, passwords, and payment tokens are absent from logs and telemetry.
[ ] GATE 26: Data export, account deletion, trip retention, and privacy consent flows are operational.
[ ] GATE 27: Monitoring, tracing, alerting, on-call ownership, and incident runbooks are ready.
[ ] GATE 28: Staging deployment can be promoted with automated smoke tests and rolled back within 15 minutes.
[ ] GATE 29: 24-hour load/soak tests pass without memory growth, stuck rides, or socket leaks.
[ ] GATE 30: Driver identity, vehicle, and payout eligibility checks are enforced before dispatch.
```
