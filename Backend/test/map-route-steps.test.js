const test = require("node:test");
const assert = require("node:assert/strict");
const {
  formatManeuverInstruction,
  getAddressCoordinate,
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
