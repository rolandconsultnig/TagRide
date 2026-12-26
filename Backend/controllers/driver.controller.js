const asyncHandler = require("express-async-handler");
const {
  findDriverByEmail,
  findDriverById,
  findDriverByIdentifier,
  findDriverByPhone,
  hashPassword,
  updateDriver,
} = require("../repositories/accounts.repository");
const {
  driverRideStats,
  findRidesForDriver,
} = require("../repositories/rides.repository");
const driverService = require("../services/driver.service");
const { validationResult } = require("express-validator");
const { blacklistToken } = require("../repositories/security.repository");
const jwt = require("jsonwebtoken");
const { getToken } = require("../middlewares/auth.middleware");
const { rewardLoginAttempts } = require("../middlewares/rateLimit.middleware");
const { sendSuccess, sendError } = require("../utils/response.util");
const { disconnectUserSockets } = require("../socket");
const {
  assertRegistrationPhoneVerified,
} = require("../services/phoneVerification.service");

module.exports.registerDriver = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { fullname, email: rawEmail, password, phone, vehicle, phoneVerificationToken } = req.body;
  const email =
    typeof rawEmail === "string" && rawEmail.trim()
      ? rawEmail.trim().toLowerCase()
      : null;

  if (email) {
    const alreadyExists = await findDriverByEmail(email);
    if (alreadyExists) {
      return sendError(res, "Driver already exists with this email", 400, "DRIVER_EXISTS");
    }
  }

  const { phone: verifiedPhone, phoneVerified } = assertRegistrationPhoneVerified(
    phoneVerificationToken,
    phone,
    "driver"
  );

  if (typeof findDriverByPhone === "function") {
    const phoneTaken = await findDriverByPhone(verifiedPhone).catch(() => null);
    if (phoneTaken) {
      return sendError(
        res,
        "A driver account with this phone number already exists",
        400,
        "PHONE_EXISTS"
      );
    }
  }

  const driver = await driverService.createDriver(
    fullname.firstname,
    fullname.lastname,
    email,
    password,
    verifiedPhone,
    vehicle.color,
    vehicle.number,
    vehicle.capacity,
    vehicle.type,
    phoneVerified,
    vehicle.make || "",
    vehicle.model || ""
  );

  let emailVerificationSent = false;
  if (email) {
    try {
      await require("../services/emailVerification.service").sendAccountVerificationEmail(
        driver,
        "driver"
      );
      emailVerificationSent = true;
    } catch (error) {
      console.error(
        "Registration verification email could not be sent:",
        error.code || "EMAIL_SEND_FAILED"
      );
    }
  }

  const token = driver.generateAuthToken();
  const driverProfile = {
    _id: driver._id,
    fullname: driver.fullname,
    email: driver.email || "",
    phone: driver.phone,
    phoneVerified: driver.phoneVerified,
    vehicle: driver.vehicle,
    rides: driver.rides,
    status: driver.status,
    emailVerified: driver.emailVerified,
  };
  return sendSuccess(
    res,
    {
      token,
      emailVerificationSent,
      driver: driverProfile,
      captain: driverProfile,
    },
    201,
    !email
      ? "Driver registered successfully!"
      : emailVerificationSent
      ? "Driver registered successfully. Check your inbox to verify your email"
      : "Driver registered successfully. You can resend the verification email from your account"
  );
});

module.exports.verifyEmail = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { token } = req.body;
  if (!token) {
    return sendError(res, "Token is required", 400, "INVALID_TOKEN");
  }

  let decodedTokenData;
  try {
    decodedTokenData = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return sendError(
      res,
      "You're trying to use an invalid or expired verification link",
      400,
      "INVALID_TOKEN"
    );
  }

  if (
    decodedTokenData.purpose !== "email-verification" ||
    !["driver", "captain"].includes(decodedTokenData.userType)
  ) {
    return sendError(
      res,
      "You're trying to use an invalid or expired verification link",
      400,
      "INVALID_TOKEN"
    );
  }

  let driver = await findDriverById(decodedTokenData.id);

  if (!driver) {
    return sendError(
      res,
      "User not found. Please ask for another verification link.",
      404,
      "USER_NOT_FOUND"
    );
  }

  if (driver.emailVerified) {
    return sendError(res, "Email already verified", 400, "EMAIL_ALREADY_VERIFIED");
  }

  await updateDriver(driver._id, { emailVerified: true });

  return sendSuccess(res, {}, 200, "Email verified successfully");
});

