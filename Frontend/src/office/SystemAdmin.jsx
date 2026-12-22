import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { InlineNotice, SectionHeader, StatusBadge, TabBar } from "./shared";
import { OFFICE_DEPARTMENTS, OFFICE_ROLES, formatDate, formatLabel, hasPermission, officeApi } from "./utils";
import { isValidPassword, PASSWORD_POLICY_MESSAGE } from "../utils/password";

export default function SystemAdmin({ staff }) {
  const canWrite = hasPermission(staff, "office:admin:write");
  const [tab, setTab] = useState("staff");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [staffForm, setStaffForm] = useState({ name: "", email: "", password: "", role: "operations_manager", department: "operations" });
  const [appSettings, setAppSettings] = useState({});
  const [integrations, setIntegrations] = useState({});

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${officeApi}/admin/overview`);
      setData(res.data);
      setAppSettings(res.data.settings?.app || {});
      setIntegrations(res.data.settings?.integrations || {});
    } catch (err) {
      setError(err.response?.data?.message || "Could not load system administration data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const createStaff = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!isValidPassword(staffForm.password)) {
      setError(PASSWORD_POLICY_MESSAGE);
      return;
    }
    try {
      await axios.post(`${officeApi}/admin/staff`, staffForm);
      setStaffForm({ name: "", email: "", password: "", role: "operations_manager", department: "operations" });
      setNotice("Back Office staff account created.");
      loadAdmin();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create staff account.");
    }
  };

  const saveSetting = async (key, value, label) => {
    try {
      await axios.post(`${officeApi}/admin/settings`, { key, category: key, value });
      setNotice(`${label} saved.`);
      loadAdmin();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save settings.");
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadAdmin}
        subtitle="Admin users, 8 portal access roles, 12 operating departments, app & commission settings, API integrations, and full audit log."
        title="System Administration"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "staff", label: `Staff & Roles (${data?.staff?.length || 0})` },
          { key: "departments", label: "12 Departments & Access Roles" },
          { key: "settings", label: "App & API Settings" },
          { key: "audit", label: `Audit Log (${data?.auditLogs?.length || 0})` },
        ]}
      />

      {tab === "staff" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={createStaff}>
              <h3 className="font-semibold text-slate-900">Add Back Office Staff Account</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} placeholder="Full Name *" required value={staffForm.name} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} placeholder="Work Email *" required type="email" value={staffForm.email} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" minLength={6} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} placeholder="Password (6+ chars, A-z, 0-9, symbol) *" required type="password" value={staffForm.password} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} value={staffForm.role}>
                  {OFFICE_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                </select>
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })} value={staffForm.department}>
                  {OFFICE_DEPARTMENTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                </select>
              </div>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">
                <Plus size={15} /> Create Staff Account
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Status</th>
                  {canWrite && <th className="px-4 py-3">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.staff || []).map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3"><p className="font-semibold">{s.name}</p><p className="text-xs text-slate-500">{s.email}</p></td>
                    <td className="px-4 py-3 font-medium">{formatLabel(s.role)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatLabel(s.department)}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.active ? "active" : "inactive"} /></td>
                    {canWrite && (
                      <td className="px-4 py-3">
                        <button
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                          onClick={async () => {
                            await axios.patch(`${officeApi}/admin/staff/${s.id}`, { active: !s.active, revokeSessions: s.active });
                            loadAdmin();
                          }}
                          type="button"
                        >
                          {s.active ? "Deactivate" : "Reactivate"}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "departments" && (
        <div className="space-y-6">
          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h3 className="font-bold text-slate-900">12 Back Office Departments</h3>
            <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {OFFICE_DEPARTMENTS.map((dept) => {
                const count = (data?.staff || []).filter((s) => s.department === dept.key).length;
                return (
                  <article className="rounded-lg border border-slate-200 p-3.5" key={dept.key}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900 text-sm">{dept.name}</p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">{count} staff</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{dept.responsibility}</p>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h3 className="font-bold text-slate-900">Recommended Portal Access Roles</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {OFFICE_ROLES.map((r) => (
                <article className="rounded-lg border border-slate-200 p-3.5" key={r.key}>
                  <p className="font-semibold text-[#800000] text-sm">{r.label}</p>
                  <p className="mt-1 text-xs text-slate-600">{r.scope}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === "settings" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3">
            <h3 className="font-semibold text-slate-900">App & Commission Settings</h3>
            <div className="grid gap-3 sm:grid-cols-2 text-sm">
              <label className="block">Ride Commission (%)<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setAppSettings({ ...appSettings, defaultRideCommissionPercent: Number(e.target.value) })} type="number" value={appSettings.defaultRideCommissionPercent ?? 15} /></label>
              <label className="block">Bike Commission (%)<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setAppSettings({ ...appSettings, defaultBikeCommissionPercent: Number(e.target.value) })} type="number" value={appSettings.defaultBikeCommissionPercent ?? 15} /></label>
              <label className="block">Haulage Commission (%)<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setAppSettings({ ...appSettings, defaultHaulageCommissionPercent: Number(e.target.value) })} type="number" value={appSettings.defaultHaulageCommissionPercent ?? 15} /></label>
              <label className="block">Referral Bonus (NGN)<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setAppSettings({ ...appSettings, referralBonusNgn: Number(e.target.value) })} type="number" value={appSettings.referralBonusNgn ?? 1000} /></label>
            </div>
            {canWrite && (
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" onClick={() => saveSetting("app", appSettings, "App & commission settings")} type="button">
                <Save size={15} /> Save App Settings
              </button>
            )}
          </section>

          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3">
            <h3 className="font-semibold text-slate-900">API & Third-Party Integrations</h3>
            <div className="grid gap-3 sm:grid-cols-2 text-sm">
              <label className="block">Payment Gateway<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setIntegrations({ ...integrations, paymentGateway: e.target.value })} value={integrations.paymentGateway || "Paystack"} /></label>
              <label className="block">Maps Provider<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setIntegrations({ ...integrations, mapsProvider: e.target.value })} value={integrations.mapsProvider || "OpenStreetMap"} /></label>
              <label className="block">SMS Provider<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setIntegrations({ ...integrations, smsProvider: e.target.value })} value={integrations.smsProvider || "Termii"} /></label>
              <label className="block">Email Provider<input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" onChange={(e) => setIntegrations({ ...integrations, emailProvider: e.target.value })} value={integrations.emailProvider || "SMTP"} /></label>
            </div>
            {canWrite && (
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" onClick={() => saveSetting("integrations", integrations, "Integration settings")} type="button">
                <Save size={15} /> Save Integrations
              </button>
            )}
          </section>
        </div>
      )}

      {tab === "audit" && (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.auditLogs || []).map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-slate-500">{formatDate(log.created_at)}</td>
                  <td className="px-4 py-2.5 font-medium">{log.actor_name || log.actor_email || log.actor_id} ({formatLabel(log.actor_role)})</td>
                  <td className="px-4 py-2.5 font-mono">{log.action}</td>
                  <td className="px-4 py-2.5 text-slate-500">{log.resource_type ? `${log.resource_type}:${log.resource_id}` : "—"}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={log.outcome === "success" ? "completed" : "rejected"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
