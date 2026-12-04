import express from "express";
import { getDb } from "../db/database.js";
import { isConsortiumAdmin, requireAuth, requireRole } from "../middleware/auth.js";
import { parseJsonSafe, sendSuccess } from "../utils/response.js";

const router = express.Router();

router.get(
  "/",
  requireAuth,
  requireRole("consortium_admin", "org_admin", "auditor"),
  (req, res) => {
    const db = getDb();
    const { action, user_id, date_from, date_to } = req.query;
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(100, Math.max(1, Number(req.query.per_page || 20)));
    const offset = (page - 1) * perPage;

    const clauses = [];
    const params = [];

    if (!isConsortiumAdmin(req.user)) {
      clauses.push("al.organization_id = ?");
      params.push(req.user.organization_id);
    }
    if (action) {
      clauses.push("al.action = ?");
      params.push(String(action));
    }
    if (user_id) {
      clauses.push("al.user_id = ?");
      params.push(Number(user_id));
    }
    if (date_from) {
      clauses.push("al.created_at >= ?");
      params.push(`${date_from}T00:00:00`);
    }
    if (date_to) {
      clauses.push("al.created_at <= ?");
      params.push(`${date_to}T23:59:59.999Z`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

    const total = db
      .prepare(`SELECT COUNT(*) AS cnt FROM audit_logs al ${where}`)
      .get(...params).cnt;

    const rows = db
      .prepare(
        `SELECT al.*, u.name AS user_name, u.email AS user_email
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.user_id
         ${where}
         ORDER BY al.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, offset);

    const data = rows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      user_name: r.user_name ?? null,
      user_email: r.user_email ?? null,
      organization_id: r.organization_id,
      action: r.action,
      entity_type: r.entity_type,
      entity_id: r.entity_id,
      ip_address: r.ip_address,
      user_agent: r.user_agent,
      metadata: parseJsonSafe(r.metadata, {}),
      created_at: r.created_at,
    }));

    return sendSuccess(res, {
      message: "Audit logs retrieved.",
      data,
      meta: {
        page,
        per_page: perPage,
        total,
        total_pages: Math.ceil(total / perPage) || 1,
      },
    });
  }
);

export default router;
