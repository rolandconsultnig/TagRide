const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const OFFICE_ROLES = ["platform_admin", "operations", "support", "finance", "auditor"];

const officeStaffSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: OFFICE_ROLES, required: true },
    active: { type: Boolean, default: true, required: true },
    tokenVersion: { type: Number, default: 0, required: true },
    lastLoginAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "OfficeStaff", default: null },
  },
  { timestamps: true }
);

officeStaffSchema.statics.hashPassword = (password) => {
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Backend Office passwords must be 72 UTF-8 bytes or fewer");
  }
  return bcrypt.hash(password, 12);
};

officeStaffSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

officeStaffSchema.methods.generateOfficeToken = function () {
  if (!process.env.OFFICE_JWT_SECRET || process.env.OFFICE_JWT_SECRET.length < 32) {
    const error = new Error("Backend Office authentication is not configured");
    error.code = "OFFICE_AUTH_UNAVAILABLE";
    throw error;
  }
  return jwt.sign(
    { id: this._id, pv: this.tokenVersion, type: "office" },
    process.env.OFFICE_JWT_SECRET,
    {
      expiresIn: "8h",
      issuer: "tagride-backend-office",
      audience: "tagride-backend-office",
    }
  );
};

officeStaffSchema.index({ role: 1, active: 1 });

module.exports = mongoose.model("OfficeStaff", officeStaffSchema);
module.exports.OFFICE_ROLES = OFFICE_ROLES;
