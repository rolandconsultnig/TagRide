const bcrypt = require("bcryptjs");
const { createAuditEntry, createStaff, findStaffByEmail } = require("../repositories/office.repository");
const portalRepo = require("../repositories/office-portal.repository");
const { findRideWithParticipants } = require("../repositories/rides.repository");
const dispatchService = require("../services/dispatch.service");
const driverTracking = require("../services/driverTracking.service");
const {
  broadcastToOffice,
  disconnectUserSockets,
  sendMessageToUserId,
} = require("../socket");
const { OFFICE_DEPARTMENTS, OFFICE_ROLES } = require("../middlewares/office-auth.middleware");
const { sendError, sendSuccess } = require("../utils/response.util");
const { isValidPassword, PASSWORD_POLICY_MESSAGE } = require("../utils/password.util");

function audit(req, action, resourceType = null, resourceId = null, details = {}) {
  return createAuditEntry({
    actorId: req.officeStaff._id,
    actorRole: req.officeStaff.role,
    action,
    outcome: "success",
    requestId: req.id || null,
    resourceType,
    resourceId: resourceId ? String(resourceId) : null,
    details,
  }).catch(() => {});
}

function handleError(res, label, error, code) {
  console.error(`Backend Office ${label} failed:`, error.message);
  if (error.code === "23505") {
    return sendError(res, "A record with this unique value already exists", 409, "DUPLICATE_RECORD");
  }
  return sendError(res, `Could not complete ${label}`, 503, code);
}

// A. Dashboard & Live Map
exports.liveDashboard = async (req, res) => {
  try {
    const dashboard = await portalRepo.getLiveDashboard();
    await audit(req, "office.dashboard.read");
    return sendSuccess(res, { dashboard }, 200);
  } catch (error) {
    return handleError(res, "live dashboard", error, "OFFICE_DASHBOARD_FAILED");
  }
};

exports.liveMap = async (req, res) => {
  try {
    const map = await portalRepo.getLiveMapData();
    return sendSuccess(res, map, 200);
  } catch (error) {
    return handleError(res, "live map", error, "OFFICE_MAP_FAILED");
  }
};

// B. Riders & Customers
exports.listRiders = async (req, res) => {
  try {
    const data = await portalRepo.listRiders({
      search: req.query.search || "",
      status: req.query.status || "all",
      page: Number.parseInt(req.query.page, 10) || 1,
      limit: Math.min(Number.parseInt(req.query.limit, 10) || 25, 100),
    });
    return sendSuccess(res, data, 200);
  } catch (error) {
    return handleError(res, "riders list", error, "OFFICE_RIDERS_FAILED");
  }
};

exports.getRiderDetail = async (req, res) => {
  try {
    const rider = await portalRepo.getRiderDetail(req.params.id);
    if (!rider) return sendError(res, "Rider not found", 404, "RIDER_NOT_FOUND");
    return sendSuccess(res, { rider }, 200);
  } catch (error) {
    return handleError(res, "rider detail", error, "OFFICE_RIDER_DETAIL_FAILED");
  }
};

exports.updateRider = async (req, res) => {
  try {
    const { suspended, suspensionReason, walletDelta, loyaltyDelta } = req.body || {};
    const rider = await portalRepo.updateRiderAccount(req.params.id, {
      suspended,
      suspensionReason,
      walletDelta: walletDelta !== undefined ? Number(walletDelta) : undefined,
      loyaltyDelta: loyaltyDelta !== undefined ? Number(loyaltyDelta) : undefined,
    });
    if (!rider) return sendError(res, "Rider not found", 404, "RIDER_NOT_FOUND");
    if (suspended === true) {
      disconnectUserSockets(req.params.id);
    }
    broadcastToOffice("office:sync", { kind: "rider", riderId: String(req.params.id), updatedAt: new Date().toISOString() });
    await audit(req, "office.riders.update", "user", req.params.id, { suspended, walletDelta, loyaltyDelta });
    return sendSuccess(res, { rider }, 200, "Rider updated");
  } catch (error) {
    return handleError(res, "rider update", error, "OFFICE_RIDER_UPDATE_FAILED");
  }
};

