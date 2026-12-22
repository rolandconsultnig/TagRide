import { RefreshCw } from "lucide-react";
import { formatLabel } from "./utils";

const statusStyles = {
  approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  resolved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  completed: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  delivered: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  settled: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  live: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  online: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  active: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  sent: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  insured: "bg-emerald-50 text-emerald-800 ring-emerald-200",

  rejected: "bg-red-50 text-red-800 ring-red-200",
  cancelled: "bg-red-50 text-red-800 ring-red-200",
  failed: "bg-red-50 text-red-800 ring-red-200",
  suspended: "bg-red-50 text-red-800 ring-red-200",
  critical: "bg-red-100 text-red-900 ring-red-300",
  high: "bg-red-50 text-red-800 ring-red-200",

  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  pending_review: "bg-amber-50 text-amber-800 ring-amber-200",
  open: "bg-amber-50 text-amber-800 ring-amber-200",
  medium: "bg-amber-50 text-amber-800 ring-amber-200",
  unsettled: "bg-amber-50 text-amber-800 ring-amber-200",
  beta: "bg-amber-50 text-amber-800 ring-amber-200",

  in_progress: "bg-sky-50 text-sky-800 ring-sky-200",
  investigating: "bg-sky-50 text-sky-800 ring-sky-200",
  dispatched: "bg-sky-50 text-sky-800 ring-sky-200",
  assigned: "bg-sky-50 text-sky-800 ring-sky-200",
  loading: "bg-sky-50 text-sky-800 ring-sky-200",
  in_transit: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  ongoing: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  picked_up: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  on_trip: "bg-indigo-50 text-indigo-800 ring-indigo-200",

  not_submitted: "bg-slate-100 text-slate-700 ring-slate-200",
  offline: "bg-slate-100 text-slate-700 ring-slate-200",
  inactive: "bg-slate-100 text-slate-700 ring-slate-200",
  planning: "bg-slate-100 text-slate-700 ring-slate-200",
  paused: "bg-slate-100 text-slate-700 ring-slate-200",
  dismissed: "bg-slate-100 text-slate-600 ring-slate-200",
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
};

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
        statusStyles[status] || "bg-slate-100 text-slate-700 ring-slate-200"
      }`}
    >
      {formatLabel(status)}
    </span>
  );
}

export function InlineNotice({ tone = "error", children }) {
  const styles =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : "border-red-200 bg-red-50 text-red-700";
  return (
    <p
      className={`rounded-lg border px-3 py-2 text-sm ${styles}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}

export function EmptyState({ title, detail }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
      <p className="font-semibold text-slate-800">{title}</p>
      {detail && <p className="mt-1 text-sm text-slate-500">{detail}</p>}
    </div>
  );
}

export function MetricCard({ label, value, detail, alert = false }) {
  return (
    <article
      className={`rounded-xl bg-white p-4 shadow-sm ring-1 ${
        alert ? "ring-amber-300 bg-amber-50/30" : "ring-slate-200"
      }`}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold ${alert ? "text-amber-700" : "text-slate-900"}`}>
        {value ?? "—"}
      </p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </article>
  );
}

export function SectionHeader({ title, subtitle, onRefresh, loading, actions }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {onRefresh && (
          <button
            className="flex h-10 items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
            disabled={loading}
            onClick={onRefresh}
            type="button"
          >
            <RefreshCw className={loading ? "animate-spin" : ""} size={15} aria-hidden="true" />
            Refresh
          </button>
        )}
      </div>
    </div>
  );
}

export function TabBar({ tabs, active, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-200/70 p-1">
      {tabs.map((tab) => (
        <button
          className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
            active === tab.key
              ? "bg-white text-[#800000] shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
          key={tab.key}
          onClick={() => onChange(tab.key)}
          type="button"
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
