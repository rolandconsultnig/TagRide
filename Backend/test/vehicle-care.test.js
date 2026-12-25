const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeVehicleCareOverview,
  calculateTripMileageStats,
  buildMaintenanceSchedule,
  getCareTips,
} = require("../services/vehicleCare.service");

test("VehicleCare: calculates petrol 5,000 km service countdown, due_soon, and overdue alerts", () => {
  const healthy = computeVehicleCareOverview(
    {
      vehicleCare: {
        engineType: "petrol",
        baseOdometerKm: 42000,
        lastServiceOdometerKm: 40000,
        serviceIntervalKm: 5000,
      },
    },
    [{ status: "completed", distance: 120000, updatedAt: new Date().toISOString() }]
  );
  assert.equal(healthy.engineType, "petrol");
  assert.equal(healthy.currentOdometerKm, 42120);
  assert.equal(healthy.kmSinceLastService, 2120);
  assert.equal(healthy.kmUntilNextService, 2880);
  assert.equal(healthy.serviceStatus, "healthy");

  const dueSoon = computeVehicleCareOverview(
    {
      vehicleCare: {
        engineType: "petrol",
        baseOdometerKm: 44650,
        lastServiceOdometerKm: 40000,
        serviceIntervalKm: 5000,
      },
    },
    []
  );
  assert.equal(dueSoon.serviceStatus, "due_soon");
  assert.equal(dueSoon.kmUntilNextService, 350);
  assert.match(dueSoon.headlineAdvice, /due soon/i);

  const overdue = computeVehicleCareOverview(
    {
      vehicleCare: {
        engineType: "petrol",
        baseOdometerKm: 45320,
        lastServiceOdometerKm: 40000,
        serviceIntervalKm: 5000,
      },
    },
    []
  );
  assert.equal(overdue.serviceStatus, "overdue");
  assert.equal(overdue.kmUntilNextService, -320);
  assert.match(overdue.headlineAdvice, /OVERDUE/i);
});

test("VehicleCare: electric engine (EV) skips engine oil and gives EV battery, tire & regen brake tips", () => {
  const ev = computeVehicleCareOverview(
    {
      vehicleCare: {
        engineType: "electric",
        baseOdometerKm: 18500,
        lastServiceOdometerKm: 5000,
      },
    },
    [{ status: "completed", distance: 800000, updatedAt: new Date().toISOString() }]
  );

  assert.equal(ev.engineType, "electric");
  assert.equal(ev.isElectric, true);
  assert.equal(ev.serviceIntervalKm, 15000);
  assert.equal(ev.currentOdometerKm, 19300);
  assert.equal(ev.kmUntilNextService, 700);
  assert.equal(ev.serviceStatus, "due_soon");
  assert.ok(ev.schedule.some((s) => /battery/i.test(s.title)));
  assert.ok(ev.schedule.every((s) => !/engine oil/i.test(s.title)));

  const tips = getCareTips("electric");
  assert.ok(tips.length >= 6);
  assert.ok(tips.some((t) => /20%.*80%/i.test(t.title + " " + t.detail)));
  assert.ok(tips.some((t) => /tire/i.test(t.title)));
  assert.ok(tips.some((t) => /brake/i.test(t.title)));
});

test("VehicleCare: aggregates today, weekly, monthly, and total completed trip mileage accurately", () => {
  const now = new Date("2026-12-25T16:00:00.000Z");
  const stats = calculateTripMileageStats(
    [
      { status: "completed", distance: 12500, updatedAt: "2026-12-25T11:00:00.000Z" },
      { status: "completed", distance: 8500, updatedAt: "2026-12-22T10:00:00.000Z" },
      { status: "completed", distance: 30000, updatedAt: "2026-12-05T10:00:00.000Z" },
      { status: "cancelled", distance: 50000, updatedAt: "2026-12-25T12:00:00.000Z" },
    ],
    now
  );

  assert.equal(stats.completedTripsCount, 3);
  assert.equal(stats.todayKm, 12.5);
  assert.equal(stats.weeklyKm, 21);
  assert.equal(stats.monthlyKm, 51);
  assert.equal(stats.totalTrackedKm, 51);

  const schedule = buildMaintenanceSchedule("hybrid", 22000, 15000);
  assert.ok(schedule.some((s) => /cooling fan/i.test(s.title)));
});
