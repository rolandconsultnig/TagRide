import http from "k6/http";
import { check, sleep } from "k6";

// 30-minute soak with a steady 50 VUs; watch for latency creep, 5xx drift and
// memory growth on the API container.
const BASE_URL = __ENV.BASE_URL || "http://localhost:3035";

export const options = {
  scenarios: {
    soak: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || 50),
      duration: __ENV.DURATION || "30m",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<750", "p(99)<1500"],
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { "health is 200": (r) => r.status === 200 });

  const ready = http.get(`${BASE_URL}/ready`);
  check(ready, { "ready is 200 or degraded 200": (r) => r.status === 200 });

  sleep(1);
}
