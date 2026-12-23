const express = require("express");
const router = express.Router();
const driverController = require("../controllers/driver.controller");
const { body } = require("express-validator");
const {
    authDriver,
    requireVerifiedEmail,
} = require("../middlewares/auth.middleware");
const { isValidPhoneNumber } = require("../utils/phone.util");
const { validatePassword } = require("../utils/password.util");
const {
    registerLimiter,
    loginLimiter,
    passwordResetLimiter,
    verifyEmailLimiter,
} = require("../middlewares/rateLimit.middleware");

router.post("/register",
    registerLimiter,
    body("email").isEmail().withMessage("Invalid Email"),
    body("password").custom(validatePassword),
    body("phone").custom(isValidPhoneNumber).withMessage("Enter a valid Nigerian phone number"),
    body("fullname.firstname").isLength({min:3}).withMessage("First name must be at least 3 characters long"),
    driverController.registerDriver
);

router.post("/verify-email", verifyEmailLimiter, driverController.verifyEmail);

router.post("/login", 
    loginLimiter,
    body("email").isEmail().withMessage("Invalid Email"),
    driverController.loginDriver
);

router.patch("/update", 
    body("driverData.phone").custom(isValidPhoneNumber).withMessage("Enter a valid Nigerian phone number"),
    body("driverData.fullname.firstname").isLength({min:2}).withMessage("First name must be at least 2 characters long"),
    authDriver,
    driverController.updateDriverProfile
);

router.get("/profile", authDriver, driverController.driverProfile);

router.post("/logout", authDriver, driverController.logoutDriver);

router.post(
    "/reset-password",
    passwordResetLimiter,
    body("token").notEmpty().withMessage("Token is required"),
    body("password").custom(validatePassword),
    driverController.resetPassword
);

router.get(
    "/wallet",
    authDriver,
    requireVerifiedEmail,
    driverController.getDriverWallet
);

router.post("/wallet/topup",
    authDriver,
    driverController.topupDriverWallet
);

router.post(
    "/documents",
    authDriver,
    driverController.submitDocuments
);

router.get(
    "/documents/status",
    authDriver,
    driverController.getDocumentStatus
);

router.patch(
    "/bank",
    authDriver,
    driverController.updateBankDetails
);

router.get(
    "/stats",
    authDriver,
    driverController.getDriverStats
);

router.post(
    "/fcm-token",
    authDriver,
    driverController.registerFcmToken
);

router.get(
    "/daily-pass",
    authDriver,
    driverController.getDailyPass
);

router.post(
    "/daily-pass/activate",
    authDriver,
    driverController.activateDailyPass
);

router.patch(
    "/preferences",
    authDriver,
    driverController.updateDriverPreferences
);

router.patch(
    "/status",
    authDriver,
    driverController.updateDriverStatus
);

module.exports = router;
