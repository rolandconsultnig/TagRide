const asyncHandler = require("express-async-handler");
const {
  findUserByEmail,
  findUserById,
  findUserByIdentifier,
  findUserByPhone,
  hashPassword,
  updateUser,
} = require("../repositories/accounts.repository");
const { findRidesForUser } = require("../repositories/rides.repository");
const userService = require("../services/user.service");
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

module.exports.registerUser = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { fullname, email: rawEmail, password, phone, phoneVerificationToken } = req.body;
  const email =
    typeof rawEmail === "string" && rawEmail.trim()
      ? rawEmail.trim().toLowerCase()
      : null;

  if (email) {
    const alreadyExists = await findUserByEmail(email);
    if (alreadyExists) {
      return sendError(res, "User already exists with this email", 400, "USER_EXISTS");
    }
  }

  const { phone: verifiedPhone, phoneVerified } = assertRegistrationPhoneVerified(
    phoneVerificationToken,
    phone,
    "user"
  );

  if (typeof findUserByPhone === "function") {
    const phoneTaken = await findUserByPhone(verifiedPhone).catch(() => null);
    if (phoneTaken) {
      return sendError(
        res,
        "An account with this phone number already exists",
        400,
        "PHONE_EXISTS"
      );
    }
  }

  const user = await userService.createUser(
    fullname.firstname,
    fullname.lastname,
    email,
    password,
    verifiedPhone,
    phoneVerified
  );

  let emailVerificationSent = false;
  if (email) {
    try {
      await require("../services/emailVerification.service").sendAccountVerificationEmail(
        user,
        "user"
      );
      emailVerificationSent = true;
    } catch (error) {
      console.error(
        "Registration verification email could not be sent:",
        error.code || "EMAIL_SEND_FAILED"
      );
    }
  }

  const token = user.generateAuthToken();
  return sendSuccess(
    res,
    {
      token,
      emailVerificationSent,
      user: {
        _id: user._id,
        fullname: user.fullname,
        email: user.email || "",
        phone: user.phone,
        phoneVerified: user.phoneVerified,
        rides: user.rides,
        emailVerified: user.emailVerified,
      },
    },
    201,
    !email
      ? "Account created successfully!"
      : emailVerificationSent
      ? "User registered successfully. Check your inbox to verify your email"
      : "User registered successfully. You can resend the verification email from your account"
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
    decodedTokenData.userType !== "user"
  ) {
    return sendError(
      res,
      "You're trying to use an invalid or expired verification link",
      400,
      "INVALID_TOKEN"
    );
  }

  let user = await findUserById(decodedTokenData.id);

  if (!user) {
    return sendError(
      res,
      "User not found. Please ask for another verification link.",
      404,
      "USER_NOT_FOUND"
    );
  }

  if (user.emailVerified) {
    return sendError(res, "Email already verified", 400, "EMAIL_ALREADY_VERIFIED");
  }

  await updateUser(user._id, { emailVerified: true });

  return sendSuccess(res, {}, 200, "Email verified successfully");
});

module.exports.loginUser = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { email, phone, identifier, password } = req.body;
  const loginId = String(identifier || phone || email || "").trim();

  const user = await (findUserByIdentifier
    ? findUserByIdentifier(loginId, { includePassword: true })
    : findUserByEmail(loginId, { includePassword: true }));
  if (!user) {
    return sendError(res, "Invalid phone/email or password", 401, "INVALID_CREDENTIALS");
  }

  const isMatch = await user.comparePassword(password);

  if (!isMatch) {
    return sendError(res, "Invalid phone/email or password", 401, "INVALID_CREDENTIALS");
  }

  const token = user.generateAuthToken();
  await rewardLoginAttempts(req);
  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.ENVIRONMENT === "production",
    sameSite: "lax",
    maxAge: 24 * 60 * 60 * 1000,
  });

  let populatedRides = user.rides;
  if (process.env.DATABASE_URL) {
    try {
      populatedRides = await findRidesForUser(user._id, 30);
    } catch {
      populatedRides = user.rides;
    }
  }

  return sendSuccess(
    res,
    {
      token,
      user: {
        _id: user._id,
        fullname: {
          firstname: user.fullname.firstname,
          lastname: user.fullname.lastname,
        },
        email: user.email || "",
        phone: user.phone,
        phoneVerified: user.phoneVerified === true,
        rides: populatedRides,
        emailVerified: user.emailVerified,
      },
    },
    200,
    "Logged in successfully"
  );
});

