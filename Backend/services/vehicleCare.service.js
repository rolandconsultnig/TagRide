const { findDriverById, updateDriver } = require("../repositories/accounts.repository");
const { findRidesForDriver } = require("../repositories/rides.repository");

const POWERTRAIN_CONFIG = {
  petrol: {
    key: "petrol",
    label: "Petrol Engine",
    defaultIntervalKm: 5000,
    dueSoonKm: 500,
    primaryServiceTitle: "Engine Oil & Oil Filter Change",
    summary:
      "In stop-and-go city driving, change petrol engine oil every 5,000 km to prevent sludge and overheating.",
  },
  diesel: {
    key: "diesel",
    label: "Diesel Engine",
    defaultIntervalKm: 5000,
    dueSoonKm: 500,
    primaryServiceTitle: "Diesel Oil, Oil Filter & Fuel Filter Service",
    summary:
      "Change diesel oil every 5,000 km and drain/replace the fuel water separator regularly to protect injectors.",
  },
  hybrid: {
    key: "hybrid",
    label: "Hybrid (Petrol + Electric)",
    defaultIntervalKm: 7500,
    dueSoonKm: 600,
    primaryServiceTitle: "Hybrid Engine Oil & Battery Cooling Fan Check",
    summary:
      "Hybrids stretch oil intervals to 7,500 km, but keeping the hybrid battery cooling fan intake clean is essential.",
  },
  electric: {
    key: "electric",
    label: "Electric Engine (EV)",
    defaultIntervalKm: 15000,
    dueSoonKm: 1000,
    primaryServiceTitle: "EV Battery Health, Thermal Coolant & Brake Check",
    summary:
      "No engine oil changes needed! Focus on battery health (20%–80% daily charge), tire rotation, brake fluid, and cabin filter.",
  },
};

