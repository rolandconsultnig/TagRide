const moment = require("moment-timezone");
const { getPostgresPool } = require("../config/postgres");
const { createId } = require("../database/ids");

const dbStream = {
  write: (message) => {
    if (message.startsWith("OPTIONS")) return; // skip preflight logs

    const trimmed = message.trim();
    console.log(trimmed);

    // Only persist logs to DB if explicitly requested for debugging
    if (process.env.ENABLE_DB_LOGGING === "true") {
      const regex = /^(\w+)\s(.+?)\s(\d{3})\s([\d.]+)\sms\s-\s(.*)$/;
      const match = trimmed.match(regex);

      if (match) {
        const [, method, path, status, responseTime, contentLength] = match;
        const data = {
          method,
          url: trimmed,
          path,
          status: parseInt(status, 10),
          responseTime: parseFloat(responseTime),
          contentLength,
          formattedTimestamp: moment().tz("Asia/Kolkata").format("MMM DD hh:mm:ss A"),
        };
        getPostgresPool()
          .query(
            "INSERT INTO backend_logs (id, data) VALUES ($1, $2::jsonb)",
            [createId(), JSON.stringify(data)]
          )
          .catch((err) =>
            console.error("Failed to persist backend log:", err.message)
          );
      }
    }
  },
};

module.exports = dbStream;
