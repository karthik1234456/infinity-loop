import express from "express";
import { config } from "../config/index.js";
import { getDb } from "../db/database.js";
import { isConsortiumAdmin, requireAuth } from "../middleware/auth.js";
import { parseJsonSafe, sendSuccess } from "../utils/response.js";

const router = express.Router();

function getCompletedAnalysesForOrg(db, user, typeFilter = null) {
  const admin = isConsortiumAdmin(user);
  let sql = `
    SELECT DISTINCT ar.*
    FROM analysis_requests ar
    LEFT JOIN analysis_participants ap ON ap.analysis_request_id = ar.id
    WHERE ar.status = 'completed'
  `;
  const params = [];

  if (!admin) {
    sql += ` AND ap.organization_id = ? AND ap.status = 'approved'`;
    params.push(user.organization_id);
  }
  if (typeFilter) {
    sql += ` AND ar.type = ?`;
    params.push(typeFilter);
  }
  sql += ` ORDER BY ar.id DESC`;

  return db.prepare(sql).all(...params);
}

function computeConsortiumFraudBreakdown(db, groupCol, minGroupSize = config.minGroupSize) {
  const allowed = ["merchant_category", "channel", "region"];
  if (!allowed.includes(groupCol)) return [];

  const rows = db
    .prepare(
      `SELECT ${groupCol} AS label,
              COUNT(*) AS sample_size,
              COUNT(DISTINCT organization_id) AS org_count,
              COALESCE(SUM(is_fraud), 0) AS fraud_cnt
       FROM bank_transactions
       GROUP BY ${groupCol}
       ORDER BY sample_size DESC`
    )
    .all();

  return rows.map((r) => {
    const suppressed = r.sample_size < minGroupSize || r.org_count < 2;
    return {
      label: String(r.label),
      value: suppressed ? null : Math.round((r.fraud_cnt / r.sample_size) * 10000) / 100,
      sample_size: r.sample_size,
      participating_orgs: r.org_count,
      suppressed,
    };
  });
}

function computeHealthcareBenchmarks(db, orgId, minGroupSize = config.minGroupSize) {
  const consortium = db
    .prepare(
      `SELECT diagnosis_group AS label,
              COUNT(*) AS sample_size,
              COUNT(DISTINCT organization_id) AS org_count,
              COALESCE(SUM(readmitted_30d), 0) AS readmit_cnt,
              COALESCE(SUM(length_of_stay), 0) AS sum_los,
              COALESCE(SUM(total_cost), 0) AS sum_cost
       FROM patient_encounters
       GROUP BY diagnosis_group
       ORDER BY sample_size DESC`
    )
    .all();

  const ownRows = orgId
    ? db
        .prepare(
          `SELECT diagnosis_group AS label,
                  COUNT(*) AS cnt,
                  COALESCE(SUM(readmitted_30d), 0) AS readmit_cnt,
                  COALESCE(SUM(length_of_stay), 0) AS sum_los,
                  COALESCE(SUM(total_cost), 0) AS sum_cost
           FROM patient_encounters
           WHERE organization_id = ?
           GROUP BY diagnosis_group`
        )
        .all(orgId)
    : [];

  const ownMap = new Map(ownRows.map((o) => [String(o.label), o]));

  const visible = consortium.filter(
    (c) => c.sample_size >= minGroupSize && c.org_count >= 2
  );

  return visible.map((c) => {
    const own = ownMap.get(String(c.label));
    return {
      label: String(c.label),
      sample_size: c.sample_size,
      consortium_readmission_rate: Math.round((c.readmit_cnt / c.sample_size) * 10000) / 100,
      my_readmission_rate:
        own && own.cnt > 0 ? Math.round((own.readmit_cnt / own.cnt) * 10000) / 100 : null,
      consortium_avg_los: Math.round((c.sum_los / c.sample_size) * 100) / 100,
      my_avg_los: own && own.cnt > 0 ? Math.round((own.sum_los / own.cnt) * 100) / 100 : null,
      consortium_avg_cost: Math.round((c.sum_cost / c.sample_size) * 100) / 100,
      my_avg_cost: own && own.cnt > 0 ? Math.round((own.sum_cost / own.cnt) * 100) / 100 : null,
    };
  });
}

