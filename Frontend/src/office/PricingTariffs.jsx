import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { InlineNotice, SectionHeader, StatusBadge, TabBar } from "./shared";
import { formatLabel, formatNaira, hasPermission, officeApi } from "./utils";

export default function PricingTariffs({ staff }) {
  const canWrite = hasPermission(staff, "office:pricing:write");
  const [tab, setTab] = useState("daily_pass");
  const [tariffs, setTariffs] = useState([]);
  const [promos, setPromos] = useState([]);
  const [dailyPassConfig, setDailyPassConfig] = useState({
    ride: 6000,
    bike: 6000,
    haulage: 6000,
    cancellationFeeRecipient: "driver",
    firstDayFreeTrialEnabled: true,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [promoForm, setPromoForm] = useState({
    code: "", title: "", discountType: "percent", discountValue: "15", maxDiscountNgn: "2000", serviceType: "all", usageLimit: "500",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [res, passRes] = await Promise.all([
        axios.get(`${officeApi}/pricing`),
        axios.get(`${officeApi}/pricing/daily-pass`).catch(() => null),
      ]);
      setTariffs(res.data.tariffs || []);
      setPromos(res.data.promos || []);
      if (passRes?.data?.pricing) {
        setDailyPassConfig(passRes.data.pricing);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Could not load pricing and tariffs.");
    } finally {
      setLoading(false);
    }
  }, []);

  const saveDailyPassConfig = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await axios.post(`${officeApi}/pricing/daily-pass`, dailyPassConfig);
      if (res.data?.pricing) setDailyPassConfig(res.data.pricing);
      setNotice("Fixed Daily Pass pricing updated (0% per-trip commission).");
    } catch (err) {
      setError(err.response?.data?.message || "Could not save Daily Pass pricing.");
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const saveTariff = async (t) => {
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/pricing/tariffs`, {
        serviceType: t.service_type,
        category: t.category,
        baseFare: t.base_fare,
        perKm: t.per_km,
        perMinute: t.per_minute,
        perTonneKm: t.per_tonne_km,
        minFare: t.min_fare,
        cancellationFee: t.cancellation_fee,
        waitingFeePerMin: t.waiting_fee_per_min,
        tollFee: t.toll_fee,
        commissionPercent: t.commission_percent,
      });
      setNotice(`Saved tariff for ${formatLabel(t.service_type)} — ${formatLabel(t.category)}.`);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save tariff.");
    }
  };

  const updateLocalTariff = (id, field, value) => {
    setTariffs((prev) => prev.map((t) => (t.id === id ? { ...t, [field]: value } : t)));
  };

  const createPromo = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/pricing/promos`, promoForm);
      setPromoForm({ code: "", title: "", discountType: "percent", discountValue: "15", maxDiscountNgn: "2000", serviceType: "all", usageLimit: "500" });
      setNotice("Promo code created.");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create promo code.");
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadData}
        subtitle="Fixed Daily Pass pricing (₦6,000/day — 0% per-trip commission), Ride, Bike Delivery, and Haulage tariffs, cancellation fees, and promos."
        title="Pricing & Daily Pass Management"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "daily_pass", label: "Fixed Daily Pass (₦6,000/day)" },
          { key: "tariffs", label: `Rider & Delivery Tariffs (${tariffs.length})` },
          { key: "promos", label: `Promo Codes & Discounts (${promos.length})` },
        ]}
      />

      {tab === "daily_pass" && (
        <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-4" onSubmit={saveDailyPassConfig}>
          <div>
            <h3 className="text-base font-bold text-slate-900">Fixed Daily Pass Fees (Drivers Keep 100% of Every Fare)</h3>
            <p className="text-xs text-slate-500">
              TagRide charges a fixed daily pass instead of per-trip percentage commission. Set uniform ₦6,000 or distinct prices per service.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              Car Driver Daily Pass (₦)
              <input
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                disabled={!canWrite}
                min="0"
                onChange={(e) => setDailyPassConfig({ ...dailyPassConfig, ride: Number(e.target.value), car: Number(e.target.value) })}
                type="number"
                value={dailyPassConfig.ride}
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Bike Delivery Courier Daily Pass (₦)
              <input
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                disabled={!canWrite}
                min="0"
                onChange={(e) => setDailyPassConfig({ ...dailyPassConfig, bike: Number(e.target.value) })}
                type="number"
                value={dailyPassConfig.bike}
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Haulage Driver Daily Pass (₦)
              <input
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                disabled={!canWrite}
                min="0"
                onChange={(e) => setDailyPassConfig({ ...dailyPassConfig, haulage: Number(e.target.value) })}
                type="number"
                value={dailyPassConfig.haulage}
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Cancellation Fee Recipient
              <select
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                disabled={!canWrite}
                onChange={(e) => setDailyPassConfig({ ...dailyPassConfig, cancellationFeeRecipient: e.target.value })}
                value={dailyPassConfig.cancellationFeeRecipient}
              >
                <option value="driver">Driver keeps 100% of cancellation fee</option>
                <option value="platform">TagRide retains cancellation fee</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 text-xs font-semibold text-slate-700">
              <input
                checked={dailyPassConfig.firstDayFreeTrialEnabled !== false}
                disabled={!canWrite}
                onChange={(e) => setDailyPassConfig({ ...dailyPassConfig, firstDayFreeTrialEnabled: e.target.checked })}
                type="checkbox"
              />
              Enable First Day Free Trial for new drivers
            </label>
          </div>
          {canWrite && (
            <button className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white hover:bg-[#5c0009]" type="submit">
              <Save size={15} /> Save Daily Pass Settings
            </button>
          )}
        </form>
      )}

      {tab === "tariffs" && (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Service / Tier</th>
                <th className="px-3 py-3">Base (₦)</th>
                <th className="px-3 py-3">/km (₦)</th>
                <th className="px-3 py-3">/min (₦)</th>
                <th className="px-3 py-3">/T-km (₦)</th>
                <th className="px-3 py-3">Cancel (₦)</th>
                <th className="px-3 py-3">Wait/m (₦)</th>
                <th className="px-3 py-3">Toll (₦)</th>
                <th className="px-3 py-3">Comm %</th>
                {canWrite && <th className="px-3 py-3">Save</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tariffs.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">
                    <span className="uppercase text-[10px] text-[#800000]">{t.service_type}</span><br />
                    {formatLabel(t.category)}
                  </td>
                  {["base_fare", "per_km", "per_minute", "per_tonne_km", "cancellation_fee", "waiting_fee_per_min", "toll_fee", "commission_percent"].map((field) => (
                    <td className="px-2 py-2" key={field}>
                      <input
                        className="h-8 w-20 rounded border border-slate-300 px-2 text-xs"
                        disabled={!canWrite}
                        onChange={(e) => updateLocalTariff(t.id, field, e.target.value)}
                        type="number"
                        value={t[field]}
                      />
                    </td>
                  ))}
                  {canWrite && (
                    <td className="px-3 py-2">
                      <button
                        className="flex h-8 items-center gap-1 rounded bg-[#800000] px-2.5 font-semibold text-white hover:bg-[#5c0009]"
                        onClick={() => saveTariff(t)}
                        type="button"
                      >
                        <Save size={12} /> Save
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "promos" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={createPromo}>
              <h3 className="font-semibold text-slate-900">Create Promo Code</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm uppercase" onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value })} placeholder="CODE (e.g. LAGOS20) *" required value={promoForm.code} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm lg:col-span-2" onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })} placeholder="Campaign Title *" required value={promoForm.title} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setPromoForm({ ...promoForm, discountType: e.target.value })} value={promoForm.discountType}>
                  <option value="percent">% Discount</option>
                  <option value="fixed">Fixed NGN</option>
                </select>
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setPromoForm({ ...promoForm, discountValue: e.target.value })} placeholder="Value" type="number" value={promoForm.discountValue} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setPromoForm({ ...promoForm, serviceType: e.target.value })} value={promoForm.serviceType}>
                  <option value="all">All Services</option>
                  <option value="ride">Ride Only</option>
                  <option value="bike">Bike Only</option>
                  <option value="haulage">Haulage Only</option>
                </select>
              </div>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">
                <Plus size={15} /> Create Promo
              </button>
            </form>
          )}

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {promos.map((p) => (
              <article className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-2" key={p.id}>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-base font-bold text-[#800000]">{p.code}</span>
                  <StatusBadge status={p.active ? "active" : "paused"} />
                </div>
                <p className="text-sm font-medium text-slate-900">{p.title}</p>
                <p className="text-xs text-slate-500">
                  {p.discount_type === "percent" ? `${p.discount_value}% off (max ${formatNaira(p.max_discount_ngn)})` : `${formatNaira(p.discount_value)} off`} · {formatLabel(p.service_type)} · Used {p.usage_count}/{p.usage_limit}
                </p>
                {canWrite && (
                  <button
                    className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold hover:bg-slate-50"
                    onClick={async () => {
                      await axios.patch(`${officeApi}/pricing/promos/${p.id}`, { active: !p.active });
                      loadData();
                    }}
                    type="button"
                  >
                    {p.active ? "Pause Promo" : "Activate Promo"}
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
