const { isRedisEnabled, isRedisReady } = require("../config/redis");
const { checkPostgres } = require("../config/postgres");

const requests = new Map();
let durationMsSum = 0;
let durationCount = 0;

function escapeLabel(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function recordRequest(method, route, statusCode, durationMs) {
  const key = `${method}|${route}|${statusCode}`;
  requests.set(key, (requests.get(key) || 0) + 1);
  durationMsSum += durationMs;
  durationCount += 1;
}

async function renderPrometheus() {
  const lines = [
    "# HELP tagride_http_requests_total HTTP requests handled, by route and status.",
    "# TYPE tagride_http_requests_total counter",
  ];

  for (const [key, count] of requests) {
    const [method, route, status] = key.split("|");
    lines.push(
      `tagride_http_requests_total{method="${escapeLabel(method)}",route="${escapeLabel(
        route
      )}",status="${escapeLabel(status)}"} ${count}`
    );
  }

  const memory = process.memoryUsage();
  let postgresConnected = 0;
  try {
    postgresConnected = (await checkPostgres()) ? 1 : 0;
  } catch (error) {
    console.error("PostgreSQL metrics check failed:", error.message);
  }

  lines.push(
    "# HELP tagride_http_request_duration_seconds Total request time in seconds.",
    "# TYPE tagride_http_request_duration_seconds summary",
    `tagride_http_request_duration_seconds_sum ${(durationMsSum / 1000).toFixed(6)}`,
    `tagride_http_request_duration_seconds_count ${durationCount}`,
    "# HELP tagride_process_uptime_seconds Process uptime in seconds.",
    "# TYPE tagride_process_uptime_seconds gauge",
    `tagride_process_uptime_seconds ${process.uptime().toFixed(3)}`,
    "# HELP tagride_process_resident_memory_bytes Resident memory size in bytes.",
    "# TYPE tagride_process_resident_memory_bytes gauge",
    `tagride_process_resident_memory_bytes ${memory.rss}`,
    "# HELP tagride_postgres_connected Whether PostgreSQL is connected (1) or not (0).",
    "# TYPE tagride_postgres_connected gauge",
    `tagride_postgres_connected ${postgresConnected}`,
    "# HELP tagride_redis_enabled Whether REDIS_URL is configured (1) or not (0).",
    "# TYPE tagride_redis_enabled gauge",
    `tagride_redis_enabled ${isRedisEnabled() ? 1 : 0}`,
    "# HELP tagride_redis_ready Whether Redis is connected and ready (1) or not (0).",
    "# TYPE tagride_redis_ready gauge",
    `tagride_redis_ready ${isRedisReady() ? 1 : 0}`
  );

  return `${lines.join("\n")}\n`;
}

module.exports = { recordRequest, renderPrometheus };
