const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");

const MAX_SURGE_MULTIPLIER = 1.35;

const DEFAULT_TARIFFS = [
  { service_type: "ride", category: "auto", base_fare: 525, per_km: 180, per_minute: 22.5, per_tonne_km: 0, min_fare: 1050, cancellation_fee: 300, waiting_fee_per_min: 30, toll_fee: 0, commission_percent: 0 },
  { service_type: "ride", category: "economy", base_fare: 900, per_km: 277.5, per_minute: 45, per_tonne_km: 0, min_fare: 1800, cancellation_fee: 500, waiting_fee_per_min: 50, toll_fee: 0, commission_percent: 0 },
  { service_type: "ride", category: "comfort", base_fare: 1425, per_km: 360, per_minute: 60, per_tonne_km: 0, min_fare: 2700, cancellation_fee: 600, waiting_fee_per_min: 60, toll_fee: 0, commission_percent: 0 },
  { service_type: "ride", category: "xl", base_fare: 2250, per_km: 510, per_minute: 82.5, per_tonne_km: 0, min_fare: 4200, cancellation_fee: 800, waiting_fee_per_min: 80, toll_fee: 0, commission_percent: 0 },
  { service_type: "bike", category: "small_parcel", base_fare: 900, per_km: 202.5, per_minute: 15, per_tonne_km: 0, min_fare: 1500, cancellation_fee: 300, waiting_fee_per_min: 30, toll_fee: 0, commission_percent: 0 },
  { service_type: "bike", category: "medium_parcel", base_fare: 1350, per_km: 247.5, per_minute: 22.5, per_tonne_km: 0, min_fare: 2250, cancellation_fee: 400, waiting_fee_per_min: 40, toll_fee: 0, commission_percent: 0 },
  { service_type: "bike", category: "large_parcel", base_fare: 1950, per_km: 315, per_minute: 30, per_tonne_km: 0, min_fare: 3300, cancellation_fee: 500, waiting_fee_per_min: 50, toll_fee: 0, commission_percent: 0 },
  { service_type: "haulage", category: "box_5t", base_fare: 33000, per_km: 1200, per_minute: 0, per_tonne_km: 240, min_fare: 60000, cancellation_fee: 5000, waiting_fee_per_min: 150, toll_fee: 1500, commission_percent: 0 },
  { service_type: "haulage", category: "flatbed_15t", base_fare: 75000, per_km: 1950, per_minute: 0, per_tonne_km: 300, min_fare: 127500, cancellation_fee: 10000, waiting_fee_per_min: 250, toll_fee: 3000, commission_percent: 0 },
  { service_type: "haulage", category: "trailer_30t", base_fare: 150000, per_km: 3000, per_minute: 0, per_tonne_km: 360, min_fare: 247500, cancellation_fee: 20000, waiting_fee_per_min: 400, toll_fee: 5000, commission_percent: 0 },
];

const DEFAULT_ZONES = [
  { city: "Lagos", zone_name: "Ikeja & Mainland", state: "Lagos", launch_status: "live", center_lat: 6.6018, center_lng: 3.3515, radius_km: 14, demand_score: 88 },
  { city: "Lagos", zone_name: "Victoria Island & Lekki", state: "Lagos", launch_status: "live", center_lat: 6.4281, center_lng: 3.4219, radius_km: 16, demand_score: 94 },
  { city: "Lagos", zone_name: "Apapa & Port Corridor", state: "Lagos", launch_status: "live", center_lat: 6.4488, center_lng: 3.359, radius_km: 12, demand_score: 79 },
  { city: "Abuja", zone_name: "Wuse & Maitama", state: "FCT", launch_status: "beta", center_lat: 9.0765, center_lng: 7.4951, radius_km: 15, demand_score: 64 },
  { city: "Port Harcourt", zone_name: "GRA & Trans-Amadi", state: "Rivers", launch_status: "planning", center_lat: 4.8156, center_lng: 7.0498, radius_km: 14, demand_score: 52 },
];

function formatName(fullname, fallback = "") {
  if (!fullname) return fallback;
  return [fullname.firstname, fullname.lastname].filter(Boolean).join(" ").trim() || fallback;
}

// ---------------------------------------------------------------------------
// A. Dashboard & Live Monitoring
// ---------------------------------------------------------------------------

