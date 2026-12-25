import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

/**
 * Shared real-time Socket.IO connection for the TagRide Back Office.
 * Authenticates with the Back Office staff JWT (`role: "office"`) and joins
 * the `office:live` room so live Driver GPS pings, online/offline transitions,
 * Ride/Delivery lifecycle events, SOS alerts, Daily Pass, GHIX, HMO/Insurance,
 * and Pay-Later updates stream directly into Back Office screens.
 */
export function useOfficeSocket({
  onDriverLocation,
  onDriverStatus,
  onSync,
  onSos,
} = {}) {
  const [connected, setConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState(null);
  const handlersRef = useRef({ onDriverLocation, onDriverStatus, onSync, onSos });

  useEffect(() => {
    handlersRef.current = { onDriverLocation, onDriverStatus, onSync, onSos };
  }, [onDriverLocation, onDriverStatus, onSync, onSos]);

  useEffect(() => {
    const token = sessionStorage.getItem("officeToken");
    const serverUrl = import.meta.env.VITE_SERVER_URL || window.location.origin;
    if (!token) return undefined;

    const socket = io(serverUrl, {
      auth: { token, role: "office" },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1500,
      reconnectionAttempts: Infinity,
    });

    const markEvent = () => setLastEventAt(new Date().toISOString());

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));

    socket.on("office:driver-location", (payload) => {
      markEvent();
      handlersRef.current.onDriverLocation?.(payload);
    });
    socket.on("office:driver-status", (payload) => {
      markEvent();
      handlersRef.current.onDriverStatus?.(payload);
    });
    socket.on("office:sync", (payload) => {
      markEvent();
      handlersRef.current.onSync?.(payload);
    });
    socket.on("office:sos", (payload) => {
      markEvent();
      handlersRef.current.onSos?.(payload);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  return { connected, lastEventAt };
}

/**
 * Decodes a Google/OSRM encoded polyline string into [[lat, lng], ...] coordinates.
 */
export function decodePolyline(encoded) {
  if (!encoded || typeof encoded !== "string") return [];
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    const ptLat = lat / 1e5;
    const ptLng = lng / 1e5;
    if (Number.isFinite(ptLat) && Number.isFinite(ptLng)) {
      points.push([ptLat, ptLng]);
    }
  }
  return points;
}
