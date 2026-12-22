import { createContext, useEffect } from "react";
import { io } from "socket.io-client";
import { getToken, SESSION_EVENT } from "../utils/session";
import Console from "../utils/console";

export const SocketDataContext = createContext();

const socket = io(`${import.meta.env.VITE_SERVER_URL}`, {
  autoConnect: false,
  withCredentials: true,
});

function SocketContext({ children }) {
  useEffect(() => {
    const syncAuth = () => {
      const token = getToken();
      socket.auth = token ? { token } : {};

      if (token && !socket.connected) {
        socket.connect();
      }
      if (!token && socket.connected) {
        socket.disconnect();
      }
    };

    const onConnect = () => Console.log("Connected to server");
    const onDisconnect = () => Console.log("Disconnected from server");
    const onConnectError = (error) =>
      Console.error("Socket connection failed:", error.message);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    window.addEventListener(SESSION_EVENT, syncAuth);

    syncAuth();

    return () => {
      window.removeEventListener(SESSION_EVENT, syncAuth);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
    };
  }, []);

  return (
    <SocketDataContext.Provider value={{ socket }}>
      {children}
    </SocketDataContext.Provider>
  );
}

export default SocketContext;
