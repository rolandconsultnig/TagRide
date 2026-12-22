/**
 * Uniform API Response Utilities
 *
 * Success envelope:
 * {
 *   "success": true,
 *   "data": { ... }
 * }
 *
 * Error envelope:
 * {
 *   "success": false,
 *   "error": {
 *     "code": "ERROR_CODE",
 *     "message": "Error description",
 *     "details": [...]
 *   }
 * }
 */

function sendSuccess(res, data = {}, statusCode = 200, message = null) {
  const payload = {
    success: true,
    data: data !== null && data !== undefined ? data : {},
  };

  if (message) {
    payload.message = message;
  }

  // Preserve backwards-compatibility for existing clients and tests
  // that read fields directly from response.body (e.g. body.token, body.user, body.status)
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const plain = typeof data.toObject === "function" ? data.toObject() : data;
    for (const [key, value] of Object.entries(plain)) {
      if (payload[key] === undefined) {
        payload[key] = value;
      }
    }
  }

  return res.status(statusCode).json(payload);
}

function sendError(res, message = "An error occurred", statusCode = 400, code = "BAD_REQUEST", details = null) {
  const payload = {
    success: false,
    error: {
      code,
      message,
    },
    message, // Backwards-compatible top-level message
  };

  if (details !== null && details !== undefined) {
    payload.error.details = details;
    payload.errors = details; // Backwards-compatible express-validator errors array
  }

  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
  sendError,
};
