const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");

function mapTicket(row, { staffView = true } = {}) {
  if (!row) return null;
  return {
    _id: row.id,
    requesterType: row.requester_type,
    requesterId: row.requester_id,
    category: row.category,
    subject: row.subject,
    message: row.message,
    status: row.status,
    relatedRideId: row.related_ride_id,
    relatedDeliveryId: row.related_delivery_id,
    assigneeId: row.assignee_id,
    resolutionNote: row.resolution_note,
    ...(staffView ? {
      escalationLevel: row.escalation_level,
      escalationReason: row.escalation_reason,
      escalatedAt: row.escalated_at,
      escalatedBy: row.escalated_by,
    } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRequesterTicket(row) {
  return mapTicket(row, { staffView: false });
}

async function createTicket({
  requesterType,
  requesterId,
  category,
  subject,
  message,
  relatedRideId = null,
  relatedDeliveryId = null,
}) {
  const id = createId();
  const result = await getPostgresPool().query(
    `INSERT INTO support_tickets
       (id, requester_type, requester_id, category, subject, message,
        related_ride_id, related_delivery_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      id,
      requesterType,
      recordId(requesterId),
      category,
      subject,
      message,
      relatedRideId ? recordId(relatedRideId) : null,
      relatedDeliveryId ? recordId(relatedDeliveryId) : null,
    ]
  );
  return mapRequesterTicket(result.rows[0]);
}

async function listTicketsForRequester(requesterType, requesterId, { limit = 50 } = {}) {
  const result = await getPostgresPool().query(
    `SELECT * FROM support_tickets
     WHERE requester_type = $1 AND requester_id = $2
     ORDER BY created_at DESC
     LIMIT $3`,
    [requesterType, recordId(requesterId), limit]
  );
  return result.rows.map(mapRequesterTicket);
}

async function listTicketsByStatus(statuses, { page = 1, limit = 25 } = {}) {
  const offset = (page - 1) * limit;
  const result = await getPostgresPool().query(
    `SELECT * FROM support_tickets
     WHERE status = ANY($1::text[])
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [statuses, limit, offset]
  );
  const count = await getPostgresPool().query(
    `SELECT count(*)::int AS count FROM support_tickets WHERE status = ANY($1::text[])`,
    [statuses]
  );
  return {
    tickets: result.rows.map(mapTicket),
    total: count.rows[0].count,
    page,
    limit,
  };
}

async function findTicketById(id) {
  const result = await getPostgresPool().query(
    `SELECT * FROM support_tickets WHERE id = $1`,
    [recordId(id)]
  );
  return mapTicket(result.rows[0]);
}

async function updateTicket(id, { status, assigneeId, resolutionNote }) {
  const result = await getPostgresPool().query(
    `UPDATE support_tickets
     SET status = COALESCE($2, status),
         assignee_id = COALESCE($3, assignee_id),
         resolution_note = COALESCE($4, resolution_note),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [recordId(id), status || null, assigneeId || null, resolutionNote || null]
  );
  return mapTicket(result.rows[0]);
}

function mapInternalNote(row) {
  return {
    _id: row.id,
    ticketId: row.ticket_id,
    authorId: row.author_id,
    authorName: row.author_name || "Unknown staff member",
    authorRole: row.author_role,
    kind: row.kind,
    note: row.note,
    createdAt: row.created_at,
  };
}

async function listInternalNotes(ticketId, client = getPostgresPool()) {
  const result = await client.query(
    `SELECT notes.*, staff.data->>'name' AS author_name, staff.role AS author_role
     FROM support_ticket_notes notes
     JOIN office_staff staff ON staff.id = notes.author_id
     WHERE notes.ticket_id = $1
     ORDER BY notes.created_at ASC`,
    [recordId(ticketId)]
  );
  return result.rows.map(mapInternalNote);
}

async function findTicketWithInternalNotes(id) {
  const ticket = await findTicketById(id);
  if (!ticket) return null;
  const internalNotes = await listInternalNotes(id);
  return { ticket, internalNotes };
}

async function addInternalNote(id, { authorId, note }) {
  const result = await getPostgresPool().query(
    `INSERT INTO support_ticket_notes (id, ticket_id, author_id, kind, note)
     VALUES ($1, $2, $3, 'internal_note', $4)
     RETURNING *`,
    [createId(), recordId(id), recordId(authorId), note]
  );
  const notes = await listInternalNotes(id);
  return notes.find((item) => item._id === result.rows[0].id);
}

async function escalateTicket(id, { authorId, level, reason }) {
  const pool = getPostgresPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      "SELECT * FROM support_tickets WHERE id = $1 FOR UPDATE",
      [recordId(id)]
    );
    if (!current.rows[0]) {
      const error = new Error("Ticket not found");
      error.code = "TICKET_NOT_FOUND";
      throw error;
    }
    if (current.rows[0].status === "resolved") {
      const error = new Error("Resolved tickets must be reopened before escalation");
      error.code = "TICKET_RESOLVED";
      throw error;
    }

    const updated = await client.query(
      `UPDATE support_tickets
       SET status = 'in_progress',
           escalation_level = $2,
           escalation_reason = $3,
           escalated_at = now(),
           escalated_by = $4,
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [recordId(id), level, reason, recordId(authorId)]
    );
    await client.query(
      `INSERT INTO support_ticket_notes (id, ticket_id, author_id, kind, note)
       VALUES ($1, $2, $3, 'escalation', $4)`,
      [createId(), recordId(id), recordId(authorId), reason]
    );
    await client.query("COMMIT");
    return mapTicket(updated.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createTicket,
  listTicketsForRequester,
  listTicketsByStatus,
  findTicketById,
  findTicketWithInternalNotes,
  updateTicket,
  addInternalNote,
  escalateTicket,
};
