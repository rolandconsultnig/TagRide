const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const driverSchema = new mongoose.Schema(
  {
    fullname: {
      firstname: {
        type: String,
        required: true,
        minlength: 2,
      },
      lastname: {
        type: String,
      },
    },
    email: {
      type: String,
      required: true,
      unique: true,
      match: /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      select: false,
    },
    phone: {
      type: String,
      minlength: 10,
      maxlength: 14,
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    rides: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Ride",
      },
    ],
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "inactive",
    },
    vehicle: {
      color: {
        type: String,
        required: true,
        minlength: [3, "Color must be at least 3 characters long"],
      },
      number: {
        type: String,
        required: true,
        minlength: [3, "Plate must be at least 3 characters long"],
      },
      capacity: {
        type: Number,
        required: true,
      },
      type: {
        type: String,
        required: true,
        enum: ["car", "bike", "auto"],
      },
    },

    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number],
        default: [0, 0],
      },
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    deliveryApproved: {
      type: Boolean,
      default: false,
    },
    wallet: {
      balance: {
        type: Number,
        default: 0,
      },
      debtLimit: {
        type: Number,
        default: -1000,
      },
      transactions: [
        {
          type: {
            type: String,
            enum: ["commission_deduct", "daily_pass", "card_payout", "topup"],
            required: true,
          },
          amount: { type: Number, required: true },
          description: { type: String, default: "" },
          rideId: { type: mongoose.Schema.Types.ObjectId, ref: "Ride" },
          timestamp: { type: Date, default: Date.now },
          _id: false,
        },
      ],
    },
    rating: {
      type: Number,
      default: 5.0,
    },
    ratingCount: {
      type: Number,
      default: 0,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

driverSchema.index({ location: "2dsphere" });

driverSchema.statics.hashPassword = async function (password) {
  return await bcrypt.hash(password, 10);
};

driverSchema.methods.generateAuthToken = function () {
  return jwt.sign(
    { id: this._id, userType: "driver", pv: this.tokenVersion || 0 },
    process.env.JWT_SECRET,
    {
      expiresIn: "24h",
    }
  );
};

driverSchema.methods.comparePassword = async function (password) {
  return await bcrypt.compare(password, this.password);
};

module.exports = mongoose.model("Driver", driverSchema, "drivers");
