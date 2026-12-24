const DEFAULT_BASE_URL = "https://account.bulk-sms.ng/api/transactional/v2";
const DEFAULT_PROMOTIONAL_URL = "https://account.bulk-sms.ng/api/promotional";

function providerError(message, code = "SMS_DELIVERY_FAILED", status = 502) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

function providerStatusCode(payload) {
  const raw = payload?.statusCode ?? payload?.status_code ?? payload?.StatusCode;
  if (raw == null || raw === "") return "";
  return String(raw).trim();
}

function providerStatus(payload) {
  return String(payload?.status ?? payload?.Status ?? "").toLowerCase();
}

function redactedProviderMessage(payload) {
  return typeof payload?.message === "string"
    ? payload.message.replace(/\b\d{6,}\b/g, "[redacted]").slice(0, 300)
    : null;
}

function sleep(ms) {
  if (!ms || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function interpretProviderResult(response, payload) {
  const code = providerStatusCode(payload);
  const status = providerStatus(payload);
  const accepted = code === "600";
  if (code === "609") {
    throw providerError(
      "SMS verification could not be delivered immediately. Please try again shortly.",
      "SMS_DELIVERY_DEFERRED",
      503
    );
  }
  if (response.ok && accepted && (!status || status === "success")) {
    return {
      messageId: payload.messageid || payload.messageId || null,
    };
  }

  console.error(
    "SMS provider rejected message",
    JSON.stringify({
      httpStatus: response.status,
      providerStatus: payload?.status || null,
      providerCode: code || null,
      providerMessage: redactedProviderMessage(payload),
    })
  );

  const error = providerError("The SMS provider did not accept the message. Please try again shortly.");
  if (code === "601") {
    error.message = "SMS provider authentication failed";
    error.code = "SMS_PROVIDER_AUTH_FAILED";
    error.status = 503;
  } else if (code === "603" || code === "608") {
    error.message = "SMS verification is temporarily unavailable";
    error.code = "SMS_ROUTE_NOT_AUTHORIZED";
    error.status = 503;
  } else if (code === "604") {
    error.message = "SMS delivery is temporarily unavailable";
    error.code = "SMS_INSUFFICIENT_BALANCE";
    error.status = 503;
  } else if (code === "606") {
    error.message = "The SMS provider is temporarily unavailable. Please try again shortly.";
    error.code = "SMS_PROVIDER_UNAVAILABLE";
    error.status = 503;
  } else if (code === "607") {
    error.message = "The phone number could not be accepted for SMS verification";
    error.code = "SMS_RECIPIENT_REJECTED";
    error.status = 400;
  }
  error.providerCode = code;
  throw error;
}

async function postSms(url, body, timeoutMs) {
  let response;
  try {
    response = await fetch(`${url.replace(/\/+$/, "")}/send`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw providerError("The SMS provider could not be reached. Please try again shortly.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    console.error(
      "SMS provider returned a non-JSON response",
      JSON.stringify({ httpStatus: response.status })
    );
    throw providerError("The SMS provider returned an invalid response.");
  }
  return interpretProviderResult(response, payload);
}

function promotionalFallbackEnabled(baseUrl) {
  if (process.env.BULK_SMS_PROMOTIONAL_FALLBACK === "false") return false;
  return /transactional/i.test(baseUrl);
}

function isRetryableOnSameRoute(error) {
  return (
    error.code === "SMS_DELIVERY_FAILED" ||
    error.code === "SMS_PROVIDER_UNAVAILABLE"
  );
}

function shouldTryPromotionalFallback(error) {
  return (
    error.code === "SMS_ROUTE_NOT_AUTHORIZED" ||
    error.code === "SMS_PROVIDER_UNAVAILABLE" ||
    error.code === "SMS_DELIVERY_FAILED"
  );
}

async function sendTransactionalSms(recipient, message) {
  const email = process.env.BULK_SMS_EMAIL;
  const password = process.env.BULK_SMS_PASSWORD;
  const senderId = process.env.BULK_SMS_SENDER_ID || "TagRide";
  if (!email || !password) {
    throw providerError("SMS delivery is not configured", "SMS_NOT_CONFIGURED", 503);
  }

  const timeoutMs = Number(process.env.BULK_SMS_TIMEOUT_MS) || 15_000;
  const retryDelayMs =
    process.env.NODE_ENV === "test"
      ? 0
      : Number(process.env.BULK_SMS_RETRY_DELAY_MS ?? 900);
  const baseUrl = (process.env.BULK_SMS_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const request = {
    email,
    password,
    message,
    recipient,
    senderid: senderId,
  };

  let lastError;
  const maxPrimaryAttempts = 2;
  for (let attempt = 1; attempt <= maxPrimaryAttempts; attempt += 1) {
    try {
      return await postSms(baseUrl, request, timeoutMs);
    } catch (error) {
      lastError = error;
      if (attempt < maxPrimaryAttempts && isRetryableOnSameRoute(error)) {
        await sleep(retryDelayMs);
        continue;
      }
      break;
    }
  }

  if (!shouldTryPromotionalFallback(lastError) || !promotionalFallbackEnabled(baseUrl)) {
    throw lastError;
  }

  const promotionalUrl = (
    process.env.BULK_SMS_PROMOTIONAL_BASE_URL || DEFAULT_PROMOTIONAL_URL
  ).replace(/\/+$/, "");

  // Prefer DND corporate route (smsgateway "2") on Nigerian networks, then standard ("1").
  const gateways = process.env.BULK_SMS_DND_FALLBACK === "false" ? ["1"] : ["2", "1"];
  console.error("SMS transactional route unavailable; retrying promotional delivery");
  for (const smsgateway of gateways) {
    try {
      return await postSms(promotionalUrl, { ...request, smsgateway }, timeoutMs);
    } catch (fallbackError) {
      lastError = fallbackError;
      if (
        fallbackError.code === "SMS_PROVIDER_AUTH_FAILED" ||
        fallbackError.code === "SMS_INSUFFICIENT_BALANCE" ||
        fallbackError.code === "SMS_RECIPIENT_REJECTED"
      ) {
        throw fallbackError;
      }
    }
  }
  throw lastError;
}

module.exports = { sendTransactionalSms };