// C. Car Drivers & D. Bike Couriers
exports.listDrivers = async (req, res) => {
  try {
    const data = await portalRepo.listDrivers({
      search: req.query.search || "",
      category: req.query.category || "car",
      approvalStatus: req.query.approvalStatus || "all",
      page: Number.parseInt(req.query.page, 10) || 1,
      limit: Math.min(Number.parseInt(req.query.limit, 10) || 30, 100),
    });
    return sendSuccess(res, data, 200);
  } catch (error) {
    return handleError(res, "drivers list", error, "OFFICE_DRIVERS_FAILED");
  }
};

exports.updateDriver = async (req, res) => {
  try {
    const driver = await portalRepo.updateDriverAccount(req.params.id, {
      ...(req.body || {}),
      actorName: req.officeStaff.name,
    });
    if (!driver) return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
    if (req.body?.suspended === true || req.body?.deactivated === true) {
      await driverTracking.removeDriver(req.params.id).catch(() => {});
      disconnectUserSockets(req.params.id);
      broadcastToOffice("office:driver-status", {
        driverId: String(req.params.id),
        status: "offline",
        updatedAt: new Date().toISOString(),
      });
    }
    broadcastToOffice("office:sync", { kind: "driver", driverId: String(req.params.id), updatedAt: new Date().toISOString() });
    await audit(req, "office.drivers.update", "driver", req.params.id, req.body || {});
    return sendSuccess(res, { driver }, 200, "Driver updated");
  } catch (error) {
    return handleError(res, "driver update", error, "OFFICE_DRIVER_UPDATE_FAILED");
  }
};

// D. Bike Deliveries
exports.listDeliveries = async (req, res) => {
  try {
    const data = await portalRepo.listDeliveries({
      status: req.query.status || "all",
      supportStatus: req.query.supportStatus || "all",
      search: req.query.search || "",
      page: Number.parseInt(req.query.page, 10) || 1,
      limit: Math.min(Number.parseInt(req.query.limit, 10) || 30, 100),
    });
    return sendSuccess(res, data, 200);
  } catch (error) {
    return handleError(res, "deliveries list", error, "OFFICE_DELIVERIES_FAILED");
  }
};

exports.updateDelivery = async (req, res) => {
  try {
    const delivery = await portalRepo.updateDeliveryOffice(req.params.id, req.body || {});
    if (!delivery) return sendError(res, "Delivery not found", 404, "DELIVERY_NOT_FOUND");
    await audit(req, "office.deliveries.update", "delivery", req.params.id, req.body || {});
    return sendSuccess(res, { delivery }, 200, "Delivery updated");
  } catch (error) {
    return handleError(res, "delivery update", error, "OFFICE_DELIVERY_UPDATE_FAILED");
  }
};

