import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, PackageCheck, RotateCcw } from "lucide-react";
import { EmptyState, InlineNotice, SectionHeader, StatusBadge, TabBar } from "./shared";
import { formatDate, formatNaira, hasPermission, officeApi } from "./utils";

export default function BikeDeliveryManagement({ staff }) {
  const canWrite = hasPermission(staff, "office:bikes:write");
  const [tab, setTab] = useState("deliveries");
  const [couriers, setCouriers] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cRes, dRes] = await Promise.all([
        axios.get(`${officeApi}/drivers`, { params: { category: "bike" } }),
        axios.get(`${officeApi}/deliveries`, { params: { status: statusFilter } }),
      ]);
      setCouriers(cRes.data.drivers || []);
      setDeliveries(dRes.data.deliveries || []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load bike delivery data.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateCourier = async (id, payload, msg) => {
    setError("");
    setNotice("");
    try {
      await axios.patch(`${officeApi}/drivers/${id}`, payload);
      setNotice(msg);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update bike courier.");
    }
  };

  const updateDelivery = async (id, payload, msg) => {
    setError("");
    setNotice("");
    try {
      await axios.patch(`${officeApi}/deliveries/${id}`, payload);
      setNotice(msg);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update delivery.");
    }
  };

  const failedDeliveries = deliveries.filter(
    (d) => d.status === "failed" || d.supportStatus === "open"
  );

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadData}
        subtitle="Bike courier onboarding, delivery box verification, live delivery tracking, and failed delivery / return-to-sender management."
        title="Bike Delivery Management"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "deliveries", label: `Live & Delivery History (${deliveries.length})` },
          { key: "couriers", label: `Bike Couriers & Boxes (${couriers.length})` },
          { key: "rts", label: `Failed & Return-to-Sender (${failedDeliveries.length})` },
        ]}
      />

      {tab === "couriers" && (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Courier & Bike</th>
                <th className="px-4 py-3">Approval & Box Verification</th>
                <th className="px-4 py-3">Deliveries & Earnings</th>
                {canWrite && <th className="px-4 py-3">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {couriers.map((c) => (
                <tr className="hover:bg-slate-50" key={c.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.phone || c.email} · Plate: {c.vehicle?.number || "N/A"}</p>
                  </td>
                  <td className="px-4 py-3 space-y-1 text-xs">
                    <div>Courier: <StatusBadge status={c.deliveryApproved ? "approved" : c.approvalStatus} /></div>
                    <div>Delivery Box: <StatusBadge status={c.deliveryBoxStatus} /></div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-semibold">{formatNaira(c.walletBalance)}</p>
                    <p className="text-slate-500">{c.completedDeliveries} delivered · ★ {Number(c.rating).toFixed(1)}</p>
                  </td>
                  {canWrite && (
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          className="flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                          onClick={() =>
                            updateCourier(c.id, { approvalStatus: "approved", deliveryApproved: true }, `${c.name} approved for bike delivery.`)
                          }
                          type="button"
                        >
                          <CheckCircle2 size={12} /> Approve Courier
                        </button>
                        <button
                          className="flex items-center gap-1 rounded bg-sky-700 px-2 py-1 text-xs font-semibold text-white hover:bg-sky-800"
                          onClick={() =>
                            updateCourier(c.id, { deliveryBoxStatus: "approved" }, `Delivery box verified for ${c.name}.`)
                          }
                          type="button"
                        >
                          <PackageCheck size={12} /> Verify Box
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && couriers.length === 0 && <div className="p-6"><EmptyState title="No bike couriers registered yet" /></div>}
        </div>
      )}

      {tab === "deliveries" && (
        <div className="space-y-3">
          <select
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            onChange={(e) => setStatusFilter(e.target.value)}
            value={statusFilter}
          >
            <option value="all">All Delivery Statuses</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="picked_up">Picked Up</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Route & Parcel</th>
                  <th className="px-4 py-3">Sender & Courier</th>
                  <th className="px-4 py-3">Fare</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.map((d) => (
                  <tr className="hover:bg-slate-50" key={d.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{d.pickup} → {d.destination}</p>
                      <p className="text-xs text-slate-500">
                        {d.parcel?.category || "Parcel"} · {d.parcel?.weightKg || 1} kg · {formatDate(d.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p>Sender: {d.sender?.name || "N/A"}</p>
                      <p className="text-slate-500">Courier: {d.courier?.name || "Unassigned"}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatNaira(d.fare)}</td>
                    <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && deliveries.length === 0 && <div className="p-6"><EmptyState title="No deliveries found" /></div>}
          </div>
        </div>
      )}

      {tab === "rts" && (
        <div className="space-y-3">
          {failedDeliveries.length === 0 ? (
            <EmptyState detail="All failed deliveries and return-to-sender requests are clear." title="No failed deliveries" />
          ) : (
            failedDeliveries.map((d) => (
              <article className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-2" key={d.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{d.pickup} → {d.destination}</p>
                    <p className="text-xs text-slate-500">
                      Failure: {d.failureReason || "Delivery failed"} · RTS Status: <strong>{d.returnToSenderStatus}</strong>
                    </p>
                  </div>
                  <StatusBadge status={d.supportStatus} />
                </div>
                {canWrite && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      className="flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      onClick={() => updateDelivery(d.id, { returnToSenderStatus: "in_transit_to_sender" }, "Return-to-sender initiated.")}
                      type="button"
                    >
                      <RotateCcw size={13} /> Initiate Return to Sender
                    </button>
                    <button
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      onClick={() => updateDelivery(d.id, { returnToSenderStatus: "returned_to_sender", supportStatus: "resolved" }, "Marked returned and resolved.")}
                      type="button"
                    >
                      Mark Returned & Resolve
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