module.exports.loginDriver = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { email, phone, identifier, password } = req.body;
  const loginId = String(identifier || phone || email || "").trim();

  const driver = await (findDriverByIdentifier
    ? findDriverByIdentifier(loginId, { includePassword: true })
    : findDriverByEmail(loginId, { includePassword: true }));
  if (!driver) {
    return sendError(res, "Invalid phone/email or password", 401, "INVALID_CREDENTIALS");
  }

  const isMatch = await driver.comparePassword(password);

  if (!isMatch) {
    return sendError(res, "Invalid phone/email or password", 401, "INVALID_CREDENTIALS");
  }

  const token = driver.generateAuthToken();
  await rewardLoginAttempts(req);
  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.ENVIRONMENT === "production",
    sameSite: "lax",
    maxAge: 24 * 60 * 60 * 1000,
  });

  let populatedRides = driver.rides;
  if (process.env.DATABASE_URL) {
    try {
      populatedRides = await findRidesForDriver(driver._id, 30);
    } catch {
      populatedRides = driver.rides;
    }
  }

  const driverProfile = {
    _id: driver._id,
    fullname: driver.fullname,
    email: driver.email || "",
    phone: driver.phone,
    phoneVerified: driver.phoneVerified === true,
    vehicle: driver.vehicle,
    rides: populatedRides,
    status: driver.status,
    emailVerified: driver.emailVerified,
  };

  return sendSuccess(
    res,
    {
      token,
      driver: driverProfile,
      captain: driverProfile,
    },
    200,
    "Logged in successfully"
  );
});

module.exports.driverProfile = asyncHandler(async (req, res) => {
  let hydratedDriver = req.driver;
  if (process.env.DATABASE_URL && req.driver?._id) {
    try {
      const rides = await findRidesForDriver(req.driver._id, 30);
      hydratedDriver = { ...req.driver, rides };
    } catch {
      hydratedDriver = req.driver;
    }
  }
  return sendSuccess(
    res,
    { driver: hydratedDriver, captain: hydratedDriver },
    200
  );
});

module.exports.updateDriverProfile = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { fullname, phone, vehicle } =
    req.body.driverData || req.body.captainData || {};

  const update = {};
  if (fullname) {
    update.fullname = {
      firstname: fullname.firstname,
      lastname: fullname.lastname,
    };
  }
  if (phone !== undefined) update.phone = phone;
  if (vehicle && vehicle.color && vehicle.number && vehicle.type) {
    update.vehicle = {
      color: String(vehicle.color).trim(),
      number: String(vehicle.number).trim().toUpperCase(),
      capacity: vehicle.capacity,
      type: vehicle.type,
      make: String(vehicle.make || "").trim(),
      model: String(vehicle.model || "").trim(),
    };
  }

  try {
    const updatedDriverData = await updateDriver(req.driver._id, update);

    return sendSuccess(
      res,
      { driver: updatedDriverData, captain: updatedDriverData },
      200,
      "Profile updated successfully"
    );
  } catch (error) {
    return sendError(res, "Invalid profile data", 400, "INVALID_PROFILE_DATA");
  }
});

module.exports.logoutDriver = asyncHandler(async (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.ENVIRONMENT === "production",
    sameSite: "lax",
  });
  const token = getToken(req);
  if (!token) {
    return sendError(res, "Unauthorized", 401, "UNAUTHORIZED");
  }

  await blacklistToken(token);
  disconnectUserSockets(req.driver._id);

  return sendSuccess(res, {}, 200, "Logged out successfully");
});

