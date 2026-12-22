const asyncHandler = require("express-async-handler");
const { validationResult } = require("express-validator");
const jwt = require("jsonwebtoken");

const { sendMail } = require("../services/mail.service");
let { fillTemplate } = require("../templates/mail.template");

const {
  findDriverByEmail,
  findUserByEmail,
} = require("../repositories/accounts.repository");
const { sendSuccess, sendError } = require("../utils/response.util");

module.exports.sendVerificationEmail = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  let user;

  if (req.userType === "user") {
    user = req.user;
  } else if (req.userType === "driver") {
    user = req.driver;
  } else {
    return sendError(
      res,
      "The email verification link is invalid because of incorrect user type",
      400,
      "INVALID_USER_TYPE"
    );
  }

  if (user.emailVerified) {
    return sendError(
      res,
      "Your email is already verified. You may continue using the application.",
      400,
      "EMAIL_ALREADY_VERIFIED"
    );
  }

  try {
    await require("../services/emailVerification.service").sendAccountVerificationEmail(
      user,
      req.userType
    );

    return sendSuccess(
      res,
      {
        user: {
          email: user.email,
          fullname: user.fullname,
        },
      },
      200,
      "Verification email sent successfully"
    );
  } catch (error) {
    console.error("Error sending verification email:", error.code || "EMAIL_SEND_FAILED");
    return sendError(res, "Failed to send verification email", 500, "EMAIL_SEND_FAILED");
  }
});

module.exports.forgotPassword = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { email } = req.body;
  const { userType } = req.params;

  const normalizedUserType = userType === "captain" ? "driver" : userType;
  if (normalizedUserType !== "user" && normalizedUserType !== "driver") {
    return sendError(res, "Invalid user type", 400, "INVALID_USER_TYPE");
  }

  const user =
    normalizedUserType === "user"
      ? await findUserByEmail(email)
      : await findDriverByEmail(email);

  const genericMsg =
    "If an account with that email exists, a password reset link has been sent";

  if (!user) {
    return sendSuccess(res, {}, 200, genericMsg);
  }

  const token = jwt.sign(
    {
      id: user._id,
      userType: normalizedUserType,
      purpose: "password-reset",
      pv: user.tokenVersion || 0,
    },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );

  const resetLink = `${(process.env.PUBLIC_APP_URL || process.env.CLIENT_URL.split(",")[0]).replace(/\/+$/, "")}/reset-password/${normalizedUserType}?token=${encodeURIComponent(token)}`;

  let mailHtml = fillTemplate({
    title: "Reset Password",
    name: user.fullname.firstname,
    message:
      "We received a request to reset the password associated with your TagRide account. If you made this request, please click the button below to proceed.",
    cta_link: resetLink,
    cta_text: "Reset Password",
    note: "If you didn’t request a password reset, you can safely ignore this email. Your current password will remain unchanged. <br/>This verification link is valid for <strong>15 minutes</strong> only.",
  });

  await sendMail(user.email, "TagRide - Reset Password", mailHtml);

  return sendSuccess(res, {}, 200, genericMsg);
});
