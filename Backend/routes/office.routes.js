const express = require("express");
const { body, query } = require("express-validator");
const officeController = require("../controllers/office.controller");
const portalController = require("../controllers/office-portal.controller");
const ghixController = require("../controllers/ghix.controller");
const payLaterController = require("../controllers/payLater.controller");
const welfareController = require("../controllers/welfare.controller");
const {
  authenticateOffice,
  requireOfficePermission,
} = require("../middlewares/office-auth.middleware");
const { createRateLimiter } = require("../middlewares/rateLimit.middleware");

const router = express.Router();
const officeLoginLimiter = createRateLimiter({
  name: "office-login",
  windowMs: 15 * 60 * 1000,
  max: 6,
  message: "Too many Backend Office login attempts. Please wait and try again.",
});

// Authentication
router.post(
  "/auth/login",
  officeLoginLimiter,
  body("email").isEmail().normalizeEmail(),
  body("password").isString().isLength({ min: 1, max: 72 }),
  officeController.login
);
router.get("/auth/me", authenticateOffice, officeController.me);
router.post("/auth/logout", authenticateOffice, officeController.logout);

// A. Dashboard & Live Monitoring
router.get(
  "/overview",
  authenticateOffice,
  requireOfficePermission("office:overview:read"),
  officeController.overview
);
router.get(
  "/dashboard",
  authenticateOffice,
  requireOfficePermission("office:overview:read"),
  portalController.liveDashboard
);
router.get(
  "/map/live",
  authenticateOffice,
  requireOfficePermission("office:overview:read"),
  portalController.liveMap
);

// B. Rider & Customer Management
router.get(
  "/riders",
  authenticateOffice,
  requireOfficePermission("office:riders:read"),
  portalController.listRiders
);
router.get(
  "/riders/:id",
  authenticateOffice,
  requireOfficePermission("office:riders:read"),
  portalController.getRiderDetail
);
router.patch(
  "/riders/:id",
  authenticateOffice,
  requireOfficePermission("office:riders:write"),
  portalController.updateRider
);

// C. Driver Management (Car) & Document Review
router.get(
  "/drivers",
  authenticateOffice,
  requireOfficePermission("office:drivers:read"),
  portalController.listDrivers
);
router.patch(
  "/drivers/:id",
  authenticateOffice,
  requireOfficePermission("office:drivers:write"),
  portalController.updateDriver
);
router.get(
  "/drivers/documents",
  authenticateOffice,
  requireOfficePermission("office:drivers:review"),
  officeController.listDriversForDocumentReview
);
router.get(
  "/drivers/:id/documents",
  authenticateOffice,
  requireOfficePermission("office:drivers:review"),
  officeController.getDriverDocuments
);
router.post(
  "/drivers/:id/documents/:type/review",
  authenticateOffice,
  requireOfficePermission("office:drivers:review"),
  body("decision").isIn(["approved", "rejected"]),
  body("note").optional().isString().isLength({ max: 500 }),
  officeController.reviewDriverDocument
);

// D. Bike Delivery Management
router.get(
  "/deliveries",
  authenticateOffice,
  requireOfficePermission("office:bikes:read"),
  portalController.listDeliveries
);
router.patch(
  "/deliveries/:id",
  authenticateOffice,
  requireOfficePermission("office:bikes:write"),
  portalController.updateDelivery
);
router.get(
  "/deliveries/support",
  authenticateOffice,
  requireOfficePermission("office:support:read"),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 50 }),
  officeController.openDeliverySupportCases
);

