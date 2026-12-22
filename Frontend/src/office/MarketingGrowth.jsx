import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Plus, Send } from "lucide-react";
import { InlineNotice, MetricCard, SectionHeader, StatusBadge, TabBar } from "./shared";
import { formatDate, formatLabel, hasPermission, officeApi } from "./utils";

export default function MarketingGrowth({ staff }) {
  const canWrite = hasPermission(staff, "office:marketing:write");
  const [tab, setTab] = useState("campaigns");
  const [campaigns, setCampaigns] = useState([]);
  const [zones, setZones] = useState([]);
  const [acquisition, setAcquisition] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [campForm, setCampForm] = useState({ channel: "push", title: "", message: "", targetAudience: "all_riders", city: "All Cities" });
  const [zoneForm, setZoneForm] = useState({ city: "", zoneName: "", state: "", launchStatus: "planning", centerLat: "6.5244", centerLng: "3.3792", radiusKm: "15", demandScore: "60" });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${officeApi}/marketing`);
      setCampaigns(res.data.campaigns || []);
      setZones(res.data.zones || []);
      setAcquisition(res.data.acquisition || null);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load marketing data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sendCampaign = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${officeApi}/marketing/campaigns`, { ...campForm, status: "sent" });
      setCampForm({ channel: "push", title: "", message: "", targetAudience: "all_riders", city: "All Cities" });
      setNotice("Campaign launched.");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not send campaign.");
    }
  };

  const saveZone = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${officeApi}/zones`, zoneForm);
      setZoneForm({ city: "", zoneName: "", state: "", launchStatus: "planning", centerLat: "6.5244", centerLng: "3.3792", radiusKm: "15", demandScore: "60" });
      setNotice("City / zone saved.");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save zone.");
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadData}
        subtitle="Promo, Push, SMS & Email campaigns, referral programme, rider/driver acquisition metrics, and city/zone launch management."
        title="Marketing & Growth"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      {acquisition && (
        <section className="grid gap-4 sm:grid-cols-3">
          <MetricCard detail="Last 30 days" label="New Riders Acquired" value={acquisition.new_riders_30d} />
          <MetricCard detail="Last 30 days (Car & Bike)" label="New Drivers Acquired" value={acquisition.new_drivers_30d} />
          <MetricCard detail="Last 30 days" label="New Haulage Partners" value={acquisition.new_partners_30d} />
        </section>
      )}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "campaigns", label: `Push, SMS & Email Campaigns (${campaigns.length})` },
          { key: "zones", label: `City & Zone Launches (${zones.length})` },
        ]}
      />

      {tab === "campaigns" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={sendCampaign}>
              <h3 className="font-semibold text-slate-900">Launch Campaign / Notification</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setCampForm({ ...campForm, channel: e.target.value })} value={campForm.channel}>
                  <option value="push">Push Notification</option>
                  <option value="sms">SMS Campaign</option>
                  <option value="email">Email Campaign</option>
                  <option value="promo">Referral / Promo Blast</option>
                </select>
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setCampForm({ ...campForm, targetAudience: e.target.value })} value={campForm.targetAudience}>
                  <option value="all_riders">All Riders</option>
                  <option value="all_drivers">All Car Drivers</option>
                  <option value="bike_couriers">Bike Couriers</option>
                  <option value="haulage_partners">Haulage Partners</option>
                </select>
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setCampForm({ ...campForm, city: e.target.value })} placeholder="Target City" value={campForm.city} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setCampForm({ ...campForm, title: e.target.value })} placeholder="Campaign Title *" required value={campForm.title} />
              </div>
              <textarea className="w-full rounded-lg border border-slate-300 p-3 text-sm" onChange={(e) => setCampForm({ ...campForm, message: e.target.value })} placeholder="Notification / SMS / Email message body *" required rows={2} value={campForm.message} />
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">
                <Send size={15} /> Launch Campaign
              </button>
            </form>
          )}

          <div className="space-y-3">
            {campaigns.map((c) => (
              <article className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200" key={c.id}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{c.title}</p>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase">{c.channel}</span>
                    <StatusBadge status={c.status} />
                  </div>
                </div>
                <p className="mt-1 text-sm text-slate-600">{c.message}</p>
                <p className="mt-1 text-xs text-slate-400">
                  Audience: {formatLabel(c.target_audience)} · City: {c.city} · {formatDate(c.created_at)}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === "zones" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={saveZone}>
              <h3 className="font-semibold text-slate-900">Add or Update City / Service Zone</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setZoneForm({ ...zoneForm, city: e.target.value })} placeholder="City (e.g. Ibadan) *" required value={zoneForm.city} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setZoneForm({ ...zoneForm, zoneName: e.target.value })} placeholder="Zone Name *" required value={zoneForm.zoneName} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setZoneForm({ ...zoneForm, state: e.target.value })} placeholder="State" value={zoneForm.state} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setZoneForm({ ...zoneForm, launchStatus: e.target.value })} value={zoneForm.launchStatus}>
                  <option value="planning">Planning</option>
                  <option value="beta">Beta</option>
                  <option value="live">Live</option>
                  <option value="paused">Paused</option>
                </select>
              </div>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">
                <Plus size={15} /> Save City Zone
              </button>
            </form>
          )}

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {zones.map((z) => (
              <article className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-1.5" key={z.id}>
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-900">{z.zone_name}</p>
                  <StatusBadge status={z.launch_status} />
                </div>
                <p className="text-xs text-slate-500">{z.city}, {z.state} · Radius {z.radius_km} km · Demand {z.demand_score}/100</p>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
