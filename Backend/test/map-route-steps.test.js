const test = require("node:test");
const assert = require("node:assert/strict");
const { formatManeuverInstruction } = require("../services/map.service");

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