async function getLiveDashboard() {
  const pool = getPostgresPool();
  const [countsRes, revenueRes, alertsRes] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT count(*)::int FROM users WHERE COALESCE((data->>'suspended')::boolean, false) = false) AS active_riders,
        (SELECT count(*)::int FROM users) AS total_riders,
        (SELECT count(*)::int FROM drivers WHERE COALESCE(vehicle_type, data->'vehicle'->>'type', 'car') <> 'bike') AS car_drivers,
        (SELECT count(*)::int FROM drivers WHERE status = 'active' AND COALESCE(vehicle_type, data->'vehicle'->>'type', 'car') <> 'bike') AS online_car_drivers,
        (SELECT count(*)::int FROM drivers WHERE COALESCE(vehicle_type, data->'vehicle'->>'type', '') = 'bike') AS bike_couriers,
        (SELECT count(*)::int FROM drivers WHERE status = 'active' AND COALESCE(vehicle_type, data->'vehicle'->>'type', '') = 'bike') AS online_bike_couriers,
        (SELECT count(*)::int FROM haulage_partners WHERE active = true) AS haulage_partners,
        (SELECT count(*)::int FROM haulage_trucks WHERE online_status IN ('online', 'on_trip')) AS online_trucks,

        (SELECT count(*)::int FROM rides WHERE created_at >= date_trunc('day', now())) AS rides_today,
        (SELECT count(*)::int FROM rides WHERE status = 'completed' AND created_at >= date_trunc('day', now())) AS rides_completed_today,
        (SELECT count(*)::int FROM rides WHERE status = 'cancelled' AND created_at >= date_trunc('day', now())) AS rides_cancelled_today,
        (SELECT count(*)::int FROM rides WHERE status IN ('pending', 'accepted', 'ongoing')) AS rides_ongoing,

        (SELECT count(*)::int FROM deliveries WHERE created_at >= date_trunc('day', now())) AS bikes_today,
        (SELECT count(*)::int FROM deliveries WHERE status = 'delivered' AND created_at >= date_trunc('day', now())) AS bikes_completed_today,
        (SELECT count(*)::int FROM deliveries WHERE status IN ('cancelled', 'failed') AND created_at >= date_trunc('day', now())) AS bikes_cancelled_today,
        (SELECT count(*)::int FROM deliveries WHERE status IN ('pending', 'accepted', 'picked_up')) AS bikes_ongoing,
        (SELECT count(*)::int FROM deliveries WHERE status = 'failed' AND support_status = 'open') AS failed_deliveries,

        (SELECT count(*)::int FROM haulage_bookings WHERE created_at >= date_trunc('day', now())) AS haulage_today,
        (SELECT count(*)::int FROM haulage_bookings WHERE status = 'delivered' AND created_at >= date_trunc('day', now())) AS haulage_completed_today,
        (SELECT count(*)::int FROM haulage_bookings WHERE status = 'cancelled' AND created_at >= date_trunc('day', now())) AS haulage_cancelled_today,
        (SELECT count(*)::int FROM haulage_bookings WHERE status IN ('pending', 'assigned', 'loading', 'in_transit')) AS haulage_ongoing,

        (SELECT count(*)::int FROM rides) AS total_rides,
        (SELECT count(*)::int FROM deliveries) AS total_deliveries,
        (SELECT count(*)::int FROM haulage_bookings) AS total_haulage
    `),
    pool.query(`
      WITH all_rev AS (
        SELECT COALESCE(NULLIF(data->>'fare', '')::numeric, 0) AS amount, created_at FROM rides WHERE status = 'completed'
        UNION ALL
        SELECT COALESCE(NULLIF(data->>'fare', '')::numeric, 0) AS amount, created_at FROM deliveries WHERE status = 'delivered'
        UNION ALL
        SELECT COALESCE(fare_ngn, 0) AS amount, created_at FROM haulage_bookings WHERE status = 'delivered'
        UNION ALL
        SELECT COALESCE(amount_ngn, 0) AS amount, created_at FROM office_transactions WHERE tx_type = 'payment' AND status = 'completed'
      )
      SELECT
        COALESCE(SUM(CASE WHEN created_at >= date_trunc('day', now()) THEN amount ELSE 0 END), 0)::float AS revenue_today,
        COALESCE(SUM(CASE WHEN created_at >= date_trunc('week', now()) THEN amount ELSE 0 END), 0)::float AS revenue_week,
        COALESCE(SUM(CASE WHEN created_at >= date_trunc('month', now()) THEN amount ELSE 0 END), 0)::float AS revenue_month
      FROM all_rev
    `),
    pool.query(`
      SELECT id, alert_type, severity, status, service_type, booking_id, location_text, description, created_at
      FROM office_safety_alerts
      WHERE status IN ('open', 'investigating', 'dispatched')
      ORDER BY CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END, created_at DESC
      LIMIT 15
    `),
  ]);

  const c = countsRes.rows[0];
  const r = revenueRes.rows[0];

  return {
    trips: {
      today: c.rides_today + c.bikes_today + c.haulage_today,
      completedToday: c.rides_completed_today + c.bikes_completed_today + c.haulage_completed_today,
      cancelledToday: c.rides_cancelled_today + c.bikes_cancelled_today + c.haulage_cancelled_today,
      ongoing: c.rides_ongoing + c.bikes_ongoing + c.haulage_ongoing,
      byService: {
        ride: { total: c.total_rides, today: c.rides_today, ongoing: c.rides_ongoing },
        bike: { total: c.total_deliveries, today: c.bikes_today, ongoing: c.bikes_ongoing },
        haulage: { total: c.total_haulage, today: c.haulage_today, ongoing: c.haulage_ongoing },
      },
    },
    revenue: {
      currency: "NGN",
      today: Math.round(r.revenue_today),
      week: Math.round(r.revenue_week),
      month: Math.round(r.revenue_month),
    },
    online: {
      activeRiders: c.active_riders,
      totalRiders: c.total_riders,
      carDrivers: c.car_drivers,
      onlineCarDrivers: c.online_car_drivers,
      bikeCouriers: c.bike_couriers,
      onlineBikeCouriers: c.online_bike_couriers,
      haulagePartners: c.haulage_partners,
      onlineTrucks: c.online_trucks,
      failedDeliveriesNeedingSupport: c.failed_deliveries,
    },
    alerts: alertsRes.rows,
  };
}

async function getLiveMapData() {
  const pool = getPostgresPool();
  await ensureDefaultZones();
  const [driversRes, trucksRes, zonesRes, activeRidesRes, activeDeliveriesRes, activeAlertsRes, activePassesRes] = await Promise.all([
    pool.query(`
      SELECT id, status, vehicle_type, latitude, longitude, data, updated_at
      FROM drivers
      WHERE latitude <> 0 OR longitude <> 0
      ORDER BY status DESC, updated_at DESC
      LIMIT 150
    `),
    pool.query(`
      SELECT t.id, t.truck_type, t.plate_number, t.capacity_tonnes, t.driver_name,
             t.online_status, t.latitude, t.longitude, p.company_name
      FROM haulage_trucks t
      JOIN haulage_partners p ON p.id = t.partner_id
      LIMIT 100
    `),
    pool.query(`
      SELECT id, city, zone_name, state, launch_status, center_lat, center_lng, radius_km, demand_score
      FROM office_service_zones
      ORDER BY demand_score DESC
    `),
    pool.query(`
      SELECT r.id, r.user_id, r.driver_id, r.status, r.data, r.created_at, r.updated_at,
             u.email AS user_email, u.data AS user_data,
             d.email AS driver_email, d.data AS driver_data,
             d.latitude AS driver_lat, d.longitude AS driver_lng
      FROM rides r
      LEFT JOIN users u ON u.id = r.user_id
      LEFT JOIN drivers d ON d.id = r.driver_id
      WHERE r.status IN ('pending', 'accepted', 'ongoing')
      ORDER BY r.created_at DESC
      LIMIT 60
    `),
    pool.query(`
      SELECT dl.id, dl.sender_id, dl.courier_id, dl.status, dl.data, dl.created_at, dl.updated_at,
             u.email AS user_email, u.data AS user_data,
             c.email AS courier_email, c.data AS courier_data,
             c.latitude AS courier_lat, c.longitude AS courier_lng
      FROM deliveries dl
      LEFT JOIN users u ON u.id = dl.sender_id
      LEFT JOIN drivers c ON c.id = dl.courier_id
      WHERE dl.status IN ('pending', 'accepted', 'picked_up')
      ORDER BY dl.created_at DESC
      LIMIT 40
    `),
    pool.query(`
      SELECT id, alert_type, severity, status, service_type, booking_id,
             location_text, description, latitude, longitude, created_at
      FROM office_safety_alerts
      WHERE status IN ('open', 'investigating', 'dispatched')
      ORDER BY created_at DESC
      LIMIT 30
    `),
    pool.query(`
      SELECT DISTINCT driver_id
      FROM driver_daily_passes
      WHERE status = 'active' AND expires_at > now()
    `).catch(() => ({ rows: [] })),
  ]);

  const activePassDriverIds = new Set(activePassesRes.rows.map((r) => String(r.driver_id)));

  const fleet = [
    ...driversRes.rows.map((row) => ({
      id: row.id,
      kind: (row.vehicle_type || row.data?.vehicle?.type) === "bike" ? "bike" : "car",
      name: formatName(row.data?.fullname, row.data?.email || row.data?.phone || "Driver"),
      phone: row.data?.phone || "",
      plate: row.data?.vehicle?.number || "N/A",
      vehicleColor: row.data?.vehicle?.color || "",
      vehicleMake: row.data?.vehicle?.make || "",
      vehicleModel: row.data?.vehicle?.model || "",
      vehicleType: row.vehicle_type || row.data?.vehicle?.type || "car",
      rating: Number(row.data?.rating ?? 5),
      walletBalance: Number(row.data?.wallet?.balance || 0),
      workingArea: row.data?.workingArea || "",
      destinationMode: row.data?.destinationMode || "",
      dailyPassActive: activePassDriverIds.has(String(row.id)),
      status: row.status === "active" ? "online" : "offline",
      lat: Number(row.latitude),
      lng: Number(row.longitude),
      updatedAt: row.updated_at,
    })),
    ...trucksRes.rows.map((row) => ({
      id: row.id,
      kind: "truck",
      name: `${row.company_name} (${row.truck_type}, ${row.capacity_tonnes}T)`,
      plate: row.plate_number,
      status: row.online_status,
      lat: Number(row.latitude),
      lng: Number(row.longitude),
    })),
  ];

  const extractCoords = (obj) => {
    if (!obj) return null;
    const lat = Number(obj.lat ?? obj.ltd);
    const lng = Number(obj.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return { lat, lng };
    }
    return null;
  };

  const activeTrips = [
    ...activeRidesRes.rows.map((row) => {
      const driverLat = Number(row.driver_lat);
      const driverLng = Number(row.driver_lng);
      const driverCoords =
        row.driver_id && Number.isFinite(driverLat) && Number.isFinite(driverLng) && (driverLat !== 0 || driverLng !== 0)
          ? { lat: driverLat, lng: driverLng }
          : null;
      return {
        id: row.id,
        serviceType: "ride",
        status: row.status,
        pickup: row.data?.pickup || "",
        destination: row.data?.destination || "",
        pickupCoords: extractCoords(row.data?.pickupCoords),
        driverCoords,
        polyline: row.data?.polyline || null,
        fareNgn: Number(row.data?.fare || 0),
        vehicle: row.data?.vehicle || "car",
        paymentMethod: row.data?.paymentMethod || "cash",
        driverArrived: Boolean(row.data?.driverArrivedAt),
        riderName: formatName(row.user_data?.fullname, row.user_email || row.user_data?.phone || "Rider"),
        riderPhone: row.user_data?.phone || "",
        driverId: row.driver_id || null,
        driverName: row.driver_id ? formatName(row.driver_data?.fullname, row.driver_email || "Driver") : "Searching…",
        driverPhone: row.driver_data?.phone || "",
        driverPlate: row.driver_data?.vehicle?.number || "",
        driverVehicleMake: [row.driver_data?.vehicle?.make, row.driver_data?.vehicle?.model].filter(Boolean).join(" ").trim(),
        driverVehicleColor: row.driver_data?.vehicle?.color || "",
        driverVehicleType: row.driver_data?.vehicle?.type || "",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    }),
    ...activeDeliveriesRes.rows.map((row) => {
      const courierLat = Number(row.courier_lat);
      const courierLng = Number(row.courier_lng);
      const driverCoords =
        row.courier_id && Number.isFinite(courierLat) && Number.isFinite(courierLng) && (courierLat !== 0 || courierLng !== 0)
          ? { lat: courierLat, lng: courierLng }
          : null;
      return {
        id: row.id,
        serviceType: "bike",
        status: row.status,
        pickup: row.data?.pickup || "",
        destination: row.data?.destination || "",
        pickupCoords: extractCoords(row.data?.pickupCoords),
        driverCoords,
        polyline: row.data?.polyline || null,
        fareNgn: Number(row.data?.fare || 0),
        vehicle: "bike",
        paymentMethod: row.data?.paymentMethod || "cash",
        driverArrived: false,
        riderName: formatName(row.user_data?.fullname, row.user_email || "Sender"),
        riderPhone: row.user_data?.phone || "",
        driverId: row.courier_id || null,
        driverName: row.courier_id ? formatName(row.courier_data?.fullname, row.courier_email || "Courier") : "Searching…",
        driverPhone: row.courier_data?.phone || "",
        driverPlate: row.courier_data?.vehicle?.number || "",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    }),
  ];

  const activeAlerts = activeAlertsRes.rows.map((a) => ({
    id: a.id,
    alertType: a.alert_type,
    severity: a.severity,
    status: a.status,
    serviceType: a.service_type,
    bookingId: a.booking_id,
    locationText: a.location_text || "",
    description: a.description || "",
    lat: a.latitude != null ? Number(a.latitude) : null,
    lng: a.longitude != null ? Number(a.longitude) : null,
    createdAt: a.created_at,
  }));

  const heatZones = zonesRes.rows.map((z) => ({
    id: z.id,
    city: z.city,
    zoneName: z.zone_name,
    state: z.state,
    lat: Number(z.center_lat),
    lng: Number(z.center_lng),
    radiusKm: Number(z.radius_km),
    demandScore: z.demand_score,
    launchStatus: z.launch_status,
  }));

  return { fleet, activeTrips, activeAlerts, heatZones, syncedAt: new Date().toISOString() };
}

// ---------------------------------------------------------------------------
// B. Rider & Customer Management
// ---------------------------------------------------------------------------

async function listRiders({ search = "", status = "all", page = 1, limit = 25 } = {}) {
  const pool = getPostgresPool();
  const offset = (page - 1) * limit;
  const params = [];
  const where = [];
  if (search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where.push(`(LOWER(email) LIKE $${params.length} OR LOWER(COALESCE(data->'fullname'->>'firstname','')) LIKE $${params.length} OR LOWER(COALESCE(data->'fullname'->>'lastname','')) LIKE $${params.length} OR LOWER(COALESCE(data->>'phone','')) LIKE $${params.length})`);
  }
  if (status === "suspended") {
    where.push(`COALESCE((data->>'suspended')::boolean, false) = true`);
  } else if (status === "active") {
    where.push(`COALESCE((data->>'suspended')::boolean, false) = false`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [rowsRes, countRes] = await Promise.all([
    pool.query(
      `SELECT u.id, u.email, u.data, u.created_at, u.updated_at,
              (SELECT count(*)::int FROM rides r WHERE r.user_id = u.id) AS rides_count,
              (SELECT count(*)::int FROM deliveries d WHERE d.sender_id = u.id) AS deliveries_count,
              (SELECT count(*)::int FROM support_tickets t WHERE t.requester_type = 'user' AND t.requester_id = u.id) AS tickets_count
       FROM users u
       ${whereSql}
       ORDER BY u.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
    pool.query(`SELECT count(*)::int AS total FROM users u ${whereSql}`, params),
  ]);

  return {
    riders: rowsRes.rows.map((row) => ({
      id: row.id,
      name: formatName(row.data?.fullname, row.email),
      email: row.email,
      phone: row.data?.phone || "",
      rating: row.data?.rating ?? 5,
      ratingCount: row.data?.ratingCount ?? 0,
      walletBalance: Number(row.data?.wallet?.balance || 0),
      loyaltyPoints: Number(row.data?.loyaltyPoints || 0),
      referralCode: row.data?.referralCode || `TAG-${row.id.slice(-6).toUpperCase()}`,
      suspended: Boolean(row.data?.suspended),
      suspensionReason: row.data?.suspensionReason || null,
      ridesCount: row.rides_count,
      deliveriesCount: row.deliveries_count,
      ticketsCount: row.tickets_count,
      createdAt: row.created_at,
    })),
    pagination: { page, limit, total: countRes.rows[0].total },
  };
}

