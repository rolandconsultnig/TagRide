const test = require("node:test");
const assert = require("node:assert/strict");
const {
  formatManeuverInstruction,
  getAddressCoordinate,
  getDistanceTime,
  getRouteSteps,
  haversineMeters,
} = require("../services/map.service");

test("MapService: formats depart, turn, roundabout, and arrive route advice clearly", () => {
  assert.equal(
    formatManeuverInstruction({
      name: "Admiralty Way",
      maneuver: { type: "depart", modifier: "east" },
    }),
    "Head east on Admiralty Way"
  );

  assert.equal(
    formatManeuverInstruction({
      name: "Lekki-Epe Expressway",
      maneuver: { type: "turn", modifier: "left" },
    }),
    "Turn left onto Lekki-Epe Expressway"
  );

  assert.equal(
    formatManeuverInstruction({
      name: "Freedom Way",
      maneuver: { type: "roundabout", exit: 2 },
    }),
    "Enter the roundabout and take exit 2 onto Freedom Way"
  );

  assert.equal(
    formatManeuverInstruction({
      name: "Ozumba Mbadiwe Ave",
      maneuver: { type: "arrive", modifier: "right" },
    }),
    "Arrive at your destination on the right"
  );
});

test("MapService: resolves common Nigerian hub shorthands instantly without failing", async () => {
  const vi = await getAddressCoordinate("VI");
  assert.ok(vi.ltd > 6.4 && vi.ltd < 6.45);
  assert.ok(vi.lng > 3.4 && vi.lng < 3.45);

  const lekki = await getAddressCoordinate("Lekki Phase 1");
  assert.ok(lekki.ltd > 6.43 && lekki.ltd < 6.47);
  assert.ok(lekki.lng > 3.45 && lekki.lng < 3.5);

  const airport = await getAddressCoordinate("MMIA");
  assert.ok(airport.ltd > 6.55 && airport.ltd < 6.6);
});

test("MapService: reports exact close-range distance (no 250m floor) for side-by-side devices", async () => {
  const dist = haversineMeters({ lat: 9.060133, lon: 7.429091 }, { lat: 9.060190, lon: 7.429120 });
  assert.ok(dist >= 5 && dist <= 12, `Expected ~7m, got ${dist}m`);

  const steps = await getRouteSteps("9.060133, 7.429091", "9.060190, 7.429120");
  assert.equal(steps.distanceMeters, dist);
  assert.ok(steps.distanceMeters < 20);
  assert.match(steps.summary, /At location/);

  const dt = await getDistanceTime("9.060133, 7.429091", "9.060190, 7.429120");
  assert.equal(dt.distance.value, dist);
});

test("MapService: resolves major Nigerian everyday landmarks instantly from curated index", async () => {
  const banex = await getAddressCoordinate("Banex");
  assert.ok(banex.ltd > 9.07 && banex.ltd < 9.09);
  assert.ok(banex.lng > 7.46 && banex.lng < 7.48);

  const nextCash = await getAddressCoordinate("Next Cash and Carry");
  assert.ok(nextCash.ltd > 9.08 && nextCash.ltd < 9.10);

  const nile = await getAddressCoordinate("Nile University");
  assert.ok(nile.ltd > 9.01 && nile.ltd < 9.03);

  const eko = await getAddressCoordinate("Eko Hotel");
  assert.ok(eko.ltd > 6.42 && eko.ltd < 6.435);
  assert.ok(eko.lng > 3.42 && eko.lng < 3.44);
});
