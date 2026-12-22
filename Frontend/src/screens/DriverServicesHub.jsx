import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileCheck2, Landmark, Wallet } from "lucide-react";
import { formatNaira } from "../office/utils";

const api = import.meta.env.VITE_SERVER_URL;

export default function DriverServicesHub() {
  const [wallet, setWallet] = useState(null);
  const [docs, setDocs] = useState(null);
  const [bankForm, setBankForm] = useState({ bankName: "", accountNumber: "", accountName: "" });
  const [docForm, setDocForm] = useState({ license: "", insurance: "", roadworthiness: "", profilePhoto: "" });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [wRes, dRes] = await Promise.all([
        axios.get(`${api}/driver/wallet`),
        axios.get(`${api}/driver/documents/status`),
      ]);
      setWallet(wRes.data.wallet || wRes.data);
      setDocs(dRes.data.documents || dRes.data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load driver hub.");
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
      await axios.patch(`${api}/driver/bank`, bankForm);
      setNotice("Payout bank details updated.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not update bank details.");
    }
  };

  const submitDocs = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${api}/driver/documents`, docForm);
      setNotice("Verification documents submitted for Back Office review.");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit documents.");
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <Link className="inline-flex items-center gap-1 text-xs font-semibold text-[#800000]" to="/driver/home">
            <ArrowLeft size={14} /> Back to Driver Home
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Driver Wallet, Bank & Document Verification</h1>
        </div>

        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

        <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <Wallet className="text-[#800000]" size={18} /> Driver Wallet Balance
          </h2>
          <p className="mt-2 text-3xl font-bold text-slate-900">{formatNaira(wallet?.balance || 0)}</p>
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