router.get("/summary", requireAuth, (req, res) => {
  const db = getDb();
  const admin = isConsortiumAdmin(req.user);
  const completed = getCompletedAnalysesForOrg(db, req.user);

  const activeAnalyses = admin
    ? db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM analysis_requests WHERE status IN ('pending_approval', 'approved', 'running')"
        )
        .get().cnt
    : db
        .prepare(
          `SELECT COUNT(DISTINCT ar.id) AS cnt
           FROM analysis_requests ar
           LEFT JOIN analysis_participants ap ON ap.analysis_request_id = ar.id
           WHERE ar.status IN ('pending_approval', 'approved', 'running')
             AND (ar.requesting_org_id = ? OR ap.organization_id = ?)`
        )
        .get(req.user.organization_id, req.user.organization_id).cnt;

  const pendingApprovals = req.user.organization_id
    ? db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM analysis_participants ap
           JOIN analysis_requests ar ON ar.id = ap.analysis_request_id
           WHERE ap.organization_id = ? AND ap.status = 'pending' AND ar.status = 'pending_approval'`
        )
        .get(req.user.organization_id).cnt
    : db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM analysis_requests WHERE status = 'pending_approval'"
        )
        .get().cnt;

  const orgCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM organizations WHERE status = 'active'")
    .get().cnt;
  const datasetCount = admin
    ? db.prepare("SELECT COUNT(*) AS cnt FROM datasets WHERE status = 'active'").get().cnt
    : db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM datasets WHERE status = 'active' AND organization_id = ?"
        )
        .get(req.user.organization_id).cnt;

  const completedIds = completed.map((a) => a.id);
  let suppressedGroups = 0;
  if (completedIds.length > 0) {
    const placeholders = completedIds.map(() => "?").join(",");
    suppressedGroups = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM analysis_results
         WHERE analysis_request_id IN (${placeholders}) AND suppressed = 1`
      )
      .get(...completedIds).cnt;
  }

  const fraudIds = completed
    .filter((a) => a.type === "fraud_detection")
    .map((a) => a.id);
  const healthcareIds = completed
    .filter((a) => a.type === "healthcare_benchmarking")
    .map((a) => a.id);

  let avgFraudRate = null;
  if (fraudIds.length > 0) {
    const placeholders = fraudIds.map(() => "?").join(",");
    const row = db
      .prepare(
        `SELECT AVG(value) AS avg_val FROM analysis_results
         WHERE analysis_request_id IN (${placeholders})
           AND metric_key = 'fraud_rate' AND suppressed = 0 AND value IS NOT NULL`
      )
      .get(...fraudIds);
    if (row?.avg_val != null) {
      avgFraudRate = Math.round(row.avg_val * 100) / 100;
    }
  }

  let avgReadmissionRate = null;
  if (healthcareIds.length > 0) {
    const placeholders = healthcareIds.map(() => "?").join(",");
    const row = db
      .prepare(
        `SELECT AVG(value) AS avg_val FROM analysis_results
         WHERE analysis_request_id IN (${placeholders})
           AND metric_key = 'readmission_rate' AND suppressed = 0 AND value IS NOT NULL`
      )
      .get(...healthcareIds);
    if (row?.avg_val != null) {
      avgReadmissionRate = Math.round(row.avg_val * 100) / 100;
    }
  }

  return sendSuccess(res, {
    message: "Consortium insights summary retrieved.",
    data: {
      completed_analyses: completed.length,
      active_analyses: activeAnalyses,
      pending_approvals: pendingApprovals,
      active_organizations: orgCount,
      datasets_count: datasetCount,
      suppressed_groups: suppressedGroups,
      avg_fraud_rate: avgFraudRate,
      avg_readmission_rate: avgReadmissionRate,
    },
  });
});