// E. Haulage Management
exports.listHaulagePartners = async (req, res) => {
  try {
    const partners = await portalRepo.listHaulagePartners();
    return sendSuccess(res, { partners }, 200);
  } catch (error) {
    return handleError(res, "haulage partners", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.createHaulagePartner = async (req, res) => {
  const { companyName, contactName, phone, email } = req.body || {};
  if (!companyName || !contactName || !phone || !email) {
    return sendError(res, "Company name, contact name, phone, and email are required", 400, "VALIDATION_ERROR");
  }
  try {
    const partner = await portalRepo.createHaulagePartner(req.body);
    await audit(req, "office.haulage.partner.create", "haulage_partner", partner.id);
    return sendSuccess(res, { partner }, 201, "Haulage partner registered");
  } catch (error) {
    return handleError(res, "create haulage partner", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.updateHaulagePartner = async (req, res) => {
  try {
    const partner = await portalRepo.updateHaulagePartner(req.params.id, req.body || {});
    if (!partner) return sendError(res, "Partner not found", 404, "PARTNER_NOT_FOUND");
    await audit(req, "office.haulage.partner.update", "haulage_partner", partner.id, req.body || {});
    return sendSuccess(res, { partner }, 200, "Haulage partner updated");
  } catch (error) {
    return handleError(res, "update haulage partner", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.listHaulageTrucks = async (req, res) => {
  try {
    const trucks = await portalRepo.listHaulageTrucks();
    return sendSuccess(res, { trucks }, 200);
  } catch (error) {
    return handleError(res, "haulage trucks", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.createHaulageTruck = async (req, res) => {
  const { partnerId, truckType, plateNumber } = req.body || {};
  if (!partnerId || !truckType || !plateNumber) {
    return sendError(res, "Partner, truck type, and plate number are required", 400, "VALIDATION_ERROR");
  }
  try {
    const truck = await portalRepo.createHaulageTruck(req.body);
    await audit(req, "office.haulage.truck.create", "haulage_truck", truck.id);
    return sendSuccess(res, { truck }, 201, "Truck registered");
  } catch (error) {
    return handleError(res, "create haulage truck", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.updateHaulageTruck = async (req, res) => {
  try {
    const truck = await portalRepo.updateHaulageTruck(req.params.id, req.body || {});
    if (!truck) return sendError(res, "Truck not found", 404, "TRUCK_NOT_FOUND");
    await audit(req, "office.haulage.truck.update", "haulage_truck", truck.id, req.body || {});
    return sendSuccess(res, { truck }, 200, "Truck updated");
  } catch (error) {
    return handleError(res, "update haulage truck", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.listHaulageBookings = async (req, res) => {
  try {
    const bookings = await portalRepo.listHaulageBookings();
    return sendSuccess(res, { bookings }, 200);
  } catch (error) {
    return handleError(res, "haulage bookings", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.createHaulageBooking = async (req, res) => {
  const { customerName, customerPhone, loadingPoint, offloadingPoint, cargoType } = req.body || {};
  if (!customerName || !customerPhone || !loadingPoint || !offloadingPoint || !cargoType) {
    return sendError(res, "Customer, loading/offloading points, and cargo type are required", 400, "VALIDATION_ERROR");
  }
  try {
    const booking = await portalRepo.createHaulageBooking(req.body);
    await audit(req, "office.haulage.booking.create", "haulage_booking", booking.id, { waybill: booking.waybill_number });
    return sendSuccess(res, { booking }, 201, "Haulage booking and waybill created");
  } catch (error) {
    return handleError(res, "create haulage booking", error, "OFFICE_HAULAGE_FAILED");
  }
};

exports.updateHaulageBooking = async (req, res) => {
  try {
    const booking = await portalRepo.updateHaulageBooking(req.params.id, req.body || {});
    if (!booking) return sendError(res, "Haulage booking not found", 404, "BOOKING_NOT_FOUND");
    await audit(req, "office.haulage.booking.update", "haulage_booking", booking.id, req.body || {});
    return sendSuccess(res, { booking }, 200, "Haulage booking updated");
  } catch (error) {
    return handleError(res, "update haulage booking", error, "OFFICE_HAULAGE_FAILED");
  }
};

// F. Unified Bookings & Surge Control
exports.listBookings = async (req, res) => {
  try {
    const bookings = await portalRepo.listUnifiedBookings({
      serviceType: req.query.serviceType || "all",
      status: req.query.status || "all",
      scheduledOnly: req.query.scheduledOnly === "true",
      limit: Math.min(Number.parseInt(req.query.limit, 10) || 60, 150),
    });
    return sendSuccess(res, { bookings }, 200);
  } catch (error) {
    return handleError(res, "bookings list", error, "OFFICE_BOOKINGS_FAILED");
  }
};

exports.updateRideBooking = async (req, res) => {
  try {
    const ride = await portalRepo.updateRideOffice(req.params.id, req.body || {});
    if (!ride) return sendError(res, "Ride booking not found", 404, "RIDE_NOT_FOUND");

    // Push real-time sync immediately to Rider & Driver apps
    const populated = await findRideWithParticipants(req.params.id).catch(() => null);
    if (ride.status === "cancelled" || ride.status === "completed") {
      await dispatchService.clearDispatchState(req.params.id).catch(() => {});
    }
    if (ride.status === "cancelled") {
      const cancelPayload = {
        _id: ride.id,
        status: "cancelled",
        cancelReason: ride.cancelReason || "Cancelled by TagRide Operations",
      };
      if (ride.userId) sendMessageToUserId(ride.userId, { event: "ride-cancelled", data: cancelPayload });
      if (ride.driverId) sendMessageToUserId(ride.driverId, { event: "ride-cancelled", data: cancelPayload });
      if (ride.previousDriverId && ride.previousDriverId !== ride.driverId) {
        sendMessageToUserId(ride.previousDriverId, { event: "ride-cancelled", data: cancelPayload });
      }
    } else if (req.body?.driverId && ride.driverId && populated) {
      await dispatchService.markRideAccepted(req.params.id, ride.driverId).catch(() => {});
      if (ride.userId) {
        sendMessageToUserId(ride.userId, {
          event: "ride-confirmed",
          data: { ...populated, otp: populated.otp || ride.otp },
        });
      }
      sendMessageToUserId(ride.driverId, {
        event: "new-ride",
        data: populated,
      });
    } else if (populated) {
      if (ride.userId) sendMessageToUserId(ride.userId, { event: "ride-updated", data: populated });
      if (ride.driverId) sendMessageToUserId(ride.driverId, { event: "ride-updated", data: populated });
    }

    broadcastToOffice("office:sync", { kind: "ride", rideId: String(req.params.id), status: ride.status, updatedAt: new Date().toISOString() });
    await audit(req, "office.bookings.ride.update", "ride", req.params.id, req.body || {});
    return sendSuccess(res, { ride }, 200, "Booking updated and synced to apps");
  } catch (error) {
    return handleError(res, "ride booking update", error, "OFFICE_BOOKINGS_FAILED");
  }
};

exports.listSurgeRules = async (req, res) => {
  try {
    const rules = await portalRepo.listSurgeRules();
    return sendSuccess(res, { rules }, 200);
  } catch (error) {
    return handleError(res, "surge rules", error, "OFFICE_SURGE_FAILED");
  }
};

exports.createSurgeRule = async (req, res) => {
  if (!req.body?.zoneName) {
    return sendError(res, "Zone name is required", 400, "VALIDATION_ERROR");
  }
  try {
    const rule = await portalRepo.createSurgeRule({
      ...req.body,
      updatedBy: req.officeStaff._id,
    });
    await audit(req, "office.surge.create", "surge_rule", rule.id, { multiplier: rule.multiplier });
    return sendSuccess(res, { rule }, 201, "Surge rule created");
  } catch (error) {
    return handleError(res, "create surge rule", error, "OFFICE_SURGE_FAILED");
  }
};

exports.updateSurgeRule = async (req, res) => {
  try {
    const rule = await portalRepo.updateSurgeRule(req.params.id, {
      ...(req.body || {}),
      updatedBy: req.officeStaff._id,
    });
    if (!rule) return sendError(res, "Surge rule not found", 404, "SURGE_NOT_FOUND");
    await audit(req, "office.surge.update", "surge_rule", rule.id, req.body || {});
    return sendSuccess(res, { rule }, 200, "Surge rule updated");
  } catch (error) {
    return handleError(res, "update surge rule", error, "OFFICE_SURGE_FAILED");
  }
};

// G. Finance & Payments
exports.financeSummary = async (req, res) => {
  try {
    const [finance, transactions] = await Promise.all([
      portalRepo.getFinancialSummary(),
      portalRepo.listTransactions({
        txType: req.query.txType || "all",
        method: req.query.method || "all",
        status: req.query.status || "all",
      }),
    ]);
    return sendSuccess(res, { ...finance, transactions }, 200);
  } catch (error) {
    return handleError(res, "finance summary", error, "OFFICE_FINANCE_FAILED");
  }
};

exports.createTransaction = async (req, res) => {
  if (!req.body?.amountNgn || Number(req.body.amountNgn) <= 0) {
    return sendError(res, "A positive amount in Naira is required", 400, "VALIDATION_ERROR");
  }
  try {
    const transaction = await portalRepo.createTransaction({
      ...req.body,
      processedBy: req.officeStaff._id,
    });
    await audit(req, "office.finance.transaction.create", "transaction", transaction.id, {
      txType: transaction.tx_type,
      amountNgn: transaction.amount_ngn,
    });
    return sendSuccess(res, { transaction }, 201, "Transaction recorded");
  } catch (error) {
    return handleError(res, "create transaction", error, "OFFICE_FINANCE_FAILED");
  }
};

exports.updateTransaction = async (req, res) => {
  const { status, notes } = req.body || {};
  if (!["pending", "approved", "completed", "failed", "rejected", "reversed"].includes(status)) {
    return sendError(res, "Invalid transaction status", 400, "VALIDATION_ERROR");
  }
  try {
    const transaction = await portalRepo.updateTransactionStatus(req.params.id, {
      status,
      notes,
      processedBy: req.officeStaff._id,
    });
    if (!transaction) return sendError(res, "Transaction not found", 404, "TRANSACTION_NOT_FOUND");
    await audit(req, "office.finance.transaction.update", "transaction", transaction.id, { status });
    return sendSuccess(res, { transaction }, 200, "Transaction updated");
  } catch (error) {
    return handleError(res, "update transaction", error, "OFFICE_FINANCE_FAILED");
  }
};

// H. Pricing, Tariffs & Promo Codes
exports.listTariffs = async (req, res) => {
  try {
    const [tariffs, promos] = await Promise.all([
      portalRepo.listTariffs(),
      portalRepo.listPromoCodes(),
    ]);
    return sendSuccess(res, { tariffs, promos }, 200);
  } catch (error) {
    return handleError(res, "tariffs", error, "OFFICE_PRICING_FAILED");
  }
};

exports.saveTariff = async (req, res) => {
  if (!req.body?.serviceType || !req.body?.category) {
    return sendError(res, "Service type and category are required", 400, "VALIDATION_ERROR");
  }
  try {
    const tariff = await portalRepo.upsertTariff(req.body, req.officeStaff._id);
    await audit(req, "office.pricing.tariff.save", "tariff", tariff.id, {
      serviceType: tariff.service_type,
      category: tariff.category,
    });
    return sendSuccess(res, { tariff }, 200, "Tariff saved");
  } catch (error) {
    return handleError(res, "save tariff", error, "OFFICE_PRICING_FAILED");
  }
};

exports.createPromo = async (req, res) => {
  if (!req.body?.code || !req.body?.title) {
    return sendError(res, "Promo code and title are required", 400, "VALIDATION_ERROR");
  }
  try {
    const promo = await portalRepo.createPromoCode(req.body, req.officeStaff._id);
    await audit(req, "office.pricing.promo.create", "promo_code", promo.id, { code: promo.code });
    return sendSuccess(res, { promo }, 201, "Promo code created");
  } catch (error) {
    return handleError(res, "create promo", error, "OFFICE_PRICING_FAILED");
  }
};

exports.updatePromo = async (req, res) => {
  try {
    const promo = await portalRepo.updatePromoCode(req.params.id, req.body || {});
    if (!promo) return sendError(res, "Promo code not found", 404, "PROMO_NOT_FOUND");
    await audit(req, "office.pricing.promo.update", "promo_code", promo.id, req.body || {});
    return sendSuccess(res, { promo }, 200, "Promo code updated");
  } catch (error) {
    return handleError(res, "update promo", error, "OFFICE_PRICING_FAILED");
  }
};

// I. Safety & Compliance
exports.safetyOverview = async (req, res) => {
  try {
    const [alerts, expiringDocuments] = await Promise.all([
      portalRepo.listSafetyAlerts({
        alertType: req.query.alertType || "all",
        status: req.query.status || "all",
      }),
      portalRepo.getDocumentExpiryAlerts(),
    ]);
    return sendSuccess(res, { alerts, expiringDocuments }, 200);
  } catch (error) {
    return handleError(res, "safety overview", error, "OFFICE_SAFETY_FAILED");
  }
};

exports.createSafetyAlert = async (req, res) => {
  if (!req.body?.description) {
    return sendError(res, "Description is required", 400, "VALIDATION_ERROR");
  }
  try {
    const alert = await portalRepo.createSafetyAlert(req.body);
    await audit(req, "office.safety.alert.create", "safety_alert", alert.id, { alertType: alert.alert_type });
    return sendSuccess(res, { alert }, 201, "Safety alert logged");
  } catch (error) {
    return handleError(res, "create safety alert", error, "OFFICE_SAFETY_FAILED");
  }
};

exports.updateSafetyAlert = async (req, res) => {
  try {
    const alert = await portalRepo.updateSafetyAlert(req.params.id, {
      status: req.body?.status,
      resolutionNote: req.body?.resolutionNote,
      handledBy: req.officeStaff._id,
    });
    if (!alert) return sendError(res, "Alert not found", 404, "ALERT_NOT_FOUND");
    await audit(req, "office.safety.alert.update", "safety_alert", alert.id, { status: alert.status });
    return sendSuccess(res, { alert }, 200, "Safety alert updated");
  } catch (error) {
    return handleError(res, "update safety alert", error, "OFFICE_SAFETY_FAILED");
  }
};

// J. Support Disputes & Live Chat
exports.listDisputes = async (req, res) => {
  try {
    const disputes = await portalRepo.listDisputes({
      disputeType: req.query.disputeType || "all",
      status: req.query.status || "all",
    });
    return sendSuccess(res, { disputes }, 200);
  } catch (error) {
    return handleError(res, "disputes", error, "OFFICE_SUPPORT_FAILED");
  }
};

exports.createDispute = async (req, res) => {
  const { disputeType, requesterName, subject, details } = req.body || {};
  if (!disputeType || !requesterName || !subject || !details) {
    return sendError(res, "Dispute type, requester, subject, and details are required", 400, "VALIDATION_ERROR");
  }
  try {
    const dispute = await portalRepo.createDispute(req.body);
    await audit(req, "office.support.dispute.create", "dispute", dispute.id, { disputeType });
    return sendSuccess(res, { dispute }, 201, "Dispute recorded");
  } catch (error) {
    return handleError(res, "create dispute", error, "OFFICE_SUPPORT_FAILED");
  }
};

exports.updateDispute = async (req, res) => {
  try {
    const dispute = await portalRepo.updateDispute(req.params.id, {
      status: req.body?.status,
      resolutionNote: req.body?.resolutionNote,
      handledBy: req.officeStaff._id,
    });
    if (!dispute) return sendError(res, "Dispute not found", 404, "DISPUTE_NOT_FOUND");
    await audit(req, "office.support.dispute.update", "dispute", dispute.id, { status: dispute.status });
    return sendSuccess(res, { dispute }, 200, "Dispute updated");
  } catch (error) {
    return handleError(res, "update dispute", error, "OFFICE_SUPPORT_FAILED");
  }
};

exports.listChatThreads = async (req, res) => {
  try {
    const threads = await portalRepo.listChatThreads();
    return sendSuccess(res, { threads }, 200);
  } catch (error) {
    return handleError(res, "chat threads", error, "OFFICE_CHAT_FAILED");
  }
};

exports.getChatMessages = async (req, res) => {
  try {
    const messages = await portalRepo.listChatMessages(req.params.threadId);
    return sendSuccess(res, { messages }, 200);
  } catch (error) {
    return handleError(res, "chat messages", error, "OFFICE_CHAT_FAILED");
  }
};

exports.sendChatMessage = async (req, res) => {
  if (!req.body?.message?.trim()) {
    return sendError(res, "Message cannot be empty", 400, "VALIDATION_ERROR");
  }
  try {
    const msg = await portalRepo.createChatMessage({
      threadId: req.params.threadId,
      participantType: req.body.participantType || "user",
      participantId: req.body.participantId || req.params.threadId,
      participantName: req.body.participantName || "Customer",
      senderRole: "staff",
      senderName: req.officeStaff.name,
      message: req.body.message.trim(),
    });
    await audit(req, "office.support.chat.send", "chat_thread", req.params.threadId);
    return sendSuccess(res, { message: msg }, 201);
  } catch (error) {
    return handleError(res, "send chat message", error, "OFFICE_CHAT_FAILED");
  }
};

// K. Marketing & Growth + Zones
exports.marketingOverview = async (req, res) => {
  try {
    const [campaigns, zones, analytics] = await Promise.all([
      portalRepo.listCampaigns(),
      portalRepo.listServiceZones(),
      portalRepo.getAnalyticsReport(),
    ]);
    return sendSuccess(res, { campaigns, zones, acquisition: analytics.acquisition }, 200);
  } catch (error) {
    return handleError(res, "marketing overview", error, "OFFICE_MARKETING_FAILED");
  }
};

exports.createCampaign = async (req, res) => {
  if (!req.body?.title || !req.body?.message) {
    return sendError(res, "Campaign title and message are required", 400, "VALIDATION_ERROR");
  }
  try {
    const campaign = await portalRepo.createCampaign(req.body, req.officeStaff._id);
    await audit(req, "office.marketing.campaign.create", "campaign", campaign.id, { channel: campaign.channel });
    return sendSuccess(res, { campaign }, 201, "Campaign created");
  } catch (error) {
    return handleError(res, "create campaign", error, "OFFICE_MARKETING_FAILED");
  }
};

exports.saveServiceZone = async (req, res) => {
  if (!req.body?.city || !req.body?.zoneName) {
    return sendError(res, "City and zone name are required", 400, "VALIDATION_ERROR");
  }
  try {
    const zone = await portalRepo.upsertServiceZone(req.body);
    await audit(req, "office.zones.save", "service_zone", zone.id, { city: zone.city, launchStatus: zone.launch_status });
    return sendSuccess(res, { zone }, 200, "Service zone saved");
  } catch (error) {
    return handleError(res, "save service zone", error, "OFFICE_ZONES_FAILED");
  }
};

// L. Reports & Analytics
exports.analyticsReport = async (req, res) => {
  try {
    const report = await portalRepo.getAnalyticsReport();
    await audit(req, "office.reports.read");
    return sendSuccess(res, { report }, 200);
  } catch (error) {
    return handleError(res, "analytics report", error, "OFFICE_REPORTS_FAILED");
  }
};

// M. System Administration
exports.adminOverview = async (req, res) => {
  try {
    const [staff, settings, zones, auditLogs] = await Promise.all([
      portalRepo.listStaff(),
      portalRepo.getSettings(),
      portalRepo.listServiceZones(),
      portalRepo.listAuditLogs({ action: req.query.action || "", limit: 100 }),
    ]);
    return sendSuccess(
      res,
      {
        staff,
        departments: OFFICE_DEPARTMENTS,
        roles: OFFICE_ROLES,
        settings,
        zones,
        auditLogs,
      },
      200
    );
  } catch (error) {
    return handleError(res, "admin overview", error, "OFFICE_ADMIN_FAILED");
  }
};

exports.createStaffAccount = async (req, res) => {
  const { name, email, password, role, department } = req.body || {};
  if (!name || !email || !password || !role) {
    return sendError(res, "Name, email, password, and role are required", 400, "VALIDATION_ERROR");
  }
  if (!OFFICE_ROLES.includes(role)) {
    return sendError(res, "Invalid staff role", 400, "VALIDATION_ERROR");
  }
  if (!isValidPassword(password)) {
    return sendError(res, PASSWORD_POLICY_MESSAGE, 400, "VALIDATION_ERROR");
  }
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (await findStaffByEmail(normalizedEmail)) {
      return sendError(res, "A staff account with this email already exists", 409, "DUPLICATE_STAFF");
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const created = await createStaff({
      name: name.trim(),
      email: normalizedEmail,
      password: passwordHash,
      role,
      department: department || "operations",
      createdBy: req.officeStaff._id,
    });
    await audit(req, "office.admin.staff.create", "office_staff", created._id, { role, department });
    return sendSuccess(res, {
      staff: {
        id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        department: created.department,
        active: created.active,
      },
    }, 201, "Staff account created");
  } catch (error) {
    return handleError(res, "create staff", error, "OFFICE_ADMIN_FAILED");
  }
};

exports.updateStaffAccount = async (req, res) => {
  const { role, department, active, revokeSessions } = req.body || {};
  if (role && !OFFICE_ROLES.includes(role)) {
    return sendError(res, "Invalid staff role", 400, "VALIDATION_ERROR");
  }
  try {
    const staff = await portalRepo.updateStaffAccount(req.params.id, {
      role,
      department,
      active,
      revokeSessions,
    });
    if (!staff) return sendError(res, "Staff account not found", 404, "STAFF_NOT_FOUND");
    await audit(req, "office.admin.staff.update", "office_staff", staff.id, { role, department, active, revokeSessions });
    return sendSuccess(res, { staff }, 200, "Staff account updated");
  } catch (error) {
    return handleError(res, "update staff", error, "OFFICE_ADMIN_FAILED");
  }
};

exports.saveSettings = async (req, res) => {
  const { key, category, value } = req.body || {};
  if (!key || !value || typeof value !== "object") {
    return sendError(res, "Setting key and object value are required", 400, "VALIDATION_ERROR");
  }
  try {
    const setting = await portalRepo.upsertSetting(key, category || key, value, req.officeStaff._id);
    await audit(req, "office.admin.settings.update", "office_setting", key);
    return sendSuccess(res, { setting }, 200, "Settings saved");
  } catch (error) {
    return handleError(res, "save settings", error, "OFFICE_ADMIN_FAILED");
  }
};

exports.listAuditLogs = async (req, res) => {
  try {
    const auditLogs = await portalRepo.listAuditLogs({
      action: req.query.action || "",
      limit: Math.min(Number.parseInt(req.query.limit, 10) || 100, 300),
    });
    return sendSuccess(res, { auditLogs }, 200);
  } catch (error) {
    return handleError(res, "audit logs", error, "OFFICE_AUDIT_FAILED");
  }
};

// N. Fixed Daily Pass Pricing & Finance (₦6,000/day, keep 100% of fares)
exports.getDailyPassPricing = async (req, res) => {
  try {
    const dailyPassService = require("../services/dailyPass.service");
    const pricing = await dailyPassService.getDailyPassPricing();
    return sendSuccess(res, { pricing }, 200);
  } catch (error) {
    return handleError(res, "daily pass pricing", error, "OFFICE_PRICING_FAILED");
  }
};

exports.saveDailyPassPricing = async (req, res) => {
  try {
    const dailyPassService = require("../services/dailyPass.service");
    const pricing = await dailyPassService.saveDailyPassPricing(req.body || {}, req.officeStaff._id);
    await audit(req, "office.pricing.daily_pass.update", "office_setting", "daily_pass_pricing", pricing);
    return sendSuccess(res, { pricing }, 200, "Daily Pass pricing saved");
  } catch (error) {
    return handleError(res, "save daily pass pricing", error, "OFFICE_PRICING_FAILED");
  }
};

exports.dailyPassFinanceReport = async (req, res) => {
  try {
    const dailyPassService = require("../services/dailyPass.service");
    const report = await dailyPassService.getOfficeDailyPassReport();
    return sendSuccess(res, report, 200);
  } catch (error) {
    return handleError(res, "daily pass finance report", error, "OFFICE_FINANCE_FAILED");
  }
};

exports.grantPromoDailyPass = async (req, res) => {
  const { driverId, serviceType = "ride", note = "Back Office Promo Pass" } = req.body || {};
  if (!driverId) {
    return sendError(res, "driverId is required", 400, "VALIDATION_ERROR");
  }
  try {
    const dailyPassService = require("../services/dailyPass.service");
    const pass = await dailyPassService.grantPromoDailyPass({
      driverId,
      serviceType,
      note,
      issuedBy: req.officeStaff._id,
    });
    await audit(req, "office.finance.daily_pass.grant", "driver_daily_pass", pass.id, {
      driverId,
      serviceType,
      note,
    });
    return sendSuccess(res, { pass }, 201, "Promo Daily Pass granted to driver");
  } catch (error) {
    return handleError(res, "grant promo daily pass", error, "OFFICE_FINANCE_FAILED");
  }
};
