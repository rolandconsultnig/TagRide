const express = require("express");
const router = express.Router();
const userController = require("../controllers/user.controller");
const payLaterController = require("../controllers/payLater.controller");
const { body } = require("express-validator");
const { authUser } = require("../middlewares/auth.middleware");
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
    body("fullname.firstname").isLength({min:2}).withMessage("First name must be at least 2 characters long"),
    body("phone").custom(isValidPhoneNumber).withMessage("Enter a valid Nigerian phone number"),
    userController.registerUser
);

router.post("/verify-email", verifyEmailLimiter, userController.verifyEmail);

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
    userController.loginUser
);

router.patch("/update", authUser,
    body("fullname.firstname").isLength({min:2}).withMessage("First name must be at least 2 characters long"),
    body("fullname.lastname").isLength({min:2}).withMessage("Last name must be at least 2 characters long"),
    body("phone").custom(isValidPhoneNumber).withMessage("Enter a valid Nigerian phone number"),
    userController.updateUserProfile
);

router.get("/profile", authUser, userController.userProfile);

router.post("/logout", authUser, userController.logoutUser);

router.post(
    "/reset-password",
    passwordResetLimiter,
    body("token").notEmpty().withMessage("Token is required"),
    body("password").custom(validatePassword),
    userController.resetPassword
);

router.post("/fcm-token", authUser, userController.registerFcmToken);

router.put("/saved-places", authUser, userController.updateSavedPlaces);

router.put("/emergency-contacts", authUser, userController.updateEmergencyContacts);

// Rider Ride-Now-Pay-Later (Workplace verification + payday settlement)
router.get("/pay-later", authUser, payLaterController.getOverview);
router.post("/pay-later/apply", authUser, payLaterController.apply);
router.post("/pay-later/repay", authUser, payLaterController.repay);

module.exports = router;