async function getRiderDetail(id) {
  const pool = getPostgresPool();
  const riderId = recordId(id);
  const [userRes, ridesRes, deliveriesRes, txRes, ticketsRes] = await Promise.all([
    pool.query(`SELECT id, email, data, created_at, updated_at FROM users WHERE id = $1`, [riderId]),
    pool.query(`SELECT id, status, data, created_at FROM rides WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [riderId]),
    pool.query(`SELECT id, status, support_status, data, created_at FROM deliveries WHERE sender_id = $1 ORDER BY created_at DESC LIMIT 20`, [riderId]),
    pool.query(`SELECT id, reference, tx_type, payment_method, amount_ngn, status, notes, created_at FROM office_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [riderId]),
    pool.query(`SELECT id, category, subject, status, created_at FROM support_tickets WHERE requester_type = 'user' AND requester_id = $1 ORDER BY created_at DESC LIMIT 20`, [riderId]),
  ]);
  const row = userRes.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    name: formatName(row.data?.fullname, row.email),
    email: row.email,
    phone: row.data?.phone || "",
    emailVerified: Boolean(row.data?.emailVerified),
    phoneVerified: Boolean(row.data?.phoneVerified),
    rating: row.data?.rating ?? 5,
    ratingCount: row.data?.ratingCount ?? 0,
    walletBalance: Number(row.data?.wallet?.balance || 0),
    loyaltyPoints: Number(row.data?.loyaltyPoints || 0),
    referralCode: row.data?.referralCode || `TAG-${row.id.slice(-6).toUpperCase()}`,
    suspended: Boolean(row.data?.suspended),
    suspensionReason: row.data?.suspensionReason || null,
    createdAt: row.created_at,
    rides: ridesRes.rows.map((r) => ({ id: r.id, status: r.status, pickup: r.data?.pickup, destination: r.data?.destination, fare: r.data?.fare, paymentMethod: r.data?.paymentMethod, createdAt: r.created_at })),
    deliveries: deliveriesRes.rows.map((d) => ({ id: d.id, status: d.status, supportStatus: d.support_status, pickup: d.data?.pickup, destination: d.data?.destination, fare: d.data?.fare, createdAt: d.created_at })),
    transactions: txRes.rows,
    tickets: ticketsRes.rows,
  };
}

async function updateRiderAccount(id, { suspended, suspensionReason, walletDelta, loyaltyDelta }) {
  const pool = getPostgresPool();
  const riderId = recordId(id);
  const existing = await pool.query(`SELECT id, data FROM users WHERE id = $1`, [riderId]);
  if (!existing.rows[0]) return null;
  const data = { ...(existing.rows[0].data || {}) };
  if (typeof suspended === "boolean") {
    data.suspended = suspended;
    data.suspensionReason = suspended ? (suspensionReason || "Suspended by Back Office") : null;
  }
  if (typeof walletDelta === "number" && Number.isFinite(walletDelta) && walletDelta !== 0) {
    const currentBalance = Number(data.wallet?.balance || 0);
    data.wallet = { ...(data.wallet || {}), balance: Math.round((currentBalance + walletDelta) * 100) / 100 };
  }
  if (typeof loyaltyDelta === "number" && Number.isFinite(loyaltyDelta) && loyaltyDelta !== 0) {
    data.loyaltyPoints = Math.max(0, Number(data.loyaltyPoints || 0) + Math.round(loyaltyDelta));
  }
  await pool.query(`UPDATE users SET data = $2::jsonb, updated_at = now() WHERE id = $1`, [riderId, JSON.stringify(data)]);
  return getRiderDetail(riderId);
}

// ---------------------------------------------------------------------------
// C. Driver Management (Car) & D. Bike Delivery Management
// ---------------------------------------------------------------------------

