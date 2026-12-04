import express from "express";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { config } from "../config/index.js";
import { getDb } from "../db/database.js";
import { isConsortiumAdmin, requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import {
  ALLOWED_GROUP_BY,
  ALLOWED_METRICS,
  runAnalysis,
} from "../services/analysisEngine.js";
import { auditAccessDenied, logAudit } from "../services/auditLogger.js";
import { AppError, parseJsonSafe, sendSuccess } from "../utils/response.js";

const router = express.Router();

const createAnalysisSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(500).optional().default(""),
  type: z.enum(["fraud_detection", "healthcare_benchmarking"]),
  requesting_org_id: z.number().int().positive().optional(),
  participant_org_ids: z.array(z.number().int().positive()).min(1),
  min_group_size: z.number().int().min(2).max(1000).optional(),
  parameters: z.object({
    group_by: z.string().min(1),
    metric: z.string().min(1),
    date_from: z.string().min(4),
    date_to: z.string().min(4),
  }),
});

const rejectSchema = z.object({
  reason: z.string().trim().min(3).max(400),
});

function serializeAnalysis(row, participants = []) {
  return {
    id: row.id,
    uuid: row.uuid,
    title: row.title,
    description: row.description,
    type: row.type,
    requested_by: row.requested_by,
    requesting_org_id: row.requesting_org_id,
    status: row.status,
    parameters: parseJsonSafe(row.parameters, {}),
    min_group_size: row.min_group_size,
    started_at: row.started_at,
    completed_at: row.completed_at,
    failure_reason: row.failure_reason,
    created_at: row.created_at,
    participants,
  };
}

function getParticipantsForRequest(db, analysisId) {
  return db
    .prepare(
      `SELECT ap.id, ap.analysis_request_id, ap.organization_id, ap.dataset_id,
              ap.status, ap.responded_by, ap.responded_at, ap.rejection_reason,
              o.name AS organization_name, o.type AS organization_type, o.city AS organization_city
       FROM analysis_participants ap
       JOIN organizations o ON o.id = ap.organization_id
       WHERE ap.analysis_request_id = ?
       ORDER BY ap.id ASC`
    )
    .all(analysisId);
}

function assertParticipantOrAdmin(db, req, analysisId, { requireApproved = false } = {}) {
  if (isConsortiumAdmin(req.user)) return null;
  const participant = db
    .prepare(
      "SELECT * FROM analysis_participants WHERE analysis_request_id = ? AND organization_id = ?"
    )
    .get(analysisId, req.user.organization_id);

  if (!participant) {
    auditAccessDenied(
      db,
      req,
      "Organization is not a participant in this analysis",
      "analysis_request",
      analysisId
    );
    throw new AppError(403, "Forbidden: your organization is not a participant in this analysis.");
  }

  if (requireApproved && participant.status !== "approved") {
    auditAccessDenied(
      db,
      req,
      `Participant status '${participant.status}' cannot access results`,
      "analysis_request",
      analysisId
    );
    throw new AppError(403, "Forbidden: only approved participating organizations may view results.");
  }

  return participant;
}

