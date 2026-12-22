const express = require("express");
const router = express.Router();
const mailController = require("../controllers/mail.controller");
const { body } = require("express-validator");
const { authUser, authDriver } = require("../middlewares/auth.middleware");
const {
    verifyEmailLimiter,
    forgotPasswordLimiter,
} = require("../middlewares/rateLimit.middleware");
const { sendError } = require("../utils/response.util");

router.use((req, res, next) => {
    if (process.env.MAIL_ENABLED === "false") {
        return sendError(
            res,
            "Outbound email is temporarily unavailable",
            503,
            "MAIL_DISABLED"
        );
    }
    next();
});

router.get("/verify-user-email", verifyEmailLimiter, authUser, mailController.sendVerificationEmail);
router.get("/verify-driver-email", verifyEmailLimiter, authDriver, mailController.sendVerificationEmail);
router.get("/verify-captain-email", verifyEmailLimiter, authDriver, mailController.sendVerificationEmail);

router.post("/:userType/reset-password", forgotPasswordLimiter, mailController.forgotPassword);


module.exports = router;
