import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Search, ShieldBan, ShieldCheck, Wallet } from "lucide-react";
import { EmptyState, InlineNotice, SectionHeader, StatusBadge } from "./shared";
import { formatDate, formatNaira, hasPermission, officeApi } from "./utils";

export default function RiderManagement({ staff }) {
  const canWrite = hasPermission(staff, "office:riders:write");
  const [riders, setRiders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [walletDelta, setWalletDelta] = useState("");
  const [loyaltyDelta, setLoyaltyDelta] = useState("");

  const loadRiders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${officeApi}/riders`, { params: { search, status } });
      setRiders(res.data.riders || []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load riders.");
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  const loadDetail = async (id) => {
    setNotice("");
    try {
      const res = await axios.get(`${officeApi}/riders/${id}`);
      setSelected(res.data.rider);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load rider profile.");
    }
  };

  useEffect(() => {
    loadRiders();
  }, [loadRiders]);

  const updateRider = async (id, payload, msg) => {
    setError("");
    setNotice("");
    try {
      const res = await axios.patch(`${officeApi}/riders/${id}`, payload);
      setSelected(res.data.rider);
      setNotice(msg);
      loadRiders();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update rider.");
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadRiders}
        subtitle="View, search, suspend/reactivate rider accounts, wallet balances, referrals, loyalty points, and trip/support history."
        title="Rider & Customer Management"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-3 text-slate-400" size={16} />
          <input
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rider name, email, or phone…"
            type="search"
            value={search}
          />
        </div>
        <select
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          onChange={(e) => setStatus(e.target.value)}
          value={status}
        >
          <option value="all">All Riders</option>
          <option value="active">Active Only</option>
          <option value="suspended">Suspended Only</option>
        </select>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Rider</th>
                <th className="px-4 py-3">Wallet / Points</th>
                <th className="px-4 py-3">Trips</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {riders.map((r) => (
                <tr
                  className={`cursor-pointer transition hover:bg-slate-50 ${
                    selected?.id === r.id ? "bg-red-50/50" : ""
                  }`}
                  key={r.id}
                  onClick={() => loadDetail(r.id)}
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{r.name}</p>
                    <p className="text-xs text-slate-500">{r.email} · {r.phone || "No phone"}</p>
                    <p className="text-[11px] text-slate-400">Ref: {r.referralCode} · ★ {Number(r.rating).toFixed(1)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold">{formatNaira(r.walletBalance)}</p>
                    <p className="text-xs text-slate-500">{r.loyaltyPoints} pts</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {r.ridesCount} rides · {r.deliveriesCount} bikes<br />
                    {r.ticketsCount} tickets
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.suspended ? "suspended" : "active"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && riders.length === 0 && (
            <div className="p-6"><EmptyState title="No riders found" /></div>
          )}
        </div>

        <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          {!selected ? (
            <EmptyState detail="Click a rider row to inspect trip history, wallet, referrals, and support tickets." title="Select a rider" />
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">{selected.name}</h3>
                  <p className="text-sm text-slate-600">{selected.email} · {selected.phone || "No phone"}</p>
                  <p className="text-xs text-slate-500">Referral Code: <strong>{selected.referralCode}</strong> · Rating: ★ {Number(selected.rating).toFixed(1)}</p>
                </div>
                <StatusBadge status={selected.suspended ? "suspended" : "active"} />
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Wallet Balance</p>
                  <p className="text-lg font-bold">{formatNaira(selected.walletBalance)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Loyalty Points</p>
                  <p className="text-lg font-bold">{selected.loyaltyPoints} pts</p>
                </div>
              </div>

              {canWrite && (
                <div className="space-y-3 border-t border-slate-200 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white ${
                        selected.suspended ? "bg-emerald-700 hover:bg-emerald-800" : "bg-red-700 hover:bg-red-800"
                      }`}
                      onClick={() =>
                        updateRider(
                          selected.id,
                          { suspended: !selected.suspended, suspensionReason: "Suspended via Back Office" },
                          selected.suspended ? "Rider account reactivated." : "Rider account suspended."
                        )
                      }
                      type="button"
                    >
                      {selected.suspended ? <ShieldCheck size={14} /> : <ShieldBan size={14} />}
                      {selected.suspended ? "Reactivate Account" : "Suspend Account"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex gap-1">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-2 text-xs"
                        onChange={(e) => setWalletDelta(e.target.value)}
                        placeholder="Wallet ±NGN"
                        type="number"
                        value={walletDelta}
                      />
                      <button
                        className="flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white"
                        onClick={() => {
                          if (!walletDelta) return;
                          updateRider(selected.id, { walletDelta: Number(walletDelta) }, "Wallet balance updated.");
                          setWalletDelta("");
                        }}
                        type="button"
                      >
                        <Wallet size={13} /> Apply
                      </button>
                    </div>
                    <div className="flex gap-1">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-2 text-xs"
                        onChange={(e) => setLoyaltyDelta(e.target.value)}
                        placeholder="Loyalty ±pts"
                        type="number"
                        value={loyaltyDelta}
                      />
                      <button
                        className="h-9 rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white"
                        onClick={() => {
                          if (!loyaltyDelta) return;
                          updateRider(selected.id, { loyaltyDelta: Number(loyaltyDelta) }, "Loyalty points updated.");
                          setLoyaltyDelta("");
                        }}
                        type="button"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2 border-t border-slate-200 pt-3 text-xs">
                <p className="font-semibold uppercase text-slate-500">Recent Rides ({selected.rides.length})</p>
                {selected.rides.slice(0, 5).map((r) => (
                  <div className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5" key={r.id}>
                    <span className="truncate">{r.pickup} → {r.destination}</span>
                    <span className="ml-2 shrink-0 font-semibold">{formatNaira(r.fare)}</span>
                  </div>
                ))}
                <p className="pt-2 font-semibold uppercase text-slate-500">Support Tickets ({selected.tickets.length})</p>
                {selected.tickets.slice(0, 4).map((t) => (
                  <div className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5" key={t.id}>
                    <span className="truncate">{t.subject}</span>
                    <StatusBadge status={t.status} />
                  </div>
                ))}
                <p className="pt-1 text-[11px] text-slate-400">Joined {formatDate(selected.createdAt)}</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
