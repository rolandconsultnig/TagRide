require("dotenv").config();

const mongoose = require("mongoose");

async function migrate({ apply, url }) {
  if (!url) {
    throw new Error("Set MONGODB_MIGRATION_URL to the database to inspect or migrate");
  }

  await mongoose.connect(url);
  try {
    const database = mongoose.connection.db;
    const collections = await database.listCollections({}, { nameOnly: true }).toArray();
    const collectionNames = new Set(collections.map(({ name }) => name));
    const hasLegacyCollection = collectionNames.has("captains");
    const hasDriverCollection = collectionNames.has("drivers");

    if (hasLegacyCollection && hasDriverCollection) {
      throw new Error(
        "Both captains and drivers collections exist; reconcile them manually before migration"
      );
    }

    const rides = database.collection("rides");
    const [
      driverFieldConflicts,
      ratingFieldConflicts,
      reportedCashStatusToMigrate,
    ] = await Promise.all([
      rides.countDocuments({ captain: { $exists: true }, driver: { $exists: true } }),
      rides.countDocuments({
        captainRating: { $exists: true },
        driverRating: { $exists: true },
      }),
      rides.countDocuments({
        paymentMethod: "cash",
        paymentStatus: "paid",
      }),
    ]);

    if (driverFieldConflicts || ratingFieldConflicts) {
      throw new Error(
        `Ride field conflicts found (driver: ${driverFieldConflicts}, rating: ${ratingFieldConflicts}); reconcile manually`
      );
    }

    const driverFieldsToRename = await rides.countDocuments({
      captain: { $exists: true },
      driver: { $exists: false },
    });
    const ratingFieldsToRename = await rides.countDocuments({
      captainRating: { $exists: true },
      driverRating: { $exists: false },
    });
    const legacyMessages = await rides.countDocuments({
      "messages.by": "captain",
    });

    console.log(
      JSON.stringify(
        {
          mode: apply ? "apply" : "dry-run",
          renameCaptainsCollection: hasLegacyCollection,
          driverFieldsToRename,
          ratingFieldsToRename,
          ridesWithLegacyMessages: legacyMessages,
          reportedCashStatusToMigrate,
        },
        null,
        2
      )
    );

    if (!apply) return;

    if (hasLegacyCollection) {
      await database.collection("captains").rename("drivers");
    }

    await rides.updateMany(
      { captain: { $exists: true }, driver: { $exists: false } },
      { $rename: { captain: "driver" } }
    );
    await rides.updateMany(
      { captainRating: { $exists: true }, driverRating: { $exists: false } },
      { $rename: { captainRating: "driverRating" } }
    );
    await rides.updateMany(
      { "messages.by": "captain" },
      { $set: { "messages.$[message].by": "driver" } },
      { arrayFilters: [{ "message.by": "captain" }] }
    );
    await rides.updateMany(
      { paymentMethod: "cash", paymentStatus: "paid" },
      { $set: { paymentStatus: "reported_cash" } }
    );

    console.log("Driver domain migration completed.");
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  migrate({
    apply: process.argv.includes("--apply"),
    url: process.env.MONGODB_MIGRATION_URL,
  }).catch((error) => {
    console.error("Driver domain migration failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { migrate };
