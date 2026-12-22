import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  LockKeyhole,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
} from "lucide-react";
import { EmptyState, InlineNotice, StatusBadge } from "./shared";
import { formatDate, formatLabel, officeApi } from "./utils";

const PAGE_SIZE = 12;
const CATEGORIES = [
  "cancellation",
  "no_show",
  "lost_item",
  "fare_dispute",
  "account",
  "safety",
  "incident",
  "other",
];
const ESCALATION_LEVELS = ["support_lead", "operations", "safety", "finance"];

export default function SupportQueue({ staff }) {
  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [ticketDetail, setTicketDetail] = useState(null);
  const [internalNotes, setInternalNotes] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailVersion, setDetailVersion] = useState(0);
  const [statusFilter, setStatusFilter] = useState("active");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [resolutionNote, setResolutionNote] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [escalationLevel, setEscalationLevel] = useState("support_lead");
  const [escalationReason, setEscalationReason] = useState("");
  const [updating, setUpdating] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(`${officeApi}/support/tickets`, {
        params: {
          page,
          limit: PAGE_SIZE,
          ...(statusFilter === "resolved" ? { status: "resolved" } : {}),
        },
      });
      const items = response.data.tickets || [];
      const responseTotal = response.data.total || 0;
      setTickets(items);
      setTotal(responseTotal);
      setSelectedId((current) => {
        if (current && items.some((item) => item._id === current)) return current;
        return items[0]?._id || null;
      });
      if (items.length === 0 && page > 1 && responseTotal > 0) {
        setPage((current) => Math.max(1, current - 1));
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load the support ticket queue.");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (!selectedId) {
      setTicketDetail(null);
      setInternalNotes([]);
      return undefined;
    }

    let active = true;
    setDetailLoading(true);
    setDetailError("");
    setTicketDetail(null);
    setInternalNotes([]);
    axios.get(`${officeApi}/support/tickets/${selectedId}`)
      .then((response) => {
        if (!active) return;
        setTicketDetail(response.data.ticket || null);
        setInternalNotes(response.data.internalNotes || []);
      })
      .catch((requestError) => {
        if (!active) return;
        setDetailError(requestError.response?.data?.message || "Could not load the staff-only ticket timeline.");
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [detailVersion, selectedId]);

  const ticketSummary = useMemo(
    () => tickets.find((ticket) => ticket._id === selectedId) || null,
    [selectedId, tickets]
  );
  const selectedTicket = ticketDetail?._id === selectedId ? ticketDetail : ticketSummary;

  useEffect(() => {
    setConfirmation(null);
    setInternalNote("");
    setEscalationReason("");
  }, [selectedId]);

  useEffect(() => {
    setResolutionNote(selectedTicket?.resolutionNote || "");
  }, [selectedTicket?.resolutionNote]);

  const filteredTickets = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tickets.filter((ticket) => {
      if (categoryFilter !== "all" && ticket.category !== categoryFilter) return false;
      if (!needle) return true;
      return [ticket.subject, ticket.message, ticket._id, ticket.requesterId]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [categoryFilter, query, tickets]);

  const refreshDetail = () => setDetailVersion((current) => current + 1);

  const changeStatusFilter = (value) => {
    setStatusFilter(value);
    setPage(1);
    setSelectedId(null);
    setNotice("");
    setDetailError("");
  };

  const askForStatusUpdate = (status) => {
    if (status === "resolved" && resolutionNote.trim().length < 3) {
      setDetailError("Add a resolution note of at least 3 characters before resolving this ticket.");
      return;
    }
    setDetailError("");
    setNotice("");
    setConfirmation({ type: "status", status });
  };

  const askForEscalation = () => {
    if (escalationReason.trim().length < 3) {
      setDetailError("Add an escalation reason of at least 3 characters.");
      return;
    }
    setDetailError("");
    setNotice("");
    setConfirmation({ type: "escalation" });
  };

  const updateTicket = async (status) => {
    if (!selectedTicket) return;
    const note = resolutionNote.trim();
    setUpdating(true);
    setDetailError("");
    try {
      await axios.patch(`${officeApi}/support/tickets/${selectedTicket._id}`, {
        status,
        ...(status === "resolved" ? { resolutionNote: note } : {}),
      });
      await loadTickets();
      refreshDetail();
      const messages = {
        open: "Ticket reopened and returned to the active queue.",
        in_progress: `Ticket assigned to ${staff.name} and marked in progress.`,
        resolved: "Ticket resolved with the resolution note recorded.",
      };
      setNotice(messages[status]);
      setConfirmation(null);
    } catch (requestError) {
      setDetailError(requestError.response?.data?.message || "Could not update the support ticket.");
    } finally {
      setUpdating(false);
    }
  };

  const addInternalNote = async () => {
    const note = internalNote.trim();
    if (!selectedTicket || note.length < 3) {
      setDetailError("An internal note must contain at least 3 characters.");
      return;
    }
    setUpdating(true);
    setDetailError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/support/tickets/${selectedTicket._id}/internal-notes`, { note });
      setInternalNote("");
      refreshDetail();
      setNotice("Internal note added. It is visible to Backend Office staff only.");
    } catch (requestError) {
      setDetailError(requestError.response?.data?.message || "Could not add the internal note.");
    } finally {
      setUpdating(false);
    }
  };

  const escalateTicket = async () => {
    if (!selectedTicket) return;
    setUpdating(true);
    setDetailError("");
    try {
      await axios.post(`${officeApi}/support/tickets/${selectedTicket._id}/escalate`, {
        level: escalationLevel,
        reason: escalationReason.trim(),
      });
      setEscalationReason("");
      setConfirmation(null);
      await loadTickets();
      refreshDetail();
      setNotice("Escalation recorded for internal follow-up. No external response is confirmed.");
    } catch (requestError) {
      setDetailError(requestError.response?.data?.message || "Could not record the escalation.");
    } finally {
      setUpdating(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Support ticket queue</h2>
          <p className="max-w-3xl text-sm text-slate-600">
            Review reports, coordinate staff-only follow-up, and record a clear resolution for the rider or driver.
          </p>
        </div>
        <button
          className="flex h-11 items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={loading}
          onClick={() => {
            loadTickets();
            refreshDetail();
          }}
          type="button"
        >
          <RefreshCw className={loading ? "animate-spin" : ""} size={16} aria-hidden="true" />
          Refresh queue
        </button>
      </div>

      <div aria-label="Ticket status filter" className="flex flex-wrap gap-2" role="group">
        {["active", "resolved"].map((filter) => (
          <button
            aria-pressed={statusFilter === filter}
            className={`h-11 rounded-lg px-4 text-sm font-semibold capitalize transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] ${
              statusFilter === filter ? "bg-[#800000] text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
            key={filter}
            onClick={() => changeStatusFilter(filter)}
            type="button"
          >
            {filter} tickets
          </button>
        ))}
      </div>

      {error && <InlineNotice>{error}</InlineNotice>}

      <div className="grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <section aria-label="Support tickets" className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <div className="space-y-3 border-b border-slate-200 p-4">
            <label className="relative block">
              <span className="sr-only">Search tickets on this page</span>
              <Search className="absolute left-3 top-3.5 text-slate-400" size={17} aria-hidden="true" />
              <input
                className="h-11 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search this page…"
                type="search"
                value={query}
              />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Category on this page
              <select
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium normal-case text-slate-800 outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                onChange={(event) => setCategoryFilter(event.target.value)}
                value={categoryFilter}
              >
                <option value="all">All categories</option>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>{formatLabel(category)}</option>
                ))}
              </select>
            </label>
            <p className="text-xs text-slate-500">{filteredTickets.length} shown on this page · {total} total</p>
          </div>

          <div className="max-h-[32rem] overflow-y-auto lg:max-h-[calc(100dvh-24rem)]">
            {loading && tickets.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">Loading support tickets…</p>
            ) : filteredTickets.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                {tickets.length === 0 ? "No tickets in this queue." : "No tickets match these filters."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredTickets.map((ticket) => (
                  <li key={ticket._id}>
                    <button
                      aria-pressed={selectedId === ticket._id}
                      className={`min-h-24 w-full px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#800000] ${
                        selectedId === ticket._id ? "bg-red-50" : "hover:bg-slate-50"
                      }`}
                      onClick={() => {
                        setSelectedId(ticket._id);
                        setNotice("");
                      }}
                      type="button"
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-slate-900">{ticket.subject}</span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {formatLabel(ticket.category)} · {formatLabel(ticket.requesterType)}
                          </span>
                        </span>
                        <StatusBadge status={ticket.status} />
                      </span>
                      <span className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>{formatDate(ticket.createdAt)}</span>
                        {ticket.escalationLevel && (
                          <span className="font-semibold text-amber-800">Escalated</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 p-3">
            <button
              aria-label="Previous ticket page"
              className="grid h-11 w-11 place-items-center rounded-lg border border-slate-300 text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] disabled:cursor-not-allowed disabled:opacity-40"
              disabled={loading || page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <span className="text-center text-xs text-slate-500">Page {page} of {totalPages}</span>
            <button
              aria-label="Next ticket page"
              className="grid h-11 w-11 place-items-center rounded-lg border border-slate-300 text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] disabled:cursor-not-allowed disabled:opacity-40"
              disabled={loading || page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
              type="button"
            >
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </section>

        <section aria-label="Support ticket detail" className="min-w-0 space-y-4">
          {detailError && <InlineNotice>{detailError}</InlineNotice>}
          {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

          {confirmation && selectedTicket && (
            <section aria-label="Confirm ticket update" className="rounded-xl border border-amber-300 bg-amber-50 p-4">
              <p className="font-semibold text-amber-950">
                {confirmation.type === "escalation"
                  ? "Confirm internal escalation"
                  : confirmation.status === "resolved"
                    ? "Confirm ticket resolution"
                    : "Confirm reopening this ticket"}
              </p>
              <p className="mt-1 text-sm leading-6 text-amber-900">
                {confirmation.type === "escalation"
                  ? `Record escalation to ${formatLabel(escalationLevel)} and move this ticket to in progress. The current assignee will be preserved. This does not confirm an external response.`
                  : confirmation.status === "resolved"
                    ? "The ticket will move to the resolved queue with your note. This action is audited."
                    : "The ticket will return to the active queue. This action is audited."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="h-11 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white transition hover:bg-[#5c0009] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] focus-visible:ring-offset-2 disabled:opacity-60"
                  disabled={updating}
                  onClick={() => confirmation.type === "escalation"
                    ? escalateTicket()
                    : updateTicket(confirmation.status)}
                  type="button"
                >
                  {updating ? "Saving update…" : confirmation.type === "escalation"
                    ? "Confirm escalation"
                    : confirmation.status === "resolved" ? "Confirm resolution" : "Confirm reopen"}
                </button>
                <button
                  className="h-11 rounded-lg border border-amber-400 bg-white px-4 text-sm font-semibold text-amber-950 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700"
                  disabled={updating}
                  onClick={() => setConfirmation(null)}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </section>
          )}

          {!selectedTicket ? (
            <EmptyState title="Select a support ticket" detail="The full report and available staff actions will appear here." />
          ) : (
            <>
              <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#800000]">
                      {formatLabel(selectedTicket.category)} · {formatLabel(selectedTicket.requesterType)} report
                    </p>
                    <h3 className="mt-1 text-xl font-semibold">{selectedTicket.subject}</h3>
                    <p className="mt-1 text-xs text-slate-500">Ticket ID: {selectedTicket._id}</p>
                  </div>
                  <StatusBadge status={selectedTicket.status} />
                </div>
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Report</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800">{selectedTicket.message}</p>
                </div>
                <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Requester</dt>
                    <dd className="mt-1 break-all text-slate-700">{formatLabel(selectedTicket.requesterType)} · {selectedTicket.requesterId}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assignee</dt>
                    <dd className="mt-1 break-all text-slate-700">
                      {selectedTicket.assigneeId
                        ? selectedTicket.assigneeId === staff.id
                          ? `${staff.name} (you)`
                          : `Staff ID ${selectedTicket.assigneeId}`
                        : "Unassigned"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Created</dt>
                    <dd className="mt-1 text-slate-700">{formatDate(selectedTicket.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Last updated</dt>
                    <dd className="mt-1 text-slate-700">{formatDate(selectedTicket.updatedAt)}</dd>
                  </div>
                  {selectedTicket.relatedRideId && (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Related ride</dt>
                      <dd className="mt-1 break-all text-slate-700">{selectedTicket.relatedRideId}</dd>
                    </div>
                  )}
                  {selectedTicket.relatedDeliveryId && (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Related delivery</dt>
                      <dd className="mt-1 break-all text-slate-700">{selectedTicket.relatedDeliveryId}</dd>
                    </div>
                  )}
                </dl>
              </section>

              {selectedTicket.escalationLevel && (
                <section aria-label="Current escalation" className="rounded-xl border border-amber-200 bg-amber-50 p-5">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 shrink-0 text-amber-700" size={20} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Current internal escalation</p>
                      <h3 className="mt-1 font-semibold text-amber-950">{formatLabel(selectedTicket.escalationLevel)}</h3>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-amber-950">{selectedTicket.escalationReason}</p>
                      <p className="mt-2 text-xs text-amber-800">
                        Recorded {formatDate(selectedTicket.escalatedAt)} · Staff ID {selectedTicket.escalatedBy || "unknown"}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h3 className="font-semibold">Staff action</h3>
                {selectedTicket.status !== "resolved" ? (
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        className="flex h-11 items-center gap-2 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white transition hover:bg-[#5c0009] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={updating}
                        onClick={() => updateTicket("in_progress")}
                        type="button"
                      >
                        <UserCheck size={17} aria-hidden="true" />
                        {updating ? "Updating…" : selectedTicket.status === "open" ? "Assign to me & start" : "Reassign to me"}
                      </button>
                      {selectedTicket.status === "in_progress" && selectedTicket.assigneeId === staff.id && (
                        <span className="flex items-center gap-2 text-sm text-sky-800">
                          <Clock3 size={16} aria-hidden="true" /> In progress with you
                        </span>
                      )}
                    </div>
                    <label className="block text-sm font-medium text-slate-700">
                      Resolution note
                      <textarea
                        className="mt-1 min-h-28 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                        maxLength={1000}
                        onChange={(event) => setResolutionNote(event.target.value)}
                        placeholder="Explain the outcome and any follow-up completed"
                        value={resolutionNote}
                      />
                    </label>
                    <p className="-mt-2 text-xs text-slate-500">Resolution notes may be shown to the rider or driver.</p>
                    <button
                      className="flex h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={updating}
                      onClick={() => askForStatusUpdate("resolved")}
                      type="button"
                    >
                      <CheckCircle2 size={17} aria-hidden="true" /> Resolve ticket
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div className="rounded-lg bg-emerald-50 p-4 ring-1 ring-emerald-200">
                      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Resolution note</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-emerald-950">
                        {selectedTicket.resolutionNote || "No resolution note was recorded."}
                      </p>
                    </div>
                    <button
                      className="flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800000] disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={updating}
                      onClick={() => askForStatusUpdate("open")}
                      type="button"
                    >
                      <RotateCcw size={17} aria-hidden="true" /> Reopen ticket
                    </button>
                  </div>
                )}
              </section>

              {selectedTicket.status !== "resolved" && (
                <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                  <div className="flex items-start gap-3">
                    <ArrowUpRight className="mt-0.5 shrink-0 text-amber-700" size={20} aria-hidden="true" />
                    <div>
                      <h3 className="font-semibold">Escalate for internal follow-up</h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        This creates an audited operational record. It does not confirm that another team or emergency service has responded.
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,0.6fr)_minmax(0,1.4fr)]">
                    <label className="block text-sm font-medium text-slate-700">
                      Escalation team
                      <select
                        className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                        onChange={(event) => setEscalationLevel(event.target.value)}
                        value={escalationLevel}
                      >
                        {ESCALATION_LEVELS.map((level) => (
                          <option key={level} value={level}>{formatLabel(level)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      Reason
                      <textarea
                        className="mt-1 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                        maxLength={1000}
                        onChange={(event) => setEscalationReason(event.target.value)}
                        placeholder="Explain why follow-up is needed and what should be reviewed"
                        value={escalationReason}
                      />
                    </label>
                  </div>
                  <button
                    className="mt-4 flex h-11 items-center gap-2 rounded-lg bg-amber-700 px-4 text-sm font-semibold text-white transition hover:bg-amber-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={updating || detailLoading}
                    onClick={askForEscalation}
                    type="button"
                  >
                    <ArrowUpRight size={17} aria-hidden="true" /> Review escalation
                  </button>
                </section>
              )}

              <section aria-label="Staff-only internal notes" className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <div className="flex items-start gap-3">
                  <LockKeyhole className="mt-0.5 shrink-0 text-[#800000]" size={20} aria-hidden="true" />
                  <div>
                    <h3 className="font-semibold">Staff-only notes and escalation history</h3>
                    <p className="mt-1 text-sm text-slate-600">Never shown to riders or drivers. Notes are permanent and cannot be edited through the API.</p>
                  </div>
                </div>

                <div className="mt-5">
                  {detailLoading ? (
                    <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Loading staff timeline…</p>
                  ) : internalNotes.length === 0 ? (
                    <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No internal notes or escalation entries yet.</p>
                  ) : (
                    <ol className="space-y-3">
                      {internalNotes.map((note) => (
                        <li className="rounded-lg border border-slate-200 bg-slate-50 p-4" key={note._id}>
                          <div className="flex flex-wrap items-center gap-2">
                            {note.kind === "escalation"
                              ? <ArrowUpRight size={16} className="text-amber-700" aria-hidden="true" />
                              : <MessageSquareText size={16} className="text-slate-600" aria-hidden="true" />}
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              note.kind === "escalation" ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-700"
                            }`}>
                              {note.kind === "escalation" ? "Escalation" : "Internal note"}
                            </span>
                            <span className="text-xs text-slate-500">{formatDate(note.createdAt)}</span>
                          </div>
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-800">{note.note}</p>
                          <p className="mt-2 text-xs text-slate-500">
                            {note.authorName} · {formatLabel(note.authorRole)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <label className="mt-5 block text-sm font-medium text-slate-700">
                  Add internal note
                  <textarea
                    className="mt-1 min-h-28 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                    maxLength={2000}
                    onChange={(event) => setInternalNote(event.target.value)}
                    placeholder="Record staff context, a handoff, or follow-up detail"
                    value={internalNote}
                  />
                </label>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">{internalNote.length}/2000 characters</span>
                  <button
                    className="flex h-11 items-center gap-2 rounded-lg bg-slate-800 px-4 text-sm font-semibold text-white transition hover:bg-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={updating || detailLoading}
                    onClick={addInternalNote}
                    type="button"
                  >
                    <LockKeyhole size={16} aria-hidden="true" /> Add staff-only note
                  </button>
                </div>
              </section>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
