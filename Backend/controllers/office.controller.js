const { validationResult } = require("express-validator");
const {
  createAuditEntry,
  findStaffByEmail,
  getOfficeOverview,
  incrementStaffTokenVersion,
  listOpenDeliverySupportCases,
  updateStaffLogin,
  verifyStaffPassword,
} = require("../repositories/office.repository");
const {
  OFFICE_DEPARTMENTS,
  getPermissionsForRole,
} = require("../middlewares/office-auth.middleware");
const { sendError, sendSuccess } = require("../utils/response.util");

function validationError(res, req) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  return true;
}

function staffSummary(staff) {
  return {
    id: String(staff._id),
    name: staff.name,
    email: staff.email,
    role: staff.role,
    department: staff.department || "operations",
    permissions: getPermissionsForRole(staff.role),
  };
}

function auditEntry(req, action, outcome, resourceType = null, resourceId = null) {
  return createAuditEntry({
    actorId: req.officeStaff._id,
    actorRole: req.officeStaff.role,
    action,
    outcome,
    requestId: req.id || null,
    resourceType,
    resourceId,
  });
}

exports.login = async (req, res) => {
  if (validationError(res, req)) return;
  const email = req.body.email.trim().toLowerCase();
  try {
    const staff = await findStaffByEmail(email, { includePassword: true });
    const passwordAllowed =
      Buffer.byteLength(req.body.password, "utf8") <= 72;
    const passwordMatches =
      passwordAllowed &&
      staff &&
      (await verifyStaffPassword(staff, req.body.password));
    if (!staff || !staff.active || !passwordMatches) {
      return sendError(res, "Invalid email or password", 401, "OFFICE_LOGIN_FAILED");
    }

    const token = staff.generateOfficeToken();
    await createAuditEntry({
      actorId: staff._id,
      actorRole: staff.role,
      action: "office.auth.login",
      outcome: "success",
      requestId: req.id || null,
    });
    await updateStaffLogin(staff._id);
    return sendSuccess(res, { token, staff: staffSummary(staff) }, 200);
  } catch (error) {
    if (error.code === "OFFICE_AUTH_UNAVAILABLE") {
      return sendError(res, error.message, 503, error.code);
    }
    console.error("Backend Office login failed:", error.message);
    return sendError(res, "Backend Office sign-in is temporarily unavailable", 503, "OFFICE_LOGIN_UNAVAILABLE");
  }
};

exports.me = async (req, res) =>
  sendSuccess(res, { staff: staffSummary(req.officeStaff) }, 200);

exports.logout = async (req, res) => {
  try {
    const updated = await incrementStaffTokenVersion(
      req.officeStaff._id,
      req.officeStaff.tokenVersion
    );
    if (updated !== 1) {
      return sendError(res, "Backend Office session is no longer active", 401, "OFFICE_UNAUTHORIZED");
    }
    await auditEntry(req, "office.auth.logout", "success");
    return sendSuccess(res, { message: "Signed out of Backend Office" }, 200);
  } catch (error) {
    console.error("Backend Office logout failed:", error.message);
    return sendError(res, "Could not complete Backend Office sign-out", 503, "OFFICE_LOGOUT_FAILED");
  }
};

exports.overview = async (req, res) => {
  try {
    const counts = await getOfficeOverview();

    await auditEntry(req, "office.overview.read", "success");
    return sendSuccess(
      res,
      {
        overview: {
          users: counts.users,
          drivers: counts.drivers,
          activeDrivers: counts.active_drivers,
          rides: counts.rides,
          pendingRides: counts.pending_rides,
          deliveries: counts.deliveries,
          pendingDeliveries: counts.pending_deliveries,
          failedDeliveriesNeedingSupport: counts.failed_deliveries,
        },
      },
      200
    );
  } catch (error) {
    console.error("Backend Office overview failed:", error.message);
    return sendError(res, "Could not load Backend Office overview", 503, "OFFICE_OVERVIEW_FAILED");
  }
};