const POWERTRAIN_TIPS = {
  petrol: [
    {
      title: "Stick strictly to 5,000 km oil changes",
      detail:
        "Heavy traffic idling ages engine oil faster than highway driving. Use the manufacturer-recommended oil viscosity (e.g. 5W-30 or 5W-40) and always replace the oil filter.",
      category: "Engine",
    },
    {
      title: "Monday morning 2-minute fluid check",
      detail:
        "Before going online each week, check engine oil dipstick level, radiator coolant reservoir (never open hot!), brake fluid, and windshield washer water.",
      category: "Fluids",
    },
    {
      title: "Never run below 1/4 fuel tank",
      detail:
        "Your in-tank fuel pump is cooled by petrol. Running on empty overheats the pump and pulls tank sediment into your fuel injectors.",
      category: "Fuel System",
    },
    {
      title: "Warm up gently & watch temperature gauge",
      detail:
        "Give the engine 30–60 seconds after cold start before driving smoothly. If the temperature gauge ever crosses halfway, pull over immediately before gasket damage occurs.",
      category: "Cooling",
    },
    {
      title: "Check tire pressure & wheel alignment",
      detail:
        "Properly inflated tires save up to 10% fuel, improve braking safety, and protect ball joints and shock absorbers on rough roads.",
      category: "Tires & Suspension",
    },
    {
      title: "Fix knocking shocks & squealing brakes early",
      detail:
        "Worn brake pads can destroy rotors in days. You can use GHIX Car Parts inside the TagRide Driver app to replace worn parts and pay little by little.",
      category: "Preventive Care",
    },
  ],
  diesel: [
    {
      title: "Protect injectors with clean diesel & fuel filters",
      detail:
        "Buy diesel from trusted filling stations and drain or replace your fuel/water separator filter every 5,000–10,000 km to avoid costly injector failure.",
      category: "Fuel System",
    },
    {
      title: "Let the turbo cool before switching off",
      detail:
        "After a long highway or heavy-load trip, let the diesel engine idle for 30–60 seconds before turning off the ignition so turbo bearings stay lubricated.",
      category: "Turbo & Engine",
    },
    {
      title: "Use heavy-duty diesel-rated engine oil",
      detail:
        "Diesel engines create more soot than petrol engines. Always use API CI-4/CJ-4/CK-4 rated oil and never exceed 5,000 km in commercial city operation.",
      category: "Engine",
    },
    {
      title: "Inspect air filter & intercooler hoses",
      detail:
        "Dusty roads clog diesel air filters quickly, causing black smoke and poor fuel economy. Blow out or replace air filters every 10,000 km.",
      category: "Air Intake",
    },
    {
      title: "Keep tires, suspension & brakes inspected",
      detail:
        "Diesel vehicles carry heavier front-end weight. Check tire pressure weekly, rotate tires every 10,000 km, and inspect brake pads regularly.",
      category: "Tires & Safety",
    },
  ],
  hybrid: [
    {
      title: "Keep the hybrid battery cooling fan clean",
      detail:
        "Vacuum dust and lint from the rear-seat/trunk hybrid battery air intake vent every month — a blocked vent causes battery overheating and reduced MPG.",
      category: "Hybrid Battery",
    },
    {
      title: "Follow 7,500 km full-synthetic oil service",
      detail:
        "Hybrid engines stop and restart hundreds of times daily. Use genuine full-synthetic oil (0W-20 or manufacturer spec) to protect start-stop wear.",
      category: "Engine",
    },
    {
      title: "Maintain inverter coolant & brake fluid",
      detail:
        "Hybrids have a separate inverter/hybrid coolant loop in addition to engine coolant. Inspect both levels regularly and flush brake fluid every 2 years.",
      category: "Cooling & Brakes",
    },
    {
      title: "Drive smoothly to maximize regenerative braking",
      detail:
        "Gradual braking recharges the traction battery and makes your brake pads last twice as long as standard petrol cars.",
      category: "Efficiency",
    },
    {
      title: "Avoid letting the vehicle sit unused for weeks",
      detail:
        "Run the hybrid system at least once a week so both the 12V auxiliary battery and high-voltage traction pack stay balanced.",
      category: "Battery Health",
    },
  ],
  electric: [
    {
      title: "Follow the 20%–80% daily charging rule",
      detail:
        "For everyday city driving, charge to 80% and recharge before dropping below 20%. Save 100% full charges for long inter-city trips to add years to battery life.",
      category: "Battery Longevity",
    },
    {
      title: "Balance AC slow charging with DC fast charging",
      detail:
        "Use regular AC charging overnight whenever possible. Repeated back-to-back DC fast charging in hot weather generates extra heat and accelerates battery degradation.",
      category: "Charging Habits",
    },
    {
      title: "Park in the shade & pre-cool while plugged in",
      detail:
        "Extreme afternoon heat stresses lithium-ion cells and drains range. Park in shaded areas when waiting for riders and cool the cabin while still plugged in if possible.",
      category: "Heat Protection",
    },
    {
      title: "Check tire pressure weekly & rotate every 8,000–10,000 km",
      detail:
        "Electric cars are heavier and deliver instant torque, wearing tires ~20% faster than petrol cars. Proper PSI prevents uneven wear and keeps your driving range high.",
      category: "Tires & Range",
    },
    {
      title: "Service regenerative brake calipers & brake fluid",
      detail:
        "Because regenerative braking handles most slowing down, brake pads last longer — but calipers can still seize from rain and dust. Lubricate slider pins & check brake fluid every 15,000–20,000 km.",
      category: "Brakes",
    },
    {
      title: "Protect the underbody battery pack on rough roads & floods",
      detail:
        "Never drive through deep floodwater even with sealed packs, and slow down over deep potholes or high speed bumps to avoid denting the underbody battery shield.",
      category: "Underbody Safety",
    },
    {
      title: "Keep cabin filter, 12V battery & charging port clean",
      detail:
        "Replace the cabin air filter every 15,000 km for strong AC cooling, keep the charging port dry and debris-free, and test the 12V auxiliary battery every 12 months.",
      category: "EV Essentials",
    },
    {
      title: "Use Eco / Strong Regen mode in city traffic",
      detail:
        "Smooth acceleration and one-pedal regenerative braking recapture energy at every traffic stop, giving you extra kilometers per charge every shift.",
      category: "Max Range",
    },
  ],
};

function normalizeEngineType(raw) {
  const value = String(raw || "petrol").trim().toLowerCase();
  if (["ev", "electric", "battery"].includes(value)) return "electric";
  if (value === "diesel") return "diesel";
  if (value === "hybrid") return "hybrid";
  return "petrol";
}

function getPowertrainDefaults(engineType) {
  return POWERTRAIN_CONFIG[normalizeEngineType(engineType)] || POWERTRAIN_CONFIG.petrol;
}

function getCareTips(engineType) {
  const key = normalizeEngineType(engineType);
  return POWERTRAIN_TIPS[key] || POWERTRAIN_TIPS.petrol;
}