async function listDrivers({ search = "", category = "car", approvalStatus = "all", page = 1, limit = 30 } = {}) {
  const pool = getPostgresPool();
  const offset = (page - 1) * limit;
  const params = [];
  const where = [];
  if (category === "bike") {
    where.push(`COALESCE(vehicle_type, data->'vehicle'->>'type', '') = 'bike'`);
  } else if (category === "car") {
    where.push(`COALESCE(vehicle_type, data->'vehicle'->>'type', 'car') <> 'bike'`);
  }
  if (search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where.push(`(LOWER(email) LIKE $${params.length} OR LOWER(COALESCE(data->'fullname'->>'firstname','')) LIKE $${params.length} OR LOWER(COALESCE(data->'fullname'->>'lastname','')) LIKE $${params.length} OR LOWER(COALESCE(data->>'phone','')) LIKE $${params.length} OR LOWER(COALESCE(data->'vehicle'->>'number','')) LIKE $${params.length})`);
  }
  if (approvalStatus !== "all") {
    params.push(approvalStatus);
    where.push(`COALESCE(data->>'approvalStatus', 'pending') = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [rowsRes, countRes] = await Promise.all([
    pool.query(
      `SELECT d.id, d.email, d.status, d.vehicle_type, d.latitude, d.longitude, d.data, d.created_at, d.updated_at,
              (SELECT count(*)::int FROM rides r WHERE r.driver_id = d.id AND r.status = 'completed') AS completed_rides,
              (SELECT count(*)::int FROM deliveries dl WHERE dl.courier_id = d.id AND dl.status = 'delivered') AS completed_deliveries
       FROM drivers d
       ${whereSql}
       ORDER BY d.updated_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
    pool.query(`SELECT count(*)::int AS total FROM drivers d ${whereSql}`, params),
  ]);

  return {
    drivers: rowsRes.rows.map((row) => ({
      id: row.id,
      name: formatName(row.data?.fullname, row.email),
      email: row.email,
      phone: row.data?.phone || "",
      onlineStatus: row.status,
      vehicleType: row.vehicle_type || row.data?.vehicle?.type || "car",
      vehicle: row.data?.vehicle || {},
      latitude: Number(row.latitude || 0),
      longitude: Number(row.longitude || 0),
      approvalStatus: row.data?.approvalStatus || "pending",
      documentStatus: row.data?.documentStatus || "not_submitted",
      backgroundCheckStatus: row.data?.backgroundCheckStatus || "pending",
      deliveryApproved: Boolean(row.data?.deliveryApproved),
      deliveryBoxStatus: row.data?.deliveryBoxStatus || "pending",
      suspended: Boolean(row.data?.suspended),
      deactivated: Boolean(row.data?.deactivated),
      warnings: Array.isArray(row.data?.warnings) ? row.data.warnings : [],
      rating: row.data?.rating ?? 5,
      ratingCount: row.data?.ratingCount ?? 0,
      walletBalance: Number(row.data?.wallet?.balance || 0),
      completedRides: row.completed_rides,
      completedDeliveries: row.completed_deliveries,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    pagination: { page, limit, total: countRes.rows[0].total },
  };
}

async function updateDriverAccount(id, patch = {}) {
  const pool = getPostgresPool();
  const driverId = recordId(id);
  const existing = await pool.query(`SELECT id, status, data FROM drivers WHERE id = $1`, [driverId]);
  if (!existing.rows[0]) return null;
  const data = { ...(existing.rows[0].data || {}) };
  let status = existing.rows[0].status;

  if (patch.approvalStatus) data.approvalStatus = patch.approvalStatus;
  if (patch.backgroundCheckStatus) data.backgroundCheckStatus = patch.backgroundCheckStatus;
  if (typeof patch.deliveryApproved === "boolean") data.deliveryApproved = patch.deliveryApproved;
  if (patch.deliveryBoxStatus) data.deliveryBoxStatus = patch.deliveryBoxStatus;
  if (typeof patch.suspended === "boolean") {
    data.suspended = patch.suspended;
    data.suspensionReason = patch.suspended ? (patch.reason || "Suspended by Back Office") : null;
    if (patch.suspended) status = "inactive";
  }
  if (typeof patch.deactivated === "boolean") {
    data.deactivated = patch.deactivated;
    if (patch.deactivated) status = "inactive";
  }
  if (patch.warningMessage) {
    const warnings = Array.isArray(data.warnings) ? [...data.warnings] : [];
    warnings.unshift({
      id: createId(),
      message: patch.warningMessage,
      issuedBy: patch.actorName || "Back Office",
      issuedAt: new Date().toISOString(),
    });
    data.warnings = warnings.slice(0, 50);
  }

  await pool.query(
    `UPDATE drivers SET status = $2, data = $3::jsonb, updated_at = now() WHERE id = $1`,
    [driverId, status, JSON.stringify(data)]
  );
  return { id: driverId, status, ...data };
}

async function listDeliveries({ status = "all", supportStatus = "all", search = "", page = 1, limit = 30 } = {}) {
  const pool = getPostgresPool();
  const offset = (page - 1) * limit;
  const params = [];
  const where = [];
  if (status !== "all") {
    params.push(status);
    where.push(`d.status = $${params.length}`);
  }
  if (supportStatus !== "all") {
    params.push(supportStatus);
    where.push(`d.support_status = $${params.length}`);
  }
  if (search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where.push(`(LOWER(d.id) LIKE $${params.length} OR LOWER(COALESCE(d.data->>'pickup','')) LIKE $${params.length} OR LOWER(COALESCE(d.data->>'destination','')) LIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [rowsRes, countRes] = await Promise.all([
    pool.query(
      `SELECT d.id, d.sender_id, d.courier_id, d.status, d.support_status, d.data, d.created_at, d.updated_at,
              u.email AS sender_email, u.data AS sender_data,
              c.email AS courier_email, c.data AS courier_data
       FROM deliveries d
       LEFT JOIN users u ON u.id = d.sender_id
       LEFT JOIN drivers c ON c.id = d.courier_id
       ${whereSql}
       ORDER BY d.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
    pool.query(`SELECT count(*)::int AS total FROM deliveries d ${whereSql}`, params),
  ]);

  return {
    deliveries: rowsRes.rows.map((row) => ({
      id: row.id,
      status: row.status,
      supportStatus: row.support_status,
      pickup: row.data?.pickup || "",
      destination: row.data?.destination || "",
      fare: Number(row.data?.fare || 0),
      paymentMethod: row.data?.paymentMethod || "cash",
      parcel: row.data?.parcel || {},
      recipient: row.data?.recipient || {},
      failureReason: row.data?.failureReason || null,
      returnToSenderStatus: row.data?.returnToSenderStatus || "none",
      sender: { id: row.sender_id, name: formatName(row.sender_data?.fullname, row.sender_email || ""), phone: row.sender_data?.phone || "" },
      courier: row.courier_id ? { id: row.courier_id, name: formatName(row.courier_data?.fullname, row.courier_email || ""), phone: row.courier_data?.phone || "" } : null,
      createdAt: row.created_at,
    })),
    pagination: { page, limit, total: countRes.rows[0].total },
  };
}

async function updateDeliveryOffice(id, patch = {}) {
  const pool = getPostgresPool();
  const deliveryId = recordId(id);
  const existing = await pool.query(`SELECT id, courier_id, status, support_status, data FROM deliveries WHERE id = $1`, [deliveryId]);
  if (!existing.rows[0]) return null;
  const row = existing.rows[0];
  const data = { ...(row.data || {}) };
  const courierId = patch.courierId !== undefined ? (patch.courierId || null) : row.courier_id;
  const status = patch.status || row.status;
  const supportStatus = patch.supportStatus || row.support_status;
  if (patch.returnToSenderStatus) data.returnToSenderStatus = patch.returnToSenderStatus;
  if (patch.fare !== undefined) data.fare = Number(patch.fare);
  if (patch.officeNote) data.officeNote = patch.officeNote;
  if (patch.refunded) data.refundStatus = "refunded";

  await pool.query(
    `UPDATE deliveries SET courier_id = $2, status = $3, support_status = $4, data = $5::jsonb, updated_at = now() WHERE id = $1`,
    [deliveryId, courierId, status, supportStatus, JSON.stringify(data)]
  );
  return { id: deliveryId, courierId, status, supportStatus, ...data };
}

// ---------------------------------------------------------------------------
// E. Haulage Management
// ---------------------------------------------------------------------------

async function listHaulagePartners() {
  const res = await getPostgresPool().query(`
    SELECT p.*,
           (SELECT count(*)::int FROM haulage_trucks t WHERE t.partner_id = p.id) AS trucks_count,
           (SELECT count(*)::int FROM haulage_bookings b WHERE b.partner_id = p.id) AS bookings_count
    FROM haulage_partners p
    ORDER BY p.created_at DESC
  `);
  return res.rows;
}

async function createHaulagePartner({ companyName, rcNumber, contactName, phone, email, address }) {
  const res = await getPostgresPool().query(
    `INSERT INTO haulage_partners (id, company_name, rc_number, contact_name, phone, email, address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [createId(), companyName, rcNumber || null, contactName, phone, email.toLowerCase(), address || null]
  );
  return res.rows[0];
}

async function updateHaulagePartner(id, { verificationStatus, active }) {
  const res = await getPostgresPool().query(
    `UPDATE haulage_partners
     SET verification_status = COALESCE($2, verification_status),
         active = COALESCE($3, active),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [recordId(id), verificationStatus || null, typeof active === "boolean" ? active : null]
  );
  return res.rows[0] || null;
}

async function listHaulageTrucks() {
  const res = await getPostgresPool().query(`
    SELECT t.*, p.company_name
    FROM haulage_trucks t
    JOIN haulage_partners p ON p.id = t.partner_id
    ORDER BY t.created_at DESC
  `);
  return res.rows;
}

async function createHaulageTruck({ partnerId, truckType, capacityTonnes, plateNumber, driverName, driverPhone }) {
  const res = await getPostgresPool().query(
    `INSERT INTO haulage_trucks (id, partner_id, truck_type, capacity_tonnes, plate_number, driver_name, driver_phone)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [createId(), recordId(partnerId), truckType, Number(capacityTonnes) || 10, plateNumber.toUpperCase(), driverName || null, driverPhone || null]
  );
  return res.rows[0];
}

async function updateHaulageTruck(id, { verificationStatus, onlineStatus }) {
  const res = await getPostgresPool().query(
    `UPDATE haulage_trucks
     SET verification_status = COALESCE($2, verification_status),
         online_status = COALESCE($3, online_status),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [recordId(id), verificationStatus || null, onlineStatus || null]
  );
  return res.rows[0] || null;
}

async function listHaulageBookings() {
  const res = await getPostgresPool().query(`
    SELECT b.*, p.company_name, t.plate_number, t.driver_name, t.driver_phone
    FROM haulage_bookings b
    LEFT JOIN haulage_partners p ON p.id = b.partner_id
    LEFT JOIN haulage_trucks t ON t.id = b.truck_id
    ORDER BY b.created_at DESC
    LIMIT 100
  `);
  return res.rows;
}

async function createHaulageBooking(payload) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const waybillNumber = `TRG-WB-${datePart}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const fare = Number(payload.fareNgn) || 0;
  const commission = Math.round(fare * 0.15 * 100) / 100;
  const res = await getPostgresPool().query(
    `INSERT INTO haulage_bookings
       (id, waybill_number, customer_name, customer_phone, partner_id, truck_id,
        loading_point, offloading_point, distance_km, cargo_type, weight_tonnes,
        truck_type, insurance_status, fare_ngn, commission_ngn, status, scheduled_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
     RETURNING *`,
    [
      createId(),
      waybillNumber,
      payload.customerName,
      payload.customerPhone,
      payload.partnerId || null,
      payload.truckId || null,
      payload.loadingPoint,
      payload.offloadingPoint,
      Number(payload.distanceKm) || 0,
      payload.cargoType,
      Number(payload.weightTonnes) || 1,
      payload.truckType || "flatbed",
      payload.insuranceStatus || "insured",
      fare,
      commission,
      payload.truckId ? "assigned" : "pending",
      payload.scheduledAt || null,
    ]
  );
  return res.rows[0];
}

async function updateHaulageBooking(id, patch = {}) {
  const res = await getPostgresPool().query(
    `UPDATE haulage_bookings
     SET partner_id = COALESCE($2, partner_id),
         truck_id = COALESCE($3, truck_id),
         status = COALESCE($4, status),
         settlement_status = COALESCE($5, settlement_status),
         fare_ngn = COALESCE($6, fare_ngn),
         scheduled_at = COALESCE($7, scheduled_at),
         proof_of_delivery = COALESCE($8::jsonb, proof_of_delivery),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [
      recordId(id),
      patch.partnerId || null,
      patch.truckId || null,
      patch.status || null,
      patch.settlementStatus || null,
      patch.fareNgn !== undefined ? Number(patch.fareNgn) : null,
      patch.scheduledAt || null,
      patch.proofOfDelivery ? JSON.stringify(patch.proofOfDelivery) : null,
    ]
  );
  return res.rows[0] || null;
}

// ---------------------------------------------------------------------------
// F. Trip & Booking Management + Surge Rules
// ---------------------------------------------------------------------------

async function listUnifiedBookings({ serviceType = "all", status = "all", scheduledOnly = false, limit = 50 } = {}) {
  const pool = getPostgresPool();
  const bookings = [];

  if (serviceType === "all" || serviceType === "ride") {
    const rRes = await pool.query(`
      SELECT r.id, r.user_id, r.driver_id, r.status, r.data, r.created_at,
             u.email AS user_email, u.data AS user_data,
             d.email AS driver_email, d.data AS driver_data
      FROM rides r
      LEFT JOIN users u ON u.id = r.user_id
      LEFT JOIN drivers d ON d.id = r.driver_id
      ORDER BY r.created_at DESC
      LIMIT $1
    `, [limit]);
    for (const row of rRes.rows) {
      bookings.push({
        id: row.id,
        serviceType: "ride",
        status: row.status,
        customerName: formatName(row.user_data?.fullname, row.user_email || "Rider"),
        customerPhone: row.user_data?.phone || "",
        assigneeId: row.driver_id,
        assigneeName: row.driver_id ? formatName(row.driver_data?.fullname, row.driver_email || "Driver") : "Unassigned",
        pickup: row.data?.pickup || "",
        destination: row.data?.destination || "",
        fareNgn: Number(row.data?.fare || 0),
        paymentMethod: row.data?.paymentMethod || "cash",
        scheduledAt: row.data?.scheduledAt || null,
        createdAt: row.created_at,
      });
    }
  }

  if (serviceType === "all" || serviceType === "bike") {
    const dRes = await pool.query(`
      SELECT d.id, d.sender_id, d.courier_id, d.status, d.data, d.created_at,
             u.email AS user_email, u.data AS user_data,
             c.email AS courier_email, c.data AS courier_data
      FROM deliveries d
      LEFT JOIN users u ON u.id = d.sender_id
      LEFT JOIN drivers c ON c.id = d.courier_id
      ORDER BY d.created_at DESC
      LIMIT $1
    `, [limit]);
    for (const row of dRes.rows) {
      bookings.push({
        id: row.id,
        serviceType: "bike",
        status: row.status,
        customerName: formatName(row.user_data?.fullname, row.user_email || "Sender"),
        customerPhone: row.user_data?.phone || "",
        assigneeId: row.courier_id,
        assigneeName: row.courier_id ? formatName(row.courier_data?.fullname, row.courier_email || "Courier") : "Unassigned",
        pickup: row.data?.pickup || "",
        destination: row.data?.destination || "",
        fareNgn: Number(row.data?.fare || 0),
        paymentMethod: row.data?.paymentMethod || "cash",
        scheduledAt: row.data?.scheduledAt || null,
        createdAt: row.created_at,
      });
    }
  }

  if (serviceType === "all" || serviceType === "haulage") {
    const hRes = await pool.query(`
      SELECT b.id, b.waybill_number, b.customer_name, b.customer_phone, b.truck_id, b.status,
             b.loading_point, b.offloading_point, b.fare_ngn, b.scheduled_at, b.created_at,
             t.plate_number, p.company_name
      FROM haulage_bookings b
      LEFT JOIN haulage_trucks t ON t.id = b.truck_id
      LEFT JOIN haulage_partners p ON p.id = b.partner_id
      ORDER BY b.created_at DESC
      LIMIT $1
    `, [limit]);
    for (const row of hRes.rows) {
      bookings.push({
        id: row.id,
        waybillNumber: row.waybill_number,
        serviceType: "haulage",
        status: row.status,
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
        assigneeId: row.truck_id,
        assigneeName: row.plate_number ? `${row.company_name || "Truck"} (${row.plate_number})` : "Unassigned",
        pickup: row.loading_point,
        destination: row.offloading_point,
        fareNgn: Number(row.fare_ngn || 0),
        paymentMethod: "bank_transfer",
        scheduledAt: row.scheduled_at,
        createdAt: row.created_at,
      });
    }
  }

  let filtered = bookings;
  if (status !== "all") filtered = filtered.filter((b) => b.status === status);
  if (scheduledOnly) filtered = filtered.filter((b) => Boolean(b.scheduledAt));
  filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return filtered.slice(0, limit);
}

async function updateRideOffice(id, patch = {}) {
  const pool = getPostgresPool();
  const rideId = recordId(id);
  const existing = await pool.query(`SELECT id, user_id, driver_id, status, data FROM rides WHERE id = $1`, [rideId]);
  if (!existing.rows[0]) return null;
  const row = existing.rows[0];
  const data = { ...(row.data || {}) };
  const driverId = patch.driverId !== undefined ? (patch.driverId || null) : row.driver_id;
  const status = patch.status || (patch.driverId && row.status === "pending" ? "accepted" : row.status);
  if (patch.fareNgn !== undefined) {
    data.previousFare = data.fare;
    data.fare = Number(patch.fareNgn);
    data.fareAdjustmentReason = patch.reason || "Adjusted by Back Office";
  }
  if (patch.scheduledAt !== undefined) data.scheduledAt = patch.scheduledAt;
  if (patch.refunded) data.refundStatus = "refunded";
  if (patch.reason && status === "cancelled") data.cancelReason = patch.reason;

  await pool.query(
    `UPDATE rides SET driver_id = $2, status = $3, data = $4::jsonb, updated_at = now() WHERE id = $1`,
    [rideId, driverId, status, JSON.stringify(data)]
  );
  return {
    id: rideId,
    userId: row.user_id,
    previousDriverId: row.driver_id,
    driverId,
    status,
    ...data,
  };
}

async function listSurgeRules() {
  const res = await getPostgresPool().query(`SELECT * FROM office_surge_rules ORDER BY active DESC, created_at DESC`);
  return res.rows;
}

async function createSurgeRule({ city, zoneName, serviceType, multiplier, startHour, endHour, reason, updatedBy }) {
  const safeMultiplier = Math.min(MAX_SURGE_MULTIPLIER, Math.max(1.0, Number(multiplier) || 1.25));
  const res = await getPostgresPool().query(
    `INSERT INTO office_surge_rules (id, city, zone_name, service_type, multiplier, start_hour, end_hour, reason, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [createId(), city || "Lagos", zoneName, serviceType || "ride", safeMultiplier, Number(startHour) || 7, Number(endHour) || 10, reason || null, updatedBy || null]
  );
  return res.rows[0];
}

async function updateSurgeRule(id, { active, multiplier, startHour, endHour, updatedBy }) {
  const safeMultiplier =
    multiplier !== undefined ? Math.min(MAX_SURGE_MULTIPLIER, Math.max(1.0, Number(multiplier) || 1.0)) : null;
  const res = await getPostgresPool().query(
    `UPDATE office_surge_rules
     SET active = COALESCE($2, active),
         multiplier = COALESCE($3, multiplier),
         start_hour = COALESCE($4, start_hour),
         end_hour = COALESCE($5, end_hour),
         updated_by = COALESCE($6, updated_by),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [recordId(id), typeof active === "boolean" ? active : null, safeMultiplier, startHour !== undefined ? Number(startHour) : null, endHour !== undefined ? Number(endHour) : null, updatedBy || null]
  );
  return res.rows[0] || null;
}

// ---------------------------------------------------------------------------
// G. Finance & Payments
// ---------------------------------------------------------------------------

async function listTransactions({ txType = "all", method = "all", status = "all", limit = 100 } = {}) {
  const pool = getPostgresPool();
  const params = [];
  const where = [];
  if (txType !== "all") {
    params.push(txType);
    where.push(`tx_type = $${params.length}`);
  }
  if (method !== "all") {
    params.push(method);
    where.push(`payment_method = $${params.length}`);
  }
  if (status !== "all") {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const res = await pool.query(
    `SELECT * FROM office_transactions ${whereSql} ORDER BY created_at DESC LIMIT $${params.length + 1}`,
    [...params, limit]
  );
  return res.rows;
}

async function createTransaction(payload) {
  const ref = payload.reference || `TRG-TX-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const amount = Number(payload.amountNgn) || 0;
  const commission = payload.commissionNgn !== undefined ? Number(payload.commissionNgn) : Math.round(amount * 0.15 * 100) / 100;
  const vat = payload.vatNgn !== undefined ? Number(payload.vatNgn) : Math.round(commission * 0.075 * 100) / 100;
  const res = await getPostgresPool().query(
    `INSERT INTO office_transactions
       (id, reference, booking_type, booking_id, user_id, driver_id, partner_id,
        tx_type, payment_method, amount_ngn, commission_ngn, vat_ngn, status, notes, processed_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     ON CONFLICT (reference) DO NOTHING
     RETURNING *`,
    [
      createId(),
      ref,
      payload.bookingType || "ride",
      payload.bookingId || null,
      payload.userId || null,
      payload.driverId || null,
      payload.partnerId || null,
      payload.txType || "payment",
      payload.paymentMethod || "card",
      amount,
      commission,
      vat,
      payload.status || "completed",
      payload.notes || null,
      payload.processedBy || null,
    ]
  );
  if (res.rows[0]) return res.rows[0];
  const existing = await getPostgresPool().query(
    `SELECT * FROM office_transactions WHERE reference = $1`,
    [ref]
  );
  return existing.rows[0] || null;
}

async function updateTransactionStatus(id, { status, notes, processedBy }) {
  const res = await getPostgresPool().query(
    `UPDATE office_transactions
     SET status = $2,
         notes = COALESCE($3, notes),
         processed_by = COALESCE($4, processed_by),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [recordId(id), status, notes || null, processedBy || null]
  );
  return res.rows[0] || null;
}

async function getFinancialSummary() {
  const pool = getPostgresPool();
  const [periodRes, methodRes, payoutsRes] = await Promise.all([
    pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN tx_type = 'payment' AND status = 'completed' AND created_at >= date_trunc('day', now()) THEN amount_ngn ELSE 0 END), 0)::float AS daily_gross,
        COALESCE(SUM(CASE WHEN tx_type = 'payment' AND status = 'completed' AND created_at >= date_trunc('week', now()) THEN amount_ngn ELSE 0 END), 0)::float AS weekly_gross,
        COALESCE(SUM(CASE WHEN tx_type = 'payment' AND status = 'completed' AND created_at >= date_trunc('month', now()) THEN amount_ngn ELSE 0 END), 0)::float AS monthly_gross,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN commission_ngn ELSE 0 END), 0)::float AS total_commission,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN vat_ngn ELSE 0 END), 0)::float AS total_vat,
        COALESCE(SUM(CASE WHEN tx_type IN ('refund', 'chargeback') THEN amount_ngn ELSE 0 END), 0)::float AS total_refunds,
        COALESCE(SUM(CASE WHEN tx_type = 'payout' AND status = 'pending' THEN amount_ngn ELSE 0 END), 0)::float AS pending_payouts_ngn,
        COUNT(*) FILTER (WHERE tx_type = 'payout' AND status = 'pending')::int AS pending_payouts_count
      FROM office_transactions
    `),
    pool.query(`
      SELECT payment_method, COUNT(*)::int AS count, COALESCE(SUM(amount_ngn), 0)::float AS total_ngn
      FROM office_transactions
      WHERE status = 'completed'
      GROUP BY payment_method
    `),
    pool.query(`
      SELECT * FROM office_transactions
      WHERE tx_type IN ('payout', 'refund', 'chargeback', 'wallet_withdrawal')
      ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
      LIMIT 30
    `),
  ]);

  return {
    currency: "NGN",
    vatRatePercent: 7.5,
    summary: periodRes.rows[0],
    byMethod: methodRes.rows,
    queue: payoutsRes.rows,
  };
}

// ---------------------------------------------------------------------------
// H. Pricing & Tariff Management + Promo Codes
// ---------------------------------------------------------------------------

async function ensureDefaultTariffs() {
  const pool = getPostgresPool();
  const countRes = await pool.query(`SELECT count(*)::int AS count FROM office_tariffs`);
  if (countRes.rows[0].count > 0) return;
  for (const t of DEFAULT_TARIFFS) {
    await pool.query(
      `INSERT INTO office_tariffs
         (id, service_type, category, base_fare, per_km, per_minute, per_tonne_km,
          min_fare, cancellation_fee, waiting_fee_per_min, toll_fee, commission_percent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (service_type, category) DO NOTHING`,
      [createId(), t.service_type, t.category, t.base_fare, t.per_km, t.per_minute, t.per_tonne_km, t.min_fare, t.cancellation_fee, t.waiting_fee_per_min, t.toll_fee, t.commission_percent]
    );
  }
}

async function listTariffs() {
  await ensureDefaultTariffs();
  const res = await getPostgresPool().query(`SELECT * FROM office_tariffs ORDER BY service_type, base_fare`);
  return res.rows;
}

async function upsertTariff(payload, updatedBy) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_tariffs
       (id, service_type, category, base_fare, per_km, per_minute, per_tonne_km,
        min_fare, cancellation_fee, waiting_fee_per_min, toll_fee, commission_percent, active, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (service_type, category) DO UPDATE SET
       base_fare = EXCLUDED.base_fare,
       per_km = EXCLUDED.per_km,
       per_minute = EXCLUDED.per_minute,
       per_tonne_km = EXCLUDED.per_tonne_km,
       min_fare = EXCLUDED.min_fare,
       cancellation_fee = EXCLUDED.cancellation_fee,
       waiting_fee_per_min = EXCLUDED.waiting_fee_per_min,
       toll_fee = EXCLUDED.toll_fee,
       commission_percent = EXCLUDED.commission_percent,
       active = EXCLUDED.active,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()
     RETURNING *`,
    [
      createId(),
      payload.serviceType,
      payload.category,
      Number(payload.baseFare) || 0,
      Number(payload.perKm) || 0,
      Number(payload.perMinute) || 0,
      Number(payload.perTonneKm) || 0,
      Number(payload.minFare) || 0,
      Number(payload.cancellationFee) || 0,
      Number(payload.waitingFeePerMin) || 0,
      Number(payload.tollFee) || 0,
      payload.commissionPercent != null ? Number(payload.commissionPercent) : 0,
      payload.active !== false,
      updatedBy || null,
    ]
  );
  return res.rows[0];
}