// E. Haulage Management
router.get(
  "/haulage/partners",
  authenticateOffice,
  requireOfficePermission("office:haulage:read"),
  portalController.listHaulagePartners
);
router.post(
  "/haulage/partners",
  authenticateOffice,
  requireOfficePermission("office:haulage:write"),
  portalController.createHaulagePartner
);
router.patch(
  "/haulage/partners/:id",
  authenticateOffice,
  requireOfficePermission("office:haulage:write"),
  portalController.updateHaulagePartner
);
router.get(
  "/haulage/trucks",
  authenticateOffice,
  requireOfficePermission("office:haulage:read"),
  portalController.listHaulageTrucks
);
router.post(
  "/haulage/trucks",
  authenticateOffice,
  requireOfficePermission("office:haulage:write"),
  portalController.createHaulageTruck
);
router.patch(
  "/haulage/trucks/:id",
  authenticateOffice,
  requireOfficePermission("office:haulage:write"),
  portalController.updateHaulageTruck
);
router.get(
  "/haulage/bookings",
  authenticateOffice,
  requireOfficePermission("office:haulage:read"),
  portalController.listHaulageBookings
);
router.post(
  "/haulage/bookings",
  authenticateOffice,
  requireOfficePermission("office:haulage:write"),
  portalController.createHaulageBooking
);
router.patch(
  "/haulage/bookings/:id",
  authenticateOffice,
  requireOfficePermission("office:haulage:write"),
  portalController.updateHaulageBooking
);

// F. Trip & Booking Management + Surge
router.get(
  "/bookings",
  authenticateOffice,
  requireOfficePermission("office:bookings:read"),
  portalController.listBookings
);
router.patch(
  "/bookings/rides/:id",
  authenticateOffice,
  requireOfficePermission("office:bookings:write"),
  portalController.updateRideBooking
);
router.get(
  "/surge",
  authenticateOffice,
  requireOfficePermission("office:bookings:read"),
  portalController.listSurgeRules
);
router.post(
  "/surge",
  authenticateOffice,
  requireOfficePermission("office:bookings:write"),
  portalController.createSurgeRule
);
router.patch(
  "/surge/:id",
  authenticateOffice,
  requireOfficePermission("office:bookings:write"),
  portalController.updateSurgeRule
);

// G. Finance & Payments
router.get(
  "/finance/summary",
  authenticateOffice,
  requireOfficePermission("office:finance:read"),
  portalController.financeSummary
);
router.post(
  "/finance/transactions",
  authenticateOffice,
  requireOfficePermission("office:finance:write"),
  portalController.createTransaction
);
router.patch(
  "/finance/transactions/:id",
  authenticateOffice,
  requireOfficePermission("office:finance:write"),
  portalController.updateTransaction
);

// H. Pricing, Tariffs & Promo Codes
router.get(
  "/pricing",
  authenticateOffice,
  requireOfficePermission("office:pricing:read"),
  portalController.listTariffs
);
router.post(
  "/pricing/tariffs",
  authenticateOffice,
  requireOfficePermission("office:pricing:write"),
  portalController.saveTariff
);
router.post(
  "/pricing/promos",
  authenticateOffice,
  requireOfficePermission("office:pricing:write"),
  portalController.createPromo
);
router.patch(
  "/pricing/promos/:id",
  authenticateOffice,
  requireOfficePermission("office:pricing:write"),
  portalController.updatePromo
);
router.get(
  "/pricing/daily-pass",
  authenticateOffice,
  requireOfficePermission("office:pricing:read"),
  portalController.getDailyPassPricing
);
router.post(
  "/pricing/daily-pass",
  authenticateOffice,
  requireOfficePermission("office:pricing:write"),
  portalController.saveDailyPassPricing
);
router.get(
  "/finance/daily-passes",
  authenticateOffice,
  requireOfficePermission("office:finance:read"),
  portalController.dailyPassFinanceReport
);
router.post(
  "/finance/daily-passes/grant",
  authenticateOffice,
  requireOfficePermission("office:finance:write"),
  portalController.grantPromoDailyPass
);

// I. Safety & Compliance
router.get(
  "/safety",
  authenticateOffice,
  requireOfficePermission("office:safety:read"),
  portalController.safetyOverview
);
router.post(
  "/safety/alerts",
  authenticateOffice,
  requireOfficePermission("office:safety:write"),
  portalController.createSafetyAlert
);
router.patch(
  "/safety/alerts/:id",
  authenticateOffice,
  requireOfficePermission("office:safety:write"),
  portalController.updateSafetyAlert
);