function buildMaintenanceSchedule(engineType, currentOdometerKm, lastServiceOdometerKm) {
  const key = normalizeEngineType(engineType);
  const baseSince = Math.max(0, Number(currentOdometerKm || 0) - Number(lastServiceOdometerKm || 0));
  const odo = Math.max(0, Number(currentOdometerKm || 0));

  const templates =
    key === "electric"
      ? [
          {
            id: "ev_battery_coolant",
            title: "HV Battery Health & Thermal Coolant Check",
            intervalKm: 15000,
            useLastServiceBase: true,
            note: "Inspect cell balance, battery coolant loop, and underbody shield.",
          },
          {
            id: "ev_tires",
            title: "Tire Rotation, Balancing & Wheel Alignment",
            intervalKm: 10000,
            useLastServiceBase: false,
            note: "EV instant torque and battery weight wear tires faster.",
          },
          {
            id: "ev_cabin_filter",
            title: "Cabin Air Filter & AC Efficiency Service",
            intervalKm: 15000,
            useLastServiceBase: true,
            note: "Keeps AC strong without draining extra battery range.",
          },
          {
            id: "ev_brakes",
            title: "Regen Brake Calipers, Pads & Brake Fluid",
            intervalKm: 20000,
            useLastServiceBase: false,
            note: "Clean and lubricate caliper pins; test brake fluid moisture.",
          },
          {
            id: "ev_charging_12v",
            title: "Charging Port, Onboard Charger & 12V Aux Battery",
            intervalKm: 15000,
            useLastServiceBase: true,
            note: "A weak 12V battery can prevent an EV from starting.",
          },
        ]
      : key === "hybrid"
        ? [
            {
              id: "hybrid_oil",
              title: "Full-Synthetic Engine Oil & Filter",
              intervalKm: 7500,
              useLastServiceBase: true,
              note: "Protects start-stop hybrid engine cycles.",
            },
            {
              id: "hybrid_fan",
              title: "Hybrid Battery Cooling Fan & Intake Filter",
              intervalKm: 15000,
              useLastServiceBase: false,
              note: "Prevents hybrid traction battery overheating.",
            },
            {
              id: "hybrid_tires",
              title: "Tire Rotation & Wheel Alignment",
              intervalKm: 10000,
              useLastServiceBase: false,
              note: "Maintains fuel economy and even tread wear.",
            },
            {
              id: "hybrid_brakes",
              title: "Regen Brakes, Fluid & Inverter Coolant",
              intervalKm: 20000,
              useLastServiceBase: false,
              note: "Check both engine and inverter cooling loops.",
            },
          ]
        : [
            {
              id: "ice_oil",
              title:
                key === "diesel"
                  ? "Diesel Engine Oil, Oil Filter & Fuel Separator"
                  : "Engine Oil & Oil Filter Change",
              intervalKm: 5000,
              useLastServiceBase: true,
              note: "Essential every 5,000 km in commercial city driving.",
            },
            {
              id: "ice_filters",
              title: "Engine Air Filter & AC Cabin Filter",
              intervalKm: 10000,
              useLastServiceBase: false,
              note: "Improves fuel economy and engine breathing on dusty roads.",
            },
            {
              id: "ice_tires",
              title: "Tire Rotation, Balancing & Suspension Check",
              intervalKm: 10000,
              useLastServiceBase: false,
              note: "Check ball joints, tie rods, and shock absorbers.",
            },
            {
              id: "ice_brakes",
              title: "Brake Pads, Discs & Brake Fluid Inspection",
              intervalKm: 15000,
              useLastServiceBase: false,
              note: "Replace pads before metal-on-metal rotor damage.",
            },
            {
              id: "ice_tuneup",
              title:
                key === "diesel"
                  ? "Injectors, Glow Plugs & Radiator Coolant Flush"
                  : "Spark Plugs, Belts & Radiator Coolant Flush",
              intervalKm: 25000,
              useLastServiceBase: false,
              note: "Keeps fuel combustion sharp and prevents overheating.",
            },
          ];

  return templates.map((item) => {
    const usedKm = item.useLastServiceBase
      ? baseSince
      : odo > 0
        ? odo % item.intervalKm
        : 0;
    const remainingKm = Math.round(item.intervalKm - usedKm);
    const progressPct = Math.min(100, Math.max(0, Math.round((usedKm / item.intervalKm) * 100)));
    const status =
      remainingKm <= 0
        ? "overdue"
        : remainingKm <= Math.max(500, Math.round(item.intervalKm * 0.1))
          ? "due_soon"
          : "healthy";
    return {
      id: item.id,
      title: item.title,
      intervalKm: item.intervalKm,
      remainingKm,
      progressPct,
      status,
      note: item.note,
    };
  });
}

