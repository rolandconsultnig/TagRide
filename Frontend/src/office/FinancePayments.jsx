import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { EmptyState, InlineNotice, MetricCard, SectionHeader, StatusBadge, TabBar } from "./shared";
import { formatDate, formatLabel, formatNaira, hasPermission, officeApi } from "./utils";

export default function FinancePayments({ staff }) {
  const canWrite = hasPermission(staff, "office:finance:write");
  const [tab, setTab] = useState("overview");
  const [data, setData] = useState(null);
  const [txType, setTxType] = useState("all");
  const [method, setMethod] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    txType: "payout", bookingType: "ride", paymentMethod: "bank_transfer",
    amountNgn: "", status: "pending", notes: "",
  });

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${officeApi}/finance/summary`, { params: { txType, method } });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load financial data.");
    } finally {
      setLoading(false);
    }
  }, [txType, method]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const recordTx = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/finance/transactions`, form);
      setForm({ txType: "payout", bookingType: "ride", paymentMethod: "bank_transfer", amountNgn: "", status: "pending", notes: "" });
      setNotice("Financial transaction recorded in NGN.");
      loadFinance();
    } catch (err) {
      setError(err.response?.data?.message || "Could not record transaction.");
    }
  };

  const updateTx = async (id, status, msg) => {
    try {
      await axios.patch(`${officeApi}/finance/transactions/${id}`, { status });
      setNotice(msg);
      loadFinance();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update transaction.");
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadFinance}
        subtitle="All transactions in Naira (Card, Bank Transfer, USSD, Wallet, Cash), payouts, refunds, chargebacks, VAT (7.5%) & tax reports."
        title="Finance & Payments (NGN)"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      {data?.summary && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard detail={`Weekly: ${formatNaira(data.summary.weekly_gross)}`} label="Daily Revenue" value={formatNaira(data.summary.daily_gross)} />
          <MetricCard detail={`Commission earned: ${formatNaira(data.summary.total_commission)}`} label="Monthly Revenue" value={formatNaira(data.summary.monthly_gross)} />
          <MetricCard detail={`VAT rate: ${data.vatRatePercent}%`} label="VAT / Tax Accrued" value={formatNaira(data.summary.total_vat)} />
          <MetricCard alert={data.summary.pending_payouts_count > 0} detail={`${data.summary.pending_payouts_count} awaiting approval`} label="Pending Payouts" value={formatNaira(data.summary.pending_payouts_ngn)} />
        </section>
      )}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "overview", label: "All Transactions" },
          { key: "payouts", label: `Payouts, Refunds & Withdrawals (${data?.queue?.length || 0})` },
          { key: "tax", label: "Payment Channels & VAT Report" },
        ]}
      />

      {canWrite && (
        <form className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={recordTx}>
          <p className="text-sm font-semibold text-slate-900">Record Payout / Refund / Wallet Top-up / Payment</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setForm({ ...form, txType: e.target.value })} value={form.txType}>
              <option value="payout">Driver/Partner Payout</option>
              <option value="payment">Trip Payment</option>
              <option value="refund">Refund</option>
              <option value="chargeback">Chargeback</option>
              <option value="wallet_topup">Wallet Top-Up</option>
              <option value="wallet_withdrawal">Wallet Withdrawal</option>
            </select>
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setForm({ ...form, bookingType: e.target.value })} value={form.bookingType}>
              <option value="ride">Ride</option>
              <option value="bike">Bike Delivery</option>
              <option value="haulage">Haulage</option>
              <option value="wallet">Wallet</option>
            </select>
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} value={form.paymentMethod}>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="card">Card</option>
              <option value="ussd">USSD</option>
              <option value="wallet">Wallet</option>
              <option value="cash">Cash</option>
            </select>
            <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setForm({ ...form, amountNgn: e.target.value })} placeholder="Amount (NGN) *" required type="number" value={form.amountNgn} />
            <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Reference / Notes" value={form.notes} />
            <button className="flex h-10 items-center justify-center gap-1 rounded-lg bg-[#800000] px-3 text-sm font-semibold text-white hover:bg-[#5c0009]" type="submit">
              <Plus size={15} /> Record
            </button>
          </div>
        </form>
      )}

      {tab === "overview" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setTxType(e.target.value)} value={txType}>
              <option value="all">All Types</option>
              <option value="payment">Payments</option>
              <option value="payout">Payouts</option>
              <option value="refund">Refunds</option>
              <option value="chargeback">Chargebacks</option>
              <option value="wallet_topup">Wallet Top-ups</option>
              <option value="wallet_withdrawal">Withdrawals</option>
            </select>
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setMethod(e.target.value)} value={method}>
              <option value="all">All Payment Methods</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="ussd">USSD</option>
              <option value="wallet">Wallet</option>
              <option value="cash">Cash</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Type & Method</th>
                  <th className="px-4 py-3">Amount / Comm / VAT</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.transactions || []).map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-3"><p className="font-mono text-xs font-semibold">{tx.reference}</p><p className="text-xs text-slate-500">{tx.notes || formatLabel(tx.booking_type)}</p></td>
                    <td className="px-4 py-3 text-xs">{formatLabel(tx.tx_type)} · {formatLabel(tx.payment_method)}</td>
                    <td className="px-4 py-3 text-xs"><p className="font-bold">{formatNaira(tx.amount_ngn)}</p><p className="text-slate-500">Comm: {formatNaira(tx.commission_ngn)} · VAT: {formatNaira(tx.vat_ngn)}</p></td>
                    <td className="px-4 py-3"><StatusBadge status={tx.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(tx.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && (!data?.transactions || data.transactions.length === 0) && <div className="p-6"><EmptyState title="No transactions recorded yet" /></div>}
          </div>
        </div>
      )}

      {tab === "payouts" && (
        <div className="space-y-3">
          {(data?.queue || []).map((tx) => (
            <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200" key={tx.id}>
              <div>
                <p className="font-semibold text-slate-900">{formatLabel(tx.tx_type)} · {formatNaira(tx.amount_ngn)}</p>
                <p className="text-xs text-slate-500">{tx.reference} · {formatLabel(tx.payment_method)} · {tx.notes || "No note"}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={tx.status} />
                {canWrite && tx.status === "pending" && (
                  <>
                    <button className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => updateTx(tx.id, "completed", "Payout approved and marked paid.")} type="button">Approve & Pay</button>
                    <button className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700" onClick={() => updateTx(tx.id, "rejected", "Request rejected.")} type="button">Reject</button>
                  </>
                )}
              </div>
            </article>
          ))}
          {(!data?.queue || data.queue.length === 0) && <EmptyState title="No pending payouts or refund requests" />}
        </div>
      )}

      {tab === "tax" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h3 className="font-semibold text-slate-900">Revenue by Payment Method</h3>
            <div className="mt-3 space-y-2">
              {(data?.byMethod || []).map((m) => (
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm" key={m.payment_method}>
                  <span>{formatLabel(m.payment_method)} ({m.count} tx)</span>
                  <strong>{formatNaira(m.total_ngn)}</strong>
                </div>
              ))}
              {(!data?.byMethod || data.byMethod.length === 0) && <p className="text-sm text-slate-500">No completed channel data yet.</p>}
            </div>
          </section>
          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-2 text-sm">
            <h3 className="font-semibold text-slate-900">Nigeria VAT & Tax Summary</h3>
            <p className="text-slate-600">Standard VAT Rate: <strong>7.5%</strong> applied on platform commission.</p>
            <p>Total Platform Commission: <strong>{formatNaira(data?.summary?.total_commission)}</strong></p>
            <p>Accrued VAT Payable (FIRS): <strong>{formatNaira(data?.summary?.total_vat)}</strong></p>
            <p>Total Refunds & Chargebacks: <strong>{formatNaira(data?.summary?.total_refunds)}</strong></p>
          </section>
        </div>
      )}
    </div>
  );
}
