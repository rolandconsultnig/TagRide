# TagRide Feature Delivery Plan

## Product definition

TagRide will provide two distinct customer services:

1. **Passenger rides** - a rider travels with a driver in a supported passenger vehicle.
2. **Small-cargo delivery** - a sender sends a parcel with an approved motorcycle courier.

Motorcycles are delivery vehicles, not a passenger ride option. The customer must choose **Ride** or **Send a package** before entering a request. Delivery must have its own parcel details, recipients, handoff proof, and delivery states. Reuse shared account, mapping, location, dispatch, and notification components where appropriate, but do not model a parcel delivery as a passenger ride with `vehicle = bike`.

The public website at `/` explains the two services and links to the existing rider and driver flows. Backend Office remains a separate, staff-only web app at `/office`; it is not part of the public customer experience.

- **Public marketing website implemented:** responsive service overview, ride/delivery explanations, driver onboarding links, safety/verification details, coverage caveat, FAQs, and a mobile navigation menu. Web parcel booking is not claimed; sender booking remains in the Android app for now.
- **Control Centre remains a web app:** staff use the separate `/office` sign-in and dashboard route, not a public-facing admin panel.

The initial release should focus on a reliable set of everyday ride and parcel-delivery features. Advanced features are explicitly sequenced after the core is safe and supportable.

## Backend Office control platform

Backend Office is TagRide's central, staff-facing operations and administration platform. Staff will use it to operate and control the whole TagRide service across passenger rides, small-cargo delivery, accounts, drivers/couriers, support, safety, pricing, and financial operations. These capabilities should be consolidated in Backend Office rather than scattered across separate staff tools or direct database edits. Customer and driver mobile/web apps remain their own product surfaces.

Backend Office must provide:

- Secure staff sign-in, role-based access, least-privilege permissions, and separation of sensitive financial, safety, and account actions.
- A searchable operational view of users, drivers/couriers, rides, deliveries, authoritative status history, and service health.
- Driver/courier document review and approval, dispatch monitoring, and controlled intervention for stuck work.
- Support and safety queues with assignment, notes, escalation, resolution, and a traceable record of actions.
- Managed service areas, operating hours, vehicle eligibility, parcel limits, and fare/delivery pricing with validation and change history.
- Financial and reconciliation views that distinguish reported cash from verified payments; TagPay controls stay unavailable until TagPay is implemented and approved.
- An immutable audit trail for privileged actions, with explicit confirmation for high-impact changes and no exposure of credentials, tokens, or unnecessary personal data.

The launch-critical Backend Office MVP is a prerequisite for live operations: staff must be able to approve couriers, manage the approved service area and fees, find rides/deliveries, resolve failed deliveries, and handle support/safety incidents. Broader financial administration can follow, but no capability may bypass server-side authorization or audit.

## Release principles

- Correctness, trust, and safety precede feature breadth.
- Server-side state is authoritative; a successful UI action or socket message alone does not prove a trip, payment, or SOS was completed.
- Every customer-facing feature must have rider/sender, driver/courier, support, and failure paths.
- Backend Office is the single staff operations/control plane for TagRide; privileged controls must be role-protected, auditable, and backed by server-side APIs.
- Use one configured launch-market currency, phone format, and emergency-contact policy. The current native UI contains rupee amounts while other screens use naira; remove hard-coded currency assumptions.
- Never claim that payment was verified, help was contacted, or a delivery was completed unless the corresponding event is actually confirmed.

## Feature inventory

### A. Shared account and profile

- Rider/sender registration, login, email verification, password reset, profile editing, and logout.
- Driver/courier registration, login, email verification, password reset, profile editing, and logout.
- Server-side authorization and verification checks; revocation of HTTP and realtime sessions on logout or password reset.
- Localized phone-number validation and consistent handling of user contact details.
- Account and session recovery that does not expose credentials or reset tokens in application logs.

