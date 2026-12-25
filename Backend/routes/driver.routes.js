const express = require("express");
const router = express.Router();
const driverController = require("../controllers/driver.controller");
const ghixController = require("../controllers/ghix.controller");
const welfareController = require("../controllers/welfare.controller");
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
    body("email").optional({ values: "falsy" }).isEmail().withMessage("Invalid Email"),
    body("password").custom(validatePassword),
    body("phone").custom(isValidPhoneNumber).withMessage("Enter a valid Nigerian phone number"),
    body("fullname.firstname").isLength({min:3}).withMessage("First name must be at least 3 characters long"),
    driverController.registerDriver
);

router.post("/verify-email", verifyEmailLimiter, driverController.verifyEmail);

router.post("/login", 
    loginLimiter,
    body().custom((_, { req }) => {
        const id = String(req.body?.identifier || req.body?.phone || req.body?.email || "").trim();
        if (!id) throw new Error("Enter your phone number or email address");
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id);
        if (!isEmail && !isValidPhoneNumber(id)) {
            throw new Error("Enter a valid Nigerian phone number or email address");
        }
        return true;
    }),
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

// GHIX Car Parts Financing (1m/5%, 3m/10%, 6m/15% + 5 Eligible Guarantors)
router.get("/ghix", authDriver, ghixController.getOverview);
router.get("/ghix/check-guarantor", authDriver, ghixController.checkGuarantor);
router.post("/ghix/request", authDriver, ghixController.requestLoan);
router.post("/ghix/guarantees/:id/respond", authDriver, ghixController.respondGuarantee);
router.post("/ghix/guarantees/:id/pay", authDriver, ghixController.payGuaranteeShare);
router.post("/ghix/loans/:id/repay", authDriver, ghixController.repayLoan);
router.post("/ghix/loans/:id/replace-guarantor", authDriver, ghixController.replaceGuarantor);

// Driver Welfare: Weekly HMO Contributions & Car Insurance
router.get("/welfare", authDriver, welfareController.getWelfareOverview);
router.post("/welfare/hmo", authDriver, welfareController.enrollHmo);
router.post("/welfare/hmo/pay", authDriver, welfareController.payWeeklyHmo);
router.post("/welfare/insurance", authDriver, welfareController.enrollOrPayInsurance);

// Vehicle Mileage Calculation, Engine Service Advisor & EV Care Tips
router.get("/vehicle-care", authDriver, driverController.getVehicleCare);
router.patch("/vehicle-care", authDriver, driverController.updateVehicleCare);
router.post("/vehicle-care/service", authDriver, driverController.logVehicleService);

module.exports = router;
