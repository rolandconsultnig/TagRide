// Dependency-free load smoke test: keeps CONCURRENCY workers busy against
// /health for DURATION_MS and reports status counts plus latency percentiles.
// Usage: BASE_URL=http://localhost:3035 CONCURRENCY=25 DURATION_MS=10000 npm run load:smoke

const BASE_URL = process.env.BASE_URL || "http://localhost:3035";
const CONCURRENCY = Number(process.env.CONCURRENCY) || 25;
const DURATION_MS = Number(process.env.DURATION_MS) || 10000;

const latencies = [];
const statuses = new Map();
let networkErrors = 0;

function percentile(sorted, value) {
  if (!sorted.length) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((value / 100) * sorted.length) - 1);
  return sorted[index];
}

async function worker(deadline) {
  while (performance.now() < deadline) {
    const startedAt = performance.now();
    try {
      const response = await fetch(`${BASE_URL}/health`);
      await response.arrayBuffer();
      latencies.push(performance.now() - startedAt);
      statuses.set(response.status, (statuses.get(response.status) || 0) + 1);
    } catch {
      networkErrors += 1;
    }
  }
}

async function main() {
  console.log(
    `Load smoke: ${CONCURRENCY} workers for ${DURATION_MS} ms against ${BASE_URL}/health`
  );

  const startedAt = performance.now();
  const deadline = startedAt + DURATION_MS;
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(deadline)));
  const elapsedSeconds = (performance.now() - startedAt) / 1000;

  const sorted = latencies.slice().sort((a, b) => a - b);
  const total = latencies.length;
  const failed = [...statuses.entries()]
    .filter(([status]) => status < 200 || status >= 300)
    .reduce((sum, [, count]) => sum + count, 0);

  console.log(`requests: ${total} in ${elapsedSeconds.toFixed(2)}s (${(total / elapsedSeconds).toFixed(1)} rps)`);
  console.log(`statuses: ${JSON.stringify(Object.fromEntries(statuses))}`);
  console.log(
    `latency ms: p50=${percentile(sorted, 50).toFixed(1)} p95=${percentile(sorted, 95).toFixed(1)} p99=${percentile(sorted, 99).toFixed(1)}`
  );
  console.log(`network errors: ${networkErrors}`);

  if (!total || failed || networkErrors) {
    process.exitCode = 1;
  }
}

main();