exports.openDeliverySupportCases = async (req, res) => {
  if (validationError(res, req)) return;
  const page = Math.min(Number.parseInt(req.query.page, 10) || 1, 1000);
  const limit = Math.min(Number.parseInt(req.query.limit, 10) || 20, 50);
  try {
    const { cases, total } = await listOpenDeliverySupportCases(page, limit);
    await auditEntry(req, "office.support.delivery-queue.read", "success");
    return sendSuccess(
      res,
      {
        cases: cases.map((delivery) => ({
          id: String(delivery.id),
          pickup: delivery.pickup,
          destination: delivery.destination,
          recipient: delivery.recipient,
          parcel: delivery.parcel,
          fare: delivery.fare,
          paymentMethod: delivery.paymentMethod,
          paymentStatus: delivery.paymentStatus,
          failureReason: delivery.failureReason,
          supportStatus: delivery.supportStatus,
          supportOpenedAt: delivery.supportOpenedAt,
          createdAt: delivery.createdAt,
          sender: delivery.sender
            ? {
                name: delivery.sender.fullname?.firstname
                  ? `${delivery.sender.fullname.firstname} ${delivery.sender.fullname.lastname || ""}`.trim()
                  : "",
                phone: delivery.sender.phone,
                email: delivery.sender.email,
              }
            : null,
          courier: delivery.courier
            ? {
                name: delivery.courier.fullname?.firstname
                  ? `${delivery.courier.fullname.firstname} ${delivery.courier.fullname.lastname || ""}`.trim()
                  : "",
                phone: delivery.courier.phone,
                vehicle: delivery.courier.vehicle,
              }
            : null,
        })),
        pagination: { page, limit, total },
      },
      200
    );
  } catch (error) {
    console.error("Backend Office delivery support queue failed:", error.message);
    return sendError(res, "Could not load delivery support queue", 503, "OFFICE_SUPPORT_QUEUE_FAILED");
  }
};

// ---------------------------------------------------------------------------
// Driver document review and support ticket queue
// ---------------------------------------------------------------------------

const {
  findDriverById,
  updateDriver,
} = require("../repositories/accounts.repository");
const {
  listTicketsByStatus,
  findTicketById,
  findTicketWithInternalNotes,
  updateTicket,
  addInternalNote,
  escalateTicket,
} = require("../repositories/support.repository");
const { getPostgresPool } = require("../config/postgres");

const REVIEWABLE_DOCUMENT_TYPES = [
  "license",
  "nin",
  "vehiclePapers",
  "insurance",
  "roadworthiness",
  "profilePhoto",
];

function officeOverallDocumentStatus(documents) {
  const statuses = REVIEWABLE_DOCUMENT_TYPES.map((t) => documents?.[t]?.status).filter(Boolean);
  if (statuses.length === 0) return "not_submitted";
  if (statuses.every((s) => s === "approved")) return "approved";
  if (statuses.some((s) => s === "rejected")) return "rejected";
  return "pending_review";
}

function sanitizeOfficeDocuments(documents, { includeImages = false } = {}) {
  const result = {};
  for (const type of REVIEWABLE_DOCUMENT_TYPES) {
    const doc = documents?.[type];
    if (!doc) continue;
    result[type] = {
      status: doc.status || "pending",
      uploadedAt: doc.uploadedAt || null,
      reviewedAt: doc.reviewedAt || null,
      reviewNote: doc.reviewNote || null,
      expiresAt: doc.expiresAt || null,
      hasImage: Boolean(doc.image),
      ...(includeImages ? { image: doc.image || null } : {}),
    };
  }
  return result;
}

