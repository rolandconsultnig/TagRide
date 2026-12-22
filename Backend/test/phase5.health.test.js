process.env.NODE_ENV = "test";

const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../app");

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function call(path, { method = "GET", headers = {} } = {}) {
  return fetch(`${baseUrl}${path}`, { method, headers });
}

test("Health: liveness responds 200 with uptime and request id", async () => {
  const response = await call("/health");
  assert.equal(response.status, 200);

  const body = await response.json();
  assert.equal(body.status, "ok");
  assert.equal(typeof body.uptimeSeconds, "number");
  assert.match(response.headers.get("x-request-id"), /^[A-Za-z0-9._-]{1,100}$/);
});

test("Health: client-supplied request ids are echoed only when safe", async () => {
  const safe = await call("/health", { headers: { "X-Request-Id": "smoke-123" } });
  assert.equal(safe.headers.get("x-request-id"), "smoke-123");

  const unsafe = await call("/health", {
    headers: { "X-Request-Id": "bad id with spaces<script>" },
  });
  assert.notEqual(unsafe.headers.get("x-request-id"), "bad id with spaces<script>");
  assert.match(unsafe.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
});

test("Ready: reports 503 until the database is connected", async () => {
  const response = await call("/ready");
  assert.equal(response.status, 503);

  const body = await response.json();
  assert.equal(body.status, "not_ready");
  assert.equal(body.checks.postgres, false);
});

test("Health: security headers are present", async () => {
  const response = await call("/health");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(
    response.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin"
  );
  assert.equal(response.headers.get("x-powered-by"), null);
});

test("Metrics: exposes Prometheus text and honours METRICS_TOKEN", async () => {
  await call("/health");

  const open = await call("/metrics");
  assert.equal(open.status, 200);
  const text = await open.text();
  assert.match(text, /# TYPE tagride_http_requests_total counter/);
  assert.match(text, /tagride_http_requests_total\{method="GET",route="\/health"/);
  assert.match(text, /tagride_postgres_connected 0/);
  assert.match(text, /tagride_redis_ready 0/);

  process.env.METRICS_TOKEN = "phase5-metrics-token";
  try {
    const blocked = await call("/metrics");
    assert.equal(blocked.status, 401);

    const allowed = await call("/metrics", {
      headers: { Authorization: "Bearer phase5-metrics-token" },
    });
    assert.equal(allowed.status, 200);
  } finally {
    delete process.env.METRICS_TOKEN;
  }
});