function calculateTripMileageStats(rides = [], now = new Date()) {
  const completed = (Array.isArray(rides) ? rides : []).filter(
    (r) => String(r?.status || "").toLowerCase() === "completed"
  );

  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  let todayMeters = 0;
  let weeklyMeters = 0;
  let monthlyMeters = 0;
  let totalMeters = 0;

  for (const ride of completed) {
    const dist = Number(ride.distance || 0);
    if (!Number.isFinite(dist) || dist <= 0) continue;
    totalMeters += dist;
    const ts = new Date(ride.updatedAt || ride.createdAt || 0);
    if (!Number.isNaN(ts.getTime())) {
      if (ts >= dayStart) todayMeters += dist;
      if (ts >= weekStart) weeklyMeters += dist;
      if (ts >= monthStart) monthlyMeters += dist;
    }
  }

  const toKm = (m) => Number((m / 1000).toFixed(1));
  return {
    completedTripsCount: completed.length,
    todayKm: toKm(todayMeters),
    weeklyKm: toKm(weeklyMeters),
    monthlyKm: toKm(monthlyMeters),
    totalTrackedKm: toKm(totalMeters),
  };
}

function computeVehicleCareOverview(driver, completedRides = [], now = new Date()) {
  const stored = driver?.vehicleCare && typeof driver.vehicleCare === "object"
    ? driver.vehicleCare
    : {};
  const engineType = normalizeEngineType(stored.engineType || driver?.vehicle?.engineType);
  const preset = getPowertrainDefaults(engineType);
  const tripStats = calculateTripMileageStats(completedRides, now);

  const serviceIntervalKm =
    Number.isFinite(Number(stored.serviceIntervalKm)) && Number(stored.serviceIntervalKm) >= 1000
      ? Math.round(Number(stored.serviceIntervalKm))
      : preset.defaultIntervalKm;

  // Base odometer lets manual calibration + automatic TagRide trip distance stay perfectly in sync
  const baseOdometerKm = Number.isFinite(Number(stored.baseOdometerKm))
    ? Number(stored.baseOdometerKm)
    : 0;
  const computedOdometerKm = Number(
    Math.max(0, baseOdometerKm + tripStats.totalTrackedKm).toFixed(1)
  );
  const currentOdometerKm =
    Number.isFinite(Number(stored.currentOdometerKm)) && Number(stored.currentOdometerKm) > computedOdometerKm
      ? Number(Number(stored.currentOdometerKm).toFixed(1))
      : computedOdometerKm;

  const lastServiceOdometerKm = Number.isFinite(Number(stored.lastServiceOdometerKm))
    ? Number(Math.max(0, Number(stored.lastServiceOdometerKm)).toFixed(1))
    : 0;

  const kmSinceLastService = Number(
    Math.max(0, currentOdometerKm - lastServiceOdometerKm).toFixed(1)
  );
  const kmUntilNextService = Number((serviceIntervalKm - kmSinceLastService).toFixed(1));
  const nextServiceAtKm = Number((lastServiceOdometerKm + serviceIntervalKm).toFixed(1));
  const serviceProgressPct = Math.min(
    100,
    Math.max(0, Math.round((kmSinceLastService / serviceIntervalKm) * 100))
  );

  let serviceStatus = "healthy";
  let headlineAdvice = "";

  if (kmUntilNextService <= 0) {
    serviceStatus = "overdue";
    const overdueBy = Math.abs(Math.round(kmUntilNextService));
    headlineAdvice =
      engineType === "electric"
        ? `EV inspection is OVERDUE by ${overdueBy.toLocaleString()} km! Check battery health, tire rotation, and brake fluid immediately.`
        : `Engine service is OVERDUE by ${overdueBy.toLocaleString()} km! Change engine oil & filter immediately to protect your engine.`;
  } else if (kmUntilNextService <= preset.dueSoonKm) {
    serviceStatus = "due_soon";
    const left = Math.round(kmUntilNextService);
    headlineAdvice =
      engineType === "electric"
        ? `EV service due soon in ${left.toLocaleString()} km — book your battery, coolant, tire & brake inspection.`
        : `Engine service due soon in ${left.toLocaleString()} km — plan your oil & filter change this week.`;
  } else {
    serviceStatus = "healthy";
    const left = Math.round(kmUntilNextService);
    headlineAdvice =
      engineType === "electric"
        ? `Your electric vehicle is in good shape — ${left.toLocaleString()} km until your next EV inspection.`
        : `Your ${preset.label.toLowerCase()} is on track — ${left.toLocaleString()} km until your next scheduled service.`;
  }

  const schedule = buildMaintenanceSchedule(engineType, currentOdometerKm, lastServiceOdometerKm);
  const serviceHistory = Array.isArray(stored.serviceHistory)
    ? stored.serviceHistory.slice(0, 20)
    : [];

  return {
    engineType,
    engineLabel: preset.label,
    isElectric: engineType === "electric",
    primaryServiceTitle: preset.primaryServiceTitle,
    powertrainSummary: preset.summary,
    currentOdometerKm,
    lastServiceOdometerKm,
    lastServiceDate: stored.lastServiceDate || null,
    serviceIntervalKm,
    nextServiceAtKm,
    kmSinceLastService,
    kmUntilNextService,
    serviceProgressPct,
    serviceStatus,
    headlineAdvice,
    tripMileage: tripStats,
    schedule,
    careTips: getCareTips(engineType),
    electricCareTips: POWERTRAIN_TIPS.electric,
    serviceHistory,
    powertrainOptions: Object.values(POWERTRAIN_CONFIG).map((p) => ({
      key: p.key,
      label: p.label,
      defaultIntervalKm: p.defaultIntervalKm,
    })),
  };
}