module.exports.resetPassword = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { token, password } = req.body;
  let payload;

  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return sendError(
        res,
        "This password reset link has expired or is no longer valid. Please request a new one to continue",
        400,
        "TOKEN_EXPIRED"
      );
    }
    return sendError(
      res,
      "The password reset link is invalid or has already been used. Please request a new one to proceed",
      400,
      "INVALID_TOKEN"
    );
  }

  if (
    payload.purpose !== "password-reset" ||
    !["driver", "captain"].includes(payload.userType)
  ) {
    return sendError(
      res,
      "The password reset link is invalid or has already been used. Please request a new one to proceed",
      400,
      "INVALID_TOKEN"
    );
  }

  const driver = await findDriverById(payload.id);
  if (!driver) {
    return sendError(
      res,
      "User not found. Please check your credentials and try again",
      404,
      "USER_NOT_FOUND"
    );
  }

  if ((payload.pv || 0) !== (driver.tokenVersion || 0)) {
    return sendError(
      res,
      "This password reset link has already been used. Please request a new one to proceed",
      400,
      "RESET_LINK_USED"
    );
  }

  await updateDriver(driver._id, {
    password: await hashPassword(password),
    tokenVersion: (driver.tokenVersion || 0) + 1,
  });
  disconnectUserSockets(driver._id);

  return sendSuccess(
    res,
    {},
    200,
    "Your password has been successfully reset. You can now log in with your new credentials"
  );
});

module.exports.getDriverWallet = asyncHandler(async (req, res) => {
  const driver = await findDriverById(req.driver._id);
  if (!driver) {
    return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
  }

  const wallet = driver.wallet || {
    balance: 0,
    debtLimit: -1000,
    transactions: [],
  };

  return sendSuccess(res, { wallet }, 200);
});

module.exports.topupDriverWallet = asyncHandler(async (req, res) => {
  return sendError(
    res,
    "Wallet top-ups are unavailable until a verified payment provider is configured",
    503,
    "PAYMENT_PROVIDER_UNAVAILABLE"
  );
});

// ---------------------------------------------------------------------------
// Driver documents, bank details, performance stats, and push tokens
// ---------------------------------------------------------------------------

const DRIVER_DOCUMENT_TYPES = [
  "nin",
  "license",
  "insurance",
  "roadworthiness",
  "profilePhoto",
  "bikePapers",
  "deliveryBoxPhoto",
  "truckPapers",
];
const MAX_DOCUMENT_IMAGE_CHARS = 6 * 1024 * 1024; // ~4.5MB binary as base64

function sanitizeDocuments(documents) {
  const result = {};
  for (const type of DRIVER_DOCUMENT_TYPES) {
    const doc = documents?.[type];
    if (!doc) continue;
    result[type] = {
      status: doc.status || "pending",
      uploadedAt: doc.uploadedAt || null,
      reviewedAt: doc.reviewedAt || null,
      reviewNote: doc.reviewNote || null,
      expiresAt: doc.expiresAt || null,
      hasImage: Boolean(doc.image),
    };
  }
  return result;
}

function overallDocumentStatus(documents) {
  const statuses = DRIVER_DOCUMENT_TYPES.map((type) => documents?.[type]?.status).filter(Boolean);
  if (statuses.length === 0) return "not_submitted";
  if (statuses.every((s) => s === "approved")) return "approved";
  if (statuses.some((s) => s === "rejected")) return "rejected";
  return "pending_review";
}