### B. Passenger ride experience

- Map-based pickup selection, current location, address autocomplete, destination selection, and route preview.
- Fare estimate with the selected passenger vehicle category and a clear price summary before confirmation.
- Ride request, nearby eligible driver matching, offer expiry/re-dispatch, and cancellation with clear status.
- Rider view of assigned driver, vehicle, trip status, and location updates.
- In-app contact/chat while a ride is active; expose contact details only to the assigned ride participants.
- Pickup verification using a ride OTP; start, completion, cancellation, and recovery after app/network interruption.
- Payment method and status, receipt, ride history, rating/review, and support entry point.
- Passenger vehicle options are configured for the launch market. Motorcycle must not appear as a passenger option unless TagRide explicitly decides to offer motorcycle passenger rides.

### C. Small-cargo delivery experience

- Sender selects **Send a package**, then enters pickup and recipient destination/contact details.
- Parcel category, size/weight band, handling notes, and optional parcel photo.
- Clear restricted/prohibited-item policy and size/capacity validation before request.
- Delivery fare estimate and delivery terms before confirmation.
- Dispatch only to approved, available motorcycle couriers within the service area and carrying capacity.
- Courier offer includes pickup distance, parcel size/category, estimated earnings, and accept/decline deadline.
- Sender sees courier assignment and delivery progress, with appropriately limited recipient/courier contact information.
- Pickup confirmation and recipient handoff verification using separate codes or equivalent checks.
- Proof of delivery, timestamped status history, and sender receipt.
- Failed-delivery handling: recipient unreachable, safe retry policy, return-to-sender workflow, fee/refund rules, and support escalation.
- Delivery incident, loss/damage report, and parcel-related support workflow.

### D. Driver and motorcycle-courier experience

- Driver/courier onboarding with required identity, licence, vehicle, and document review; approval before accepting work.
- Clear online/offline status and reliable current-location tracking, including supported background operation.
- Separate eligible work offers for passenger rides and small-cargo deliveries.
- Offer details appropriate to each job, accept/decline, expiry, and cancellation handling.
- Active-job workflow: navigate to pickup, confirm arrival, verify pickup/start, track active work, and complete or report an issue.
- Ride OTP is distinct from delivery pickup/recipient handoff codes.
- Earnings history, commission/fees, payout status, receipts, and support.
- Wallet top-ups only when backed by a verified payment transaction; no client-supplied amount may create balance.

### E. Safety and support

- Persistent safety incident records with delivery/escalation status and operator visibility.
- SOS user interface that states exactly what action was taken; no false claim of emergency dispatch.
- Locally approved emergency contact/escalation path, delivery failure handling, and operator follow-up process.
- Trip/delivery sharing, participant verification, incident reporting, and support contact paths.
- Privacy-minimized realtime/API payloads and retention rules for contact details, location, parcel data, and chat.
- Support workflows for cancellation, no-show, lost item/parcel, fare/payment dispute, account issue, and safety incident.

### F. Pricing, payments, and records

- Configurable market currency, fare rules, service fees, delivery size/weight bands, and quote expiry.
- Cash flow that distinguishes user-reported collection from independently verified electronic payment.
- Card/mobile payment provider integration only when provider callbacks, idempotency, refunds, and reconciliation are implemented.
- Auditable ledger for commissions, verified top-ups, payouts, refunds, and adjustments.
- Receipts and itemized ride/delivery history.
- Dispute and reconciliation views for finance/support staff.
- Tips, promotions, and referral credits are a later release; any credit must be represented by an auditable ledger entry.

### G. Operations and administration

