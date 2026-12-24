const jwt = require("jsonwebtoken");
const {
  findUserById,
  findDriverById,
} = require("../repositories/accounts.repository");
const { isTokenBlacklisted } = require("../repositories/security.repository");
const { sendError } = require("../utils/response.util");

const getToken = (req) => {
  if (req.cookies?.token) return req.cookies.token;
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    return req.headers.authorization.split(" ")[1];
  }
  return null;
};

const isCurrentSession = (decoded, account) =>
  (decoded.pv || 0) === (account.tokenVersion || 0);

const unauthorized = (res, message = "Unauthorized User") =>
  sendError(res, message, 401, "UNAUTHORIZED");

module.exports.requireVerifiedEmail = (req, res, next) => {
  const account = req.user || req.driver;
  // Phone-verified accounts (including phone-only accounts where email is optional) are verified.
  if (!account?.emailVerified && !account?.phoneVerified) {
    return sendError(
      res,
      "Verify your phone or email before using this feature",
      403,
      "EMAIL_NOT_VERIFIED"
    );
  }
  return next();
};

const verifyToken = async (token) => {
  const isBlacklisted = await isTokenBlacklisted(token);
  if (isBlacklisted) return null;

  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return null;
  }
};

module.exports.getToken = getToken;

module.exports.authUser = async (req, res, next) => {
  try {
    const token = getToken(req);
    if (!token) return unauthorized(res);

    const decoded = await verifyToken(token);
    if (!decoded) return unauthorized(res, "Token expired or invalid");
    if (decoded.userType && decoded.userType !== "user") return unauthorized(res);

    const user = await findUserById(decoded.id);
    if (!user) return unauthorized(res);
    if (!isCurrentSession(decoded, user)) {
      return unauthorized(res, "Session expired, please log in again");
    }

    req.user = {
      _id: user._id,
      fullname: {
        firstname: user.fullname.firstname,
        lastname: user.fullname.lastname,
      },
      email: user.email || "",
      phone: user.phone,
      phoneVerified: user.phoneVerified === true,
      rides: user.rides,
      emailVerified: user.emailVerified || false,
      savedPlaces: Array.isArray(user.savedPlaces) ? user.savedPlaces : [],
    };
    req.userType = "user";

    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports.authDriver = async (req, res, next) => {
  try {
    const token = getToken(req);
    if (!token) return unauthorized(res);

    const decoded = await verifyToken(token);
    if (!decoded) return unauthorized(res, "Token expired or invalid");
    if (decoded.userType && !["driver", "captain"].includes(decoded.userType)) {
      return unauthorized(res);
    }

    const driver = await findDriverById(decoded.id);
    if (!driver) return unauthorized(res);
    if (!isCurrentSession(decoded, driver)) {
      return unauthorized(res, "Session expired, please log in again");
    }

    req.driver = {
      _id: driver._id,
      fullname: {
        firstname: driver.fullname.firstname,
        lastname: driver.fullname.lastname,
      },
      email: driver.email || "",
      phone: driver.phone,
      phoneVerified: driver.phoneVerified === true,
      rides: driver.rides,
      emailVerified: driver.emailVerified,
      deliveryApproved: driver.deliveryApproved === true,
      vehicle: driver.vehicle,
      status: driver.status,
      bankDetails: driver.bankDetails || null,
    };
    req.userType = "driver";

    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports.authAny = async (req, res, next) => {
  try {
    const token = getToken(req);
    if (!token) return unauthorized(res);

    const decoded = await verifyToken(token);
    if (!decoded) return unauthorized(res, "Token expired or invalid");

    if (decoded.userType === "driver" || decoded.userType === "captain") {
      return module.exports.authDriver(req, res, next);
    }
    if (decoded.userType === "user") {
      return module.exports.authUser(req, res, next);
    }

    return unauthorized(res);
  } catch (error) {
    return next(error);
  }
};
