export const officeApi = `${import.meta.env.VITE_SERVER_URL}/office`;

export const DOCUMENT_TYPES = [
  { key: "license", label: "Driver's licence" },
  { key: "nin", label: "NIN (National ID)" },
  { key: "vehiclePapers", label: "Vehicle papers" },
  { key: "insurance", label: "Insurance" },
  { key: "roadworthiness", label: "Road worthiness" },
  { key: "profilePhoto", label: "Profile photo" },
];

export const OFFICE_ROLES = [
  { key: "super_admin", label: "Super Admin", scope: "Full access to everything" },
  { key: "operations_manager", label: "Operations Manager", scope: "Trips, drivers, live map, dispatch" },
  { key: "finance_officer", label: "Finance Officer", scope: "Payments, payouts, refunds, reports" },
  { key: "verification_officer", label: "Verification Officer", scope: "Approve drivers, bikes, and trucks only" },
  { key: "support_agent", label: "Support Agent", scope: "Tickets, chat, complaints only" },
  { key: "haulage_officer", label: "Haulage Officer", scope: "Haulage bookings and partners only" },
  { key: "marketing_officer", label: "Marketing Officer", scope: "Promos, notifications, campaigns only" },
  { key: "read_only_auditor", label: "Read Only Auditor", scope: "View reports, cannot change anything" },
];

export const OFFICE_DEPARTMENTS = [
  { key: "operations", name: "Operations Department", responsibility: "Daily trip monitoring, driver dispatch, live map, handling delays and cancellations" },
  { key: "driver_onboarding", name: "Driver Onboarding and Verification Department", responsibility: "Registration approval, document checks for car drivers, bike couriers, and haulage partners" },
  { key: "customer_support", name: "Customer Support Department", responsibility: "Rider complaints, live chat, calls, lost items, fare disputes" },
  { key: "driver_support", name: "Driver Support Department", responsibility: "Driver complaints, earnings queries, app issues, suspension appeals" },
  { key: "finance", name: "Finance and Accounts Department", responsibility: "Payments, commission, payouts, refunds, reconciliation, tax" },
  { key: "haulage_operations", name: "Haulage Operations Department", responsibility: "Truck booking, load matching, waybill, cargo tracking, proof of delivery" },
  { key: "bike_delivery_operations", name: "Bike Delivery Operations Department", responsibility: "Parcel dispatch, courier assignment, delivery failure management" },
  { key: "safety_compliance", name: "Safety and Compliance Department", responsibility: "SOS, accidents, background checks, document expiry, fraud" },
  { key: "marketing", name: "Marketing Department", responsibility: "Promotions, referral, push notifications, rider and driver acquisition" },
  { key: "it_product", name: "IT and Product Department", responsibility: "Portal management, app updates, system settings, data security" },
  { key: "hr_admin", name: "Human Resources and Admin Department", responsibility: "Staff recruitment, training, office administration" },
  { key: "legal", name: "Legal Department", responsibility: "Contracts, insurance claims, regulatory compliance, disputes" },
];

const ROLE_PERMS = {
  super_admin: ["*"],
  platform_admin: ["*"],
  operations_manager: [
    "office:overview:read", "office:map:read", "office:riders:read", "office:riders:write",
    "office:drivers:read", "office:drivers:write", "office:drivers:review",
    "office:bikes:read", "office:bikes:write", "office:haulage:read", "office:haulage:write",
    "office:bookings:read", "office:bookings:write", "office:safety:read", "office:safety:write",
    "office:support:read", "office:support:write", "office:reports:read",
  ],
  operations: [
    "office:overview:read", "office:map:read", "office:riders:read", "office:riders:write",
    "office:drivers:read", "office:drivers:write", "office:drivers:review",
    "office:bikes:read", "office:bikes:write", "office:haulage:read", "office:haulage:write",
    "office:bookings:read", "office:bookings:write", "office:safety:read", "office:safety:write",
    "office:support:read", "office:support:write", "office:reports:read",
  ],
  finance_officer: ["office:overview:read", "office:finance:read", "office:finance:write", "office:pricing:read", "office:pricing:write", "office:reports:read"],
  finance: ["office:overview:read", "office:finance:read", "office:finance:write", "office:pricing:read", "office:pricing:write", "office:reports:read"],
  verification_officer: ["office:overview:read", "office:drivers:read", "office:drivers:review", "office:bikes:read", "office:bikes:write", "office:haulage:read", "office:haulage:write", "office:safety:read"],
  support_agent: ["office:overview:read", "office:riders:read", "office:support:read", "office:support:write", "office:safety:read"],
  support: ["office:overview:read", "office:riders:read", "office:support:read", "office:support:write", "office:safety:read"],
  haulage_officer: ["office:overview:read", "office:haulage:read", "office:haulage:write", "office:bookings:read", "office:bookings:write"],
  marketing_officer: ["office:overview:read", "office:marketing:read", "office:marketing:write", "office:pricing:read", "office:pricing:write", "office:reports:read"],
  read_only_auditor: [
    "office:overview:read", "office:map:read", "office:riders:read", "office:drivers:read",
    "office:bikes:read", "office:haulage:read", "office:bookings:read", "office:finance:read",
    "office:pricing:read", "office:safety:read", "office:marketing:read", "office:reports:read", "office:audit:read",
  ],
  auditor: [
    "office:overview:read", "office:map:read", "office:riders:read", "office:drivers:read",
    "office:bikes:read", "office:haulage:read", "office:bookings:read", "office:finance:read",
    "office:pricing:read", "office:safety:read", "office:marketing:read", "office:reports:read", "office:audit:read",
  ],
};

export function hasPermission(staffOrRole, permission) {
  if (!staffOrRole) return false;
  if (typeof staffOrRole === "object" && Array.isArray(staffOrRole.permissions)) {
    return staffOrRole.permissions.includes("*") || staffOrRole.permissions.includes(permission);
  }
  const role = typeof staffOrRole === "string" ? staffOrRole : staffOrRole.role;
  const perms = ROLE_PERMS[role] || [];
  return perms.includes("*") || perms.includes(permission);
}

export function canReviewDocuments(role) {
  return hasPermission(role, "office:drivers:review");
}

export function canManageSupport(role) {
  return hasPermission(role, "office:support:read");
}

export function formatLabel(value) {
  if (!value) return "Unavailable";
  const label = String(value).replaceAll("_", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString("en-NG");
}

export function formatNaira(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0);
}

export function exportToCsv(filename, rows) {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val) => {
    const str = val == null ? "" : String(val);
    return `"${str.replaceAll('"', '""')}"`;
  };
  const csv = [
    headers.map(escape).join(","),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function printReportSection(title, htmlBody) {
  const win = window.open("", "_blank", "width=960,height=720");
  if (!win) return;
  win.document.write(`<!doctype html>
<html>
  <head>
    <title>${title} - TagRide Back Office</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 28px; }
      h1 { color: #800000; margin: 0 0 6px; font-size: 22px; }
      .meta { color: #64748b; font-size: 12px; margin-bottom: 18px; }
      table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13px; }
      th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
      th { background: #f8fafc; font-weight: 600; }
      .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; margin-bottom: 14px; }
      @media print { button { display: none; } }
    </style>
  </head>
  <body>
    <h1>TagRide Back Office — ${title}</h1>
    <div class="meta">Generated: ${new Date().toLocaleString("en-NG")}</div>
    ${htmlBody}
    <script>window.onload = function () { window.print(); };</script>
  </body>
</html>`);
  win.document.close();
}
