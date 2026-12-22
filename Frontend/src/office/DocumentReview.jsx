import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, FileImage, RefreshCw, Search, X, XCircle } from "lucide-react";
import { EmptyState, InlineNotice, StatusBadge } from "./shared";
import { DOCUMENT_TYPES, formatDate, officeApi } from "./utils";

function mergeReviewedDocuments(currentDocuments = {}, reviewedDocuments = {}) {
  return Object.fromEntries(
    Object.entries(reviewedDocuments).map(([type, document]) => [
      type,
      { ...currentDocuments[type], ...document },
    ])
  );
}

function DocumentPreview({ document, label, onClose }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      aria-label={`${label} preview`}
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
    >
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between gap-4 bg-white px-4 py-3">
          <p className="font-semibold text-slate-900">{label}</p>
          <button
            aria-label="Close image preview"
            autoFocus
            className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000]"
            onClick={onClose}
            type="button"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 place-items-center overflow-auto p-4">
          <img
            alt={label}
            className="max-h-[75dvh] max-w-full object-contain"
            src={document.image}
          />
        </div>
      </div>
    </div>
  );
}

export default function DocumentReview() {
  const [drivers, setDrivers] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [driver, setDriver] = useState(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState({});
  const [reviewing, setReviewing] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [preview, setPreview] = useState(null);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(`${officeApi}/drivers/documents`);
      const items = response.data.drivers || [];
      setDrivers(items);
      setSelectedId((current) => {
        if (current && items.some((item) => item.id === current)) return current;
        return items[0]?.id || null;
      });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load the document review queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDriver = useCallback(async (id) => {
    setDetailLoading(true);
    setDetailError("");
    setNotice("");
    setConfirmation(null);
    try {
      const response = await axios.get(`${officeApi}/drivers/${id}/documents`);
      setDriver(response.data.driver);
    } catch (requestError) {
      setDriver(null);
      setDetailError(requestError.response?.data?.message || "Could not load this driver's documents.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  useEffect(() => {
    if (selectedId) {
      loadDriver(selectedId);
    } else {
      setDriver(null);
    }
  }, [loadDriver, selectedId]);

  const filteredDrivers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return drivers.filter((item) => {
      if (statusFilter !== "all" && item.documentStatus !== statusFilter) return false;
      if (!needle) return true;
      return [item.name, item.email, item.phone, item.id]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [drivers, query, statusFilter]);

  const askForConfirmation = (type, decision) => {
    const note = notes[type]?.trim() || "";
    if (decision === "rejected" && note.length < 3) {
      setDetailError("Add a rejection note of at least 3 characters before continuing.");
      return;
    }
    setDetailError("");
    setNotice("");
    setConfirmation({ type, decision });
  };

  const reviewDocument = async () => {
    if (!confirmation || !driver) return;
    const { type, decision } = confirmation;
    const note = notes[type]?.trim() || "";
    if (decision === "rejected" && note.length < 3) {
      setDetailError("A rejection note is required.");
      setConfirmation(null);
      return;
    }

    setReviewing(type);
    setDetailError("");
    try {
      const response = await axios.post(
        `${officeApi}/drivers/${driver.id}/documents/${type}/review`,
        { decision, note }
      );
      const reviewedDocuments = response.data.documents || {};
      const documentStatus = response.data.documentStatus;
      setDriver((current) => current ? {
        ...current,
        documentStatus,
        documents: mergeReviewedDocuments(current.documents, reviewedDocuments),
      } : current);
      setDrivers((current) => current.map((item) => item.id === driver.id ? {
        ...item,
        documentStatus,
        documents: mergeReviewedDocuments(item.documents, reviewedDocuments),
        updatedAt: new Date().toISOString(),
      } : item));
      const label = DOCUMENT_TYPES.find((item) => item.key === type)?.label || "Document";
      setNotice(`${label} ${decision}. The driver can now see the updated review status.`);
      setNotes((current) => ({ ...current, [type]: "" }));
      setConfirmation(null);
    } catch (requestError) {
      setDetailError(requestError.response?.data?.message || "Could not record the review decision.");
    } finally {
      setReviewing("");
    }
  };

  const closePreview = useCallback(() => setPreview(null), []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Driver document review</h2>
          <p className="max-w-3xl text-sm text-slate-600">
            Inspect each submitted image before approving or rejecting it. Rejections require a note for the driver.
          </p>
        </div>
        <button
          className="flex h-11 items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={loading}
          onClick={loadDrivers}
          type="button"
        >
          <RefreshCw className={loading ? "animate-spin" : ""} size={16} aria-hidden="true" />
          Refresh queue
        </button>
      </div>

      {error && <InlineNotice>{error}</InlineNotice>}

      <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <section aria-label="Drivers awaiting document review" className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <div className="space-y-3 border-b border-slate-200 p-4">
            <label className="relative block">
              <span className="sr-only">Search drivers</span>
              <Search className="absolute left-3 top-3.5 text-slate-400" size={17} aria-hidden="true" />
              <input
                className="h-11 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, email, phone…"
                type="search"
                value={query}
              />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Review status
              <select
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium normal-case text-slate-800 outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                onChange={(event) => setStatusFilter(event.target.value)}
                value={statusFilter}
              >
                <option value="all">All submitted drivers</option>
                <option value="pending_review">Pending review</option>
                <option value="rejected">Has rejected documents</option>
                <option value="approved">Fully approved</option>
                <option value="not_submitted">Not submitted</option>
              </select>
            </label>
            <p className="text-xs text-slate-500">
              {filteredDrivers.length} of {drivers.length} drivers
            </p>
          </div>

          <div className="max-h-[32rem] overflow-y-auto lg:max-h-[calc(100dvh-22rem)]">
            {loading && drivers.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">Loading document queue…</p>
            ) : filteredDrivers.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">No drivers match these filters.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredDrivers.map((item) => {
                  const submittedCount = Object.keys(item.documents || {}).length;
                  return (
                    <li key={item.id}>
                      <button
                        aria-pressed={selectedId === item.id}
                        className={`flex min-h-20 w-full items-center gap-3 px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#800000] ${
                          selectedId === item.id ? "bg-red-50" : "hover:bg-slate-50"
                        }`}
                        onClick={() => setSelectedId(item.id)}
                        type="button"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-slate-900">{item.name || "Unnamed driver"}</span>
                            <StatusBadge status={item.documentStatus} />
                          </span>
                          <span className="mt-1 block truncate text-xs text-slate-500">
                            {submittedCount} of {DOCUMENT_TYPES.length} documents · {item.phone || item.email || item.id}
                          </span>
                        </span>
                        <ChevronRight className="shrink-0 text-slate-400" size={17} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section aria-label="Document review detail" className="min-w-0 space-y-4">
          {detailError && <InlineNotice>{detailError}</InlineNotice>}
          {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

          {confirmation && driver && (
            <section aria-label="Confirm document decision" className="rounded-xl border border-amber-300 bg-amber-50 p-4">
              <p className="font-semibold text-amber-950">
                Confirm {confirmation.decision === "approved" ? "approval" : "rejection"}
              </p>
              <p className="mt-1 text-sm text-amber-900">
                {DOCUMENT_TYPES.find((item) => item.key === confirmation.type)?.label} for {driver.name || "this driver"} will be marked {confirmation.decision}. This action is audited.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="h-11 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white transition hover:bg-[#5c0009] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] focus-visible:ring-offset-2 disabled:opacity-60"
                  disabled={Boolean(reviewing)}
                  onClick={reviewDocument}
                  type="button"
                >
                  {reviewing ? "Saving decision…" : `Confirm ${confirmation.decision}`}
                </button>
                <button
                  className="h-11 rounded-lg border border-amber-400 bg-white px-4 text-sm font-semibold text-amber-950 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700"
                  disabled={Boolean(reviewing)}
                  onClick={() => setConfirmation(null)}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </section>
          )}

          {detailLoading ? (
            <p className="rounded-xl bg-white p-8 text-center text-slate-500 ring-1 ring-slate-200">Loading submitted documents…</p>
          ) : !driver ? (
            <EmptyState title="Select a driver to review" detail="Submitted documents and review actions will appear here." />
          ) : (
            <>
              <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">{driver.name || "Unnamed driver"}</h3>
                    <p className="text-sm text-slate-600">{driver.email || "No email"} · {driver.phone || "No phone"}</p>
                    <p className="mt-1 text-xs text-slate-500">Driver ID: {driver.id}</p>
                  </div>
                  <StatusBadge status={driver.documentStatus} />
                </div>
                {driver.vehicle && (
                  <p className="mt-3 text-sm text-slate-600">
                    Vehicle: {[driver.vehicle.color, driver.vehicle.model, driver.vehicle.number].filter(Boolean).join(" · ") || "Details unavailable"}
                  </p>
                )}
              </section>

              <div className="grid gap-4 xl:grid-cols-2">
                {DOCUMENT_TYPES.map(({ key, label }) => {
                  const document = driver.documents?.[key];
                  return (
                    <article className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200" key={key}>
                      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                        <h3 className="font-semibold">{label}</h3>
                        <StatusBadge status={document?.status || "not_submitted"} />
                      </div>
                      {document ? (
                        <div className="space-y-4 p-4">
                          {document.image ? (
                            <button
                              aria-label={`Enlarge ${label}`}
                              className="group relative block h-52 w-full overflow-hidden rounded-lg bg-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000]"
                              onClick={() => setPreview({ document, label })}
                              type="button"
                            >
                              <img alt={`${label} submitted by ${driver.name || "driver"}`} className="h-full w-full object-contain" src={document.image} />
                              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-white">
                                <FileImage size={15} aria-hidden="true" /> Open full-size evidence
                              </span>
                            </button>
                          ) : (
                            <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-600">No image is attached to this record.</p>
                          )}
                          <dl className="space-y-1 text-xs text-slate-500">
                            <div><dt className="inline font-semibold">Uploaded: </dt><dd className="inline">{formatDate(document.uploadedAt)}</dd></div>
                            <div><dt className="inline font-semibold">Reviewed: </dt><dd className="inline">{formatDate(document.reviewedAt)}</dd></div>
                            {document.expiresAt && <div><dt className="inline font-semibold">Expires: </dt><dd className="inline">{formatDate(document.expiresAt)}</dd></div>}
                          </dl>
                          {document.reviewNote && (
                            <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
                              <span className="font-semibold">Previous review note: </span>{document.reviewNote}
                            </p>
                          )}
                          <label className="block text-sm font-medium text-slate-700">
                            Review note {key === confirmation?.type && <span className="sr-only">for pending decision</span>}
                            <textarea
                              className="mt-1 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                              maxLength={500}
                              onChange={(event) => setNotes((current) => ({ ...current, [key]: event.target.value }))}
                              placeholder="Optional for approval; required for rejection"
                              value={notes[key] || ""}
                            />
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <button
                              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                              disabled={Boolean(reviewing)}
                              onClick={() => askForConfirmation(key, "approved")}
                              type="button"
                            >
                              <Check size={17} aria-hidden="true" /> Approve
                            </button>
                            <button
                              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-red-300 bg-white px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                              disabled={Boolean(reviewing)}
                              onClick={() => askForConfirmation(key, "rejected")}
                              type="button"
                            >
                              <XCircle size={17} aria-hidden="true" /> Reject
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="p-4 text-sm text-slate-500">The driver has not submitted this document.</p>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>

      {preview && <DocumentPreview document={preview.document} label={preview.label} onClose={closePreview} />}
    </div>
  );
}
