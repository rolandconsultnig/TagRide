const mongoose = require("mongoose");
const ratingSchema = new mongoose.Schema(
  {
    rating: { type: Number, min: 1, max: 5 },
    review: { type: String, default: "" },
    createdAt: { type: Date },
  },
  { _id: false }
);

const rideSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Driver",
      alias: "captain",
    },
    pickup: {
      type: String,
      required: true,
    },
    destination: {
      type: String,
      required: true,
    },
    fare: {
      type: Number,
      required: true,
    },
    vehicle: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "ongoing", "completed", "cancelled"],
      default: "pending",
    },
    duration: {
      type: Number,
    }, // in seconds

    distance: {
      type: Number,
    }, // in meters

    // Encoded OSRM route geometry (Google/OSRM polyline format, precision 5).
    polyline: {
      type: String,
    },

    // When the current dispatch batch stops waiting for an acceptance.
    dispatchExpiresAt: {
      type: Date,
      default: null,
    },

    paymentMethod: {
      type: String,
      enum: ["cash", "card"],
      default: "cash",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "reported_cash"],
      default: "pending",
    },
    commission: {
      type: Number,
      default: 0,
    },
    riderRating: {
      rating: { type: Number, min: 1, max: 5 },
      review: { type: String, default: "" },
      createdAt: { type: Date },
    },
    driverRating: { type: ratingSchema, alias: "captainRating" },

    paymentID: {
      type: String,
    },
    orderId: {
      type: String,
    },
    signature: {
      type: String,
    },
    otp: {
      type: String,
      select: false,
      required: true,
    },
    messages: [
      {
        msg: String,
        by: {
          type: String,
          enum: ["user", "driver"],
        },
        time: String,
        date: String,
        timestamp: Date,
        _id: false
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, aliases: true },
    toObject: { virtuals: true, aliases: true },
  }
);

rideSchema.index({ status: 1, createdAt: 1 });
rideSchema.index({ status: 1, dispatchExpiresAt: 1 });

module.exports = mongoose.model("Ride", rideSchema);