async function getVehicleCareOverview(driverId) {
  const [driver, rides] = await Promise.all([
    findDriverById(driverId),
    findRidesForDriver(driverId, 500),
  ]);
  if (!driver) throw new Error("Driver not found");
  return computeVehicleCareOverview(driver, rides);
}

async function updateVehicleCare(driverId, payload = {}) {
  const [driver, rides] = await Promise.all([
    findDriverById(driverId),
    findRidesForDriver(driverId, 500),
  ]);
  if (!driver) throw new Error("Driver not found");

  const existing = driver.vehicleCare && typeof driver.vehicleCare === "object"
    ? { ...driver.vehicleCare }
    : {};
  const tripStats = calculateTripMileageStats(rides);

  const nextEngineType =
    payload.engineType !== undefined
      ? normalizeEngineType(payload.engineType)
      : normalizeEngineType(existing.engineType);
  const engineChanged = existing.engineType && existing.engineType !== nextEngineType;
  const preset = getPowertrainDefaults(nextEngineType);

  let nextIntervalKm = existing.serviceIntervalKm || preset.defaultIntervalKm;
  if (payload.serviceIntervalKm !== undefined && payload.serviceIntervalKm !== null) {
    const parsed = Math.round(Number(payload.serviceIntervalKm));
    if (!Number.isFinite(parsed) || parsed < 1000 || parsed > 50000) {
      throw new Error("Service interval must be between 1,000 km and 50,000 km");
    }
    nextIntervalKm = parsed;
  } else if (engineChanged || !existing.serviceIntervalKm) {
    nextIntervalKm = preset.defaultIntervalKm;
  }

  let nextBaseOdometerKm = Number.isFinite(Number(existing.baseOdometerKm))
    ? Number(existing.baseOdometerKm)
    : 0;
  let nextCurrentOdometerKm = Number(
    Math.max(0, nextBaseOdometerKm + tripStats.totalTrackedKm).toFixed(1)
  );

  if (payload.currentOdometerKm !== undefined && payload.currentOdometerKm !== null) {
    const parsedOdo = Number(payload.currentOdometerKm);
    if (!Number.isFinite(parsedOdo) || parsedOdo < 0 || parsedOdo > 2000000) {
      throw new Error("Enter a valid odometer reading in km");
    }
    nextCurrentOdometerKm = Number(parsedOdo.toFixed(1));
    nextBaseOdometerKm = Number((nextCurrentOdometerKm - tripStats.totalTrackedKm).toFixed(1));
  }

  let nextLastServiceOdo = Number.isFinite(Number(existing.lastServiceOdometerKm))
    ? Number(existing.lastServiceOdometerKm)
    : 0;
  if (payload.lastServiceOdometerKm !== undefined && payload.lastServiceOdometerKm !== null) {
    const parsedLast = Number(payload.lastServiceOdometerKm);
    if (!Number.isFinite(parsedLast) || parsedLast < 0 || parsedLast > 2000000) {
      throw new Error("Enter a valid last-service odometer reading in km");
    }
    nextLastServiceOdo = Number(Math.min(parsedLast, nextCurrentOdometerKm).toFixed(1));
  }

  const nextCare = {
    ...existing,
    engineType: nextEngineType,
    serviceIntervalKm: nextIntervalKm,
    baseOdometerKm: nextBaseOdometerKm,
    currentOdometerKm: nextCurrentOdometerKm,
    lastServiceOdometerKm: nextLastServiceOdo,
    updatedAt: new Date().toISOString(),
  };

  const updatedDriver = await updateDriver(driverId, { vehicleCare: nextCare });
  return computeVehicleCareOverview(updatedDriver || { ...driver, vehicleCare: nextCare }, rides);
}