- **Backend Office foundation implemented:** separate staff accounts, role-based access, a dedicated short-lived office token, controlled account provisioning, an operations overview, and a restricted read-only failed-delivery queue with sensitive handoff codes excluded.
- **Driver/support operations foundation implemented:** driver document submission/status APIs and app screens, role-protected office document-review APIs and a staff review screen, plus persistent support-ticket APIs and a staff queue with assignment, status changes, and resolution notes.
- **Support escalation and internal notes implemented:** staff can add immutable, authored internal notes to active or resolved tickets and review a staff-only note/escalation timeline. Confirmed escalation records a reason and team, moves an active ticket to `in_progress`, preserves its assignee, and creates an audit entry; resolved tickets must be reopened first. Rider/driver responses do not include internal notes or escalation metadata. External notifications and emergency-service response are not claimed.
- **Still required:** ride/delivery search and controlled dispatch actions; editable and audited market configuration; staff account management; a browsable audit log; and external escalation delivery/notification integrations.
- Backend Office is the shared control plane for staff operations; do not create disconnected admin panels or allow routine operations through direct database edits.
- Enforce role-based access, least privilege, explicit confirmation for high-impact actions, immutable audit history, and safe handling of sensitive account/payment data.
- **Launch MVP:** courier document review/approval; service-area and price management; searchable ride/delivery records and authoritative event history; stuck-dispatch visibility; failed-delivery, safety, and support queues.
- Support/safety queues need assignment, notes, escalation, and resolution.
- Payment reconciliation and adjustment controls require role separation and an audit trail; TagPay controls remain unavailable until the system is implemented and approved.
- Manage service areas, vehicle eligibility, delivery limits, pricing, and operating hours.
- Allow controlled dispatch intervention for stuck or failed requests.
- Production health dashboards, alerts, structured logs with sensitive data redacted, tested backup/restore, and operational runbooks.

### H. Later convenience features

After the core ride and delivery services meet launch gates:

- Saved places and recent destinations. **Status:** server-persisted Home/Work/School places and one-tap rebooking are implemented in the Android rider app; automatic recent-destination suggestions remain.
- Scheduled rides and scheduled deliveries.
- Multiple stops where operationally supported.
- Promotions, referrals, and tipping.
- Favorite couriers/contacts and delivery instructions.
- Accessibility and pickup preferences.
- Additional service tiers, business accounts, and larger delivery options if supported by the market and operations.

## Native Android visual direction

The native app should feel like a fast, map-first mobility app with clear, calm decisions. Keep TagRide's identity rather than copying Uber branding. The current app already uses Material 3, a maroon theme, and a map-first home screen; build on those foundations in `TagRide-Android/app/src/main/kotlin/com/tagride/app/ui/theme/Color.kt`, `Theme.kt`, and `screens/HomeScreen.kt`.

### Brand and component style

- Retain TagRide maroon as the primary action and brand color, with white/light neutral surfaces and dark readable text.
- Use green only for positive/active/complete states and red only for errors, cancellation, and safety alerts.
- Keep map controls and bottom sheets high contrast and legible over map tiles.
- Use Material 3 components, consistent spacing, restrained elevation, and rounded cards/sheets; avoid dense text-heavy forms.
- Support system light/dark theme, font scaling, screen readers, and at least 48 dp touch targets.
- Use one localized currency formatter; do not hard-code rupee or naira symbols in screen strings.

### Rider/sender screens

1. **Home map:** full-screen map, clear pickup field, profile/history access, and a prominent two-way service selector: `Ride` / `Send a package`.
2. **Ride request sheet:** pickup and destination, map pin adjustment, passenger vehicle choices only, fare estimate, payment selection, and a single primary `Request ride` action.
3. **Delivery request flow:** sender and recipient locations, recipient contact, parcel size/category, notes/photo, price, and `Request courier`; motorcycle is presented here as the delivery vehicle.
4. **Matching state:** visible searching status, cancel action, honest timeout/retry behavior, and no fabricated driver or ETA.
5. **Assigned/active state:** map tracking with an expandable bottom sheet showing driver/courier, vehicle, trip/delivery status, contact/chat, share, help, and cancellation when allowed.
6. **Delivery handoff:** clear pickup and recipient-code steps, proof/status confirmation, and a failure/return/support path.
7. **Completion:** itemized fare/payment or delivery receipt, rating, and support/report-issue action.
8. **Trips and account:** searchable ride/delivery history, profile, payment records, help, and reliable logout.