export function createAnalysisHandler(req, res) {
  const db = getDb();
  const body = req.validated;
  const { type, parameters } = body;

  const allowedGroups = ALLOWED_GROUP_BY[type];
  const allowedMetrics = ALLOWED_METRICS[type];

  if (!allowedGroups.includes(parameters.group_by)) {
    throw new AppError(422, "Validation failed.", {
      "parameters.group_by": [
        `Allowed group_by for ${type}: ${allowedGroups.join(", ")}`,
      ],
    });
  }
  if (!allowedMetrics.includes(parameters.metric)) {
    throw new AppError(422, "Validation failed.", {
      "parameters.metric": [
        `Allowed metrics for ${type}: ${allowedMetrics.join(", ")}`,
      ],
    });
  }

  const requesterOrgId = isConsortiumAdmin(req.user)
    ? body.requesting_org_id ?? req.user.organization_id ?? body.participant_org_ids[0]
    : req.user.organization_id;

  if (!requesterOrgId) {
    throw new AppError(422, "Validation failed.", {
      requesting_org_id: ["Requester must belong to an organization."],
    });
  }

  const uniqueOrgIds = Array.from(
    new Set([requesterOrgId, ...body.participant_org_ids])
  );

  if (uniqueOrgIds.length < config.minParticipatingOrgs) {
    throw new AppError(422, "Validation failed.", {
      participant_org_ids: [
        `At least ${config.minParticipatingOrgs} unique participating organizations (including requester) are required.`,
      ],
    });
  }

  const expectedOrgType = type === "fraud_detection" ? "bank" : "hospital";
  const expectedDomain = type === "fraud_detection" ? "fraud" : "healthcare";

  const participantBindings = [];
  for (const orgId of uniqueOrgIds) {
    const org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(orgId);

    if (!org || org.status !== "active") {
      throw new AppError(422, "Validation failed.", {
        participant_org_ids: [`Organization ${orgId} is missing or suspended.`],
      });
    }
    if (org.type !== expectedOrgType) {
      throw new AppError(422, "Validation failed.", {
        participant_org_ids: [
          `Organization '${org.name}' is a '${org.type}', expected '${expectedOrgType}' for ${type}.`,
        ],
      });
    }

    const dataset = db
      .prepare(
        `SELECT * FROM datasets
         WHERE organization_id = ? AND domain = ? AND status = 'active'
         ORDER BY id ASC LIMIT 1`
      )
      .get(orgId, expectedDomain);

    if (!dataset) {
      throw new AppError(422, "Validation failed.", {
        participant_org_ids: [
          `Organization '${org.name}' has no active '${expectedDomain}' dataset.`,
        ],
      });
    }

    participantBindings.push({ orgId, datasetId: dataset.id });
  }

  const now = new Date().toISOString();
  const minGroupSize = body.min_group_size ?? config.minGroupSize;

  const createdId = db.transaction(() => {
    const arRes = db
      .prepare(
        `INSERT INTO analysis_requests (
          uuid, title, description, type, requested_by, requesting_org_id,
          status, parameters, min_group_size, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?)`
      )
      .run(
        uuidv4(),
        body.title,
        body.description,
        type,
        req.user.id,
        requesterOrgId,
        JSON.stringify(parameters),
        minGroupSize,
        now
      );

    const reqId = Number(arRes.lastInsertRowid);
    const insertPart = db.prepare(
      `INSERT INTO analysis_participants (
        analysis_request_id, organization_id, dataset_id, status, responded_by, responded_at
      ) VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const binding of participantBindings) {
      const isRequester = binding.orgId === requesterOrgId;
      insertPart.run(
        reqId,
        binding.orgId,
        binding.datasetId,
        isRequester ? "approved" : "pending",
        isRequester ? req.user.id : null,
        isRequester ? now : null
      );
    }

    return reqId;
  })();

  const created = db
    .prepare("SELECT * FROM analysis_requests WHERE id = ?")
    .get(createdId);
  const participants = getParticipantsForRequest(db, createdId);

  logAudit(db, {
    userId: req.user.id,
    organizationId: requesterOrgId,
    action: "analysis_created",
    entityType: "analysis_request",
    entityId: createdId,
    req,
    metadata: { type, participants: uniqueOrgIds },
  });

  return sendSuccess(res, {
    status: 201,
    message: "Analysis request created and sent for participant approval.",
    data: serializeAnalysis(created, participants),
  });
}

router.post(
  "/",
  requireAuth,
  requireRole("consortium_admin", "org_admin", "analyst"),
  validateBody(createAnalysisSchema),
  createAnalysisHandler
);

router.get("/", requireAuth, (req, res) => {
  const db = getDb();
  let rows;
  if (isConsortiumAdmin(req.user)) {
    rows = db
      .prepare("SELECT * FROM analysis_requests ORDER BY id DESC")
      .all();
  } else {
    rows = db
      .prepare(
        `SELECT DISTINCT ar.*
         FROM analysis_requests ar
         LEFT JOIN analysis_participants ap ON ap.analysis_request_id = ar.id
         WHERE ar.requesting_org_id = ? OR ap.organization_id = ?
         ORDER BY ar.id DESC`
      )
      .all(req.user.organization_id, req.user.organization_id);
  }

  const data = rows.map((row) =>
    serializeAnalysis(row, getParticipantsForRequest(db, row.id))
  );

  return sendSuccess(res, {
    message: "Analysis requests retrieved.",
    data,
    meta: { total: data.length },
  });
});

export function getPendingApprovalsHandler(req, res) {
  const db = getDb();
  if (!req.user.organization_id) {
    return sendSuccess(res, {
      message: "Pending approvals retrieved.",
      data: [],
      meta: { total: 0 },
    });
  }

  const rows = db
    .prepare(
      `SELECT ap.id AS participant_id, ap.status AS participant_status,
              ar.*, o.name AS requesting_org_name
       FROM analysis_participants ap
       JOIN analysis_requests ar ON ar.id = ap.analysis_request_id
       JOIN organizations o ON o.id = ar.requesting_org_id
       WHERE ap.organization_id = ?
         AND ap.status = 'pending'
         AND ar.status = 'pending_approval'
       ORDER BY ar.id DESC`
    )
    .all(req.user.organization_id);

  const data = rows.map((r) => ({
    participant_id: r.participant_id,
    participant_status: r.participant_status,
    requesting_org_name: r.requesting_org_name,
    ...serializeAnalysis(r, getParticipantsForRequest(db, r.id)),
  }));

  return sendSuccess(res, {
    message: "Pending approvals retrieved.",
    data,
    meta: { total: data.length },
  });
}

router.get("/:id", requireAuth, (req, res) => {
  const db = getDb();
  const analysis = db
    .prepare("SELECT * FROM analysis_requests WHERE id = ?")
    .get(req.params.id);
  if (!analysis) {
    throw new AppError(404, "Analysis request not found.");
  }

  assertParticipantOrAdmin(db, req, analysis.id);
  const participants = getParticipantsForRequest(db, analysis.id);

  return sendSuccess(res, {
    message: "Analysis details retrieved.",
    data: serializeAnalysis(analysis, participants),
  });
});

router.get("/:id/status", requireAuth, (req, res) => {
  const db = getDb();
  const analysis = db
    .prepare("SELECT * FROM analysis_requests WHERE id = ?")
    .get(req.params.id);
  if (!analysis) {
    throw new AppError(404, "Analysis request not found.");
  }

  assertParticipantOrAdmin(db, req, analysis.id);
  const participants = getParticipantsForRequest(db, analysis.id);

  return sendSuccess(res, {
    message: "Analysis status retrieved.",
    data: {
      id: analysis.id,
      uuid: analysis.uuid,
      status: analysis.status,
      started_at: analysis.started_at,
      completed_at: analysis.completed_at,
      failure_reason: analysis.failure_reason,
      participants,
    },
  });
});

function handleApprovalDecision(req, res, decision, reason = null) {
  const db = getDb();
  const analysis = db
    .prepare("SELECT * FROM analysis_requests WHERE id = ?")
    .get(req.params.id);
  if (!analysis) {
    throw new AppError(404, "Analysis request not found.");
  }

  const participant = db
    .prepare(
      "SELECT * FROM analysis_participants WHERE analysis_request_id = ? AND organization_id = ?"
    )
    .get(analysis.id, req.user.organization_id);

  if (!participant) {
    auditAccessDenied(
      db,
      req,
      "Non-participant attempted to approve/reject analysis",
      "analysis_request",
      analysis.id
    );
    throw new AppError(
      403,
      "Forbidden: only participating organizations may approve or reject."
    );
  }

  if (participant.status !== "pending") {
    throw new AppError(422, "Validation failed.", {
      status: [`Your organization already responded with '${participant.status}'.`],
    });
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE analysis_participants
     SET status = ?, responded_by = ?, responded_at = ?, rejection_reason = ?
     WHERE id = ?`
  ).run(decision, req.user.id, now, reason, participant.id);

  logAudit(db, {
    userId: req.user.id,
    organizationId: req.user.organization_id,
    action: decision === "approved" ? "analysis_approved" : "analysis_rejected",
    entityType: "analysis_request",
    entityId: analysis.id,
    req,
    metadata: reason ? { reason } : {},
  });

  const allParticipants = getParticipantsForRequest(db, analysis.id);
  const pendingCount = allParticipants.filter((p) => p.status === "pending").length;
  const approvedCount = allParticipants.filter((p) => p.status === "approved").length;

  let finalAnalysis = analysis;
  if (pendingCount === 0) {
    if (approvedCount >= config.minParticipatingOrgs) {
      db.prepare("UPDATE analysis_requests SET status = 'approved' WHERE id = ?").run(
        analysis.id
      );
      finalAnalysis = runAnalysis(db, analysis.id, {
        actorUserId: req.user.id,
        req,
      });
    } else {
      const nextStatus =
        approvedCount <= 1 ? "rejected" : "insufficient_participants";
      db.prepare(
        "UPDATE analysis_requests SET status = ?, completed_at = ? WHERE id = ?"
      ).run(nextStatus, now, analysis.id);
      finalAnalysis = db
        .prepare("SELECT * FROM analysis_requests WHERE id = ?")
        .get(analysis.id);
    }
  } else {
    finalAnalysis = db
      .prepare("SELECT * FROM analysis_requests WHERE id = ?")
      .get(analysis.id);
  }

  return sendSuccess(res, {
    message:
      decision === "approved"
        ? "Analysis participation approved."
        : "Analysis participation rejected.",
    data: serializeAnalysis(
      finalAnalysis,
      getParticipantsForRequest(db, analysis.id)
    ),
  });
}

router.post(
  "/:id/approve",
  requireAuth,
  requireRole("org_admin"),
  (req, res) => handleApprovalDecision(req, res, "approved", null)
);

router.post(
  "/:id/reject",
  requireAuth,
  requireRole("org_admin"),
  validateBody(rejectSchema),
  (req, res) =>
    handleApprovalDecision(req, res, "rejected", req.validated.reason)
);

router.get("/:id/results", requireAuth, (req, res) => {
  const db = getDb();
  const analysis = db
    .prepare("SELECT * FROM analysis_requests WHERE id = ?")
    .get(req.params.id);
  if (!analysis) {
    throw new AppError(404, "Analysis request not found.");
  }

  assertParticipantOrAdmin(db, req, analysis.id, { requireApproved: true });

  const results = db
    .prepare(
      "SELECT * FROM analysis_results WHERE analysis_request_id = ? ORDER BY id ASC"
    )
    .all(analysis.id)
    .map((r) => ({
      id: r.id,
      metric_key: r.metric_key,
      group_label: r.group_label,
      value: r.suppressed ? null : r.value,
      sample_size: r.sample_size,
      participating_orgs: r.participating_orgs,
      suppressed: Boolean(r.suppressed),
      meta: parseJsonSafe(r.meta, {}),
    }));

  const participants = getParticipantsForRequest(db, analysis.id).map((p) => ({
    organization_id: p.organization_id,
    organization_name: p.organization_name,
    organization_type: p.organization_type,
    status: p.status,
    responded_at: p.responded_at,
  }));

  const approvedCount = participants.filter((p) => p.status === "approved").length;

  logAudit(db, {
    userId: req.user.id,
    organizationId: req.user.organization_id,
    action: "results_viewed",
    entityType: "analysis_request",
    entityId: analysis.id,
    req,
  });

  return sendSuccess(res, {
    message: "Aggregated consortium results retrieved.",
    data: {
      analysis: serializeAnalysis(analysis, participants),
      results,
      privacy_summary: {
        raw_records_shared: 0,
        min_group_size: analysis.min_group_size,
        groups_total: results.length,
        groups_suppressed: results.filter((r) => r.suppressed).length,
        participating_orgs_count: approvedCount,
      },
    },
  });
});

export default router;
