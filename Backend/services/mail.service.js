const { createTransport } = require("nodemailer");

const transport = createTransport({
  host: process.env.MAIL_HOST || "smtp.gmail.com",
  port: Number(process.env.MAIL_PORT) || 465,
  secure: process.env.MAIL_SECURE
    ? process.env.MAIL_SECURE === "true"
    : Number(process.env.MAIL_PORT || 465) === 465,
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
  },
});

const sendMail = async (to, subject, html) => {
  if (process.env.MAIL_ENABLED === "false") {
    const error = new Error("Outbound email is temporarily disabled");
    error.code = "MAIL_DISABLED";
    error.status = 503;
    throw error;
  }
  const info = await transport.sendMail({
    from: process.env.MAIL_USER,
    to,
    subject,
    html,
  });
  console.log("Email sent:", info.messageId);
};

module.exports = {
  sendMail,
};