exports.listDriversForDocumentReview = async (req, res) => {
  try {
    const result = await getPostgresPool().query(
      `SELECT id, data, created_at, updated_at, status, vehicle_type, latitude, longitude
       FROM drivers
       WHERE data ? 'documents'
       ORDER BY updated_at DESC
       LIMIT 200`
    );
    const drivers = result.rows.map((row) => {
      const data = row.data || {};
      return {
        id: row.id,
        name: [data.fullname?.firstname, data.fullname?.lastname].filter(Boolean).join(" "),
        email: data.email,
        phone: data.phone,
        vehicle: data.vehicle,
        documentStatus: officeOverallDocumentStatus(data.documents),
        documents: sanitizeOfficeDocuments(data.documents),
        updatedAt: row.updated_at,
      };
    });
    await auditEntry(req, "office.drivers.document-review.list", "success");
    return sendSuccess(res, { drivers }, 200);
  } catch (error) {
    console.error("Backend Office driver document list failed:", error.message);
    return sendError(res, "Could not load driver documents", 503, "OFFICE_DRIVER_DOCUMENTS_FAILED");
  }
};

exports.getDriverDocuments = async (req, res) => {
  try {
    const driver = await findDriverById(req.params.id);
    if (!driver) return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
    await auditEntry(req, "office.drivers.document-review.read", "success", "driver", String(driver._id));
    return sendSuccess(res, {
      driver: {
        id: String(driver._id),
        name: [driver.fullname?.firstname, driver.fullname?.lastname].filter(Boolean).join(" "),
        email: driver.email,
        phone: driver.phone,
        vehicle: driver.vehicle,
        documentStatus: officeOverallDocumentStatus(driver.documents),
        documents: sanitizeOfficeDocuments(driver.documents, { includeImages: true }),
      },
    }, 200);
  } catch (error) {
    console.error("Backend Office driver document read failed:", error.message);
    return sendError(res, "Could not load driver documents", 503, "OFFICE_DRIVER_DOCUMENTS_FAILED");
  }
};

exports.reviewDriverDocument = async (req, res) => {
  const decision = req.body?.decision;
  const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 500) : "";
  const docType = req.params.type;

  if (!REVIEWABLE_DOCUMENT_TYPES.includes(docType)) {
    return sendError(res, "Unknown document type", 400, "INVALID_DOCUMENT_TYPE");
  }
  if (!["approved", "rejected"].includes(decision)) {
    return sendError(res, "decision must be approved or rejected", 400, "VALIDATION_ERROR");
  }
  if (decision === "rejected" && note.trim().length < 3) {
    return sendError(res, "A rejection note is required", 400, "VALIDATION_ERROR");
  }

  try {
    const driver = await findDriverById(req.params.id);
    if (!driver) return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
    const documents = { ...(driver.documents || {}) };
    if (!documents[docType]) {
      return sendError(res, "Driver has not submitted this document", 404, "DOCUMENT_NOT_FOUND");
    }

    documents[docType] = {
      ...documents[docType],
      status: decision,
      reviewedAt: new Date().toISOString(),
      reviewNote: note || null,
      reviewedBy: String(req.officeStaff._id),
    };

    await updateDriver(driver._id, {
      documents,
      documentStatus: officeOverallDocumentStatus(documents),
    });

    await auditEntry(
      req,
      `office.drivers.document-review.${decision}`,
      "success",
      "driver",
      `${driver._id}:${docType}`
    );

    return sendSuccess(res, {
      documents: sanitizeOfficeDocuments(documents),
      documentStatus: officeOverallDocumentStatus(documents),
    }, 200, `Document ${decision}`);
  } catch (error) {
    console.error("Backend Office document review failed:", error.message);
    return sendError(res, "Could not record the review decision", 503, "OFFICE_DOCUMENT_REVIEW_FAILED");
  }
};

exports.listSupportTickets = async (req, res) => {
  const page = Math.min(Number.parseInt(req.query.page, 10) || 1, 1000);
  const limit = Math.min(Number.parseInt(req.query.limit, 10) || 20, 50);
  const statuses = req.query.status === "resolved"
    ? ["resolved"]
    : ["open", "in_progress"];
  try {
    const result = await listTicketsByStatus(statuses, { page, limit });
    await auditEntry(req, "office.support.tickets.read", "success");
    return sendSuccess(res, result, 200);
  } catch (error) {
    console.error("Backend Office support ticket queue failed:", error.message);
    return sendError(res, "Could not load support tickets", 503, "OFFICE_SUPPORT_TICKETS_FAILED");
  }
};

