const test = require("node:test");
const assert = require("node:assert/strict");

test("Registration email uses the single public app URL and a signed token", async (t) => {
  const mailService = require("../services/mail.service");
  let sent;
  t.mock.method(mailService, "sendMail", async (to, subject, html) => {
    sent = { to, subject, html };
  });
  const previous = {
    PUBLIC_APP_URL: process.env.PUBLIC_APP_URL,
    CLIENT_URL: process.env.CLIENT_URL,
    JWT_SECRET: process.env.JWT_SECRET,
    MAIL_USER: process.env.MAIL_USER,
  };
  process.env.PUBLIC_APP_URL = "https://tagride.online";
  process.env.CLIENT_URL = "https://tagride.online,https://www.tagride.online";
  process.env.JWT_SECRET = "email-test-secret-at-least-32-characters";
  process.env.MAIL_USER = "connect@tagride.online";
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const servicePath = require.resolve("../services/emailVerification.service");
  delete require.cache[servicePath];
  t.after(() => delete require.cache[servicePath]);
  const { sendAccountVerificationEmail } = require(servicePath);
  await sendAccountVerificationEmail(
    {
      _id: "account-id",
      email: "connect@tagride.online",
      fullname: { firstname: "Test" },
    },
    "user"
  );
  assert.equal(sent.to, "connect@tagride.online");
  assert.match(sent.html, /https:\/\/tagride\.online\/verify-email\/user\?token=/);
  assert.doesNotMatch(sent.html, /tagride\.online,https/);
  assert.doesNotMatch(sent.html, /www\.tagride\.online\/verify-email\/user/);
});