async function listPromoCodes() {
  const res = await getPostgresPool().query(`SELECT * FROM office_promo_codes ORDER BY active DESC, created_at DESC`);
  return res.rows;
}

async function createPromoCode(payload, createdBy) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_promo_codes
       (id, code, title, discount_type, discount_value, max_discount_ngn, min_fare_ngn,
        service_type, usage_limit, expires_at, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      createId(),
      payload.code.trim().toUpperCase(),
      payload.title,
      payload.discountType || "percent",
      Number(payload.discountValue) || 10,
      Number(payload.maxDiscountNgn) || 2000,
      Number(payload.minFareNgn) || 0,
      payload.serviceType || "all",
      Number(payload.usageLimit) || 500,
      payload.expiresAt || null,
      createdBy || null,
    ]
  );
  return res.rows[0];
}

async function updatePromoCode(id, { active }) {
  const res = await getPostgresPool().query(
    `UPDATE office_promo_codes SET active = COALESCE($2, active), updated_at = now() WHERE id = $1 RETURNING *`,
    [recordId(id), typeof active === "boolean" ? active : null]
  );
  return res.rows[0] || null;
}

// ---------------------------------------------------------------------------
// I. Safety & Compliance
// ---------------------------------------------------------------------------

async function listSafetyAlerts({ alertType = "all", status = "all" } = {}) {
  const params = [];
  const where = [];
  if (alertType !== "all") {
    params.push(alertType);
    where.push(`alert_type = $${params.length}`);
  }
  if (status !== "all") {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const res = await getPostgresPool().query(
    `SELECT * FROM office_safety_alerts ${whereSql}
     ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'investigating' THEN 1 WHEN 'dispatched' THEN 2 ELSE 3 END, created_at DESC
     LIMIT 100`,
    params
  );
  return res.rows;
}

async function createSafetyAlert(payload) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_safety_alerts
       (id, alert_type, severity, service_type, booking_id, user_id, driver_id,
        location_text, latitude, longitude, description, emergency_contacts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)
     RETURNING *`,
    [
      createId(),
      payload.alertType || "incident",
      payload.severity || "high",
      payload.serviceType || "ride",
      payload.bookingId || null,
      payload.userId || null,
      payload.driverId || null,
      payload.locationText || null,
      payload.latitude ?? null,
      payload.longitude ?? null,
      payload.description,
      JSON.stringify(payload.emergencyContacts || []),
    ]
  );
  return res.rows[0];
}

async function updateSafetyAlert(id, { status, resolutionNote, handledBy }) {
  const res = await getPostgresPool().query(
    `UPDATE office_safety_alerts
     SET status = COALESCE($2, status),
         resolution_note = COALESCE($3, resolution_note),
         handled_by = COALESCE($4, handled_by),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [recordId(id), status || null, resolutionNote || null, handledBy || null]
  );
  return res.rows[0] || null;
}