module.exports.submitDocuments = asyncHandler(async (req, res) => {
  const submitted = req.body?.documents;
  if (!submitted || typeof submitted !== "object") {
    return sendError(res, "documents payload is required", 400, "VALIDATION_ERROR");
  }

  const driver = await findDriverById(req.driver._id);
  if (!driver) return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");

  const documents = { ...(driver.documents || {}) };
  const updated = [];

  for (const type of DRIVER_DOCUMENT_TYPES) {
    const doc = submitted[type];
    if (!doc) continue;
    if (typeof doc.image !== "string" || !doc.image.startsWith("data:image/")) {
      return sendError(
        res,
        `${type}: image must be a base64 data URL (data:image/...)`,
        400,
        "INVALID_DOCUMENT_IMAGE"
      );
    }
    if (doc.image.length > MAX_DOCUMENT_IMAGE_CHARS) {
      return sendError(
        res,
        `${type}: image exceeds the 4.5MB size limit`,
        400,
        "DOCUMENT_TOO_LARGE"
      );
    }
    documents[type] = {
      image: doc.image,
      status: "pending",
      uploadedAt: new Date().toISOString(),
      reviewedAt: null,
      reviewNote: null,
      expiresAt: typeof doc.expiresAt === "string" ? doc.expiresAt : null,
    };
    updated.push(type);
  }

  if (updated.length === 0) {
    return sendError(res, "No supported document fields supplied", 400, "VALIDATION_ERROR");
  }

  await updateDriver(req.driver._id, {
    documents,
    documentStatus: overallDocumentStatus(documents),
  });

  return sendSuccess(
    res,
    { documents: sanitizeDocuments(documents), documentStatus: overallDocumentStatus(documents) },
    200,
    "Documents submitted for review"
  );
});

module.exports.getDocumentStatus = asyncHandler(async (req, res) => {
  const driver = await findDriverById(req.driver._id);
  if (!driver) return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
  return sendSuccess(res, {
    documents: sanitizeDocuments(driver.documents),
    documentStatus: overallDocumentStatus(driver.documents),
  });
});

module.exports.updateBankDetails = asyncHandler(async (req, res) => {
  const { bankName, accountNumber, accountName } = req.body || {};
  if (
    typeof bankName !== "string" || bankName.trim().length < 2 ||
    typeof accountNumber !== "string" || !/^\d{6,20}$/.test(accountNumber.trim()) ||
    typeof accountName !== "string" || accountName.trim().length < 2
  ) {
    return sendError(
      res,
      "Bank name, a 6-20 digit account number, and account name are required",
      400,
      "VALIDATION_ERROR"
    );
  }

  const updated = await updateDriver(req.driver._id, {
    bankDetails: {
      bankName: bankName.trim(),
      accountNumber: accountNumber.trim(),
      accountName: accountName.trim(),
      updatedAt: new Date().toISOString(),
    },
  });

  return sendSuccess(res, { bankDetails: updated.bankDetails }, 200, "Bank details saved");
});

module.exports.getDriverStats = asyncHandler(async (req, res) => {
  const driver = await findDriverById(req.driver._id);
  if (!driver) return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");

  const rideStats = await driverRideStats(req.driver._id);
  const counters = driver.stats || {};
  const offersReceived = counters.offersReceived || 0;
  const offersAccepted = counters.offersAccepted || 0;

  return sendSuccess(res, {
    stats: {
      rating: driver.rating ?? 5,
      ratingCount: driver.ratingCount ?? 0,
      tripsCompleted: rideStats.completed,
      tripsCancelled: rideStats.cancelled,
      grossEarnings: rideStats.grossEarnings,
      offersReceived,
      offersAccepted,
      acceptanceRate: offersReceived > 0 ? offersAccepted / offersReceived : null,
      completionRate:
        rideStats.completed + rideStats.cancelled > 0
          ? rideStats.completed / (rideStats.completed + rideStats.cancelled)
          : null,
    },
  });
});

module.exports.registerFcmToken = asyncHandler(async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) {
    return sendError(res, "A valid FCM registration token is required", 400, "VALIDATION_ERROR");
  }
  const driver = await findDriverById(req.driver._id);
  if (!driver) return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
  const tokens = new Set(driver.fcmTokens || []);
  tokens.add(token);
  await updateDriver(req.driver._id, { fcmTokens: [...tokens].slice(-10) });
  return sendSuccess(res, {}, 200, "Push token registered");
});