// J. Support, Disputes & Live Chat
router.get(
  "/support/tickets",
  authenticateOffice,
  requireOfficePermission("office:support:read"),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 50 }),
  query("status").optional().isIn(["open", "resolved"]),
  officeController.listSupportTickets
);
router.get(
  "/support/tickets/:id",
  authenticateOffice,
  requireOfficePermission("office:support:read"),
  officeController.getSupportTicket
);
router.post(
  "/support/tickets/:id/internal-notes",
  authenticateOffice,
  requireOfficePermission("office:support:write"),
  body("note").isString().trim().isLength({ min: 3, max: 2000 }),
  officeController.addSupportTicketInternalNote
);
router.post(
  "/support/tickets/:id/escalate",
  authenticateOffice,
  requireOfficePermission("office:support:write"),
  body("level").isIn(["support_lead", "operations", "safety", "finance"]),
  body("reason").isString().trim().isLength({ min: 3, max: 1000 }),
  officeController.escalateSupportTicket
);
router.patch(
  "/support/tickets/:id",
  authenticateOffice,
  requireOfficePermission("office:support:write"),
  body("status").optional().isIn(["open", "in_progress", "resolved"]),
  body("resolutionNote").optional().isString().isLength({ max: 1000 }),
  officeController.updateSupportTicket
);
router.get(
  "/support/disputes",
  authenticateOffice,
  requireOfficePermission("office:support:read"),
  portalController.listDisputes
);
router.post(
  "/support/disputes",
  authenticateOffice,
  requireOfficePermission("office:support:write"),
  portalController.createDispute
);
router.patch(
  "/support/disputes/:id",
  authenticateOffice,
  requireOfficePermission("office:support:write"),
  portalController.updateDispute
);
router.get(
  "/support/chats",
  authenticateOffice,
  requireOfficePermission("office:support:read"),
  portalController.listChatThreads
);
router.get(
  "/support/chats/:threadId",
  authenticateOffice,
  requireOfficePermission("office:support:read"),
  portalController.getChatMessages
);
router.post(
  "/support/chats/:threadId",
  authenticateOffice,
  requireOfficePermission("office:support:write"),
  portalController.sendChatMessage
);

// K. Marketing & Growth + Zones
router.get(
  "/marketing",
  authenticateOffice,
  requireOfficePermission("office:marketing:read"),
  portalController.marketingOverview
);
router.post(
  "/marketing/campaigns",
  authenticateOffice,
  requireOfficePermission("office:marketing:write"),
  portalController.createCampaign
);
router.post(
  "/zones",
  authenticateOffice,
  requireOfficePermission("office:marketing:write"),
  portalController.saveServiceZone
);

// L. Reports & Analytics
router.get(
  "/reports/analytics",
  authenticateOffice,
  requireOfficePermission("office:reports:read"),
  portalController.analyticsReport
);

// M. System Administration
router.get(
  "/admin/overview",
  authenticateOffice,
  requireOfficePermission("office:admin:read"),
  portalController.adminOverview
);
router.post(
  "/admin/staff",
  authenticateOffice,
  requireOfficePermission("office:admin:write"),
  portalController.createStaffAccount
);
router.patch(
  "/admin/staff/:id",
  authenticateOffice,
  requireOfficePermission("office:admin:write"),
  portalController.updateStaffAccount
);
router.post(
  "/admin/settings",
  authenticateOffice,
  requireOfficePermission("office:admin:write"),
  portalController.saveSettings
);
router.get(
  "/audit-logs",
  authenticateOffice,
  requireOfficePermission("office:audit:read"),
  portalController.listAuditLogs
);

// N. GHIX Car Parts Financing Oversight & Default Guarantor Recovery
router.get(
  "/ghix/loans",
  authenticateOffice,
  requireOfficePermission("office:finance:read"),
  ghixController.officeListLoans
);
router.post(
  "/ghix/loans/:id/default",
  authenticateOffice,
  requireOfficePermission("office:finance:write"),
  ghixController.officeDefaultLoan
);

// O. Rider Ride-Now-Pay-Later Workplace Verification Oversight
router.get(
  "/pay-later/applications",
  authenticateOffice,
  requireOfficePermission("office:finance:read"),
  payLaterController.officeListApplications
);
router.post(
  "/pay-later/applications/:id/review",
  authenticateOffice,
  requireOfficePermission("office:finance:write"),
  payLaterController.officeReviewApplication
);

// P. Driver Weekly HMO & Car Insurance Welfare Oversight
router.get(
  "/welfare/overview",
  authenticateOffice,
  requireOfficePermission("office:finance:read"),
  welfareController.officeOverview
);

module.exports = router;
