const mongoose = require("mongoose");

const historySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: [
        "pending",
        "accepted",
        "picked_up",
        "delivered",
        "failed",
        "cancelled",
      ],
      required: true,
    },
    actorType: {
      type: String,
      enum: ["user", "driver", "system"],
      required: true,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const deliverySchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    idempotencyKey: { type: String, required: true, maxlength: 100 },
    requestFingerprint: { type: String, required: true, select: false },
    courier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Driver",
      default: null,
      index: true,
    },
    pickup: { type: String, required: true, maxlength: 300 },
    destination: { type: String, required: true, maxlength: 300 },
    recipient: {
      name: { type: String, required: true, maxlength: 100 },
      phone: { type: String, required: true, maxlength: 20 },
    },
    termsVersion: { type: String, required: true },
    termsAcceptedAt: { type: Date, required: true, default: Date.now },
    parcel: {
      category: {
        type: String,
        enum: ["document", "small_goods"],
        required: true,
      },
      weightKg: { type: Number, min: 0.1, max: 10, required: true },
      notes: { type: String, default: "", maxlength: 500 },
    },
    fare: { type: Number, min: 1, required: true },
    distanceMeters: { type: Number, min: 0, required: true },
    durationSeconds: { type: Number, min: 0, required: true },
    paymentMethod: {
      type: String,
      enum: ["cash"],
      default: "cash",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "reported_cash"],
      default: "pending",
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "picked_up", "delivered", "failed", "cancelled"],
      default: "pending",
      index: true,
    },
    pickupCode: { type: String, required: true, select: false },
    handoffCode: { type: String, required: true, select: false },
    pickupCodeAttempts: { type: Number, min: 0, max: 5, default: 0, select: false },
    handoffCodeAttempts: { type: Number, min: 0, max: 5, default: 0, select: false },
    dispatchExpiresAt: { type: Date, default: null },
    notifiedCouriers: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Driver" }],
      default: [],
    },
    statusHistory: {
      type: [historySchema],
      default: [],
      validate: {
        validator: (history) => history.length <= 20,
        message: "Delivery status history is full",
      },
    },
    failureReason: {
      type: String,
      enum: ["recipient_unreachable", "parcel_issue", "safety_concern", null],
      default: null,
    },
    supportStatus: {
      type: String,
      enum: ["none", "open", "resolved"],
      default: "none",
    },
    supportOpenedAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

deliverySchema.index({ sender: 1, createdAt: -1 });
deliverySchema.index({ sender: 1, idempotencyKey: 1 }, { unique: true });
deliverySchema.index({ courier: 1, createdAt: -1 });
deliverySchema.index({ status: 1, dispatchExpiresAt: 1 });

module.exports = mongoose.model("Delivery", deliverySchema);
