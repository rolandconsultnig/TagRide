const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const { validateRuntimeConfig } = require("../config/runtime");

test("RuntimeConfig: permits production with explicitly disabled email and delivery", () => {
  const production = {
    NODE_ENV: "production",
    ENVIRONMENT: "production",
    JWT_SECRET: "j".repeat(40),
    OFFICE_JWT_SECRET: "o".repeat(40),
    METRICS_TOKEN: "m".repeat(40),
    DATABASE_URL: "postgresql://tagride:password@database.example.net/tagride",
    CLIENT_URL: "https://tagride.example",
    NOMINATIM_BASE_URL: "https://nominatim.example.net",
    OSRM_BASE_URL: "https://routing.example.net",
    OSRM_FALLBACK_BASE_URL: "https://backup-routing.example.net",
    OSM_USER_AGENT: "TagRide/1.0 (ops@example.net)",
    MAIL_ENABLED: "false",
    DELIVERY_ENABLED: "false",
  };

  assert.doesNotThrow(() => validateRuntimeConfig(production));
  assert.throws(
    () => validateRuntimeConfig({ ...production, PUBLIC_APP_URL: "https://tagride.example/path" }),
    /PUBLIC_APP_URL must be one explicit HTTPS origin without a path/
  );
  assert.throws(
    () => validateRuntimeConfig({ ...production, MAIL_ENABLED: "yes" }),
    /MAIL_ENABLED must be either true or false/
  );
  assert.throws(
    () => validateRuntimeConfig({ ...production, DELIVERY_ENABLED: "false", MAIL_ENABLED: "true" }),
    /MAIL_HOST, MAIL_USER, and MAIL_PASS must be configured when email is enabled/
  );
});

test("Disabled email and delivery routes return explicit 503 responses", async (t) => {
  const previous = {
    MAIL_ENABLED: process.env.MAIL_ENABLED,
    DELIVERY_ENABLED: process.env.DELIVERY_ENABLED,
  };
  process.env.MAIL_ENABLED = "false";
  process.env.DELIVERY_ENABLED = "false";

  const app = express();
  app.use(express.json());
  app.use("/mail", require("../routes/mail.routes"));
  app.use("/delivery", require("../routes/delivery.routes"));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  const mailResponse = await fetch(`${base}/mail/user/reset-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "rider@example.net" }),
  });
  const mailBody = await mailResponse.json();
  assert.equal(mailResponse.status, 503);
  assert.equal(mailBody.error.code, "MAIL_DISABLED");

  const deliveryResponse = await fetch(`${base}/delivery/mine`);
  const deliveryBody = await deliveryResponse.json();
  assert.equal(deliveryResponse.status, 503);
  assert.equal(deliveryBody.error.code, "DELIVERY_DISABLED");

  const { sendMail } = require("../services/mail.service");
  await assert.rejects(
    sendMail("rider@example.net", "Test", "<p>Test</p>"),
    (error) => error.code === "MAIL_DISABLED" && error.status === 503
  );
});
