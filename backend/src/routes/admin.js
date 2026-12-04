import express from "express";
import { getDb } from "../db/database.js";
import { reseedFresh } from "../db/seed.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { logAudit } from "../services/auditLogger.js";
import { sendSuccess } from "../utils/response.js";

const router = express.Router();

router.post(
  "/reset-demo",
  requireAuth,
  requireRole("consortium_admin"),
  (req, res) => {
    const db = getDb();
    const seeded = reseedFresh(db);

    logAudit(db, {
      userId: req.user.id,
      organizationId: req.user.organization_id,
      action: "demo_reset",
      entityType: "system",
      entityId: "demo",
      req,
      metadata: {
        organizations: Object.values(seeded.orgIds).length,
        users: Object.values(seeded.userIds).length,
      },
    });

    return sendSuccess(res, {
      status: 200,
      message: "Demo data reset and reseeded successfully.",
      data: {
        organizations: Object.values(seeded.orgIds).length,
        users: Object.values(seeded.userIds).length,
        datasets: Object.values(seeded.datasetIds).length,
        completed_fraud_id: seeded.completedFraudId,
        completed_healthcare_id: seeded.completedHealthcareId,
      },
    });
  }
);

export default router;