module.exports.userProfile = asyncHandler(async (req, res) => {
  let hydratedUser = req.user;
  if (process.env.DATABASE_URL && req.user?._id) {
    try {
      const rides = await findRidesForUser(req.user._id, 30);
      hydratedUser = { ...req.user, rides };
    } catch {
      hydratedUser = req.user;
    }
  }
  return sendSuccess(res, { user: hydratedUser }, 200);
});

module.exports.updateUserProfile = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { fullname, phone } = req.body;

  const updatedUserData = await updateUser(req.user._id, {
    fullname: {
      firstname: fullname.firstname,
      lastname: fullname.lastname,
    },
    phone,
  });

  return sendSuccess(
    res,
    { user: updatedUserData },
    200,
    "Profile updated successfully"
  );
});

module.exports.logoutUser = asyncHandler(async (req, res) => {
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
  disconnectUserSockets(req.user._id);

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

  if (payload.purpose !== "password-reset" || payload.userType !== "user") {
    return sendError(
      res,
      "The password reset link is invalid or has already been used. Please request a new one to proceed",
      400,
      "INVALID_TOKEN"
    );
  }

  const user = await findUserById(payload.id);
  if (!user) {
    return sendError(
      res,
      "User not found. Please check your credentials and try again",
      404,
      "USER_NOT_FOUND"
    );
  }

  if ((payload.pv || 0) !== (user.tokenVersion || 0)) {
    return sendError(
      res,
      "This password reset link has already been used. Please request a new one to proceed",
      400,
      "RESET_LINK_USED"
    );
  }

  await updateUser(user._id, {
    password: await hashPassword(password),
    tokenVersion: (user.tokenVersion || 0) + 1,
  });
  disconnectUserSockets(user._id);

  return sendSuccess(
    res,
    {},
    200,
    "Your password has been successfully reset. You can now log in with your new credentials"
  );
});

module.exports.registerFcmToken = asyncHandler(async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) {
    return sendError(res, "A valid FCM registration token is required", 400, "VALIDATION_ERROR");
  }
  const user = await findUserById(req.user._id);
  if (!user) return sendError(res, "User not found", 404, "USER_NOT_FOUND");
  const tokens = new Set(user.fcmTokens || []);
  tokens.add(token);
  await updateUser(req.user._id, { fcmTokens: [...tokens].slice(-10) });
  return sendSuccess(res, {}, 200, "Push token registered");
});

const SAVED_PLACE_LABELS = ["home", "work", "school", "other"];

module.exports.updateSavedPlaces = asyncHandler(async (req, res) => {
  const places = req.body?.savedPlaces;
  if (!Array.isArray(places) || places.length > 10) {
    return sendError(res, "savedPlaces must be an array of at most 10 places", 400, "VALIDATION_ERROR");
  }
  const cleaned = [];
  for (const place of places) {
    if (
      !place ||
      !SAVED_PLACE_LABELS.includes(place.label) ||
      typeof place.address !== "string" ||
      place.address.trim().length < 3 ||
      place.address.trim().length > 300
    ) {
      return sendError(
        res,
        "Each place needs a label (home, work, school, other) and an address",
        400,
        "VALIDATION_ERROR"
      );
    }
    cleaned.push({ label: place.label, address: place.address.trim() });
  }
  await updateUser(req.user._id, { savedPlaces: cleaned });
  return sendSuccess(res, { savedPlaces: cleaned }, 200, "Saved places updated");
});

module.exports.updateEmergencyContacts = asyncHandler(async (req, res) => {
  const contacts = req.body?.emergencyContacts;
  if (!Array.isArray(contacts) || contacts.length > 5) {
    return sendError(res, "emergencyContacts must be an array of at most 5 contacts", 400, "VALIDATION_ERROR");
  }
  const cleaned = [];
  for (const contact of contacts) {
    if (
      !contact ||
      typeof contact.name !== "string" ||
      contact.name.trim().length < 2 ||
      typeof contact.phone !== "string" ||
      contact.phone.trim().length < 7
    ) {
      return sendError(res, "Each emergency contact needs a name and valid phone number", 400, "VALIDATION_ERROR");
    }
    cleaned.push({
      name: contact.name.trim(),
      phone: contact.phone.trim(),
      relationship: typeof contact.relationship === "string" ? contact.relationship.trim() : "",
    });
  }
  await updateUser(req.user._id, { emergencyContacts: cleaned });
  return sendSuccess(res, { emergencyContacts: cleaned }, 200, "Emergency contacts updated");
});