async function getDocumentExpiryAlerts() {
  const res = await getPostgresPool().query(`
    SELECT id, email, vehicle_type, data FROM drivers WHERE data ? 'documents' LIMIT 300
  `);
  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  const expiring = [];
  for (const row of res.rows) {
    const docs = row.data?.documents || {};
    for (const [docType, doc] of Object.entries(docs)) {
      if (!doc?.expiresAt) continue;
      const exp = new Date(doc.expiresAt).getTime();
      if (Number.isNaN(exp)) continue;
      if (exp <= now + thirtyDays) {
        expiring.push({
          driverId: row.id,
          driverName: formatName(row.data?.fullname, row.email),
          phone: row.data?.phone || "",
          vehicleType: row.vehicle_type || "car",
          documentType: docType,
          expiresAt: doc.expiresAt,
          expired: exp < now,
        });
      }
    }
  }
  expiring.sort((a, b) => new Date(a.expiresAt) - new Date(b.expiresAt));
  return expiring;
}

// ---------------------------------------------------------------------------
// J. Support Chat & Disputes (Lost & Found, Fare Disputes, Rating Disputes)
// ---------------------------------------------------------------------------

async function listDisputes({ disputeType = "all", status = "all" } = {}) {
  const params = [];
  const where = [];
  if (disputeType !== "all") {
    params.push(disputeType);
    where.push(`dispute_type = $${params.length}`);
  }
  if (status !== "all") {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const res = await getPostgresPool().query(
    `SELECT * FROM office_disputes ${whereSql} ORDER BY created_at DESC LIMIT 100`,
    params
  );
  return res.rows;
}

async function createDispute(payload) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_disputes
       (id, dispute_type, service_type, booking_id, requester_type, requester_name,
        requester_phone, subject, details, amount_ngn)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      createId(),
      payload.disputeType,
      payload.serviceType || "ride",
      payload.bookingId || null,
      payload.requesterType || "user",
      payload.requesterName,
      payload.requesterPhone || null,
      payload.subject,
      payload.details,
      Number(payload.amountNgn) || 0,
    ]
  );
  return res.rows[0];
}

