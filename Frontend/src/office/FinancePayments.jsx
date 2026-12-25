import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { EmptyState, InlineNotice, MetricCard, SectionHeader, StatusBadge, TabBar } from "./shared";
import { useOfficeSocket } from "./useOfficeSocket";
import { formatDate, formatLabel, formatNaira, hasPermission, officeApi } from "./utils";

export default function FinancePayments({ staff }) {
  const canWrite = hasPermission(staff, "office:finance:write");
  const [tab, setTab] = useState("daily_passes");
  const [data, setData] = useState(null);
  const [passReport, setPassReport] = useState(null);
  const [payLaterApps, setPayLaterApps] = useState([]);
  const [ghixLoans, setGhixLoans] = useState([]);
  const [welfareData, setWelfareData] = useState(null);
  const [grantForm, setGrantForm] = useState({ driverId: "", serviceType: "ride", note: "Referral / Promo Free Daily Pass (₦6,000 value)" });
  const [txType, setTxType] = useState("all");
  const [method, setMethod] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    txType: "payout", bookingType: "ride", paymentMethod: "bank_transfer",
    amountNgn: "", status: "pending", notes: "",
  });

  const loadFinance = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [res, dpRes, plRes, ghixRes, welRes] = await Promise.all([
        axios.get(`${officeApi}/finance/summary`, { params: { txType, method } }),
        axios.get(`${officeApi}/finance/daily-passes`).catch(() => null),
        axios.get(`${officeApi}/pay-later/applications`).catch(() => null),
        axios.get(`${officeApi}/ghix/loans`).catch(() => null),
        axios.get(`${officeApi}/welfare/overview`).catch(() => null),
      ]);
      setData(res.data);
      if (dpRes?.data) setPassReport(dpRes.data);
      if (plRes?.data?.applications) setPayLaterApps(plRes.data.applications);
      if (ghixRes?.data?.loans) setGhixLoans(ghixRes.data.loans);
      if (welRes?.data) setWelfareData(welRes.data);
    } catch (err) {
      if (!silent) setError(err.response?.data?.message || "Could not load financial data.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [txType, method]);

  useOfficeSocket({
    onSync: () => loadFinance({ silent: true }),
  });

  const reviewPayLater = async (id, decision) => {
    setError("");
    setNotice("");
    const creditLimit = decision === "approved"
      ? window.prompt("Optional approved credit limit in NGN (leave blank for automatic 30% of salary):", "")
      : "";
    const reviewNote = decision === "rejected"
      ? window.prompt("Reason for rejection:", "Could not verify workplace details")
      : "";
    try {
      await axios.post(`${officeApi}/pay-later/applications/${id}/review`, {
        decision,
        ...(creditLimit && Number(creditLimit) > 0 ? { creditLimitNgn: Number(creditLimit) } : {}),
        ...(reviewNote ? { reviewNote } : {}),
      });
      setNotice(`Pay-Later application ${decision} and synced to Rider app.`);
      loadFinance();
    } catch (err) {
      setError(err.response?.data?.message || "Could not review Pay-Later application.");
    }
  };

  const triggerGhixDefault = async (loanId) => {
    if (!window.confirm("Mark this GHIX loan as defaulted and split the remaining balance equally across the 5 guarantors?")) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/ghix/loans/${loanId}/default`);
      setNotice("GHIX loan marked defaulted and remaining balance split across all 5 guarantors.");
      loadFinance();
    } catch (err) {
      setError(err.response?.data?.message || "Could not trigger GHIX default split.");
    }
  };

  const grantPromoPass = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/finance/daily-passes/grant`, grantForm);
      setGrantForm({ driverId: "", serviceType: "ride", note: "Referral / Promo Free Daily Pass (₦6,000 value)" });
      setNotice("Promo / Free Daily Pass granted to driver.");
      loadFinance();
    } catch (err) {
      setError(err.response?.data?.message || "Could not grant promo pass.");
    }
  };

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
        subtitle="Fixed ₦6,000 Daily Pass sales (0% trip commission), paid active drivers, promo passes, wallet top-ups, payouts & VAT reports."
        title="Finance & Daily Pass Revenue (NGN)"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      {passReport?.summary && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard detail={`Monthly Pass Sales: ${formatNaira(passReport.summary.monthlySalesNgn)}`} label="Daily Pass Sales Today" value={formatNaira(passReport.summary.todaySalesNgn)} />
          <MetricCard detail={`Free / Promo Passes Today: ${passReport.summary.freePromoToday}`} label="Paid Active Drivers Today" value={passReport.summary.paidDriversToday} />
          <MetricCard alert={passReport.summary.onlineWithoutPass > 0} detail="Target: 0 unpaid online drivers" label="Online Without Pass" value={passReport.summary.onlineWithoutPass} />
          <MetricCard detail={`Pending Payouts: ${data?.summary?.pending_payouts_count || 0}`} label="Pending Payouts" value={formatNaira(data?.summary?.pending_payouts_ngn || 0)} />
        </section>
      )}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "daily_passes", label: `Daily Passes (${passReport?.recentPasses?.length || 0})` },
          { key: "pay_later", label: `Pay-Later (${payLaterApps.length})` },
          { key: "ghix", label: `GHIX Car Parts (${ghixLoans.length})` },
          { key: "welfare", label: `HMO & Insurance (${(welfareData?.summary?.activeHmoCount || 0) + (welfareData?.summary?.activeInsuranceCount || 0)})` },
          { key: "overview", label: "All Transactions" },
          { key: "payouts", label: `Payouts & Refunds (${data?.queue?.length || 0})` },
          { key: "tax", label: "Channels & VAT" },
        ]}
      />

      {tab === "daily_passes" && (
        <div className="space-y-4">
          {canWrite && (
            <form className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={grantPromoPass}>
              <p className="text-sm font-semibold text-slate-900">Issue Free / Referral Promo Daily Pass</p>
              <div className="grid gap-3 sm:grid-cols-4">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setGrantForm({ ...grantForm, driverId: e.target.value })} placeholder="Driver ID *" required value={grantForm.driverId} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setGrantForm({ ...grantForm, serviceType: e.target.value })} value={grantForm.serviceType}>
                  <option value="ride">Ride (Car)</option>
                  <option value="bike">Bike Delivery</option>
                  <option value="haulage">Haulage</option>
                </select>
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setGrantForm({ ...grantForm, note: e.target.value })} placeholder="Reason / Referral Note" value={grantForm.note} />
                <button className="h-10 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white hover:bg-[#5c0009]" type="submit">
                  Grant Promo Pass
                </button>
              </div>
            </form>
          )}
          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount (₦)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(passReport?.recentPasses || []).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900">{p.driverName}</p>
                      <p className="text-[11px] text-slate-500">{p.driverEmail}</p>
                    </td>
                    <td className="px-4 py-2.5 uppercase">{p.serviceType}</td>
                    <td className="px-4 py-2.5">{p.isFreeTrial ? "1st Day Free Trial" : formatLabel(p.paymentMethod)}</td>
                    <td className="px-4 py-2.5 font-bold">{formatNaira(p.amountNgn)}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-2.5">{formatDate(p.expiresAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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

      {tab === "pay_later" && (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Rider & Workplace</th>
                <th className="px-4 py-3">Role & Staff ID</th>
                <th className="px-4 py-3">Salary / Credit Limit</th>
                <th className="px-4 py-3">Used Balance</th>
                <th className="px-4 py-3">Status</th>
                {canWrite && <th className="px-4 py-3">Verification</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payLaterApps.map((app) => (
                <tr key={app.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-slate-900">{app.riderName || app.riderEmail || "Rider"}</p>
                    <p className="text-slate-600">{app.employerName} · {app.workEmail}</p>
                    <p className="text-[11px] text-slate-400">{app.workPhone} · {app.employerAddress}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-800">{app.jobTitle}</p>
                    <p className="text-slate-500">ID: {app.staffIdNumber}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p>Salary: <strong>{formatNaira(app.monthlySalaryNgn)}</strong></p>
                    <p className="text-emerald-700">Limit: <strong>{formatNaira(app.creditLimitNgn)}</strong></p>
                  </td>
                  <td className="px-4 py-2.5 font-bold">{formatNaira(app.usedBalanceNgn)}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={app.status} /></td>
                  {canWrite && (
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {app.status !== "approved" && (
                          <button
                            className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                            onClick={() => reviewPayLater(app.id, "approved")}
                            type="button"
                          >
                            Approve
                          </button>
                        )}
                        {app.status !== "rejected" && (
                          <button
                            className="rounded border border-red-300 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                            onClick={() => reviewPayLater(app.id, "rejected")}
                            type="button"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {payLaterApps.length === 0 && <div className="p-6"><EmptyState title="No Ride-Now-Pay-Later applications yet" /></div>}
        </div>
      )}

      {tab === "ghix" && (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Driver & Car Part</th>
                <th className="px-4 py-3">Tenor & Rate</th>
                <th className="px-4 py-3">Paid / Total</th>
                <th className="px-4 py-3">5 Guarantors</th>
                <th className="px-4 py-3">Status</th>
                {canWrite && <th className="px-4 py-3">Recovery</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ghixLoans.map((loan) => (
                <tr key={loan.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-slate-900">{loan.driverName || "Driver"}</p>
                    <p className="text-slate-600">{loan.partName}</p>
                    <p className="text-[11px] text-slate-400">{formatDate(loan.createdAt)}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    {loan.tenorMonths} mo @ <strong>{loan.interestRate}%</strong>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-bold text-emerald-700">{formatNaira(loan.amountPaidNgn)} paid</p>
                    <p className="text-slate-500">of {formatNaira(loan.totalRepayableNgn)} (Bal: {formatNaira(loan.remainingBalanceNgn)})</p>
                  </td>
                  <td className="px-4 py-2.5">
                    {loan.acceptedGuarantorsCount}/{loan.requiredGuarantorsCount} accepted
                  </td>
                  <td className="px-4 py-2.5"><StatusBadge status={loan.status} /></td>
                  {canWrite && (
                    <td className="px-4 py-2.5">
                      {loan.status === "active" && loan.remainingBalanceNgn > 0 && (
                        <button
                          className="rounded border border-red-300 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                          onClick={() => triggerGhixDefault(loan.id)}
                          type="button"
                        >
                          Default → Split 5 Guarantors
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {ghixLoans.length === 0 && <div className="p-6"><EmptyState title="No GHIX car parts loans yet" /></div>}
        </div>
      )}

      {tab === "welfare" && (
        <div className="space-y-4">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Active Weekly HMO Drivers" value={welfareData?.summary?.activeHmoCount || 0} />
            <MetricCard label="Total HMO Contributions" value={formatNaira(welfareData?.summary?.totalHmoContributedNgn || 0)} />
            <MetricCard label="Active Car Insurance Policies" value={welfareData?.summary?.activeInsuranceCount || 0} />
            <MetricCard label="Total Insurance Collected" value={formatNaira(welfareData?.summary?.totalInsurancePaidNgn || 0)} />
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              <div className="border-b border-slate-200 px-4 py-3 font-semibold text-slate-900 text-sm">
                Driver Weekly HMO Enrollments ({welfareData?.hmoEnrollments?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {(welfareData?.hmoEnrollments || []).map((h) => (
                  <div className="flex items-center justify-between gap-2 px-4 py-3" key={h.id}>
                    <div>
                      <p className="font-semibold text-slate-900">{h.driverName} · {h.planName}</p>
                      <p className="text-slate-500">Policy {h.policyNumber} · {h.weeksPaid} wk(s) · {formatNaira(h.totalContributedNgn)}</p>
                    </div>
                    <StatusBadge status={h.status} />
                  </div>
                ))}
                {(!welfareData?.hmoEnrollments || welfareData.hmoEnrollments.length === 0) && (
                  <div className="p-5"><EmptyState title="No HMO enrollments yet" /></div>
                )}
              </div>
            </section>
            <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              <div className="border-b border-slate-200 px-4 py-3 font-semibold text-slate-900 text-sm">
                Driver Car Insurance Policies ({welfareData?.insurancePolicies?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {(welfareData?.insurancePolicies || []).map((ins) => (
                  <div className="flex items-center justify-between gap-2 px-4 py-3" key={ins.id}>
                    <div>
                      <p className="font-semibold text-slate-900">{ins.driverName} · {ins.planName}</p>
                      <p className="text-slate-500">Plate {ins.vehiclePlate} · {ins.policyNumber} · Paid {formatNaira(ins.totalPaidNgn)} / {formatNaira(ins.annualPremiumNgn)}</p>
                    </div>
                    <StatusBadge status={ins.status} />
                  </div>
                ))}
                {(!welfareData?.insurancePolicies || welfareData.insurancePolicies.length === 0) && (
                  <div className="p-5"><EmptyState title="No car insurance policies yet" /></div>
                )}
              </div>
            </section>
          </div>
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
