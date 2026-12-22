const jwt = require("jsonwebtoken");
const { sendMail } = require("./mail.service");
const { fillTemplate } = require("../templates/mail.template");

async function sendAccountVerificationEmail(user, userType) {
  const token = jwt.sign(
    { id: user._id, userType, purpose: "email-verification" },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );
  const publicAppUrl = (
    process.env.PUBLIC_APP_URL || process.env.CLIENT_URL.split(",")[0]
  ).replace(/\/+$/, "");
  const verificationLink = `${publicAppUrl}/verify-email/${userType}?token=${encodeURIComponent(token)}`;
  const mailHtml = fillTemplate({
    title: "Email Verification Required",
    name: user.fullname.firstname,
    message:
      "Thank you for signing up with TagRide! To complete your registration and activate your account, please verify your email address by clicking the button below.",
    cta_link: verificationLink,
    cta_text: "Verify Email",
    note: "For your security, this verification link is valid for only <strong>15 minutes</strong>. If the link expires, you can request a new one from the login page. <br/>If you did not create a TagRide account, please disregard this email.",
  });
  await sendMail(user.email, "TagRide - Email Verification", mailHtml);
}

module.exports = { sendAccountVerificationEmail };
