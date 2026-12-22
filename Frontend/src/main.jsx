import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

import UserContext from "./contexts/UserContext.jsx";
import DriverContext from "./contexts/DriverContext.jsx";
import SocketContext from "./contexts/SocketContext.jsx";
import axios from "axios";

axios.defaults.headers.common["Authorization"] = "";
axios.interceptors.request.use((config) => {
  const requestPath = new URL(config.url || "", window.location.origin).pathname;
  const isOfficeRequest = /^\/(?:v1\/)?office(?:\/|$)/.test(requestPath);
  const token = isOfficeRequest
    ? sessionStorage.getItem("officeToken")
    : localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  } else {
    delete config.headers.Authorization;
  }
  return config;
});

axios.interceptors.response.use(
  (response) => {
    if (
      response.data &&
      typeof response.data === "object" &&
      response.data.success === true &&
      response.data.data !== undefined
    ) {
      if (Array.isArray(response.data.data)) {
        const arr = response.data.data.slice();
        arr.success = true;
        arr.data = response.data.data;
        response.data = arr;
      } else if (typeof response.data.data === "object" && response.data.data !== null) {
        Object.assign(response.data, response.data.data);
      }
    }
    return response;
  },
  (error) => {
    if (
      error.response?.data?.error?.message &&
      !error.response.data.message
    ) {
      error.response.data.message = error.response.data.error.message;
    }
    return Promise.reject(error);
  }
);

createRoot(document.getElementById("root")).render(
  // <StrictMode>
    <SocketContext>
      <UserContext>
        <DriverContext>
          <App />
        </DriverContext>
      </UserContext>
    </SocketContext>
  // </StrictMode>
);