// ---------------------------------------------------------------------------
// Fixed Daily Pass (₦6,000/day, keep 100% of fares) & Driver Preferences
// ---------------------------------------------------------------------------

module.exports.getDailyPass = asyncHandler(async (req, res) => {
  const dailyPassService = require("../services/dailyPass.service");
  const overview = await dailyPassService.getDriverDailyPassOverview(req.driver._id);
  if (!overview) {
    return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
  }
  return sendSuccess(res, { dailyPass: overview }, 200);
});

module.exports.activateDailyPass = asyncHandler(async (req, res) => {
  const dailyPassService = require("../services/dailyPass.service");
  const { paymentMethod = "wallet", serviceType = null, useFreeTrial = false } = req.body || {};

  try {
    const result = await dailyPassService.activateDailyPass({
      driverId: req.driver._id,
      paymentMethod,
      serviceType,
      useFreeTrial: Boolean(useFreeTrial),
    });
    const overview = await dailyPassService.getDriverDailyPassOverview(req.driver._id);
    require("../socket").broadcastToOffice("office:sync", {
      kind: "daily_pass",
      driverId: String(req.driver._id),
      updatedAt: new Date().toISOString(),
    });
    return sendSuccess(
      res,
      { dailyPass: overview, alreadyActive: result.alreadyActive },
      result.alreadyActive ? 200 : 201,
      result.alreadyActive
        ? "Your 24-hour Daily Pass is already active"
        : useFreeTrial
          ? "First Day Free Trial activated for 24 hours! Stops automatically after 24 hours."
          : "24-Hour Daily Pass activated! Keep 100% of your fares — stops automatically after 24 hours."
    );
  } catch (error) {
    const status =
      error.code === "DRIVER_NOT_FOUND"
        ? 404
        : ["INSUFFICIENT_WALLET_BALANCE", "FREE_TRIAL_USED", "UNSUPPORTED_PASS_PAYMENT_METHOD"].includes(error.code)
          ? 400
          : 500;
    return sendError(res, error.message, status, error.code || "DAILY_PASS_FAILED");
  }
});

module.exports.updateDriverPreferences = asyncHandler(async (req, res) => {
  const {
    autoBuyDailyPass,
    workingArea,
    serviceMode,
    destinationMode,
    breakUntil,
  } = req.body || {};

  const patch = {};
  if (typeof autoBuyDailyPass === "boolean") patch.autoBuyDailyPass = autoBuyDailyPass;
  if (typeof workingArea === "string" && workingArea.trim().length <= 100) {
    patch.workingArea = workingArea.trim();
  }
  if (serviceMode && ["ride", "bike", "haulage"].includes(serviceMode)) {
    patch.serviceMode = serviceMode;
  }
  if (typeof destinationMode === "string" && destinationMode.trim().length <= 120) {
    patch.destinationMode = destinationMode.trim();
  }
  if (breakUntil === null || typeof breakUntil === "string") {
    patch.breakUntil = breakUntil;
  }

  const updated = await updateDriver(req.driver._id, patch);
  return sendSuccess(
    res,
    {
      preferences: {
        autoBuyDailyPass: Boolean(updated.autoBuyDailyPass),
        workingArea: updated.workingArea || "Lagos (Ikeja)",
        serviceMode: updated.serviceMode || (updated.vehicle?.type === "bike" ? "bike" : "ride"),
        destinationMode: updated.destinationMode || "",
        breakUntil: updated.breakUntil || null,
      },
    },
    200,
    "Driver preferences saved"
  );
});