async function updateDispute(id, { status, resolutionNote, handledBy }) {
  const res = await getPostgresPool().query(
    `UPDATE office_disputes
     SET status = COALESCE($2, status),
         resolution_note = COALESCE($3, resolution_note),
         handled_by = COALESCE($4, handled_by),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [recordId(id), status || null, resolutionNote || null, handledBy || null]
  );
  return res.rows[0] || null;
}

async function listChatThreads() {
  const res = await getPostgresPool().query(`
    SELECT DISTINCT ON (thread_id)
      thread_id, participant_type, participant_id, participant_name, message AS last_message, created_at AS last_at
    FROM office_chat_messages
    ORDER BY thread_id, created_at DESC
    LIMIT 50
  `);
  return res.rows;
}

async function listChatMessages(threadId) {
  const res = await getPostgresPool().query(
    `SELECT * FROM office_chat_messages WHERE thread_id = $1 ORDER BY created_at ASC LIMIT 200`,
    [threadId]
  );
  return res.rows;
}

async function createChatMessage({ threadId, participantType, participantId, participantName, senderRole, senderName, message }) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_chat_messages
       (id, thread_id, participant_type, participant_id, participant_name, sender_role, sender_name, message)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [createId(), threadId, participantType || "user", participantId || "general", participantName || "Customer", senderRole || "staff", senderName, message]
  );
  return res.rows[0];
}

// ---------------------------------------------------------------------------
// K. Marketing & Growth + Service Zones
// ---------------------------------------------------------------------------

async function listCampaigns() {
  const res = await getPostgresPool().query(`SELECT * FROM office_campaigns ORDER BY created_at DESC LIMIT 100`);
  return res.rows;
}

async function createCampaign(payload, createdBy) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_campaigns
       (id, channel, title, message, target_audience, city, status, sent_count, scheduled_at, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      createId(),
      payload.channel || "push",
      payload.title,
      payload.message,
      payload.targetAudience || "all_riders",
      payload.city || "All Cities",
      payload.status || "sent",
      payload.status === "sent" ? Number(payload.sentCount || 1) : 0,
      payload.scheduledAt || null,
      createdBy || null,
    ]
  );
  return res.rows[0];
}

async function ensureDefaultZones() {
  const pool = getPostgresPool();
  const countRes = await pool.query(`SELECT count(*)::int AS count FROM office_service_zones`);
  if (countRes.rows[0].count > 0) return;
  for (const z of DEFAULT_ZONES) {
    await pool.query(
      `INSERT INTO office_service_zones
         (id, city, zone_name, state, launch_status, center_lat, center_lng, radius_km, demand_score)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (city, zone_name) DO NOTHING`,
      [createId(), z.city, z.zone_name, z.state, z.launch_status, z.center_lat, z.center_lng, z.radius_km, z.demand_score]
    );
  }
}

async function listServiceZones() {
  await ensureDefaultZones();
  const res = await getPostgresPool().query(`SELECT * FROM office_service_zones ORDER BY city, zone_name`);
  return res.rows;
}

async function upsertServiceZone(payload) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_service_zones
       (id, city, zone_name, state, launch_status, services_enabled, center_lat, center_lng, radius_km, demand_score)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10)
     ON CONFLICT (city, zone_name) DO UPDATE SET
       state = EXCLUDED.state,
       launch_status = EXCLUDED.launch_status,
       services_enabled = EXCLUDED.services_enabled,
       center_lat = EXCLUDED.center_lat,
       center_lng = EXCLUDED.center_lng,
       radius_km = EXCLUDED.radius_km,
       demand_score = EXCLUDED.demand_score,
       updated_at = now()
     RETURNING *`,
    [
      createId(),
      payload.city,
      payload.zoneName,
      payload.state || payload.city,
      payload.launchStatus || "planning",
      JSON.stringify(payload.servicesEnabled || { ride: true, bike: true, haulage: true }),
      Number(payload.centerLat) || 6.5244,
      Number(payload.centerLng) || 3.3792,
      Number(payload.radiusKm) || 15,
      Number(payload.demandScore) || 50,
    ]
  );
  return res.rows[0];
}

// ---------------------------------------------------------------------------
// L. Reports & Analytics
// ---------------------------------------------------------------------------

