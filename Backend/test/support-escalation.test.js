const test = require("node:test");
const assert = require("node:assert/strict");

process.env.DATABASE_URL = "postgresql://tagride:test@localhost:5432/tagride_test";

const { getPostgresPool, closePostgres } = require("../config/postgres");
const supportRepository = require("../repositories/support.repository");
const pool = getPostgresPool();

function ticketRow(overrides = {}) {
  return {
    id: "ticket-1",
    requester_type: "user",
    requester_id: "rider-1",
    category: "safety",
    subject: "Trip safety report",
    message: "Rider report",
    status: "open",
    related_ride_id: null,
    related_delivery_id: null,
    assignee_id: "staff-original",
    resolution_note: null,
    escalation_level: "safety",
    escalation_reason: "Staff-only escalation reason",
    escalated_at: new Date("2026-12-08T10:00:00Z"),
    escalated_by: "staff-1",
    created_at: new Date("2026-12-08T09:00:00Z"),
    updated_at: new Date("2026-12-08T10:00:00Z"),
    ...overrides,
  };
}

test.after(async () => {
  await closePostgres();
});

test("requester ticket responses exclude internal notes and escalation metadata", async () => {
  pool.query = async () => ({ rows: [ticketRow()] });

  const tickets = await supportRepository.listTicketsForRequester("user", "rider-1");

  assert.equal(tickets.length, 1);
  assert.equal("internalNotes" in tickets[0], false);
  assert.equal("escalationLevel" in tickets[0], false);
  assert.equal("escalationReason" in tickets[0], false);
  assert.equal("escalatedAt" in tickets[0], false);
  assert.equal("escalatedBy" in tickets[0], false);
  assert.equal(tickets[0].status, "open");
  assert.equal(tickets[0].resolutionNote, null);
});

test("staff queue includes escalation metadata without exposing the note timeline", async () => {
  pool.query = async (sql) => sql.includes("count(*)")
    ? { rows: [{ count: 1 }] }
    : { rows: [ticketRow()] };

  const result = await supportRepository.listTicketsByStatus(["open", "in_progress"]);

  assert.equal(result.tickets[0].escalationLevel, "safety");
  assert.equal(result.tickets[0].escalationReason, "Staff-only escalation reason");
  assert.equal("internalNotes" in result.tickets[0], false);
});

test("staff ticket detail includes authored internal notes", async () => {
  pool.query = async (sql) => {
    if (sql.includes("FROM support_ticket_notes")) {
      return {
        rows: [{
          id: "note-1",
          ticket_id: "ticket-1",
          author_id: "staff-1",
          author_name: "Ada Support",
          author_role: "support",
          kind: "internal_note",
          note: "Private handoff detail",
          created_at: new Date("2026-12-08T10:01:00Z"),
        }],
      };
    }
    return { rows: [ticketRow()] };
  };

  const result = await supportRepository.findTicketWithInternalNotes("ticket-1");

  assert.equal(result.internalNotes.length, 1);
  assert.equal(result.internalNotes[0].authorName, "Ada Support");
  assert.equal(result.internalNotes[0].authorRole, "support");
  assert.equal(result.internalNotes[0].note, "Private handoff detail");
});

test("escalation is transactional and preserves the current assignee", async () => {
  const queries = [];
  let released = false;
  const client = {
    async query(sql, params = []) {
      queries.push({ sql, params });
      if (sql.includes("FOR UPDATE")) return { rows: [ticketRow()] };
      if (sql.includes("UPDATE support_tickets")) {
        return {
          rows: [ticketRow({
            status: "in_progress",
            escalation_level: params[1],
            escalation_reason: params[2],
            escalated_by: params[3],
          })],
        };
      }
      return { rows: [] };
    },
    release() {
      released = true;
    },
  };
  pool.connect = async () => client;

  const ticket = await supportRepository.escalateTicket("ticket-1", {
    authorId: "staff-1",
    level: "operations",
    reason: "Needs operational review",
  });

  const update = queries.find(({ sql }) => sql.includes("UPDATE support_tickets"));
  const note = queries.find(({ sql }) => sql.includes("INSERT INTO support_ticket_notes"));
  assert.equal(update.sql.includes("assignee_id"), false);
  assert.equal(ticket.status, "in_progress");
  assert.equal(ticket.assigneeId, "staff-original");
  assert.equal(note.params[3], "Needs operational review");
  assert.equal(queries.at(-1).sql, "COMMIT");
  assert.equal(released, true);
});

test("resolved tickets cannot be escalated and the transaction rolls back", async () => {
  const queries = [];
  let released = false;
  pool.connect = async () => ({
    async query(sql) {
      queries.push(sql);
      if (sql.includes("FOR UPDATE")) return { rows: [ticketRow({ status: "resolved" })] };
      return { rows: [] };
    },
    release() {
      released = true;
    },
  });

  await assert.rejects(
    supportRepository.escalateTicket("ticket-1", {
      authorId: "staff-1",
      level: "safety",
      reason: "Attempted escalation",
    }),
    (error) => error.code === "TICKET_RESOLVED"
  );

  assert.equal(queries.some((sql) => sql.includes("UPDATE support_tickets")), false);
  assert.equal(queries.at(-1), "ROLLBACK");
  assert.equal(released, true);
});