router.get("/fraud", requireAuth, (req, res) => {
  const db = getDb();
  const completed = getCompletedAnalysesForOrg(db, req.user, "fraud_detection");
  if (completed.length === 0) {
    return sendSuccess(res, {
      message: "No completed fraud analyses available for your organization.",
      data: {
        analysis: null,
        series: [],
        by_category: [],
        by_channel: [],
        by_region: [],
      },
    });
  }

  const latest = completed[0];
  const rows = db
    .prepare(
      `SELECT group_label, value, sample_size, suppressed
       FROM analysis_results
       WHERE analysis_request_id = ?
       ORDER BY sample_size DESC`
    )
    .all(latest.id);

  return sendSuccess(res, {
    message: "Fraud insights retrieved.",
    data: {
      analysis: {
        id: latest.id,
        title: latest.title,
        parameters: parseJsonSafe(latest.parameters, {}),
        completed_at: latest.completed_at,
      },
      series: rows.map((r) => ({
        label: r.group_label,
        value: r.suppressed ? null : r.value,
        sample_size: r.sample_size,
        suppressed: Boolean(r.suppressed),
      })),
      by_category: computeConsortiumFraudBreakdown(db, "merchant_category", latest.min_group_size),
      by_channel: computeConsortiumFraudBreakdown(db, "channel", latest.min_group_size),
      by_region: computeConsortiumFraudBreakdown(db, "region", latest.min_group_size),
    },
  });
});

router.get("/healthcare", requireAuth, (req, res) => {
  const db = getDb();
  const completed = getCompletedAnalysesForOrg(
    db,
    req.user,
    "healthcare_benchmarking"
  );
  if (completed.length === 0) {
    return sendSuccess(res, {
      message: "No completed healthcare analyses available for your organization.",
      data: {
        analysis: null,
        series: [],
        my_org_vs_consortium: [],
        benchmarks: [],
      },
    });
  }

  const latest = completed[0];
  const params = parseJsonSafe(latest.parameters, {});
  const groupBy = params.group_by || "diagnosis_group";
  const metric = params.metric || "readmission_rate";

  const rows = db
    .prepare(
      `SELECT group_label, value, sample_size, suppressed
       FROM analysis_results
       WHERE analysis_request_id = ?
       ORDER BY sample_size DESC`
    )
    .all(latest.id);

  const series = rows.map((r) => ({
    label: r.group_label,
    value: r.suppressed ? null : r.value,
    sample_size: r.sample_size,
    suppressed: Boolean(r.suppressed),
  }));

  let myOrgVsConsortium = [];
  if (req.user.organization_id && req.org?.type === "hospital") {
    const allowedCols = [
      "diagnosis_group",
      "procedure_category",
      "age_band",
      "gender",
    ];
    if (allowedCols.includes(groupBy)) {
      const myLocals = db
        .prepare(
          `SELECT ${groupBy} AS group_label,
                  COUNT(*) AS cnt,
                  COALESCE(SUM(length_of_stay), 0) AS sum_los,
                  COALESCE(SUM(total_cost), 0) AS sum_cost,
                  COALESCE(SUM(readmitted_30d), 0) AS readmit_cnt
           FROM patient_encounters
           WHERE organization_id = ?
             AND admitted_at >= ?
             AND admitted_at <= ?
           GROUP BY ${groupBy}`
        )
        .all(
          req.user.organization_id,
          `${params.date_from}T00:00:00`,
          `${params.date_to}T23:59:59.999Z`
        );

      const localMap = new Map(myLocals.map((l) => [String(l.group_label), l]));
      myOrgVsConsortium = rows
        .filter((r) => !r.suppressed)
        .map((r) => {
          const own = localMap.get(r.group_label);
          let ownVal = null;
          if (own && Number(own.cnt) > 0) {
            if (metric === "readmission_rate") {
              ownVal = Math.round((own.readmit_cnt / own.cnt) * 10000) / 100;
            } else if (metric === "avg_length_of_stay") {
              ownVal = Math.round((own.sum_los / own.cnt) * 100) / 100;
            } else if (metric === "avg_cost") {
              ownVal = Math.round((own.sum_cost / own.cnt) * 100) / 100;
            } else if (metric === "encounter_count") {
              ownVal = Number(own.cnt);
            }
          }
          return {
            label: r.group_label,
            my_org_value: ownVal,
            consortium_value: r.value,
          };
        });
    }
  }

  const benchmarks = computeHealthcareBenchmarks(
    db,
    req.org?.type === "hospital" ? req.user.organization_id : null,
    latest.min_group_size
  );

  return sendSuccess(res, {
    message: "Healthcare insights retrieved.",
    data: {
      analysis: {
        id: latest.id,
        title: latest.title,
        parameters: params,
        completed_at: latest.completed_at,
      },
      series,
      my_org_vs_consortium: myOrgVsConsortium,
      benchmarks,
    },
  });
});

export default router;