async function getAnalyticsReport() {
  const pool = getPostgresPool();
  const [revByService, driverPerf, peakHours, cancellations, retention, acquisition] = await Promise.all([
    pool.query(`
      SELECT 'ride' AS service,
             COUNT(*)::int AS bookings,
             COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
             COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
             COALESCE(SUM(CASE WHEN status = 'completed' THEN COALESCE(NULLIF(data->>'fare','')::numeric, 0) ELSE 0 END), 0)::float AS revenue_ngn
      FROM rides
      UNION ALL
      SELECT 'bike' AS service,
             COUNT(*)::int AS bookings,
             COUNT(*) FILTER (WHERE status = 'delivered')::int AS completed,
             COUNT(*) FILTER (WHERE status IN ('cancelled','failed'))::int AS cancelled,
             COALESCE(SUM(CASE WHEN status = 'delivered' THEN COALESCE(NULLIF(data->>'fare','')::numeric, 0) ELSE 0 END), 0)::float AS revenue_ngn
      FROM deliveries
      UNION ALL
      SELECT 'haulage' AS service,
             COUNT(*)::int AS bookings,
             COUNT(*) FILTER (WHERE status = 'delivered')::int AS completed,
             COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
             COALESCE(SUM(CASE WHEN status = 'delivered' THEN COALESCE(fare_ngn, 0) ELSE 0 END), 0)::float AS revenue_ngn
      FROM haulage_bookings
    `),
    pool.query(`
      SELECT d.id, d.email, d.vehicle_type, d.data,
             (SELECT count(*)::int FROM rides r WHERE r.driver_id = d.id AND r.status = 'completed') AS completed_rides,
             (SELECT count(*)::int FROM deliveries dl WHERE dl.courier_id = d.id AND dl.status = 'delivered') AS completed_deliveries
      FROM drivers d
      ORDER BY (
        (SELECT count(*) FROM rides r WHERE r.driver_id = d.id AND r.status = 'completed') +
        (SELECT count(*) FROM deliveries dl WHERE dl.courier_id = d.id AND dl.status = 'delivered')
      ) DESC
      LIMIT 15
    `),
    pool.query(`
      SELECT EXTRACT(HOUR FROM created_at)::int AS hour, COUNT(*)::int AS trips
      FROM (
        SELECT created_at FROM rides
        UNION ALL
        SELECT created_at FROM deliveries
        UNION ALL
        SELECT created_at FROM haulage_bookings
      ) t
      GROUP BY 1
      ORDER BY trips DESC
      LIMIT 8
    `),
    pool.query(`
      SELECT COALESCE(data->>'cancelReason', 'Unspecified') AS reason, COUNT(*)::int AS count
      FROM rides
      WHERE status = 'cancelled'
      GROUP BY 1
      ORDER BY count DESC
      LIMIT 10
    `),
    pool.query(`
      SELECT
        COUNT(*)::int AS total_customers,
        COUNT(*) FILTER (WHERE trip_count >= 2)::int AS repeat_customers,
        COUNT(*) FILTER (WHERE trip_count >= 5)::int AS loyal_customers
      FROM (
        SELECT u.id, (SELECT count(*) FROM rides r WHERE r.user_id = u.id) + (SELECT count(*) FROM deliveries d WHERE d.sender_id = u.id) AS trip_count
        FROM users u
      ) c
    `),
    pool.query(`
      SELECT
        (SELECT count(*)::int FROM users WHERE created_at >= now() - interval '30 days') AS new_riders_30d,
        (SELECT count(*)::int FROM drivers WHERE created_at >= now() - interval '30 days') AS new_drivers_30d,
        (SELECT count(*)::int FROM haulage_partners WHERE created_at >= now() - interval '30 days') AS new_partners_30d
    `),
  ]);

  return {
    revenueByService: revByService.rows,
    driverPerformance: driverPerf.rows.map((row) => ({
      id: row.id,
      name: formatName(row.data?.fullname, row.email),
      vehicleType: row.vehicle_type || "car",
      rating: row.data?.rating ?? 5,
      completedTrips: row.completed_rides + row.completed_deliveries,
      walletBalance: Number(row.data?.wallet?.balance || 0),
    })),
    peakHours: peakHours.rows,
    cancellations: cancellations.rows,
    retention: retention.rows[0],
    acquisition: acquisition.rows[0],
  };
}

// ---------------------------------------------------------------------------
// M. System Administration (Staff, Settings, Audit Logs)
// ---------------------------------------------------------------------------

async function listStaff() {
  const res = await getPostgresPool().query(`
    SELECT id, email, role, department, active, token_version, data, created_at, updated_at
    FROM office_staff
    ORDER BY created_at DESC
  `);
  return res.rows.map((row) => ({
    id: row.id,
    name: row.data?.name || row.email,
    email: row.email,
    role: row.role,
    department: row.department || row.data?.department || "operations",
    active: row.active,
    lastLoginAt: row.data?.lastLoginAt || null,
    createdAt: row.created_at,
  }));
}

async function updateStaffAccount(id, { role, department, active, revokeSessions }) {
  const res = await getPostgresPool().query(
    `UPDATE office_staff
     SET role = COALESCE($2, role),
         department = COALESCE($3, department),
         active = COALESCE($4, active),
         token_version = CASE WHEN $5::boolean THEN token_version + 1 ELSE token_version END,
         updated_at = now()
     WHERE id = $1
     RETURNING id, email, role, department, active, data, created_at`,
    [recordId(id), role || null, department || null, typeof active === "boolean" ? active : null, Boolean(revokeSessions)]
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    name: row.data?.name || row.email,
    email: row.email,
    role: row.role,
    department: row.department,
    active: row.active,
    createdAt: row.created_at,
  };
}

async function listAuditLogs({ action = "", limit = 100 } = {}) {
  const params = [];
  const where = [];
  if (action.trim()) {
    params.push(`%${action.trim().toLowerCase()}%`);
    where.push(`LOWER(l.action) LIKE $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const res = await getPostgresPool().query(
    `SELECT l.id, l.actor_id, l.actor_role, l.action, l.outcome, l.resource_type, l.resource_id, l.details, l.created_at,
            s.email AS actor_email, s.data->>'name' AS actor_name
     FROM office_audit_logs l
     LEFT JOIN office_staff s ON s.id = l.actor_id
     ${whereSql}
     ORDER BY l.created_at DESC
     LIMIT $${params.length + 1}`,
    [...params, limit]
  );
  return res.rows;
}

async function getSettings() {
  const res = await getPostgresPool().query(`SELECT key, category, value, updated_at FROM office_settings ORDER BY category, key`);
  const defaults = {
    app: {
      companyName: "TagRide",
      currency: "NGN",
      defaultRideCommissionPercent: 15,
      defaultBikeCommissionPercent: 15,
      defaultHaulageCommissionPercent: 15,
      vatPercent: 7.5,
      referralBonusNgn: 1000,
    },
    notifications: {
      rideConfirmedTemplate: "Your TagRide driver is on the way.",
      deliveryFailedTemplate: "Delivery attempt failed. Return-to-sender support has been notified.",
      waybillIssuedTemplate: "Your TagRide Haulage waybill {{waybill}} has been generated.",
    },
    integrations: {
      paymentGateway: "Paystack",
      paymentMode: "live",
      mapsProvider: "OpenStreetMap (OSRM + Nominatim)",
      smsProvider: "Termii",
      emailProvider: "SMTP",
    },
  };
  for (const row of res.rows) {
    defaults[row.key] = { ...(defaults[row.key] || {}), ...(row.value || {}) };
  }
  return defaults;
}

async function upsertSetting(key, category, value, updatedBy) {
  const res = await getPostgresPool().query(
    `INSERT INTO office_settings (key, category, value, updated_by, updated_at)
     VALUES ($1, $2, $3::jsonb, $4, now())
     ON CONFLICT (key) DO UPDATE SET
       category = EXCLUDED.category,
       value = EXCLUDED.value,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()
     RETURNING *`,
    [key, category || key, JSON.stringify(value || {}), updatedBy || null]
  );
  return res.rows[0];
}

module.exports = {
  createCampaign,
  createChatMessage,
  createDispute,
  createHaulageBooking,
  createHaulagePartner,
  createHaulageTruck,
  createPromoCode,
  createSafetyAlert,
  createSurgeRule,
  createTransaction,
  getAnalyticsReport,
  getDocumentExpiryAlerts,
  getFinancialSummary,
  getLiveDashboard,
  getLiveMapData,
  getRiderDetail,
  getSettings,
  listAuditLogs,
  listCampaigns,
  listChatMessages,
  listChatThreads,
  listDeliveries,
  listDisputes,
  listDrivers,
  listHaulageBookings,
  listHaulagePartners,
  listHaulageTrucks,
  listPromoCodes,
  listRiders,
  listSafetyAlerts,
  listServiceZones,
  listStaff,
  listSurgeRules,
  listTariffs,
  listTransactions,
  listUnifiedBookings,
  updateDeliveryOffice,
  updateDispute,
  updateDriverAccount,
  updateHaulageBooking,
  updateHaulagePartner,
  updateHaulageTruck,
  updatePromoCode,
  updateRideOffice,
  updateRiderAccount,
  updateSafetyAlert,
  updateStaffAccount,
  updateSurgeRule,
  updateTransactionStatus,
  upsertServiceZone,
  upsertSetting,
  upsertTariff,
};