module.exports.updateDriverStatus = asyncHandler(async (req, res) => {
  const dailyPassService = require("../services/dailyPass.service");
  const driverTracking = require("../services/driverTracking.service");
  const { status, location } = req.body || {};
  if (!["active", "inactive"].includes(status)) {
    return sendError(res, "status must be 'active' or 'inactive'", 400, "VALIDATION_ERROR");
  }

  if (status === "active") {
    const overview = await dailyPassService.getDriverDailyPassOverview(req.driver._id);
    if (!overview) {
      return sendError(res, "Driver not found", 404, "DRIVER_NOT_FOUND");
    }

    if (overview.status !== "active") {
      if (overview.autoBuyDailyPass && overview.walletBalance >= overview.priceNgn) {
        await dailyPassService.activateDailyPass({
          driverId: req.driver._id,
          paymentMethod: "wallet",
          serviceType: overview.serviceType,
        });
      } else {
        return sendError(
          res,
          `Activate your Daily Pass (₦${overview.priceNgn.toLocaleString()}/day — keep 100% of fares)${overview.freeTrialEligible ? " or claim your First Day Free Trial" : ""} to go online.`,
          402,
          "DAILY_PASS_REQUIRED",
          {
            priceNgn: overview.priceNgn,
            freeTrialEligible: overview.freeTrialEligible,
            walletBalance: overview.walletBalance,
          }
        );
      }
    }
  }

  const patch = { status, breakUntil: status === "active" ? null : undefined };
  if (
    location &&
    typeof location.ltd === "number" &&
    typeof location.lng === "number" &&
    Number.isFinite(location.ltd) &&
    Number.isFinite(location.lng)
  ) {
    patch.location = { type: "Point", coordinates: [location.lng, location.ltd] };
  }

  const updated = await updateDriver(req.driver._id, patch);
  const { broadcastToOffice } = require("../socket");
  const nowIso = new Date().toISOString();
  if (status === "active" && patch.location) {
    await driverTracking.upsertDriver({
      driverId: req.driver._id,
      ltd: location.ltd,
      lng: location.lng,
      vehicleType: updated?.vehicle?.type || null,
    });
    broadcastToOffice("office:driver-location", {
      driverId: String(req.driver._id),
      lat: location.ltd,
      lng: location.lng,
      kind: updated?.vehicle?.type === "bike" ? "bike" : "car",
      status: "online",
      updatedAt: nowIso,
    });
  } else if (status === "inactive") {
    await driverTracking.removeDriver(req.driver._id);
  }
  broadcastToOffice("office:driver-status", {
    driverId: String(req.driver._id),
    status: status === "active" ? "online" : "offline",
    updatedAt: nowIso,
  });

  return sendSuccess(
    res,
    { status: updated.status },
    200,
    status === "active" ? "You are now online and ready for trips" : "You are now offline"
  );
});

module.exports.getVehicleCare = asyncHandler(async (req, res) => {
  const vehicleCareService = require("../services/vehicleCare.service");
  const vehicleCare = await vehicleCareService.getVehicleCareOverview(req.driver._id);
  return sendSuccess(res, { vehicleCare }, 200);
});

module.exports.updateVehicleCare = asyncHandler(async (req, res) => {
  const vehicleCareService = require("../services/vehicleCare.service");
  try {
    const vehicleCare = await vehicleCareService.updateVehicleCare(req.driver._id, req.body || {});
    return sendSuccess(
      res,
      { vehicleCare },
      200,
      "Vehicle mileage and engine settings updated"
    );
  } catch (err) {
    return sendError(res, err.message || "Could not update vehicle settings", 400, "VEHICLE_CARE_INVALID");
  }
});

module.exports.logVehicleService = asyncHandler(async (req, res) => {
  const vehicleCareService = require("../services/vehicleCare.service");
  try {
    const vehicleCare = await vehicleCareService.recordServiceCompleted(req.driver._id, req.body || {});
    return sendSuccess(
      res,
      { vehicleCare },
      201,
      "Service logged! Your next maintenance countdown has been reset."
    );
  } catch (err) {
    return sendError(res, err.message || "Could not log vehicle service", 400, "VEHICLE_SERVICE_INVALID");
  }
});