async function recordServiceCompleted(driverId, payload = {}) {
  const [driver, rides] = await Promise.all([
    findDriverById(driverId),
    findRidesForDriver(driverId, 500),
  ]);
  if (!driver) throw new Error("Driver not found");

  const currentOverview = computeVehicleCareOverview(driver, rides);
  const existing = driver.vehicleCare && typeof driver.vehicleCare === "object"
    ? { ...driver.vehicleCare }
    : {};
  const tripStats = currentOverview.tripMileage;

  const serviceOdo =
    payload.odometerKm !== undefined && payload.odometerKm !== null && String(payload.odometerKm).trim() !== ""
      ? Number(payload.odometerKm)
      : currentOverview.currentOdometerKm;

  if (!Number.isFinite(serviceOdo) || serviceOdo < 0 || serviceOdo > 2000000) {
    throw new Error("Enter a valid service odometer reading in km");
  }

  const roundedOdo = Number(serviceOdo.toFixed(1));
  const finalCurrentOdo = Math.max(roundedOdo, currentOverview.currentOdometerKm);
  const nextBaseOdo = Number((finalCurrentOdo - tripStats.totalTrackedKm).toFixed(1));
  const costNgn = Number.isFinite(Number(payload.costNgn)) ? Math.max(0, Math.round(Number(payload.costNgn))) : 0;
  const serviceType =
    typeof payload.serviceType === "string" && payload.serviceType.trim()
      ? payload.serviceType.trim().slice(0, 120)
      : currentOverview.primaryServiceTitle;
  const notes =
    typeof payload.notes === "string" ? payload.notes.trim().slice(0, 300) : "";
  const nowIso = new Date().toISOString();

  const entry = {
    id: `svc_${Date.now()}`,
    serviceType,
    odometerKm: roundedOdo,
    costNgn,
    notes,
    engineType: currentOverview.engineType,
    servicedAt: nowIso,
  };

  const history = [entry, ...(Array.isArray(existing.serviceHistory) ? existing.serviceHistory : [])].slice(0, 30);

  const nextCare = {
    ...existing,
    engineType: currentOverview.engineType,
    serviceIntervalKm: currentOverview.serviceIntervalKm,
    baseOdometerKm: nextBaseOdo,
    currentOdometerKm: finalCurrentOdo,
    lastServiceOdometerKm: roundedOdo,
    lastServiceDate: nowIso,
    serviceHistory: history,
    updatedAt: nowIso,
  };

  const updatedDriver = await updateDriver(driverId, { vehicleCare: nextCare });
  return computeVehicleCareOverview(updatedDriver || { ...driver, vehicleCare: nextCare }, rides);
}

async function recordCompletedTripDistance(driverId, distanceMeters) {
  const distKm = Number(distanceMeters || 0) / 1000;
  if (!driverId || !Number.isFinite(distKm) || distKm <= 0) return null;
  const driver = await findDriverById(driverId);
  if (!driver) return null;

  const existing = driver.vehicleCare && typeof driver.vehicleCare === "object"
    ? { ...driver.vehicleCare }
    : {};
  const prevOdo = Number.isFinite(Number(existing.currentOdometerKm))
    ? Number(existing.currentOdometerKm)
    : 0;
  const nextCare = {
    ...existing,
    engineType: normalizeEngineType(existing.engineType),
    currentOdometerKm: Number((prevOdo + distKm).toFixed(1)),
    updatedAt: new Date().toISOString(),
  };
  await updateDriver(driverId, { vehicleCare: nextCare });
  return nextCare;
}

module.exports = {
  POWERTRAIN_CONFIG,
  POWERTRAIN_TIPS,
  normalizeEngineType,
  getPowertrainDefaults,
  getCareTips,
  buildMaintenanceSchedule,
  calculateTripMileageStats,
  computeVehicleCareOverview,
  getVehicleCareOverview,
  updateVehicleCare,
  recordServiceCompleted,
  recordCompletedTripDistance,
};