exports.getSupportTicket = async (req, res) => {
  try {
    const result = await findTicketWithInternalNotes(req.params.id);
    if (!result) return sendError(res, "Ticket not found", 404, "TICKET_NOT_FOUND");
    await auditEntry(req, "office.support.tickets.detail.read", "success", "support_ticket", req.params.id);
    return sendSuccess(res, result, 200);
  } catch (error) {
    console.error("Backend Office support ticket detail failed:", error.message);
    return sendError(res, "Could not load the ticket detail", 503, "OFFICE_TICKET_DETAIL_FAILED");
  }
};

exports.addSupportTicketInternalNote = async (req, res) => {
  if (validationError(res, req)) return;
  const note = req.body.note.trim();
  try {
    const existing = await findTicketById(req.params.id);
    if (!existing) return sendError(res, "Ticket not found", 404, "TICKET_NOT_FOUND");
    const internalNote = await addInternalNote(req.params.id, {
      authorId: String(req.officeStaff._id),
      note,
    });
    await auditEntry(req, "office.support.tickets.internal-note", "success", "support_ticket", req.params.id);
    return sendSuccess(res, { internalNote }, 201, "Internal note added");
  } catch (error) {
    console.error("Backend Office internal note failed:", error.message);
    return sendError(res, "Could not add the internal note", 503, "OFFICE_INTERNAL_NOTE_FAILED");
  }
};

exports.escalateSupportTicket = async (req, res) => {
  if (validationError(res, req)) return;
  const level = req.body.level;
  const reason = req.body.reason.trim();
  try {
    const ticket = await escalateTicket(req.params.id, {
      authorId: String(req.officeStaff._id),
      level,
      reason,
    });
    await auditEntry(req, "office.support.tickets.escalate", "success", "support_ticket", String(ticket._id));
    return sendSuccess(res, { ticket }, 200, "Escalation recorded");
  } catch (error) {
    if (error.code === "TICKET_NOT_FOUND") {
      return sendError(res, "Ticket not found", 404, "TICKET_NOT_FOUND");
    }
    if (error.code === "TICKET_RESOLVED") {
      return sendError(res, error.message, 409, "TICKET_RESOLVED");
    }
    console.error("Backend Office ticket escalation failed:", error.message);
    return sendError(res, "Could not record the escalation", 503, "OFFICE_TICKET_ESCALATION_FAILED");
  }
};

exports.updateSupportTicket = async (req, res) => {
  const { status, resolutionNote } = req.body || {};
  if (status && !["open", "in_progress", "resolved"].includes(status)) {
    return sendError(res, "Invalid ticket status", 400, "VALIDATION_ERROR");
  }
  if (status === "resolved" && (!resolutionNote || resolutionNote.trim().length < 3)) {
    return sendError(res, "A resolution note is required when resolving a ticket", 400, "VALIDATION_ERROR");
  }
  try {
    const existing = await findTicketById(req.params.id);
    if (!existing) return sendError(res, "Ticket not found", 404, "TICKET_NOT_FOUND");

    const ticket = await updateTicket(req.params.id, {
      status: status || null,
      assigneeId: String(req.officeStaff._id),
      resolutionNote: resolutionNote ? resolutionNote.trim().slice(0, 1000) : null,
    });
    await auditEntry(req, "office.support.tickets.update", "success", "support_ticket", String(ticket._id));
    return sendSuccess(res, { ticket }, 200, "Ticket updated");
  } catch (error) {
    console.error("Backend Office support ticket update failed:", error.message);
    return sendError(res, "Could not update the ticket", 503, "OFFICE_TICKET_UPDATE_FAILED");
  }
};
