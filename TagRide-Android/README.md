# TagRide Android Apps

Tag Along. Ride Easy.

The passenger and driver Android apps are native Kotlin/Compose clients for the TagRide backend. They share the codebase and API but build as separate installable apps with separate application IDs, launcher names, and role-locked authentication.

## Passenger app

- Email/password login and signup against the TagRide backend
- Persistent session (DataStore) and profile loading
- OpenStreetMap map with the rider's current location (osmdroid, no API key)
- Pickup/destination entry, vehicle type (auto or car), and naira fare estimate
- Ride request, live status, driver details, OTP, and cancellation over Socket.IO
- Ride history from the rider profile

## Driver app

- Driver login/registration, vehicle details, and the driver home flow
- Live ride offers, ride lifecycle, and delivery flows where enabled by the backend
- Separate driver session storage and role-locked authentication

## Not included yet

- In-app payments (TagPay is not implemented)
- Address autocomplete UI (the backend exposes `GET /maps/get-suggestions`; enter addresses manually for now)

## Requirements

- Android Studio with SDK 34 and JDK 17
- No local backend is required for production builds

## Backend URL

Both apps default to `https://tagride.online/` for the API and Socket.IO connection:

```powershell
.\gradlew.bat :app:assemblePassengerDebug :app:assembleDriverDebug
```

To use a different backend, pass `-Ptagride.apiBaseUrl=https://api.example.com/` to Gradle. Release builds require HTTPS, and the network security configuration disables cleartext traffic.

## Run

```powershell
adb install -r app/build/outputs/apk/passenger/debug/app-passenger-debug.apk
adb install -r app/build/outputs/apk/driver/debug/app-driver-debug.apk
```

The passenger app registers through `POST /user/register`; the driver app uses `POST /driver/register`. The apps cannot switch account roles.

## Fare estimates

Fare calculation is server-side and uses OpenStreetMap services — Nominatim for geocoding and OSRM for distance/time — so no API key is required. Override the endpoints with `NOMINATIM_BASE_URL` / `OSRM_BASE_URL` in `Backend/.env` (self-host both for production; the public demo servers are rate-limited). Without network access to them, the app surfaces the backend error and does not fabricate a fare.

When the pickup is the device's current location, the app sends its raw coordinates to the API (Nominatim resolves them); a typed pickup address is sent as-is.

## Build variants

Run `:app:testPassengerDebugUnitTest` and `:app:testDriverDebugUnitTest` to test
both variants. Passenger uses `com.tagride.app`; Driver uses
`com.tagride.app.driver`. Each app keeps its own session data on a device.

## License

MIT — see [LICENSE](LICENSE), which retains the upstream copyright notice as the license requires.
