const mongoose = require("mongoose");

const officeAuditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "OfficeStaff",
      required: true,
      index: true,
    },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, maxlength: 100 },
    outcome: {
      type: String,
      enum: ["success", "denied"],
      required: true,
    },
    requestId: { type: String, default: null, maxlength: 100 },
    resourceType: { type: String, default: null, maxlength: 50 },
    resourceId: { type: String, default: null, maxlength: 100 },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

officeAuditLogSchema.index({ createdAt: -1 });
officeAuditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });

module.exports = mongoose.model("OfficeAuditLog", officeAuditLogSchema);
