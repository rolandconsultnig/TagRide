import axios from "axios";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ShieldCheck } from "lucide-react";

export default function TripShareView() {
  const { token } = useParams();
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_SERVER_URL}/ride/share/${encodeURIComponent(token)}`)
      .then((res) => setTrip(res.data.trip))
      .catch((err) => setError(err.response?.data?.message || "Trip share link expired or invalid."));
  }, [token]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 space-y-4">
        <div className="flex items-center gap-2 text-[#800000]">
          <ShieldCheck size={22} />
          <h1 className="text-lg font-bold text-slate-900">TagRide Live Trip Share</h1>
        </div>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {trip && (
          <div className="space-y-2 text-sm text-slate-700">
            <p><strong>Status:</strong> {trip.status}</p>
            <p><strong>Pickup:</strong> {trip.pickup}</p>
            <p><strong>Destination:</strong> {trip.destination}</p>
            {trip.driver && (
              <p><strong>Driver:</strong> {trip.driver.name} ({trip.driver.vehicle?.number || "Plate pending"})</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
