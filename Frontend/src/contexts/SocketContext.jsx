import { createContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { getToken, SESSION_EVENT } from "../utils/session";
import Console from "../utils/console";

export const SocketDataContext = createContext();

const socket = io(`${import.meta.env.VITE_SERVER_URL}`, {
  autoConnect: false,
  withCredentials: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1500,
  reconnectionDelayMax: 10000,
});

function SocketContext({ children }) {
  const [connected, setConnected] = useState(socket.connected);
  const activeTokenRef = useRef(null);

  useEffect(() => {
    const syncAuth = () => {
      const token = getToken();
      const tokenChanged = activeTokenRef.current !== token;
      activeTokenRef.current = token;
      socket.auth = token ? { token } : {};

      if (!token) {
        if (socket.connected) socket.disconnect();
        setConnected(false);
        return;
      }

      if (tokenChanged && socket.connected) {
        // Re-authenticate with the new user/driver token so events never stay
        // bound to a previous session's user room.
        socket.disconnect();
        socket.connect();
        return;
      }

      if (!socket.connected) {
        socket.connect();
      }
    };

    const onConnect = () => {
      setConnected(true);
      Console.log("Connected to server");
    };
    const onDisconnect = () => {
      setConnected(false);
      Console.log("Disconnected from server");
    };
    const onConnectError = (error) => {
      setConnected(false);
      Console.error("Socket connection failed:", error.message);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    window.addEventListener(SESSION_EVENT, syncAuth);
    window.addEventListener("storage", syncAuth);

    syncAuth();

    return () => {
      window.removeEventListener(SESSION_EVENT, syncAuth);
      window.removeEventListener("storage", syncAuth);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
    };
  }, []);

  return (
    <SocketDataContext.Provider value={{ socket, connected }}>
      {children}
    </SocketDataContext.Provider>
  );
}

export default SocketContext;
