import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileCheck2, Landmark, ShieldCheck, Wallet, Wrench } from "lucide-react";
import { formatNaira } from "../office/utils";

const api = import.meta.env.VITE_SERVER_URL;

const GHIX_PLANS = [
  { tenorMonths: 1, interestRate: 5, label: "1 Month · 5% Interest" },
  { tenorMonths: 3, interestRate: 10, label: "3 Months · 10% Interest" },
  { tenorMonths: 6, interestRate: 15, label: "6 Months · 15% Interest" },
];

export default function DriverServicesHub() {
  const [wallet, setWallet] = useState(null);
  const [docs, setDocs] = useState(null);
  const [ghix, setGhix] = useState(null);
  const [welfare, setWelfare] = useState(null);
  const [hmoTier, setHmoTier] = useState("silver");
  const [insTier, setInsTier] = useState("third_party");
  const [insFreq, setInsFreq] = useState("weekly");
  const [insPlate, setInsPlate] = useState("");
  const [bankForm, setBankForm] = useState({ bankName: "", accountNumber: "", accountName: "" });
  const [docForm, setDocForm] = useState({ license: "", insurance: "", roadworthiness: "", profilePhoto: "" });
  const [ghixForm, setGhixForm] = useState({
    partName: "",
    partDetails: "",
    principalNgn: "50000",
    tenorMonths: 3,
    guarantors: ["", "", "", "", ""],
  });
  const [guarantorChecks, setGuarantorChecks] = useState({});
  const [repayAmounts, setRepayAmounts] = useState({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const authHeaders = () => {
    const token = localStorage.getItem("token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const loadData = useCallback(async () => {
    setError("");
    try {
      const headers = authHeaders();
      const [wRes, dRes, gRes, welRes] = await Promise.all([
        axios.get(`${api}/driver/wallet`, { headers }),
        axios.get(`${api}/driver/documents/status`, { headers }),
        axios.get(`${api}/driver/ghix`, { headers }).catch(() => ({ data: null })),
        axios.get(`${api}/driver/welfare`, { headers }).catch(() => ({ data: null })),
      ]);
      const wPayload = wRes.data?.data || wRes.data;
      const dPayload = dRes.data?.data || dRes.data;
      const gPayload = gRes.data?.data || gRes.data;
      const welPayload = welRes.data?.data || welRes.data;
      setWallet(wPayload?.wallet || wPayload);
      setDocs(dPayload?.documents || dPayload);
      if (gPayload?.ghix) setGhix(gPayload.ghix);
      if (welPayload?.welfare) {
        setWelfare(welPayload.welfare);
        if (welPayload.welfare.vehiclePlate && !insPlate) setInsPlate(welPayload.welfare.vehiclePlate);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || "Could not load driver hub.");
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const submitBank = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.patch(`${api}/driver/bank`, bankForm, { headers: authHeaders() });
      setNotice("Payout bank details updated.");
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || "Could not update bank details.");
    }
  };

  const submitDocs = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${api}/driver/documents`, docForm, { headers: authHeaders() });
      setNotice("Verification documents submitted for Back Office review.");
      loadData();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || "Could not submit documents.");
    }
  };

  const checkGuarantor = async (idx) => {
    const identifier = ghixForm.guarantors[idx]?.trim();
    if (!identifier) return;
    setError("");
    try {
      const res = await axios.get(`${api}/driver/ghix/check-guarantor`, {
        params: { identifier },
        headers: authHeaders(),
      });
      const payload = res.data?.data || res.data;
      setGuarantorChecks((prev) => ({ ...prev, [idx]: payload.guarantor }));
    } catch (err) {
      setError(err.response?.data?.error?.message || "Could not check guarantor.");
    }
  };

  const submitGhixRequest = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await axios.post(
        `${api}/driver/ghix/request`,
        {
          partName: ghixForm.partName.trim(),
          partDetails: ghixForm.partDetails.trim(),
          principalNgn: Number(ghixForm.principalNgn),
          tenorMonths: Number(ghixForm.tenorMonths),
          guarantorIdentifiers: ghixForm.guarantors.map((g) => g.trim()),
        },
        { headers: authHeaders() }
      );
      const payload = res.data?.data || res.data;
      if (payload?.ghix) setGhix(payload.ghix);
      setNotice("GHIX car parts request submitted! Waiting for your 5 guarantors to accept.");
      setGhixForm({ partName: "", partDetails: "", principalNgn: "50000", tenorMonths: 3, guarantors: ["", "", "", "", ""] });
      setGuarantorChecks({});
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || "Could not submit GHIX request.");
    }
  };

  const respondGuarantee = async (id, action) => {
    setError("");
    setNotice("");
    try {
      const res = await axios.post(`${api}/driver/ghix/guarantees/${id}/respond`, { action }, { headers: authHeaders() });
      const payload = res.data?.data || res.data;
      if (payload?.ghix) setGhix(payload.ghix);
      setNotice(action === "accept" ? "Guarantee accepted." : "Guarantee declined.");
    } catch (err) {
      setError(err.response?.data?.error?.message || "Could not respond to guarantee.");
    }
  };

  const repayLoan = async (loanId) => {
    const amountNgn = Number(repayAmounts[loanId] || 0);
    if (amountNgn < 500) return;
    setError("");
    setNotice("");
    try {
      const res = await axios.post(
        `${api}/driver/ghix/loans/${loanId}/repay`,
        { amountNgn, paymentMethod: "wallet" },
        { headers: authHeaders() }
      );
      const payload = res.data?.data || res.data;
      if (payload?.ghix) setGhix(payload.ghix);
      setNotice(`Paid ${formatNaira(amountNgn)} toward your GHIX balance.`);
      loadData();
    } catch (err) {
      setError(err.response?.data?.error?.message || "Could not process repayment.");
    }
  };

  const submitHmo = async () => {
    setError("");
    setNotice("");
    try {
      const res = await axios.post(`${api}/driver/welfare/hmo`, { planTier: hmoTier, payFirstWeek: true, paymentMethod: "wallet" }, { headers: authHeaders() });
      const payload = res.data?.data || res.data;
      if (payload?.welfare) setWelfare(payload.welfare);
      setNotice("Weekly HMO cover activated!");
      loadData();
    } catch (err) {
      setError(err.response?.data?.error?.message || "Could not enroll HMO.");
    }
  };

  const payHmoWeek = async (weeks = 1) => {
    setError("");
    setNotice("");
    try {
      const res = await axios.post(`${api}/driver/welfare/hmo/pay`, { weeks, paymentMethod: "wallet" }, { headers: authHeaders() });
      const payload = res.data?.data || res.data;
      if (payload?.welfare) setWelfare(payload.welfare);
      setNotice(`Paid ${weeks} week(s) HMO contribution!`);
      loadData();
    } catch (err) {
      setError(err.response?.data?.error?.message || "Could not pay weekly HMO.");
    }
  };

  const submitInsurance = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await axios.post(
        `${api}/driver/welfare/insurance`,
        { planTier: insTier, paymentFrequency: insFreq, vehiclePlate: insPlate, paymentMethod: "wallet" },
        { headers: authHeaders() }
      );
      const payload = res.data?.data || res.data;
      if (payload?.welfare) setWelfare(payload.welfare);
      setNotice("Car insurance payment recorded and policy activated!");
      loadData();
    } catch (err) {
      setError(err.response?.data?.error?.message || "Could not process car insurance.");
    }
  };

  const principalNum = Number(ghixForm.principalNgn) || 0;
  const activePlan = GHIX_PLANS.find((p) => p.tenorMonths === Number(ghixForm.tenorMonths)) || GHIX_PLANS[1];
  const interestAmt = Math.round((principalNum * activePlan.interestRate) / 100);
  const totalRepayable = principalNum + interestAmt;

  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <Link className="inline-flex items-center gap-1 text-xs font-semibold text-[#800000]" to="/driver/home">
            <ArrowLeft size={14} /> Back to Driver Home
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Driver Hub · GHIX Parts, Wallet, Bank & Verification</h1>
        </div>

        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

        <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <Wallet className="text-[#800000]" size={18} /> Driver Wallet Balance
          </h2>
          <p className="mt-2 text-3xl font-bold text-slate-900">{formatNaira(wallet?.balance || 0)}</p>
        </section>

        {/* Weekly HMO & Car Insurance */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3">
            <h2 className="text-base font-bold text-emerald-900">Weekly HMO Contribution Plans</h2>
            {welfare?.hmoEnrollment && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs space-y-2">
                <p className="font-bold text-emerald-950">
                  Active: {welfare.hmoEnrollment.planName} ({welfare.hmoEnrollment.policyNumber})
                </p>
                <p className="text-emerald-800">
                  {formatNaira(welfare.hmoEnrollment.weeklyAmountNgn)}/wk · {welfare.hmoEnrollment.weeksPaid} wk(s) paid
                </p>
                <button className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white" onClick={() => payHmoWeek(1)} type="button">
                  Pay 1 Week ({formatNaira(welfare.hmoEnrollment.weeklyAmountNgn)})
                </button>
              </div>
            )}
            <div className="space-y-1.5">
              {(welfare?.hmoPlans || []).map((p) => (
                <button
                  key={p.tier}
                  type="button"
                  onClick={() => setHmoTier(p.tier)}
                  className={`w-full rounded-lg border p-2.5 text-left text-xs ${
                    hmoTier === p.tier ? "border-[#800000] bg-rose-50" : "border-slate-200"
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span>{p.name}</span>
                    <span className="text-emerald-700">{formatNaira(p.weeklyAmountNgn)}/wk</span>
                  </div>
                  <p className="text-slate-600 mt-0.5">{p.coverageSummary}</p>
                </button>
              ))}
            </div>
            <button className="h-10 rounded-lg bg-[#800000] px-4 text-xs font-semibold text-white" onClick={submitHmo} type="button">
              Activate / Switch Weekly HMO Plan
            </button>
          </section>

          <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitInsurance}>
            <h2 className="text-base font-bold text-slate-900">Car Insurance Cover</h2>
            {welfare?.insurancePolicy && (
              <div className="rounded-lg bg-slate-900 text-white p-3 text-xs">
                <p className="font-bold text-amber-300">{welfare.insurancePolicy.policyNumber} · {welfare.insurancePolicy.planName}</p>
                <p>Plate: {welfare.insurancePolicy.vehiclePlate} · Paid {formatNaira(welfare.insurancePolicy.totalPaidNgn)} / {formatNaira(welfare.insurancePolicy.annualPremiumNgn)}</p>
              </div>
            )}
            <div className="space-y-1.5">
              {(welfare?.insurancePlans || []).map((p) => (
                <button
                  key={p.tier}
                  type="button"
                  onClick={() => setInsTier(p.tier)}
                  className={`w-full rounded-lg border p-2.5 text-left text-xs ${
                    insTier === p.tier ? "border-emerald-700 bg-emerald-50" : "border-slate-200"
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span>{p.name}</span>
                    <span className="text-[#800000]">{formatNaira(p.annualPremiumNgn)}/yr</span>
                  </div>
                  <p className="text-emerald-700 font-semibold">From {formatNaira(p.weeklyInstallmentNgn)}/wk · {formatNaira(p.monthlyInstallmentNgn)}/mo</p>
                  <p className="text-slate-600">{p.coverageSummary}</p>
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              {["weekly", "monthly", "annual"].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInsFreq(f)}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold capitalize ${
                    insFreq === f ? "border-[#800000] bg-[#800000] text-white" : "border-slate-300"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <input
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
              onChange={(e) => setInsPlate(e.target.value.toUpperCase())}
              placeholder="Vehicle Plate Number *"
              required
              value={insPlate}
            />
            <button className="h-10 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white" type="submit">
              Pay &amp; Activate Car Insurance
            </button>
          </form>
        </div>

        {/* GHIX Car Parts Financing */}
        <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Wrench className="text-[#800000]" size={18} /> GHIX · Car Parts Financing (Pay Little by Little)
              </h2>
              <p className="text-xs text-slate-600">
                1 Month (5%) · 3 Months (10%) · 6 Months (15%) · Requires 5 drivers with ≥ 3 months on TagRide & no outstanding loan.
              </p>
            </div>
          </div>

          <form className="space-y-3" onSubmit={submitGhixRequest}>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
                onChange={(e) => setGhixForm({ ...ghixForm, partName: e.target.value })}
                placeholder="Car Part (e.g. 4 Tyres, Battery, Brake Pads) *"
                required
                value={ghixForm.partName}
              />
              <input
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
                min={5000}
                onChange={(e) => setGhixForm({ ...ghixForm, principalNgn: e.target.value })}
                placeholder="Amount in Naira *"
                required
                type="number"
                value={ghixForm.principalNgn}
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {GHIX_PLANS.map((p) => (
                <button
                  className={`rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition ${
                    Number(ghixForm.tenorMonths) === p.tenorMonths
                      ? "border-[#800000] bg-[#800000] text-white"
                      : "border-slate-300 bg-slate-50 text-slate-800"
                  }`}
                  key={p.tenorMonths}
                  onClick={() => setGhixForm({ ...ghixForm, tenorMonths: p.tenorMonths })}
                  type="button"
                >
                  <p className="text-sm font-bold">{p.tenorMonths} Month{p.tenorMonths > 1 ? "s" : ""}</p>
                  <p className="opacity-85">{p.interestRate}% Interest</p>
                </button>
              ))}
            </div>

            {principalNum >= 5000 && (
              <div className="rounded-lg bg-[#240a0e] p-3 text-xs text-white flex flex-wrap justify-between gap-2">
                <span>Part: <strong>{formatNaira(principalNum)}</strong></span>
                <span>Interest ({activePlan.interestRate}%): <strong className="text-amber-300">+{formatNaira(interestAmt)}</strong></span>
                <span>Total Repayable: <strong className="text-emerald-300">{formatNaira(totalRepayable)}</strong></span>
              </div>
            )}

            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <ShieldCheck className="inline mr-1" size={14} />
              All 5 guarantors must have spent at least <strong>3 months (90 days)</strong> on TagRide and have <strong>no outstanding loan</strong>. If the borrower defaults, the remaining balance is split equally across all 5 guarantors.
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {ghixForm.guarantors.map((val, idx) => (
                <div className="space-y-1" key={idx}>
                  <div className="flex gap-1.5">
                    <input
                      className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                      onChange={(e) => {
                        const next = [...ghixForm.guarantors];
                        next[idx] = e.target.value;
                        setGhixForm({ ...ghixForm, guarantors: next });
                      }}
                      placeholder={`Guarantor #${idx + 1} Email or Phone *`}
                      required
                      value={val}
                    />
                    <button
                      className="rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:border-[#800000]"
                      onClick={() => checkGuarantor(idx)}
                      type="button"
                    >
                      Check
                    </button>
                  </div>
                  {guarantorChecks[idx] && (
                    <p className={`text-[11px] font-medium ${guarantorChecks[idx].eligible ? "text-emerald-700" : "text-red-600"}`}>
                      {guarantorChecks[idx].eligible
                        ? `✓ ${guarantorChecks[idx].driverName} (${guarantorChecks[idx].tenureDays}d, eligible)`
                        : `✕ ${guarantorChecks[idx].reason}`}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <button className="h-10 rounded-lg bg-[#800000] px-5 text-sm font-semibold text-white" type="submit">
              Submit GHIX Car Parts Request
            </button>
          </form>

          {ghix?.myLoans?.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-slate-900">My GHIX Car Parts Loans</h3>
              {ghix.myLoans.map((loan) => (
                <div className="rounded-lg border border-slate-200 p-3 text-xs space-y-2" key={loan.id}>
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{loan.partName} ({loan.tenorMonths}m @ {loan.interestRate}%)</span>
                    <span className="uppercase text-[#800000]">{loan.status.replace("_", " ")} ({loan.acceptedGuarantorsCount}/5)</span>
                  </div>
                  <p className="text-slate-600">
                    Paid {formatNaira(loan.amountPaidNgn)} of {formatNaira(loan.totalRepayableNgn)} · Remaining {formatNaira(loan.remainingBalanceNgn)}
                  </p>
                  {(loan.status === "active" || loan.status === "defaulted") && loan.remainingBalanceNgn > 0 && (
                    <div className="flex gap-2">
                      <input
                        className="h-9 w-36 rounded-lg border border-slate-300 px-2 text-xs"
                        onChange={(e) => setRepayAmounts({ ...repayAmounts, [loan.id]: e.target.value })}
                        placeholder="Pay amount (₦)"
                        type="number"
                        value={repayAmounts[loan.id] || ""}
                      />
                      <button
                        className="h-9 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white"
                        onClick={() => repayLoan(loan.id)}
                        type="button"
                      >
                        Pay Little by Little
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {ghix?.guaranteeRequests?.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-slate-900">Incoming Guarantee Requests</h3>
              {ghix.guaranteeRequests.map((req) => (
                <div className="rounded-lg border border-slate-200 p-3 text-xs space-y-2" key={req.id}>
                  <p className="font-bold text-slate-900">{req.borrowerName} requested {req.partName} ({formatNaira(req.totalRepayableNgn)})</p>
                  <p className="text-slate-600">Status: {req.status.toUpperCase()} · If defaulted, your 1/5 share is up to {formatNaira(req.estimatedShareIfDefaultNgn)}</p>
                  {req.status === "pending" && (
                    <div className="flex gap-2">
                      <button className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white" onClick={() => respondGuarantee(req.id, "accept")} type="button">Accept Guarantee</button>
                      <button className="rounded-lg border border-red-300 px-3 py-1.5 font-semibold text-red-700" onClick={() => respondGuarantee(req.id, "decline")} type="button">Decline</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitDocs}>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <FileCheck2 className="text-[#800000]" size={18} /> Verification Documents
            </h2>
            <p className="text-xs text-slate-500">Current status: {docs?.overallStatus || "pending"}</p>
            <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDocForm({ ...docForm, license: e.target.value })} placeholder="Driver's Licence URL / Reference" value={docForm.license} />
            <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDocForm({ ...docForm, insurance: e.target.value })} placeholder="Insurance URL / Reference" value={docForm.insurance} />
            <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDocForm({ ...docForm, roadworthiness: e.target.value })} placeholder="Roadworthiness URL / Reference" value={docForm.roadworthiness} />
            <button className="h-10 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">Submit Documents</button>
          </form>

          <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitBank}>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <Landmark className="text-[#800000]" size={18} /> Payout Bank Details
            </h2>
            <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })} placeholder="Bank Name *" required value={bankForm.bankName} />
            <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })} placeholder="Account Number (10 digits) *" required value={bankForm.accountNumber} />
            <input className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })} placeholder="Account Holder Name *" required value={bankForm.accountName} />
            <button className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white" type="submit">Save Bank Details</button>
          </form>
        </div>
      </div>
    </div>
  );
}
