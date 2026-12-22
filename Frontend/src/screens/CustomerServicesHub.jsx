import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Bike, LifeBuoy, Truck } from "lucide-react";
import { formatNaira } from "../office/utils";

const api = import.meta.env.VITE_SERVER_URL;

export default function CustomerServicesHub() {
  const [tab, setTab] = useState("delivery");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Bike delivery state
  const [deliveries, setDeliveries] = useState([]);
  const [delivForm, setDelivForm] = useState({
    pickup: "", destination: "", recipientName: "", recipientPhone: "",
    parcelDescription: "", weightKg: "2",
  });
  const [delivQuote, setDelivQuote] = useState(null);

  // Haulage state
  const [haulageBookings, setHaulageBookings] = useState([]);
  const [haulForm, setHaulForm] = useState({
    loadingPoint: "", offloadingPoint: "", cargoDescription: "",
    truckType: "3_tonne", weightTonnes: "2", distanceKm: "20", insured: true,
  });
  const [haulQuote, setHaulQuote] = useState(null);

  // Support & emergency contacts state
  const [tickets, setTickets] = useState([]);
  const [ticketForm, setTicketForm] = useState({ category: "other", subject: "", description: "" });
  const [contactForm, setContactForm] = useState({ name: "", phone: "", relationship: "Family" });

  const loadTabData = useCallback(async () => {
    setError("");
    try {
      if (tab === "delivery") {
        const res = await axios.get(`${api}/delivery/mine`);
        setDeliveries(res.data.deliveries || []);
      } else if (tab === "haulage") {
        const res = await axios.get(`${api}/haulage/bookings/mine`);
        setHaulageBookings(res.data.bookings || []);
      } else if (tab === "support") {
        const res = await axios.get(`${api}/support/tickets/mine`);
        setTickets(res.data.tickets || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Could not load data.");
    }
  }, [tab]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const quoteDelivery = async () => {
    setError("");
    try {
      const res = await axios.post(`${api}/delivery/quote`, {
        pickup: delivForm.pickup,
        destination: delivForm.destination,
        parcel: { weightKg: Number(delivForm.weightKg), description: delivForm.parcelDescription || "Parcel" },
      });
      setDelivQuote(res.data.quote);
    } catch (err) {
      setError(err.response?.data?.message || "Could not get parcel quote.");
    }
  };

  const bookDelivery = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(
        `${api}/delivery/create`,
        {
          pickup: delivForm.pickup,
          destination: delivForm.destination,
          recipient: { name: delivForm.recipientName, phone: delivForm.recipientPhone },
          parcel: { weightKg: Number(delivForm.weightKg), description: delivForm.parcelDescription },
          termsVersion: "2026-01",
          expectedFare: delivQuote?.fare || 1500,
        },
        { headers: { "Idempotency-Key": `web-${Date.now()}` } }
      );
      setNotice("Bike parcel delivery booked.");
      setDelivQuote(null);
      loadTabData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not book parcel delivery.");
    }
  };

  const quoteHaulage = async () => {
    setError("");
    try {
      const res = await axios.post(`${api}/haulage/quote`, {
        truckType: haulForm.truckType,
        weightTonnes: Number(haulForm.weightTonnes),
        distanceKm: Number(haulForm.distanceKm),
        insured: haulForm.insured,
      });
      setHaulQuote(res.data.quote);
    } catch (err) {
      setError(err.response?.data?.message || "Could not calculate haulage quote.");
    }
  };

  const bookHaulage = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${api}/haulage/bookings`, {
        ...haulForm,
        weightTonnes: Number(haulForm.weightTonnes),
        distanceKm: Number(haulForm.distanceKm),
      });
      setNotice("Haulage truck booking created with waybill.");
      setHaulQuote(null);
      loadTabData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create haulage booking.");
    }
  };

  const createTicket = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${api}/support/tickets`, ticketForm);
      setTicketForm({ category: "other", subject: "", description: "" });
      setNotice("Support ticket submitted.");
      loadTabData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit ticket.");
    }
  };

  const saveEmergencyContact = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.put(`${api}/user/emergency-contacts`, { emergencyContacts: [contactForm] });
      setNotice("Emergency contact saved for SOS & trip sharing.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not save emergency contact.");
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <Link className="inline-flex items-center gap-1 text-xs font-semibold text-[#800000]" to="/home">
              <ArrowLeft size={14} /> Back to Rides
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">TagRide Services & Support</h1>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${tab === "delivery" ? "bg-[#800000] text-white" : "bg-white ring-1 ring-slate-200"}`} onClick={() => setTab("delivery")} type="button">
            <Bike size={16} /> Send a Parcel
          </button>
          <button className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${tab === "haulage" ? "bg-[#800000] text-white" : "bg-white ring-1 ring-slate-200"}`} onClick={() => setTab("haulage")} type="button">
            <Truck size={16} /> Book Haulage
          </button>
          <button className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${tab === "support" ? "bg-[#800000] text-white" : "bg-white ring-1 ring-slate-200"}`} onClick={() => setTab("support")} type="button">
            <LifeBuoy size={16} /> Support & Safety
          </button>
        </div>

        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

        {tab === "delivery" && (
          <div className="space-y-4">
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={bookDelivery}>
              <h2 className="font-semibold text-slate-900">Book Bike Parcel Delivery</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDelivForm({ ...delivForm, pickup: e.target.value })} placeholder="Pickup address *" required value={delivForm.pickup} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDelivForm({ ...delivForm, destination: e.target.value })} placeholder="Drop-off address *" required value={delivForm.destination} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDelivForm({ ...delivForm, recipientName: e.target.value })} placeholder="Recipient name *" required value={delivForm.recipientName} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDelivForm({ ...delivForm, recipientPhone: e.target.value })} placeholder="Recipient phone *" required value={delivForm.recipientPhone} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDelivForm({ ...delivForm, parcelDescription: e.target.value })} placeholder="Parcel description *" required value={delivForm.parcelDescription} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" max={20} min={0.5} onChange={(e) => setDelivForm({ ...delivForm, weightKg: e.target.value })} placeholder="Weight (kg)" step="0.5" type="number" value={delivForm.weightKg} />
              </div>
              {delivQuote && <p className="text-sm font-semibold text-emerald-700">Estimated Fare: {formatNaira(delivQuote.fare)}</p>}
              <div className="flex gap-2">
                <button className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold" onClick={quoteDelivery} type="button">Get Quote</button>
                <button className="h-10 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">Book Bike Courier</button>
              </div>
            </form>
            <div className="space-y-2">
              {deliveries.map((d) => (
                <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 text-sm" key={d._id}>
                  <p className="font-semibold">{d.pickup} → {d.destination}</p>
                  <p className="text-xs text-slate-500">Status: {d.status} · {formatNaira(d.fare)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "haulage" && (
          <div className="space-y-4">
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={bookHaulage}>
              <h2 className="font-semibold text-slate-900">Book Commercial Haulage Truck</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setHaulForm({ ...haulForm, loadingPoint: e.target.value })} placeholder="Loading point *" required value={haulForm.loadingPoint} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setHaulForm({ ...haulForm, offloadingPoint: e.target.value })} placeholder="Offloading point *" required value={haulForm.offloadingPoint} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setHaulForm({ ...haulForm, cargoDescription: e.target.value })} placeholder="Cargo description *" required value={haulForm.cargoDescription} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setHaulForm({ ...haulForm, truckType: e.target.value })} value={haulForm.truckType}>
                  <option value="van">Cargo Van</option>
                  <option value="3_tonne">3-Tonne Truck</option>
                  <option value="5_tonne">5-Tonne Truck</option>
                  <option value="10_tonne">10-Tonne Truck</option>
                  <option value="30_tonne_flatbed">30-Tonne Flatbed</option>
                </select>
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setHaulForm({ ...haulForm, weightTonnes: e.target.value })} placeholder="Weight (tonnes)" step="0.5" type="number" value={haulForm.weightTonnes} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setHaulForm({ ...haulForm, distanceKm: e.target.value })} placeholder="Distance (km)" type="number" value={haulForm.distanceKm} />
              </div>
              {haulQuote && <p className="text-sm font-semibold text-emerald-700">Estimated Haulage Fare: {formatNaira(haulQuote.fareNgn)}</p>}
              <div className="flex gap-2">
                <button className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold" onClick={quoteHaulage} type="button">Estimate Fare</button>
                <button className="h-10 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">Book Truck & Generate Waybill</button>
              </div>
            </form>
            <div className="space-y-2">
              {haulageBookings.map((b) => (
                <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 text-sm" key={b.id}>
                  <p className="font-semibold">{b.waybill_number} · {b.loading_point} → {b.offloading_point}</p>
                  <p className="text-xs text-slate-500">{b.cargo_description} · {b.weight_tonnes}t · {formatNaira(b.fare_ngn)} · {b.status}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "support" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={createTicket}>
              <h2 className="font-semibold text-slate-900">Open Support Ticket</h2>
              <select className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })} value={ticketForm.category}>
                <option value="fare_dispute">Fare Dispute</option>
                <option value="lost_item">Lost & Found Item</option>
                <option value="safety">Safety Incident</option>
                <option value="cancellation">Cancellation</option>
                <option value="other">Other</option>
              </select>
              <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} placeholder="Subject *" required value={ticketForm.subject} />
              <textarea className="w-full rounded-lg border border-slate-300 p-3 text-sm" onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} placeholder="Describe your issue *" required rows={3} value={ticketForm.description} />
              <button className="h-10 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">Submit Ticket</button>
              <div className="pt-2 space-y-1.5">
                {tickets.map((t) => (
                  <div className="rounded bg-slate-50 p-2.5 text-xs" key={t._id || t.id}>
                    <strong>{t.subject}</strong> — {t.status}
                  </div>
                ))}
              </div>
            </form>

            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={saveEmergencyContact}>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                <AlertTriangle className="text-red-600" size={16} /> Emergency Contact (SOS & Trip Sharing)
              </h2>
              <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} placeholder="Contact Full Name *" required value={contactForm.name} />
              <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} placeholder="Contact Phone *" required value={contactForm.phone} />
              <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setContactForm({ ...contactForm, relationship: e.target.value })} placeholder="Relationship" value={contactForm.relationship} />
              <button className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white" type="submit">Save Emergency Contact</button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
