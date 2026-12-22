const SESSION_EVENT = "session-changed";

const SESSION_KEYS = [
  "token",
  "userData",
  "messages",
  "rideDetails",
  "panelDetails",
  "showPanel",
  "showBtn",
];

export function getToken() {
  return localStorage.getItem("token");
}

export function getStoredUserData() {
  const raw = localStorage.getItem("userData");
  if (!raw) return null;

  const userData = JSON.parse(raw);
  if (userData?.type === "captain") {
    userData.type = "driver";
    localStorage.setItem("userData", JSON.stringify(userData));
  }
  return userData;
}

export function setToken(token) {
  localStorage.setItem("token", token);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function saveUserData(userData) {
  localStorage.setItem("userData", JSON.stringify(userData));
}

export function clearSession() {
  SESSION_KEYS.forEach((key) => localStorage.removeItem(key));
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export { SESSION_EVENT };
