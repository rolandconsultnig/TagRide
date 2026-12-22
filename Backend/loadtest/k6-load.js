import http from "k6/http";
import { check } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3035";
const RIDER_EMAIL = __ENV.RIDER_EMAIL;
const RIDER_PASSWORD = __ENV.RIDER_PASSWORD;
const HOLD = __ENV.HOLD || "5m";

export const options = {
  scenarios: {
    health: {
      executor: "ramping-vus",
      exec: "health",
      startVUs: 5,
      stages: [
        { duration: "2m", target: 100 },
        { duration: HOLD, target: 100 },
        { duration: "1m", target: 0 },
      ],
      gracefulRampDown: "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

export function setup() {
  if (!RIDER_EMAIL || !RIDER_PASSWORD) {
    return { token: null };
  }

  const response = http.post(
    `${BASE_URL}/user/login`,
    JSON.stringify({ email: RIDER_EMAIL, password: RIDER_PASSWORD }),
    { headers: { "Content-Type": "application/json" } }
  );
  check(response, { "login succeeded": (r) => r.status === 200 });
  return { token: response.status === 200 ? response.json("token") : null };
}

export function health(data) {
  const response = http.get(`${BASE_URL}/health`);
  check(response, {
    "health is 200": (r) => r.status === 200,
    "request id present": (r) => Boolean(r.headers["X-Request-Id"]),
  });
  if (data.token) {
    const profile = http.get(`${BASE_URL}/user/profile`, {
      headers: { Authorization: `Bearer ${data.token}` },
    });
    check(profile, { "profile is 200": (r) => r.status === 200 });
  }
  http.get(`${BASE_URL}/ready`);
}