Keep the map as context, not the only way to understand the trip: every state must also be readable as text and usable with accessibility services.

### Driver/courier screens

1. **Work map:** large, explicit `Go online` / `Go offline` control, location freshness/permission status, and compact earnings summary.
2. **Incoming offer sheet:** distinguish ride vs delivery with a strong label; show pickup distance, destination/job summary, earnings estimate, and accept/decline timer.
3. **Active job sheet:** current step, pickup/drop-off instructions, navigation action, contact/chat, help/SOS, and one obvious next action.
4. **Passenger ride:** show rider pickup, OTP entry, start, and complete actions.
5. **Cargo delivery:** show parcel class/size, pickup verification, recipient verification, proof-of-delivery action, and failed-delivery/return flow.
6. **Earnings and work history:** completed work, fees/commission, payout status, receipts, and support. Do not present unverified balance/top-up controls.
7. **Account/onboarding:** profile, vehicle, document-review status, verification errors, and sign-out.

## Delivery order and dependencies

### Phase 0 - Product and market decisions

- **Confirmed:** launch market Nigeria (Lagos), currency NGN, cash-only initial release, and motorcycle delivery parcels capped at 10 kg.
- **Confirmed:** accept documents and ordinary non-hazardous small goods; prohibit illegal items, weapons, dangerous goods, cash, live animals, and temperature-sensitive perishables.
- **Confirmed:** manually review courier identity, motorcycle licence, vehicle registration, and insurance before enabling delivery work.
- **Pending:** define staffed support contact/hours and locally approved emergency escalation. Until then, record incidents only and never claim emergency dispatch.
- **Payment direction:** TagPay is TagRide's own future payment system and is not implemented. Keep card and wallet credits disabled until TagPay has a licensed acquiring path, tokenized card handling, signed provider callbacks, idempotency, refunds, and reconciliation.
- Approve the passenger-ride vs small-cargo-delivery split and delivery failure/return rules.
- Produce screen flows and API contracts for both products.

**Exit:** Product rules, copy, localization, and support ownership are agreed before enabling the delivery service for live customers.

### Phase 1 - Stabilize existing foundations

- Complete the Driver terminology and contract migration; retain legacy `/captain` routes, JWT roles, request/response fields, and stored Android/web sessions during the transition.
- Back up the database, set PowerShell's `$env:MONGODB_MIGRATION_URL` to the migration target, then run `npm run migrate:driver-domain -- --apply` from `Backend` before deploying the new `drivers` collection and renamed ride fields. The migration script defaults to read-only dry-run.
- Fix client/backend profile-update and logout contract mismatches.
- Correct ride lifecycle races, session revocation, email verification enforcement, and overbroad realtime payloads.
- Disable unverified wallet top-ups; implement production-safe configuration, secure service networking, HTTPS, and correct release URLs.
- Remove false SOS success messaging and query-token logging; make email delivery failures visible.
- Add focused backend, API contract, Mongo integration, and Android flow tests.

**Exit:** Existing passenger ride flows work reliably, financial records cannot be fabricated, and production does not start with unsafe defaults.

### Phase 2 - Passenger ride MVP

- Complete map/pickup/fare/request/match/track/contact/OTP/start/complete/cancel/history/rating flows.
- Stabilize Android foreground/background location and driver online/offline state.
- Add lifecycle recovery for app restarts, socket disconnects, and duplicate requests.

**Exit:** Rider and driver can complete a production-like passenger trip on supported clients, including failure and retry scenarios.

### Phase 3 - Motorcycle small-cargo delivery MVP

