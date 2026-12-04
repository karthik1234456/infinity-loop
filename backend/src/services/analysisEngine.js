import { logAudit } from "./auditLogger.js";
import { parseJsonSafe } from "../utils/response.js";

export const ALLOWED_GROUP_BY = {
  fraud_detection: ["merchant_category", "channel", "region", "age_band"],
  healthcare_benchmarking: [
    "diagnosis_group",
    "procedure_category",
    "age_band",
    "gender",
  ],
};

export const ALLOWED_METRICS = {
  fraud_detection: ["fraud_rate", "avg_amount", "txn_count"],
  healthcare_benchmarking: [
    "readmission_rate",
    "avg_length_of_stay",
    "avg_cost",
    "encounter_count",
  ],
};

function roundMetric(val) {
  return Math.round(val * 100) / 100;
}

/**
 * Privacy-preserving consortium aggregation engine.
 * Computes local partial aggregates per approved organization, combines ONLY
 * aggregate partials, and enforces minimum group-size + multi-org suppression.
 */
export function runAnalysis(db, analysisRequestId, { actorUserId = null, req = null } = {}) {
  const analysis = db
    .prepare("SELECT * FROM analysis_requests WHERE id = ?")
    .get(analysisRequestId);

  if (!analysis) {
    throw new Error(`Analysis request ${analysisRequestId} not found.`);
  }

  const startedAt = new Date().toISOString();
  db.prepare(
    "UPDATE analysis_requests SET status = 'running', started_at = ?, failure_reason = NULL WHERE id = ?"
  ).run(startedAt, analysisRequestId);

  try {
    const params = parseJsonSafe(analysis.parameters, {});
    const groupBy = params.group_by;
    const metric = params.metric;
    const dateFrom = params.date_from;
    const dateTo = params.date_to;

    const allowedGroups = ALLOWED_GROUP_BY[analysis.type] || [];
    const allowedMetrics = ALLOWED_METRICS[analysis.type] || [];

    if (!allowedGroups.includes(groupBy)) {
      throw new Error(`Invalid group_by column '${groupBy}' for ${analysis.type}.`);
    }
    if (!allowedMetrics.includes(metric)) {
      throw new Error(`Invalid metric '${metric}' for ${analysis.type}.`);
    }

    const approvedParticipants = db
      .prepare(
        `SELECT organization_id, dataset_id
         FROM analysis_participants
         WHERE analysis_request_id = ? AND status = 'approved'`
      )
      .all(analysisRequestId);

    // Map<groupLabel, { count, sumAmount, fraudCount, sumLos, sumCost, readmitCount, orgCount }>
    const combinedGroups = new Map();

    for (const participant of approvedParticipants) {
      let partials = [];

      if (analysis.type === "fraud_detection") {
        // Strict whitelist used for groupBy column; values parameterized
        const sql = `
          SELECT ${groupBy} AS group_label,
                 COUNT(*) AS cnt,
                 COALESCE(SUM(amount), 0) AS sum_amount,
                 COALESCE(SUM(is_fraud), 0) AS fraud_cnt
          FROM bank_transactions
          WHERE organization_id = ?
            AND dataset_id = ?
            AND occurred_at >= ?
            AND occurred_at <= ?
          GROUP BY ${groupBy}
        `;
        partials = db
          .prepare(sql)
          .all(
            participant.organization_id,
            participant.dataset_id,
            `${dateFrom}T00:00:00`,
            `${dateTo}T23:59:59.999Z`
          );
      } else {
        const sql = `
          SELECT ${groupBy} AS group_label,
                 COUNT(*) AS cnt,
                 COALESCE(SUM(length_of_stay), 0) AS sum_los,
                 COALESCE(SUM(total_cost), 0) AS sum_cost,
                 COALESCE(SUM(readmitted_30d), 0) AS readmit_cnt
          FROM patient_encounters
          WHERE organization_id = ?
            AND dataset_id = ?
            AND admitted_at >= ?
            AND admitted_at <= ?
          GROUP BY ${groupBy}
        `;
        partials = db
          .prepare(sql)
          .all(
            participant.organization_id,
            participant.dataset_id,
            `${dateFrom}T00:00:00`,
            `${dateTo}T23:59:59.999Z`
          );
      }

      for (const row of partials) {
        const label = String(row.group_label ?? "Unknown");
        const existing = combinedGroups.get(label) || {
          count: 0,
          sumAmount: 0,
          fraudCount: 0,
          sumLos: 0,
          sumCost: 0,
          readmitCount: 0,
          orgCount: 0,
        };

        if (Number(row.cnt) > 0) {
          existing.orgCount += 1;
        }
        existing.count += Number(row.cnt || 0);
        existing.sumAmount += Number(row.sum_amount || 0);
        existing.fraudCount += Number(row.fraud_cnt || 0);
        existing.sumLos += Number(row.sum_los || 0);
        existing.sumCost += Number(row.sum_cost || 0);
        existing.readmitCount += Number(row.readmit_cnt || 0);
        combinedGroups.set(label, existing);
      }
    }

    const minGroupSize = Number(analysis.min_group_size || 10);
    const resultRows = [];

    for (const [label, agg] of combinedGroups.entries()) {
      const belowThreshold = agg.count < minGroupSize;
      const singleOrgOnly = agg.orgCount < 2;
      const suppressed = belowThreshold || singleOrgOnly;

      let derivedValue = null;
      if (!suppressed && agg.count > 0) {
        switch (metric) {
          case "fraud_rate":
            derivedValue = roundMetric((agg.fraudCount / agg.count) * 100);
            break;
          case "avg_amount":
            derivedValue = roundMetric(agg.sumAmount / agg.count);
            break;
          case "txn_count":
            derivedValue = agg.count;
            break;
          case "readmission_rate":
            derivedValue = roundMetric((agg.readmitCount / agg.count) * 100);
            break;
          case "avg_length_of_stay":
            derivedValue = roundMetric(agg.sumLos / agg.count);
            break;
          case "avg_cost":
            derivedValue = roundMetric(agg.sumCost / agg.count);
            break;
          case "encounter_count":
            derivedValue = agg.count;
            break;
        }
      }

      resultRows.push({
        metric_key: metric,
        group_label: label,
        value: suppressed ? null : derivedValue,
        sample_size: agg.count,
        participating_orgs: agg.orgCount,
        suppressed: suppressed ? 1 : 0,
        meta: JSON.stringify(
          suppressed
            ? {
                suppression_reason: belowThreshold
                  ? "below_min_group_size"
                  : "single_org_contribution",
              }
            : { group_by: groupBy }
        ),
      });
    }

    // Sort deterministically by sample_size DESC
    resultRows.sort((a, b) => b.sample_size - a.sample_size);

    const completedAt = new Date().toISOString();
    const saveTx = db.transaction(() => {
      db.prepare("DELETE FROM analysis_results WHERE analysis_request_id = ?").run(
        analysisRequestId
      );

      const insertStmt = db.prepare(
        `INSERT INTO analysis_results (
          analysis_request_id, metric_key, group_label, value,
          sample_size, participating_orgs, suppressed, meta
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const r of resultRows) {
        insertStmt.run(
          analysisRequestId,
          r.metric_key,
          r.group_label,
          r.value,
          r.sample_size,
          r.participating_orgs,
          r.suppressed,
          r.meta
        );
      }

      db.prepare(
        "UPDATE analysis_requests SET status = 'completed', completed_at = ? WHERE id = ?"
      ).run(completedAt, analysisRequestId);
    });

    saveTx();

    logAudit(db, {
      userId: actorUserId,
      organizationId: analysis.requesting_org_id,
      action: "analysis_run",
      entityType: "analysis_request",
      entityId: analysisRequestId,
      req,
      metadata: {
        type: analysis.type,
        metric,
        group_by: groupBy,
        groups_total: resultRows.length,
        groups_suppressed: resultRows.filter((r) => r.suppressed === 1).length,
      },
    });

    return db
      .prepare("SELECT * FROM analysis_requests WHERE id = ?")
      .get(analysisRequestId);
  } catch (err) {
    db.prepare(
      "UPDATE analysis_requests SET status = 'failed', completed_at = ?, failure_reason = ? WHERE id = ?"
    ).run(new Date().toISOString(), err.message, analysisRequestId);
    throw err;
  }
}
