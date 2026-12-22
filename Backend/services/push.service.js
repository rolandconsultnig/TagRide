function isPushConfigured() {
  return Boolean(process.env.FCM_SERVER_KEY && process.env.FCM_SERVER_KEY.trim().length > 10);
}

async function sendPushNotification({ tokens = [], title, body, data = {} }) {
  const validTokens = [...new Set((tokens || []).filter((t) => typeof t === "string" && t.length >= 20))];
  if (validTokens.length === 0) {
    return { configured: isPushConfigured(), sent: 0, failed: 0 };
  }
  if (!isPushConfigured()) {
    return { configured: false, sent: 0, failed: 0, reason: "FCM_SERVER_KEY not configured" };
  }

  let sent = 0;
  let failed = 0;
  for (const token of validTokens) {
    try {
      const res = await fetch("https://fcm.googleapis.com/fcm/send", {
        method: "POST",
        headers: {
          Authorization: `key=${process.env.FCM_SERVER_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: token,
          priority: "high",
          android: { priority: "high" },
          notification: { title, body },
          data,
        }),
      });
      if (res.ok) sent += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { configured: true, sent, failed };
}

module.exports = {
  isPushConfigured,
  sendPushNotification,
};
