import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Flame, Plus } from "lucide-react";
import { EmptyState, InlineNotice, SectionHeader, StatusBadge, TabBar } from "./shared";
import { useOfficeSocket } from "./useOfficeSocket";
import { formatDate, formatLabel, formatNaira, hasPermission, officeApi } from "./utils";

export default function BookingManagement({ staff }) {
  const canWrite = hasPermission(staff, "office:bookings:write");
  const [tab, setTab] = useState("bookings");
  const [bookings, setBookings] = useState([]);
  const [onlineDrivers, setOnlineDrivers] = useState([]);
  const [surgeRules, setSurgeRules] = useState([]);
  const [serviceType, setServiceType] = useState("all");
  const [status, setStatus] = useState("all");
  const [scheduledOnly, setScheduledOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [surgeForm, setSurgeForm] = useState({ city: "Lagos", zoneName: "", serviceType: "ride", multiplier: "1.5", startHour: "7", endHour: "10", reason: "" });

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [bRes, sRes, dRes] = await Promise.all([
        axios.get(`${officeApi}/bookings`, { params: { serviceType, status, scheduledOnly } }),
        axios.get(`${officeApi}/surge`),
        axios.get(`${officeApi}/drivers`, { params: { category: "car", limit: 100 } }).catch(() => null),
      ]);
      setBookings(bRes.data.bookings || []);
      setSurgeRules(sRes.data.rules || []);
      if (dRes?.data?.drivers) {
        setOnlineDrivers(dRes.data.drivers);
      }
    } catch (err) {
      if (!silent) setError(err.response?.data?.message || "Could not load bookings.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [serviceType, status, scheduledOnly]);

  useOfficeSocket({
    onSync: () => loadData({ silent: true }),
    onDriverStatus: () => loadData({ silent: true }),
  });

  useEffect(() => {
    loadData();
    const timer = setInterval(() => loadData({ silent: true }), 12_000);
    return () => clearInterval(timer);
  }, [loadData]);

  const updateBooking = async (b, payload, msg) => {
    setError("");
    setNotice("");
    try {
      if (b.serviceType === "ride") {
        await axios.patch(`${officeApi}/bookings/rides/${b.id}`, payload);
      } else if (b.serviceType === "bike") {
        await axios.patch(`${officeApi}/deliveries/${b.id}`, payload);
      } else {
        await axios.patch(`${officeApi}/haulage/bookings/${b.id}`, payload);
      }
      setNotice(msg);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update booking.");
    }
  };

  const createSurge = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${officeApi}/surge`, surgeForm);
      setSurgeForm({ city: "Lagos", zoneName: "", serviceType: "ride", multiplier: "1.5", startHour: "7", endHour: "10", reason: "" });
      setNotice("Surge pricing rule added.");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create surge rule.");
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadData}
        subtitle="Manage all Ride, Bike Delivery, and Haulage bookings — manual assignment, fare adjustment, cancel/refund, scheduled trips, and surge pricing."
        title="Trip & Booking Management"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "bookings", label: `All Bookings (${bookings.length})` },
          { key: "surge", label: `Surge Pricing Control (${surgeRules.length})` },
        ]}
      />

      {tab === "bookings" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setServiceType(e.target.value)} value={serviceType}>
              <option value="all">All Services</option>
              <option value="ride">Passenger Rides</option>
              <option value="bike">Bike Delivery</option>
              <option value="haulage">Haulage</option>
            </select>
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setStatus(e.target.value)} value={status}>
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted / Assigned</option>
              <option value="ongoing">Ongoing / In Transit</option>
              <option value="completed">Completed</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input checked={scheduledOnly} onChange={(e) => setScheduledOnly(e.target.checked)} type="checkbox" />
              Scheduled trips only
            </label>
          </div>

          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Service & Route</th>
                  <th className="px-4 py-3">Customer & Assignee</th>
                  <th className="px-4 py-3">Fare</th>
                  <th className="px-4 py-3">Status</th>
                  {canWrite && <th className="px-4 py-3">Dispatch Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr className="hover:bg-slate-50" key={`${b.serviceType}-${b.id}`}>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-700">
                        {b.serviceType}
                      </span>
                      <p className="mt-1 font-semibold text-slate-900">{b.pickup} → {b.destination}</p>
                      <p className="text-xs text-slate-500">{formatDate(b.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium">{b.customerName} ({b.customerPhone || "N/A"})</p>
                      <p className="text-slate-500">Assigned: {b.assigneeName}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatNaira(b.fareNgn)}</td>
                    <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                    {canWrite && (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {b.serviceType === "ride" && b.status === "pending" && onlineDrivers.length > 0 && (
                            <select
                              className="h-7 rounded border border-emerald-400 bg-emerald-50 px-1.5 text-xs font-semibold text-emerald-900"
                              defaultValue=""
                              onChange={(e) => {
                                const driverId = e.target.value;
                                if (!driverId) return;
                                const picked = onlineDrivers.find((d) => String(d.id) === driverId);
                                updateBooking(
                                  b,
                                  { driverId, status: "accepted" },
                                  `Assigned ${picked?.name || "driver"} and pushed live to Rider & Driver apps.`
                                );
                                e.target.value = "";
                              }}
                            >
                              <option value="">Assign Driver…</option>
                              {onlineDrivers.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name} ({d.onlineStatus === "active" ? "Online" : "Offline"} · {d.vehicle?.number || "N/A"})
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold hover:bg-slate-100"
                            onClick={() => {
                              const newFare = window.prompt("Enter adjusted fare in NGN:", String(b.fareNgn));
                              if (newFare && Number(newFare) > 0) {
                                updateBooking(b, { fareNgn: Number(newFare), fare: Number(newFare), reason: "Manual fare adjustment" }, "Fare updated and synced to apps.");
                              }
                            }}
                            type="button"
                          >
                            Adjust Fare
                          </button>
                          {!["completed", "delivered", "cancelled"].includes(b.status) && (
                            <button
                              className="rounded border border-red-300 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                              onClick={() => updateBooking(b, { status: "cancelled", refunded: true, reason: "Cancelled & refunded by Operations" }, "Booking cancelled, refunded, and synced to apps.")}
                              type="button"
                            >
                              Cancel & Refund
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && bookings.length === 0 && <div className="p-6"><EmptyState title="No bookings match filters" /></div>}
          </div>
        </div>
      )}

      {tab === "surge" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={createSurge}>
              <h3 className="flex items-center gap-2 font-semibold text-slate-900">
                <Flame className="text-amber-600" size={17} /> Configure Area & Time Surge Rule
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setSurgeForm({ ...surgeForm, city: e.target.value })} placeholder="City" value={surgeForm.city} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm lg:col-span-2" onChange={(e) => setSurgeForm({ ...surgeForm, zoneName: e.target.value })} placeholder="Zone / Area (e.g. Victoria Island) *" required value={surgeForm.zoneName} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setSurgeForm({ ...surgeForm, serviceType: e.target.value })} value={surgeForm.serviceType}>
                  <option value="ride">Ride</option>
                  <option value="bike">Bike</option>
                  <option value="haulage">Haulage</option>
                  <option value="all">All Services</option>
                </select>
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setSurgeForm({ ...surgeForm, multiplier: e.target.value })} placeholder="Multiplier (1.5)" step="0.1" type="number" value={surgeForm.multiplier} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setSurgeForm({ ...surgeForm, reason: e.target.value })} placeholder="Reason (Peak / Rain)" value={surgeForm.reason} />
              </div>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white hover:bg-[#5c0009]" type="submit">
                <Plus size={15} /> Add Surge Rule
              </button>
            </form>
          )}

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {surgeRules.map((rule) => (
              <article className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-2" key={rule.id}>
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-900">{rule.zone_name} ({rule.city})</p>
                  <StatusBadge status={rule.active ? "active" : "paused"} />
                </div>
                <p className="text-sm text-slate-600">
                  <strong>{rule.multiplier}x</strong> · {formatLabel(rule.service_type)} · {rule.start_hour}:00–{rule.end_hour}:00
                </p>
                {rule.reason && <p className="text-xs text-slate-500">{rule.reason}</p>}
                {canWrite && (
                  <button
                    className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold hover:bg-slate-50"
                    onClick={async () => {
                      await axios.patch(`${officeApi}/surge/${rule.id}`, { active: !rule.active });
                      loadData();
                    }}
                    type="button"
                  >
                    {rule.active ? "Deactivate" : "Activate"}
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
