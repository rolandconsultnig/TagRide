import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { AlertOctagon, Plus } from "lucide-react";
import { EmptyState, InlineNotice, SectionHeader, StatusBadge, TabBar } from "./shared";
import { formatDate, formatLabel, hasPermission, officeApi } from "./utils";

export default function SafetyCompliance({ staff }) {
  const canWrite = hasPermission(staff, "office:safety:write");
  const [tab, setTab] = useState("alerts");
  const [alerts, setAlerts] = useState([]);
  const [expiring, setExpiring] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    alertType: "sos", severity: "critical", serviceType: "ride", locationText: "", description: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${officeApi}/safety`);
      setAlerts(res.data.alerts || []);
      setExpiring(res.data.expiringDocuments || []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load safety & compliance data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const submitAlert = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${officeApi}/safety/alerts`, form);
      setForm({ alertType: "sos", severity: "critical", serviceType: "ride", locationText: "", description: "" });
      setNotice("Safety / compliance alert logged.");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not log alert.");
    }
  };

  const updateAlert = async (id, status) => {
    try {
      await axios.patch(`${officeApi}/safety/alerts/${id}`, { status });
      setNotice(`Alert marked ${status}.`);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update alert.");
    }
  };

  const fraudAlerts = alerts.filter((a) => a.alert_type.startsWith("fraud_"));
  const safetyAlerts = alerts.filter((a) => !a.alert_type.startsWith("fraud_"));

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadData}
        subtitle="SOS emergencies, trip sharing & emergency contacts, accident/incident reports, document expiry alerts, and fraud detection."
        title="Safety & Compliance"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "alerts", label: `SOS, Accidents & Incidents (${safetyAlerts.length})` },
          { key: "fraud", label: `Fraud Detection (${fraudAlerts.length})` },
          { key: "expiry", label: `Document Expiry Alerts (${expiring.length})` },
        ]}
      />

      {canWrite && tab !== "expiry" && (
        <form className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitAlert}>
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <AlertOctagon className="text-red-600" size={16} /> Log SOS, Incident, or Fraud Flag
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setForm({ ...form, alertType: e.target.value })} value={form.alertType}>
              <option value="sos">SOS Emergency</option>
              <option value="accident">Accident Report</option>
              <option value="incident">Safety Incident</option>
              <option value="trip_sharing">Trip Sharing / Emergency Contact</option>
              <option value="fraud_fake_gps">Fraud: Fake GPS</option>
              <option value="fraud_multi_account">Fraud: Multiple Accounts</option>
              <option value="fraud_fake_trip">Fraud: Fake Trips</option>
            </select>
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setForm({ ...form, severity: e.target.value })} value={form.severity}>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setForm({ ...form, locationText: e.target.value })} placeholder="Location / Area" value={form.locationText} />
            <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description *" required value={form.description} />
            <button className="flex h-10 items-center justify-center gap-1 rounded-lg bg-[#800000] px-3 text-sm font-semibold text-white" type="submit">
              <Plus size={15} /> Log Alert
            </button>
          </div>
        </form>
      )}

      {(tab === "alerts" || tab === "fraud") && (
        <div className="space-y-3">
          {(tab === "alerts" ? safetyAlerts : fraudAlerts).map((a) => (
            <article className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200" key={a.id}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{formatLabel(a.alert_type)}</span>
                  <StatusBadge status={a.severity} />
                  <StatusBadge status={a.status} />
                </div>
                <p className="text-sm text-slate-700">{a.description}</p>
                <p className="text-xs text-slate-500">{a.location_text || formatLabel(a.service_type)} · {formatDate(a.created_at)}</p>
              </div>
              {canWrite && a.status !== "resolved" && (
                <div className="flex flex-wrap gap-1.5">
                  <button className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => updateAlert(a.id, "dispatched")} type="button">Dispatch Response</button>
                  <button className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => updateAlert(a.id, "resolved")} type="button">Resolve</button>
                  <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold" onClick={() => updateAlert(a.id, "dismissed")} type="button">Dismiss</button>
                </div>
              )}
            </article>
          ))}
          {(tab === "alerts" ? safetyAlerts : fraudAlerts).length === 0 && <EmptyState title="No alerts in this queue" />}
        </div>
      )}

      {tab === "expiry" && (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Expiry Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expiring.map((item, idx) => (
                <tr key={`${item.driverId}-${item.documentType}-${idx}`}>
                  <td className="px-4 py-3 font-medium">{item.driverName} · {item.phone}</td>
                  <td className="px-4 py-3">{formatLabel(item.documentType)}</td>
                  <td className="px-4 py-3">{formatDate(item.expiresAt)}</td>
                  <td className="px-4 py-3"><StatusBadge status={item.expired ? "rejected" : "pending"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {expiring.length === 0 && <div className="p-6"><EmptyState detail="No licences, insurance, or vehicle papers are expired or expiring within 30 days." title="All documents current" /></div>}
        </div>
      )}
    </div>
  );
}
