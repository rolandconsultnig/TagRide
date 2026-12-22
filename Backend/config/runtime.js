const PUBLIC_GIS_HOSTS = new Set([
  "nominatim.openstreetmap.org",
  "router.project-osrm.org",
  "routing.openstreetmap.de",
]);

function isPhoneVerificationEnabled(env = process.env) {
  if (env.PHONE_VERIFICATION_ENABLED === "false") return false;
  if (env.PHONE_VERIFICATION_ENABLED === "true") return true;
  return Boolean(env.BULK_SMS_EMAIL && env.BULK_SMS_PASSWORD);
}

function validateRuntimeConfig(env = process.env) {
  const productionRequested =
    env.NODE_ENV === "production" || env.ENVIRONMENT === "production";
  if (!productionRequested) return;

  const errors = [];
  if (env.NODE_ENV !== "production" || env.ENVIRONMENT !== "production") {
    errors.push("NODE_ENV and ENVIRONMENT must both be production");
  }
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    errors.push("JWT_SECRET must be at least 32 characters");
  }
  if (
    !env.OFFICE_JWT_SECRET ||
    env.OFFICE_JWT_SECRET.length < 32 ||
    env.OFFICE_JWT_SECRET === env.JWT_SECRET ||
    env.OFFICE_JWT_SECRET === env.METRICS_TOKEN
  ) {
    errors.push("OFFICE_JWT_SECRET must be a separate secret of at least 32 characters");
  }
  if (!env.METRICS_TOKEN || env.METRICS_TOKEN.length < 32) {
    errors.push("METRICS_TOKEN must be at least 32 characters");
  }
  if (!env.DATABASE_URL || !/^postgres(?:ql)?:\/\//i.test(env.DATABASE_URL)) {
    errors.push("DATABASE_URL must be a PostgreSQL connection URI");
  } else {
    try {
      const { hostname } = new URL(env.DATABASE_URL);
      if (["localhost", "127.0.0.1", "0.0.0.0"].includes(hostname)) {
        errors.push("DATABASE_URL must not point to a local PostgreSQL database in production");
      }
    } catch {
      errors.push("DATABASE_URL must be a valid PostgreSQL connection URI");
    }
  }

  const clientOrigins = (env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (
    clientOrigins.length === 0 ||
    clientOrigins.some((origin) => {
      try {
        return new URL(origin).protocol !== "https:" || new URL(origin).origin !== origin;
      } catch {
        return true;
      }
    })
  ) {
    errors.push("CLIENT_URL must contain only explicit HTTPS origins");
  }

  const publicAppUrl = env.PUBLIC_APP_URL || clientOrigins[0];
  try {
    const parsedPublicAppUrl = new URL(publicAppUrl);
    if (
      parsedPublicAppUrl.protocol !== "https:" ||
      parsedPublicAppUrl.origin !== publicAppUrl
    ) {
      errors.push("PUBLIC_APP_URL must be one explicit HTTPS origin without a path");
    }
  } catch {
    errors.push("PUBLIC_APP_URL must be a valid HTTPS origin");
  }

  for (const [name, value] of [
    ["NOMINATIM_BASE_URL", env.NOMINATIM_BASE_URL],
    ["OSRM_BASE_URL", env.OSRM_BASE_URL],
    ["OSRM_FALLBACK_BASE_URL", env.OSRM_FALLBACK_BASE_URL],
  ]) {
    if (!value) {
      errors.push(`${name} must be configured for production`);
      continue;
    }
    try {
      const { hostname, protocol } = new URL(value);
      if (protocol !== "https:") {
        errors.push(`${name} must use a secure production endpoint`);
      }
      if (PUBLIC_GIS_HOSTS.has(hostname) && env.ALLOW_PUBLIC_GIS_PRODUCTION !== "true") {
        errors.push(`${name} must not use a public demo GIS endpoint`);
      }
    } catch {
      errors.push(`${name} must be a valid absolute URL`);
    }
  }

  for (const name of ["MAIL_ENABLED", "DELIVERY_ENABLED", "PHONE_VERIFICATION_ENABLED"]) {
    if (env[name] && !["true", "false"].includes(env[name])) {
      errors.push(`${name} must be either true or false`);
    }
  }

  const mailEnabled = env.MAIL_ENABLED !== "false";
  if (mailEnabled && (!env.MAIL_HOST || !env.MAIL_USER || !env.MAIL_PASS)) {
    errors.push("MAIL_HOST, MAIL_USER, and MAIL_PASS must be configured when email is enabled");
  }
  if (isPhoneVerificationEnabled(env)) {
    if (!env.BULK_SMS_EMAIL || !env.BULK_SMS_PASSWORD) {
      errors.push(
        "BULK_SMS_EMAIL and BULK_SMS_PASSWORD must be configured when phone verification is enabled"
      );
    }
    const senderId = env.BULK_SMS_SENDER_ID || "TagRide";
    if (!/^[A-Za-z0-9]{3,11}$/.test(senderId)) {
      errors.push("BULK_SMS_SENDER_ID must be 3-11 alphanumeric characters");
    }
  }
  if (!env.OSM_USER_AGENT) {
    errors.push("OSM_USER_AGENT must identify the production application");
  }

  const deliveryEnabled = env.DELIVERY_ENABLED !== "false";
  if (deliveryEnabled && env.DELIVERY_CURRENCY !== "NGN") {
    errors.push("DELIVERY_CURRENCY must be NGN for the confirmed Lagos launch");
  }
  if (deliveryEnabled) {
    for (const name of [
      "DELIVERY_FEE_DOCUMENT",
      "DELIVERY_FEE_UP_TO_1KG",
      "DELIVERY_FEE_UP_TO_5KG",
      "DELIVERY_FEE_UP_TO_10KG",
    ]) {
      if (!/^[1-9]\d*$/.test(env[name] || "")) {
        errors.push(`${name} must be a positive whole NGN amount`);
      }
    }
    if (!env.DELIVERY_SERVICE_AREA_POLYGON) {
      errors.push(
        "DELIVERY_SERVICE_AREA_POLYGON must be configured before production delivery is enabled"
      );
    } else {
      try {
        const polygon = JSON.parse(env.DELIVERY_SERVICE_AREA_POLYGON);
        if (
          !Array.isArray(polygon) ||
          polygon.length < 4 ||
          polygon.some(
            (point) =>
              !Array.isArray(point) ||
              point.length !== 2 ||
              !Number.isFinite(point[0]) ||
              !Number.isFinite(point[1]) ||
              Math.abs(point[0]) > 180 ||
              Math.abs(point[1]) > 90
          ) ||
          JSON.stringify(polygon[0]) !== JSON.stringify(polygon[polygon.length - 1])
        ) {
          errors.push(
            "DELIVERY_SERVICE_AREA_POLYGON must be a closed ring of [longitude, latitude] points"
          );
        }
      } catch {
        errors.push("DELIVERY_SERVICE_AREA_POLYGON must be valid JSON");
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Unsafe production configuration: ${errors.join("; ")}`);
  }
}

module.exports = { isPhoneVerificationEnabled, validateRuntimeConfig };
