import express from "express";
import { z } from "zod";
import { getDb } from "../db/database.js";
import {
  assertSameOrgOrAdmin,
  isConsortiumAdmin,
  requireAuth,
  requireRole,
} from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { logAudit } from "../services/auditLogger.js";
import {
  AppError,
  parseJsonSafe,
  sendSuccess,
  serializeDatasetCatalog,
  serializeDatasetFull,
} from "../utils/response.js";

const router = express.Router();

const createDatasetSchema = z.object({
  organization_id: z.number().int().positive().optional(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional().default(""),
  domain: z.enum(["fraud", "healthcare"]),
  record_count: z.number().int().nonnegative().default(0),
  schema_metadata: z
    .array(
      z.union([
        z.string().min(1),
        z.object({
          name: z.string().min(1),
          type: z.string().optional(),
          description: z.string().optional(),
        }),
      ])
    )
    .min(1),
  data_period_start: z.string().min(4),
  data_period_end: z.string().min(4),
  access_level: z.enum(["aggregate_only"]).default("aggregate_only"),
  status: z.enum(["active", "inactive"]).default("active"),
});

const updateDatasetSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(500).optional(),
  record_count: z.number().int().nonnegative().optional(),
  schema_metadata: z
    .array(
      z.union([
        z.string().min(1),
        z.object({
          name: z.string().min(1),
          type: z.string().optional(),
          description: z.string().optional(),
        }),
      ])
    )
    .optional(),
  data_period_start: z.string().min(4).optional(),
  data_period_end: z.string().min(4).optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

router.get("/", requireAuth, (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT d.*, o.name AS org_name, o.status AS org_status
       FROM datasets d
       JOIN organizations o ON o.id = d.organization_id
       ORDER BY d.id ASC`
    )
    .all();

  if (isConsortiumAdmin(req.user)) {
    return sendSuccess(res, {
      message: "Datasets retrieved.",
      data: rows.map((r) => ({ ...serializeDatasetFull(r), is_own: true })),
      meta: { total: rows.length },
    });
  }

  const result = rows
    .filter(
      (r) =>
        r.organization_id === req.user.organization_id ||
        (r.status === "active" && r.org_status === "active")
    )
    .map((r) =>
      r.organization_id === req.user.organization_id
        ? { ...serializeDatasetFull(r), organization_name: r.org_name, is_own: true }
        : { ...serializeDatasetCatalog(r, r.org_name), is_own: false }
    );

  return sendSuccess(res, {
    message: "Datasets catalog retrieved.",
    data: result,
    meta: { total: result.length },
  });
});

router.post(
  "/",
  requireAuth,
  requireRole("consortium_admin", "org_admin"),
  validateBody(createDatasetSchema),
  (req, res) => {
    const db = getDb();
    const body = req.validated;

    const targetOrgId = isConsortiumAdmin(req.user)
      ? body.organization_id ?? req.user.organization_id
      : req.user.organization_id;

    if (!targetOrgId) {
      throw new AppError(422, "Validation failed.", {
        organization_id: ["Organization is required."],
      });
    }

    const org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(targetOrgId);
    if (!org) {
      throw new AppError(404, "Organization not found.");
    }

    const expectedDomain = org.type === "bank" ? "fraud" : "healthcare";
    if (body.domain !== expectedDomain) {
      throw new AppError(422, "Validation failed.", {
        domain: [
          `Organization of type '${org.type}' may only register '${expectedDomain}' datasets.`,
        ],
      });
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO datasets (
          organization_id, name, description, domain, record_count,
          schema_metadata, data_period_start, data_period_end, access_level, status, last_refreshed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        org.id,
        body.name,
        body.description,
        body.domain,
        body.record_count,
        JSON.stringify(body.schema_metadata),
        body.data_period_start,
        body.data_period_end,
        body.access_level,
        body.status,
        now
      );

    const created = db
      .prepare("SELECT * FROM datasets WHERE id = ?")
      .get(result.lastInsertRowid);

    logAudit(db, {
      userId: req.user.id,
      organizationId: org.id,
      action: "dataset_created",
      entityType: "dataset",
      entityId: created.id,
      req,
      metadata: { name: created.name, domain: created.domain },
    });

    return sendSuccess(res, {
      status: 201,
      message: "Dataset registered.",
      data: serializeDatasetFull(created),
    });
  }
);

router.get("/:id", requireAuth, (req, res) => {
  const db = getDb();
  const ds = db.prepare("SELECT * FROM datasets WHERE id = ?").get(req.params.id);
  if (!ds) {
    throw new AppError(404, "Dataset not found.");
  }

  assertSameOrgOrAdmin(db, req, ds.organization_id, "dataset", ds.id);

  return sendSuccess(res, {
    message: "Dataset metadata retrieved.",
    data: serializeDatasetFull(ds),
  });
});

router.get("/:id/metadata", requireAuth, (req, res) => {
  const db = getDb();
  const ds = db.prepare("SELECT * FROM datasets WHERE id = ?").get(req.params.id);
  if (!ds) {
    throw new AppError(404, "Dataset not found.");
  }

  assertSameOrgOrAdmin(db, req, ds.organization_id, "dataset", ds.id);

  return sendSuccess(res, {
    message: "Dataset schema metadata retrieved.",
    data: {
      id: ds.id,
      name: ds.name,
      domain: ds.domain,
      record_count: ds.record_count,
      data_period_start: ds.data_period_start,
      data_period_end: ds.data_period_end,
      access_level: ds.access_level,
      schema_metadata: parseJsonSafe(ds.schema_metadata, []),
    },
  });
});

router.put(
  "/:id",
  requireAuth,
  requireRole("consortium_admin", "org_admin"),
  validateBody(updateDatasetSchema),
  (req, res) => {
    const db = getDb();
    const ds = db.prepare("SELECT * FROM datasets WHERE id = ?").get(req.params.id);
    if (!ds) {
      throw new AppError(404, "Dataset not found.");
    }

    assertSameOrgOrAdmin(db, req, ds.organization_id, "dataset", ds.id);

    const patch = req.validated;
    db.prepare(
      `UPDATE datasets
       SET name = ?, description = ?, record_count = ?, schema_metadata = ?,
           data_period_start = ?, data_period_end = ?, status = ?, last_refreshed_at = ?
       WHERE id = ?`
    ).run(
      patch.name ?? ds.name,
      patch.description ?? ds.description,
      patch.record_count ?? ds.record_count,
      patch.schema_metadata
        ? JSON.stringify(patch.schema_metadata)
        : ds.schema_metadata,
      patch.data_period_start ?? ds.data_period_start,
      patch.data_period_end ?? ds.data_period_end,
      patch.status ?? ds.status,
      new Date().toISOString(),
      ds.id
    );

    const updated = db.prepare("SELECT * FROM datasets WHERE id = ?").get(ds.id);

    logAudit(db, {
      userId: req.user.id,
      organizationId: ds.organization_id,
      action: "dataset_updated",
      entityType: "dataset",
      entityId: ds.id,
      req,
    });

    return sendSuccess(res, {
      message: "Dataset updated.",
      data: serializeDatasetFull(updated),
    });
  }
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("consortium_admin", "org_admin"),
  (req, res) => {
    const db = getDb();
    const ds = db.prepare("SELECT * FROM datasets WHERE id = ?").get(req.params.id);
    if (!ds) {
      throw new AppError(404, "Dataset not found.");
    }

    assertSameOrgOrAdmin(db, req, ds.organization_id, "dataset", ds.id);

    db.prepare("DELETE FROM datasets WHERE id = ?").run(ds.id);

    logAudit(db, {
      userId: req.user.id,
      organizationId: ds.organization_id,
      action: "dataset_deleted",
      entityType: "dataset",
      entityId: ds.id,
      req,
    });

    return sendSuccess(res, {
      message: "Dataset deleted.",
      data: null,
    });
  }
);

export default router;
