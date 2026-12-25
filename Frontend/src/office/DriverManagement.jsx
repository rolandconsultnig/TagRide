import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, FileCheck2, Search, ShieldBan, XCircle } from "lucide-react";
import { EmptyState, InlineNotice, SectionHeader, StatusBadge } from "./shared";
import { useOfficeSocket } from "./useOfficeSocket";
import { formatNaira, hasPermission, officeApi } from "./utils";

export default function DriverManagement({ staff }) {
  const canWrite = hasPermission(staff, "office:drivers:write");
  const canReview = hasPermission(staff, "office:drivers:review");
  const [drivers, setDrivers] = useState([]);
  const [search, setSearch] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDrivers = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${officeApi}/drivers`, {
        params: { category: "car", search, approvalStatus },
      });
      setDrivers(res.data.drivers || []);
    } catch (err) {
      if (!silent) setError(err.response?.data?.message || "Could not load car drivers.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, approvalStatus]);

  useOfficeSocket({
    onDriverStatus: () => loadDrivers({ silent: true }),
    onSync: () => loadDrivers({ silent: true }),
  });

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const act = async (id, payload, msg) => {
    setError("");
    setNotice("");
    try {
      await axios.patch(`${officeApi}/drivers/${id}`, payload);
      setNotice(msg);
      loadDrivers();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update driver.");
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        actions={
          canReview && (
            <Link
              className="flex h-10 items-center gap-2 rounded-lg bg-[#800000] px-3.5 text-sm font-semibold text-white hover:bg-[#5c0009]"
              to="/office/documents"
            >
              <FileCheck2 size={15} /> Document Verification Queue
            </Link>
          )
        }
        loading={loading}
        onRefresh={loadDrivers}
        subtitle="Car driver registration approval, NIN & vehicle document verification, online status, earnings, warnings, and suspension."
        title="Driver Management — Car"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-3 text-slate-400" size={16} />
          <input
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search driver name, email, phone, or plate number…"
            type="search"
            value={search}
          />
        </div>
        <select
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          onChange={(e) => setApprovalStatus(e.target.value)}
          value={approvalStatus}
        >
          <option value="all">All Approval Statuses</option>
          <option value="pending">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Driver & Vehicle</th>
              <th className="px-4 py-3">Verification</th>
              <th className="px-4 py-3">Performance & Wallet</th>
              <th className="px-4 py-3">Status</th>
              {canWrite && <th className="px-4 py-3">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {drivers.map((d) => (
              <tr className="hover:bg-slate-50" key={d.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{d.name}</p>
                  <p className="text-xs text-slate-500">{d.email} · {d.phone || "No phone"}</p>
                  <p className="text-xs text-slate-600">
                    Plate: <strong>{d.vehicle?.number || "Unassigned"}</strong> ·{" "}
                    {[d.vehicle?.color, d.vehicle?.make, d.vehicle?.model].filter(Boolean).join(" ") || d.vehicleType}
                    {" "}({d.vehicleType})
                  </p>
                </td>
                <td className="px-4 py-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500">Reg:</span> <StatusBadge status={d.approvalStatus} />
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500">Docs:</span> <StatusBadge status={d.documentStatus} />
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500">BG Check:</span> <StatusBadge status={d.backgroundCheckStatus} />
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <p className="font-semibold text-slate-900">{formatNaira(d.walletBalance)}</p>
                  <p className="text-slate-500">{d.completedRides} rides · ★ {Number(d.rating).toFixed(1)}</p>
                  <p className="text-slate-400">{d.warnings.length} warnings</p>
                </td>
                <td className="px-4 py-3 space-y-1">
                  <StatusBadge status={d.onlineStatus === "active" ? "online" : "offline"} />
                  {d.suspended && <div><StatusBadge status="suspended" /></div>}
                </td>
                {canWrite && (
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {d.approvalStatus !== "approved" && (
                        <button
                          className="flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                          onClick={() => act(d.id, { approvalStatus: "approved" }, `${d.name} approved.`)}
                          type="button"
                        >
                          <CheckCircle2 size={12} /> Approve
                        </button>
                      )}
                      {d.approvalStatus !== "rejected" && (
                        <button
                          className="flex items-center gap-1 rounded border border-red-300 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                          onClick={() => act(d.id, { approvalStatus: "rejected" }, `${d.name} rejected.`)}
                          type="button"
                        >
                          <XCircle size={12} /> Reject
                        </button>
                      )}
                      <button
                        className="flex items-center gap-1 rounded border border-amber-300 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                        onClick={() => {
                          const msg = window.prompt(`Enter warning message for ${d.name}:`);
                          if (msg?.trim()) act(d.id, { warningMessage: msg.trim() }, "Warning issued.");
                        }}
                        type="button"
                      >
                        <AlertTriangle size={12} /> Warn
                      </button>
                      <button
                        className="flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        onClick={() =>
                          act(
                            d.id,
                            { suspended: !d.suspended },
                            d.suspended ? `${d.name} reactivated.` : `${d.name} suspended.`
                          )
                        }
                        type="button"
                      >
                        <ShieldBan size={12} /> {d.suspended ? "Reactivate" : "Suspend"}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && drivers.length === 0 && (
          <div className="p-6"><EmptyState title="No car drivers match your filter" /></div>
        )}
      </div>
    </div>
  );
}
