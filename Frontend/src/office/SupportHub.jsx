import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { MessageSquare, Plus, Send } from "lucide-react";
import SupportQueue from "./SupportQueue";
import { EmptyState, InlineNotice, StatusBadge, TabBar } from "./shared";
import { formatDate, formatLabel, formatNaira, hasPermission, officeApi } from "./utils";

export default function SupportHub({ staff }) {
  const canWrite = hasPermission(staff, "office:support:write");
  const [tab, setTab] = useState("tickets");
  const [disputes, setDisputes] = useState([]);
  const [threads, setThreads] = useState([]);
  const [activeThread, setActiveThread] = useState("general-rider-support");
  const [messages, setMessages] = useState([]);
  const [chatText, setChatText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [disputeForm, setDisputeForm] = useState({
    disputeType: "lost_and_found", serviceType: "ride", requesterType: "user",
    requesterName: "", requesterPhone: "", subject: "", details: "", amountNgn: "0",
  });

  const loadDisputes = useCallback(async () => {
    try {
      const res = await axios.get(`${officeApi}/support/disputes`);
      setDisputes(res.data.disputes || []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load disputes.");
    }
  }, []);

  const loadChat = useCallback(async () => {
    try {
      const [tRes, mRes] = await Promise.all([
        axios.get(`${officeApi}/support/chats`),
        axios.get(`${officeApi}/support/chats/${encodeURIComponent(activeThread)}`),
      ]);
      setThreads(tRes.data.threads || []);
      setMessages(mRes.data.messages || []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load live chat.");
    }
  }, [activeThread]);

  useEffect(() => {
    if (tab === "disputes") loadDisputes();
    if (tab === "chat") loadChat();
  }, [tab, loadDisputes, loadChat]);

  const submitDispute = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/support/disputes`, disputeForm);
      setDisputeForm({
        disputeType: "lost_and_found", serviceType: "ride", requesterType: "user",
        requesterName: "", requesterPhone: "", subject: "", details: "", amountNgn: "0",
      });
      setNotice("Dispute / lost item case recorded.");
      loadDisputes();
    } catch (err) {
      setError(err.response?.data?.message || "Could not record dispute.");
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    try {
      await axios.post(`${officeApi}/support/chats/${encodeURIComponent(activeThread)}`, {
        message: chatText.trim(),
        participantName: activeThread,
      });
      setChatText("");
      loadChat();
    } catch (err) {
      setError(err.response?.data?.message || "Could not send message.");
    }
  };

  return (
    <div className="space-y-5">
      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "tickets", label: "Complaint Tickets & Escalation" },
          { key: "disputes", label: `Lost & Found / Fare & Rating Disputes (${disputes.length})` },
          { key: "chat", label: "Live Support Chat" },
        ]}
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      {tab === "tickets" && <SupportQueue staff={staff} />}

      {tab === "disputes" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitDispute}>
              <h3 className="font-semibold text-slate-900">Log Lost & Found, Fare Dispute, or Rating Dispute</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm" onChange={(e) => setDisputeForm({ ...disputeForm, disputeType: e.target.value })} value={disputeForm.disputeType}>
                  <option value="lost_and_found">Lost & Found Item</option>
                  <option value="fare_dispute">Fare Dispute & Refund</option>
                  <option value="rating_dispute">Driver / Rider Rating Dispute</option>
                </select>
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDisputeForm({ ...disputeForm, requesterName: e.target.value })} placeholder="Rider / Driver Name *" required value={disputeForm.requesterName} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDisputeForm({ ...disputeForm, subject: e.target.value })} placeholder="Subject *" required value={disputeForm.subject} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setDisputeForm({ ...disputeForm, amountNgn: e.target.value })} placeholder="Disputed Amount (NGN)" type="number" value={disputeForm.amountNgn} />
              </div>
              <textarea className="w-full rounded-lg border border-slate-300 p-3 text-sm" onChange={(e) => setDisputeForm({ ...disputeForm, details: e.target.value })} placeholder="Case details *" required rows={2} value={disputeForm.details} />
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">
                <Plus size={15} /> Log Case
              </button>
            </form>
          )}

          <div className="space-y-3">
            {disputes.map((d) => (
              <article className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200" key={d.id}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">{formatLabel(d.dispute_type)}</span>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="font-semibold text-slate-900">{d.subject}</p>
                  <p className="text-sm text-slate-600">{d.details}</p>
                  <p className="text-xs text-slate-400">
                    {d.requester_name} · {Number(d.amount_ngn) > 0 ? formatNaira(d.amount_ngn) : "Non-monetary"} · {formatDate(d.created_at)}
                  </p>
                </div>
                {canWrite && d.status !== "resolved" && (
                  <div className="flex gap-1.5">
                    <button
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                      onClick={async () => {
                        await axios.patch(`${officeApi}/support/disputes/${d.id}`, { status: "resolved", resolutionNote: "Resolved by Support" });
                        loadDisputes();
                      }}
                      type="button"
                    >
                      Resolve
                    </button>
                    <button
                      className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700"
                      onClick={async () => {
                        await axios.patch(`${officeApi}/support/disputes/${d.id}`, { status: "rejected" });
                        loadDisputes();
                      }}
                      type="button"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </article>
            ))}
            {disputes.length === 0 && <EmptyState title="No disputes or lost-and-found items logged yet" />}
          </div>
        </div>
      )}

      {tab === "chat" && (
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 space-y-2">
            <p className="text-xs font-semibold uppercase text-slate-500">Active Chat Threads</p>
            <button
              className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium ${activeThread === "general-rider-support" ? "bg-red-50 text-[#800000]" : "hover:bg-slate-50"}`}
              onClick={() => setActiveThread("general-rider-support")}
              type="button"
            >
              General Rider Support
            </button>
            <button
              className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium ${activeThread === "general-driver-support" ? "bg-red-50 text-[#800000]" : "hover:bg-slate-50"}`}
              onClick={() => setActiveThread("general-driver-support")}
              type="button"
            >
              General Driver Support
            </button>
            {threads
              .filter((t) => !["general-rider-support", "general-driver-support"].includes(t.thread_id))
              .map((t) => (
                <button
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium ${activeThread === t.thread_id ? "bg-red-50 text-[#800000]" : "hover:bg-slate-50"}`}
                  key={t.thread_id}
                  onClick={() => setActiveThread(t.thread_id)}
                  type="button"
                >
                  <p className="truncate">{t.participant_name || t.thread_id}</p>
                  <p className="truncate text-xs text-slate-400">{t.last_message}</p>
                </button>
              ))}
          </aside>

          <section className="flex h-[460px] flex-col rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 font-semibold text-slate-900">
              <MessageSquare className="text-[#800000]" size={16} />
              Thread: {activeThread}
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {messages.map((m) => (
                <div className={`max-w-[80%] rounded-xl px-3.5 py-2 text-sm ${m.sender_role === "staff" ? "ml-auto bg-[#800000] text-white" : "bg-slate-100 text-slate-900"}`} key={m.id}>
                  <p className="text-[11px] opacity-75">{m.sender_name}</p>
                  <p>{m.message}</p>
                </div>
              ))}
              {messages.length === 0 && <p className="text-center text-sm text-slate-400">No messages in this thread yet.</p>}
            </div>
            {canWrite && (
              <form className="flex gap-2 border-t border-slate-200 p-3" onSubmit={sendMessage}>
                <input
                  className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Reply to rider or driver…"
                  value={chatText}
                />
                <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white" type="submit">
                  <Send size={14} /> Send
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
