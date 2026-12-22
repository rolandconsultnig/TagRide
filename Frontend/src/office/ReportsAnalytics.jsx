import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { InlineNotice, MetricCard, SectionHeader } from "./shared";
import { exportToCsv, formatLabel, formatNaira, officeApi, printReportSection } from "./utils";

export default function ReportsAnalytics() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${officeApi}/reports/analytics`);
      setReport(res.data.report);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load analytics report.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportExcel = () => {
    if (!report) return;
    exportToCsv(
      `tagride-revenue-report-${new Date().toISOString().slice(0, 10)}.csv`,
      report.revenueByService.map((r) => ({
        Service: formatLabel(r.service),
        Bookings: r.bookings,
        Completed: r.completed,
        Cancelled: r.cancelled,
        Revenue_NGN: r.revenue_ngn,
      }))
    );
  };

  const exportPdf = () => {
    if (!report) return;
    const rows = report.revenueByService
      .map(
        (r) =>
          `<tr><td>${formatLabel(r.service)}</td><td>${r.bookings}</td><td>${r.completed}</td><td>${r.cancelled}</td><td>${formatNaira(r.revenue_ngn)}</td></tr>`
      )
      .join("");
    printReportSection(
      "Operations & Revenue Analytics Report",
      `
        <h3>Revenue by Service (NGN)</h3>
        <table>
          <thead><tr><th>Service</th><th>Total Bookings</th><th>Completed</th><th>Cancelled</th><th>Revenue (NGN)</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="box">
          <strong>Customer Retention:</strong> ${report.retention?.total_customers || 0} total customers ·
          ${report.retention?.repeat_customers || 0} repeat (2+ trips) · ${report.retention?.loyal_customers || 0} loyal (5+ trips)
        </div>
      `
    );
  };

  const totalRev = (report?.revenueByService || []).reduce((acc, r) => acc + Number(r.revenue_ngn || 0), 0);

  return (
    <div className="space-y-5">
      <SectionHeader
        actions={
          report && (
            <>
              <button className="flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50" onClick={exportExcel} type="button">
                <Download size={15} /> Export Excel (CSV)
              </button>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-3 text-sm font-semibold text-white hover:bg-[#5c0009]" onClick={exportPdf} type="button">
                <Printer size={15} /> Export PDF
              </button>
            </>
          )
        }
        loading={loading}
        onRefresh={loadReport}
        subtitle="Revenue by service (Ride, Bike, Haulage), driver performance, peak hours, cancellations, and customer retention."
        title="Reports & Analytics"
      />
      {error && <InlineNotice>{error}</InlineNotice>}

      {report && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Total Platform Revenue" value={formatNaira(totalRev)} />
            <MetricCard label="Total Customers" value={report.retention?.total_customers ?? 0} />
            <MetricCard detail="2+ completed bookings" label="Repeat Customers" value={report.retention?.repeat_customers ?? 0} />
            <MetricCard detail="5+ completed bookings" label="Loyal Customers" value={report.retention?.loyal_customers ?? 0} />
          </section>

          <section className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <div className="border-b border-slate-200 px-5 py-3.5 font-semibold text-slate-900">
              Revenue & Completion Report by Service
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Total Bookings</th>
                  <th className="px-4 py-3">Completed</th>
                  <th className="px-4 py-3">Cancelled / Failed</th>
                  <th className="px-4 py-3">Revenue (NGN)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.revenueByService.map((row) => (
                  <tr key={row.service}>
                    <td className="px-4 py-3 font-semibold">{formatLabel(row.service)}</td>
                    <td className="px-4 py-3">{row.bookings}</td>
                    <td className="px-4 py-3 text-emerald-700 font-medium">{row.completed}</td>
                    <td className="px-4 py-3 text-red-700">{row.cancelled}</td>
                    <td className="px-4 py-3 font-bold">{formatNaira(row.revenue_ngn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h3 className="font-semibold text-slate-900">Top Driver & Courier Performance</h3>
              <div className="mt-3 space-y-2">
                {report.driverPerformance.map((d) => (
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm" key={d.id}>
                    <div>
                      <p className="font-semibold">{d.name}</p>
                      <p className="text-xs text-slate-500">{formatLabel(d.vehicleType)} · ★ {Number(d.rating).toFixed(1)}</p>
                    </div>
                    <span className="font-bold text-slate-900">{d.completedTrips} trips</span>
                  </div>
                ))}
                {report.driverPerformance.length === 0 && <p className="text-sm text-slate-500">No completed driver trips yet.</p>}
              </div>
            </section>

            <section className="space-y-4">
              <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h3 className="font-semibold text-slate-900">Peak Hours</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {report.peakHours.map((p) => (
                    <span className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#800000]" key={p.hour}>
                      {String(p.hour).padStart(2, "0")}:00 — {p.trips} trips
                    </span>
                  ))}
                  {report.peakHours.length === 0 && <p className="text-sm text-slate-500">No booking hour distribution yet.</p>}
                </div>
              </div>

              <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h3 className="font-semibold text-slate-900">Cancellation Breakdown</h3>
                <div className="mt-3 space-y-1.5 text-sm">
                  {report.cancellations.map((c) => (
                    <div className="flex justify-between rounded bg-slate-50 px-3 py-1.5" key={c.reason}>
                      <span>{c.reason}</span>
                      <strong>{c.count}</strong>
                    </div>
                  ))}
                  {report.cancellations.length === 0 && <p className="text-sm text-slate-500">No cancelled trips recorded.</p>}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