- **Backend foundation implemented:** a separate Delivery model/service/API provides configured flat NGN weight-band quotes, service-area checks, idempotent cash bookings, approved-bike-courier dispatch, first-accept-wins, separate pickup/recipient codes, failed-delivery records, and bounded code attempts. Delivery terms/prohibited-item policy is returned with quotes and versioned at booking.
- **Android sender foundation implemented:** the map-first home screen now separates Ride from Send a package; the sender can quote, accept the versioned prohibited-goods terms, book with an idempotency key, view handoff codes at the appropriate stage, refresh/poll status, cancel before pickup, retry dispatch, and inspect recent deliveries.
- **Driver document foundation implemented:** the Android driver app supports document upload/status and bank details, and role-protected office review APIs plus a staff-facing review screen are available.
- **Still required:** courier Android/web offer and active-delivery workflows, sender web flow, live tracking and proof-of-delivery UI, actions to assign and resolve failed-delivery cases, and durable dispatch retry/expiry handling.
- **Backend Office foundation implemented:** staff can sign in through the separate office surface and view operational counts plus the restricted failed-delivery queue. No staff account is provisioned automatically; privileged accounts are created through the guarded CLI.
- Extend Backend Office with courier approval, configured delivery coverage/pricing, operational search, failed-delivery resolution, and support/safety handling.
- Complete delivery state-recovery and integration testing, then wire courier offers and active delivery actions into the driver app.

**Exit:** A sender can book and track a motorcycle delivery through verified handoff, or receive a truthful failed/returned outcome, while staff can safely operate and support it from Backend Office. The backend foundation alone does not meet this gate; production delivery also remains blocked until approved NGN fees, the exact service-area polygon, courier review operations, staffed support, Backend Office launch controls, and client workflows are in place.

### Phase 4 - Payments, safety, and support completion

- Add verified provider-backed payments and reconciliation before enabling card or wallet credits.
- Complete SOS incident tracking/escalation, trip sharing, receipts, refunds/disputes, and support queues.
- **Partial implementation:** riders can share trip details through the Android share sheet; persistent support tickets, staff-only internal notes, authored timelines, audited escalation records, assignment, status changes, and resolution notes are implemented. Managed trip links/SMS, receipts/refund processing, external team notifications, and SOS operational response integrations remain.
- Exercise runbooks and test backup restoration.

**Exit:** Payment, safety, and support flows are demonstrably operational—not just represented in the UI.

### Phase 5 - Controlled launch and expansion

- Launch in one defined service area with limited supply and support coverage.
- Monitor request-to-match time, cancellations, stale driver locations, completed trips/deliveries, payment discrepancies, failed handoffs, safety incidents, and support response.
- Expand service area and add convenience features only after agreed launch thresholds are met.

## Technical design guardrails

- Keep passenger Ride and cargo Delivery state machines distinct. Share common identity, map, tracking, dispatch primitives, and UI components where semantics match.
- Make database/service state authoritative; use idempotency and conditional transitions for requests and ledger operations.
- Allowlist event/API fields; return recipient contact and parcel details only to authorized participants and staff.
- Keep history and chat growth bounded through pagination and suitable storage.
- Make payment, currency, distance, and time formatting market-configurable.
- Keep screens in Jetpack Compose and business state in ViewModels/repositories, following existing app structure.

## Launch acceptance checklist

- Passenger ride and delivery are visibly different product choices; motorcycle is not offered as a passenger vehicle.
- All main screens have loading, empty, error, offline, timeout, and retry states.
- API, realtime, and persisted state agree after reconnect/restart.
- Driver/courier verification and location freshness gate job eligibility.
- No payment or wallet balance can be created from an unverified client claim.
- SOS and support states accurately report whether an incident was recorded and escalated.
- Production configuration, TLS, backups, restore, monitoring, and release builds are verified.
- Rider, driver, sender, and courier workflows pass automated tests and a staffed end-to-end staging pilot.
