const jwt = require("jsonwebtoken");
const { findStaffById } = require("../repositories/office.repository");
const { sendError } = require("../utils/response.util");

const OFFICE_DEPARTMENTS = [
  {
    key: "operations",
    name: "Operations Department",
    responsibility: "Daily trip monitoring, driver dispatch, live map, handling delays and cancellations",
  },
  {
    key: "driver_onboarding",
    name: "Driver Onboarding and Verification Department",
    responsibility: "Registration approval, document checks for car drivers, bike couriers, and haulage partners",
  },
  {
    key: "customer_support",
    name: "Customer Support Department",
    responsibility: "Rider complaints, live chat, calls, lost items, fare disputes",
  },
  {
    key: "driver_support",
    name: "Driver Support Department",
    responsibility: "Driver complaints, earnings queries, app issues, suspension appeals",
  },
  {
    key: "finance",
    name: "Finance and Accounts Department",
    responsibility: "Payments, commission, payouts, refunds, reconciliation, tax",
  },
  {
    key: "haulage_operations",
    name: "Haulage Operations Department",
    responsibility: "Truck booking, load matching, waybill, cargo tracking, proof of delivery",
  },
  {
    key: "bike_delivery_operations",
    name: "Bike Delivery Operations Department",
    responsibility: "Parcel dispatch, courier assignment, delivery failure management",
  },
  {
    key: "safety_compliance",
    name: "Safety and Compliance Department",
    responsibility: "SOS, accidents, background checks, document expiry, fraud",
  },
  {
    key: "marketing",
    name: "Marketing Department",
    responsibility: "Promotions, referral, push notifications, rider and driver acquisition",
  },
  {
    key: "it_product",
    name: "IT and Product Department",
    responsibility: "Portal management, app updates, system settings, data security",
  },
  {
    key: "hr_admin",
    name: "Human Resources and Admin Department",
    responsibility: "Staff recruitment, training, office administration",
  },
  {
    key: "legal",
    name: "Legal Department",
    responsibility: "Contracts, insurance claims, regulatory compliance, disputes",
  },
];

const OPERATIONS_PERMISSIONS = [
  "office:overview:read",
  "office:map:read",
  "office:riders:read",
  "office:riders:write",
  "office:drivers:read",
  "office:drivers:write",
  "office:drivers:review",
  "office:bikes:read",
  "office:bikes:write",
  "office:haulage:read",
  "office:haulage:write",
  "office:bookings:read",
  "office:bookings:write",
  "office:safety:read",
  "office:safety:write",
  "office:support:read",
  "office:support:write",
  "office:reports:read",
];

const FINANCE_PERMISSIONS = [
  "office:overview:read",
  "office:finance:read",
  "office:finance:write",
  "office:pricing:read",
  "office:pricing:write",
  "office:reports:read",
];

const VERIFICATION_PERMISSIONS = [
  "office:overview:read",
  "office:drivers:read",
  "office:drivers:review",
  "office:bikes:read",
  "office:bikes:write",
  "office:haulage:read",
  "office:haulage:write",
  "office:safety:read",
];

const SUPPORT_PERMISSIONS = [
  "office:overview:read",
  "office:riders:read",
  "office:support:read",
  "office:support:write",
  "office:safety:read",
];

const HAULAGE_PERMISSIONS = [
  "office:overview:read",
  "office:haulage:read",
  "office:haulage:write",
  "office:bookings:read",
  "office:bookings:write",
];

const MARKETING_PERMISSIONS = [
  "office:overview:read",
  "office:marketing:read",
  "office:marketing:write",
  "office:pricing:read",
  "office:pricing:write",
  "office:reports:read",
];

const AUDITOR_PERMISSIONS = [
  "office:overview:read",
  "office:map:read",
  "office:riders:read",
  "office:drivers:read",
  "office:bikes:read",
  "office:haulage:read",
  "office:bookings:read",
  "office:finance:read",
  "office:pricing:read",
  "office:safety:read",
  "office:marketing:read",
  "office:reports:read",
  "office:audit:read",
];

const ROLE_PERMISSIONS = {
  super_admin: ["*"],
  platform_admin: ["*"],
  operations_manager: OPERATIONS_PERMISSIONS,
  operations: OPERATIONS_PERMISSIONS,
  finance_officer: FINANCE_PERMISSIONS,
  finance: FINANCE_PERMISSIONS,
  verification_officer: VERIFICATION_PERMISSIONS,
  support_agent: SUPPORT_PERMISSIONS,
  support: SUPPORT_PERMISSIONS,
  haulage_officer: HAULAGE_PERMISSIONS,
  marketing_officer: MARKETING_PERMISSIONS,
  read_only_auditor: AUDITOR_PERMISSIONS,
  auditor: AUDITOR_PERMISSIONS,
};

const OFFICE_ROLES = Object.keys(ROLE_PERMISSIONS);

function hasOfficePermission(role, permission) {
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes("*") || permissions.includes(permission);
}

function getPermissionsForRole(role) {
  return ROLE_PERMISSIONS[role] || [];
}

async function authenticateOffice(req, res, next) {
  const authorization = req.headers.authorization;
  const token =
    typeof authorization === "string" && authorization.startsWith("Bearer ")
      ? authorization.slice(7).trim()
      : "";
  if (!token) {
    return sendError(res, "Backend Office sign-in is required", 401, "OFFICE_UNAUTHORIZED");
  }
  if (!process.env.OFFICE_JWT_SECRET || process.env.OFFICE_JWT_SECRET.length < 32) {
    return sendError(
      res,
      "Backend Office authentication is not configured",
      503,
      "OFFICE_AUTH_UNAVAILABLE"
    );
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.OFFICE_JWT_SECRET, {
      issuer: "tagride-backend-office",
      audience: "tagride-backend-office",
    });
  } catch {
    return sendError(res, "Backend Office session is invalid or expired", 401, "OFFICE_UNAUTHORIZED");
  }
  if (decoded.type !== "office" || !decoded.id) {
    return sendError(res, "Backend Office session is invalid", 401, "OFFICE_UNAUTHORIZED");
  }

  try {
    const staff = await findStaffById(decoded.id);
    if (
      !staff ||
      !staff.active ||
      decoded.pv !== staff.tokenVersion
    ) {
      return sendError(res, "Backend Office session is no longer active", 401, "OFFICE_UNAUTHORIZED");
    }
    req.officeStaff = staff;
    return next();
  } catch (error) {
    console.error("Backend Office authentication failed:", error.message);
    return sendError(res, "Could not verify Backend Office session", 503, "OFFICE_AUTH_UNAVAILABLE");
  }
}

function requireOfficePermission(permission) {
  return (req, res, next) => {
    if (!req.officeStaff || !hasOfficePermission(req.officeStaff.role, permission)) {
      return sendError(res, "You do not have permission to access this Backend Office function", 403, "OFFICE_FORBIDDEN");
    }
    return next();
  };
}

module.exports = {
  OFFICE_DEPARTMENTS,
  OFFICE_ROLES,
  ROLE_PERMISSIONS,
  authenticateOffice,
  getPermissionsForRole,
  hasOfficePermission,
  requireOfficePermission,
};
