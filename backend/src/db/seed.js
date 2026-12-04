import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { config } from "../config/index.js";
import { runAnalysis } from "../services/analysisEngine.js";
import { logAudit } from "../services/auditLogger.js";
import { resetAllTables } from "./database.js";

function isoDaysAgo(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString();
}

function dateDaysAgo(daysAgo) {
  return isoDaysAgo(daysAgo).slice(0, 10);
}

export function seedDatabase(db) {
  const passwordHash = bcrypt.hashSync("Password@123", 10);
  const now = new Date().toISOString();
  const periodStart = dateDaysAgo(365);
  const periodEnd = dateDaysAgo(0);

  let orgIds = {};
  let userIds = {};
  let datasetIds = {};
  let completedFraudId = null;
  let completedHealthcareId = null;

  db.transaction(() => {
    const insertOrg = db.prepare(
      `INSERT INTO organizations (
        name, type, registration_number, country, city, contact_email, description, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    );

    const meridianId = Number(
      insertOrg.run(
        "Meridian National Bank",
        "bank",
        "IN-BNK-1001",
        "India",
        "Mumbai",
        "security@meridianbank.test",
        "Tier-1 retail and commercial bank focusing on card & mobile fraud prevention.",
        now
      ).lastInsertRowid
    );
    const coastalId = Number(
      insertOrg.run(
        "Coastal Trust Bank",
        "bank",
        "IN-BNK-1002",
        "India",
        "Bengaluru",
        "risk@coastaltrust.test",
        "Digital-first regional bank specializing in UPI and merchant acquiring.",
        now
      ).lastInsertRowid
    );
    const aureliusId = Number(
      insertOrg.run(
        "St. Aurelius Medical Center",
        "hospital",
        "IN-HSP-2001",
        "India",
        "Chennai",
        "outcomes@aureliusmed.test",
        "Tertiary care teaching hospital participating in readmission benchmarking.",
        now
      ).lastInsertRowid
    );
    const lakeshoreId = Number(
      insertOrg.run(
        "Lakeshore General Hospital",
        "hospital",
        "IN-HSP-2002",
        "India",
        "Pune",
        "quality@lakeshoregen.test",
        "Multi-specialty hospital optimizing surgical stay duration and clinical quality.",
        now
      ).lastInsertRowid
    );

    orgIds = { meridianId, coastalId, aureliusId, lakeshoreId };

    const insertUser = db.prepare(
      `INSERT INTO users (name, email, password_hash, organization_id, role, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    );

    const adminId = Number(
      insertUser.run(
        "Consortium Super Admin",
        "admin@consortiumiq.test",
        passwordHash,
        null,
        "consortium_admin",
        now
      ).lastInsertRowid
    );
    const auditorId = Number(
      insertUser.run(
        "Consortium Compliance Auditor",
        "auditor@consortiumiq.test",
        passwordHash,
        meridianId,
        "auditor",
        now
      ).lastInsertRowid
    );
    const meridianAdminId = Number(
      insertUser.run(
        "Rohan Kulkarni",
        "meridian.admin@consortiumiq.test",
        passwordHash,
        meridianId,
        "org_admin",
        now
      ).lastInsertRowid
    );
    const meridianAnalystId = Number(
      insertUser.run(
        "Ananya Deshmukh",
        "meridian.analyst@consortiumiq.test",
        passwordHash,
        meridianId,
        "analyst",
        now
      ).lastInsertRowid
    );
    const coastalAdminId = Number(
      insertUser.run(
        "Vikram Rao",
        "coastal.admin@consortiumiq.test",
        passwordHash,
        coastalId,
        "org_admin",
        now
      ).lastInsertRowid
    );
    const coastalAnalystId = Number(
      insertUser.run(
        "Meera Nair",
        "coastal.analyst@consortiumiq.test",
        passwordHash,
        coastalId,
        "analyst",
        now
      ).lastInsertRowid
    );
    const aureliusAdminId = Number(
      insertUser.run(
        "Dr. Arvind Subramanian",
        "aurelius.admin@consortiumiq.test",
        passwordHash,
        aureliusId,
        "org_admin",
        now
      ).lastInsertRowid
    );
    const aureliusAnalystId = Number(
      insertUser.run(
        "Priya Krishnan",
        "aurelius.analyst@consortiumiq.test",
        passwordHash,
        aureliusId,
        "analyst",
        now
      ).lastInsertRowid
    );
    const lakeshoreAdminId = Number(
      insertUser.run(
        "Dr. Sneha Joshi",
        "lakeshore.admin@consortiumiq.test",
        passwordHash,
        lakeshoreId,
        "org_admin",
        now
      ).lastInsertRowid
    );
    const lakeshoreAnalystId = Number(
      insertUser.run(
        "Kabir Mehta",
        "lakeshore.analyst@consortiumiq.test",
        passwordHash,
        lakeshoreId,
        "analyst",
        now
      ).lastInsertRowid
    );

    userIds = {
      adminId,
      auditorId,
      meridianAdminId,
      meridianAnalystId,
      coastalAdminId,
      coastalAnalystId,
      aureliusAdminId,
      aureliusAnalystId,
      lakeshoreAdminId,
      lakeshoreAnalystId,
    };

    const bankSchema = JSON.stringify([
      { name: "customer_ref", type: "string", description: "Hashed customer identifier" },
      { name: "amount", type: "decimal", description: "Transaction amount in INR" },
      { name: "merchant_category", type: "string", description: "Merchant category code" },
      { name: "channel", type: "string", description: "online|pos|atm|mobile" },
      { name: "region", type: "string", description: "Geographic zone" },
      { name: "age_band", type: "string", description: "Customer age bracket" },
      { name: "is_fraud", type: "boolean", description: "Confirmed fraud indicator" },
      { name: "occurred_at", type: "datetime", description: "Transaction timestamp" },
    ]);

    const healthcareSchema = JSON.stringify([
      { name: "patient_ref", type: "string", description: "Hashed patient identifier" },
      { name: "age_band", type: "string", description: "Patient age bracket" },
      { name: "gender", type: "string", description: "Patient gender" },
      { name: "diagnosis_group", type: "string", description: "Primary diagnosis category" },
      { name: "procedure_category", type: "string", description: "Clinical procedure group" },
      { name: "length_of_stay", type: "decimal", description: "Inpatient stay in days" },
      { name: "total_cost", type: "decimal", description: "Episode total cost" },
      { name: "readmitted_30d", type: "boolean", description: "30-day readmission flag" },
      { name: "outcome", type: "string", description: "Discharge outcome" },
      { name: "admitted_at", type: "datetime", description: "Admission timestamp" },
    ]);

    const insertDataset = db.prepare(
      `INSERT INTO datasets (
        organization_id, name, description, domain, record_count,
        schema_metadata, data_period_start, data_period_end, access_level, status, last_refreshed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aggregate_only', 'active', ?)`
    );

    const meridianDsId = Number(
      insertDataset.run(
        meridianId,
        "Meridian Card & Digital Txns FY26",
        "12-month anonymized transaction feed across retail, travel, and digital channels.",
        "fraud",
        600,
        bankSchema,
        periodStart,
        periodEnd,
        now
      ).lastInsertRowid
    );
    const coastalDsId = Number(
      insertDataset.run(
        coastalId,
        "Coastal Retail & UPI Ledger FY26",
        "12-month merchant acquiring and mobile banking transactions.",
        "fraud",
        600,
        bankSchema,
        periodStart,
        periodEnd,
        now
      ).lastInsertRowid
    );
    const aureliusDsId = Number(
      insertDataset.run(
        aureliusId,
        "St. Aurelius Inpatient Outcomes FY26",
        "De-identified inpatient encounters and 30-day readmission records.",
        "healthcare",
        500,
        healthcareSchema,
        periodStart,
        periodEnd,
        now
      ).lastInsertRowid
    );
    const lakeshoreDsId = Number(
      insertDataset.run(
        lakeshoreId,
        "Lakeshore Clinical Benchmark FY26",
        "Acute care stays, procedural costs, and discharge outcomes.",
        "healthcare",
        500,
        healthcareSchema,
        periodStart,
        periodEnd,
        now
      ).lastInsertRowid
    );

    datasetIds = { meridianDsId, coastalDsId, aureliusDsId, lakeshoreDsId };

    // Bulk insert 600 bank_transactions per bank (including 3 'Crypto Exchange' rows each = 6 total < 10)
    const insertTx = db.prepare(
      `INSERT INTO bank_transactions (
        organization_id, dataset_id, customer_ref, amount, merchant_category,
        channel, region, age_band, is_fraud, occurred_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const bankCategories = ["Retail", "Travel", "Electronics", "Dining", "Utilities"];
    const channels = ["online", "pos", "atm", "mobile"];
    const regions = ["West", "South", "North", "East"];
    const ageBands = ["18-25", "26-35", "36-50", "51+"];

    for (const [orgId, dsId] of [
      [meridianId, meridianDsId],
      [coastalId, coastalDsId],
    ]) {
      for (let i = 0; i < 600; i += 1) {
        // First 3 rows per bank use rare 'Crypto Exchange' category (6 total < min_group_size=10)
        const isRare = i < 3;
        const category = isRare
          ? "Crypto Exchange"
          : bankCategories[i % bankCategories.length];
        const channel = channels[(i + orgId) % channels.length];
        const region = regions[(i * 3 + orgId) % regions.length];
        const ageBand = ageBands[i % ageBands.length];
        const amount = isRare
          ? 4200 + i * 250
          : Math.round((120 + ((i * 73) % 4800) + Math.random() * 90) * 100) / 100;
        // ~3% fraud rate overall, slightly higher for Electronics/online
        const fraudMod = category === "Electronics" || channel === "online" ? 28 : 42;
        const isFraud = (i + orgId * 7) % fraudMod === 0 ? 1 : 0;
        const occurredAt = isoDaysAgo((i * 11) % 360);
        const custRef = crypto
          .createHash("sha256")
          .update(`cust-${orgId}-${i % 190}`)
          .digest("hex")
          .slice(0, 16);

        insertTx.run(
          orgId,
          dsId,
          custRef,
          amount,
          category,
          channel,
          region,
          ageBand,
          isFraud,
          occurredAt
        );
      }
    }

    // Bulk insert 500 patient_encounters per hospital (including 3 'Rare Genetic' rows each = 6 total < 10)
    const insertEnc = db.prepare(
      `INSERT INTO patient_encounters (
        organization_id, dataset_id, patient_ref, age_band, gender,
        diagnosis_group, procedure_category, length_of_stay, total_cost,
        readmitted_30d, outcome, admitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const diagnoses = [
      "Cardiology",
      "Orthopedics",
      "Respiratory",
      "Endocrinology",
      "Neurology",
    ];
    const procedures = [
      "Diagnostic Imaging",
      "Minimally Invasive",
      "Medical Management",
      "Surgical Repair",
    ];
    const genders = ["Female", "Male", "Other"];
    const outcomes = ["Recovered", "Stable", "Transferred", "Follow-up"];

    for (const [orgId, dsId] of [
      [aureliusId, aureliusDsId],
      [lakeshoreId, lakeshoreDsId],
    ]) {
      for (let i = 0; i < 500; i += 1) {
        const isRare = i < 3;
        const diag = isRare
          ? "Rare Genetic"
          : diagnoses[i % diagnoses.length];
        const proc = procedures[(i + orgId) % procedures.length];
        const ageBand = ageBands[(i * 2 + orgId) % ageBands.length];
        const gender = i % 25 === 0 ? genders[2] : genders[i % 2];
        const los = Math.round((1.5 + ((i * 3 + orgId) % 9) + Math.random()) * 10) / 10;
        const cost = Math.round((8500 + los * 3400 + ((i * 197) % 12000)) * 100) / 100;
        // ~11% 30d readmission rate
        const readmit = (i + orgId * 3) % 9 === 0 ? 1 : 0;
        const outcome = outcomes[i % outcomes.length];
        const admittedAt = isoDaysAgo((i * 13) % 360);
        const patRef = crypto
          .createHash("sha256")
          .update(`pat-${orgId}-${i % 220}`)
          .digest("hex")
          .slice(0, 16);

        insertEnc.run(
          orgId,
          dsId,
          patRef,
          ageBand,
          gender,
          diag,
          proc,
          los,
          cost,
          readmit,
          outcome,
          admittedAt
        );
      }
    }

    // Seed 4 Analysis Requests
    const insertReq = db.prepare(
      `INSERT INTO analysis_requests (
        uuid, title, description, type, requested_by, requesting_org_id,
        status, parameters, min_group_size, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertPart = db.prepare(
      `INSERT INTO analysis_participants (
        analysis_request_id, organization_id, dataset_id, status, responded_by, responded_at, rejection_reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    // 1. Completed Fraud Analysis (Meridian + Coastal)
    completedFraudId = Number(
      insertReq.run(
        uuidv4(),
        "Cross-Bank Merchant Fraud Benchmark (FY26)",
        "Joint fraud rate comparison across merchant categories while suppressing small cells.",
        "fraud_detection",
        meridianAnalystId,
        meridianId,
        "approved",
        JSON.stringify({
          group_by: "merchant_category",
          metric: "fraud_rate",
          date_from: periodStart,
          date_to: periodEnd,
        }),
        config.minGroupSize,
        isoDaysAgo(10)
      ).lastInsertRowid
    );
    insertPart.run(completedFraudId, meridianId, meridianDsId, "approved", meridianAdminId, isoDaysAgo(10), null);
    insertPart.run(completedFraudId, coastalId, coastalDsId, "approved", coastalAdminId, isoDaysAgo(9), null);

    // 2. Completed Healthcare Analysis (St. Aurelius + Lakeshore)
    completedHealthcareId = Number(
      insertReq.run(
        uuidv4(),
        "30-Day Readmission Rate by Diagnosis Group",
        "Consortium hospital readmission benchmark across core inpatient specialties.",
        "healthcare_benchmarking",
        aureliusAnalystId,
        aureliusId,
        "approved",
        JSON.stringify({
          group_by: "diagnosis_group",
          metric: "readmission_rate",
          date_from: periodStart,
          date_to: periodEnd,
        }),
        config.minGroupSize,
        isoDaysAgo(7)
      ).lastInsertRowid
    );
    insertPart.run(completedHealthcareId, aureliusId, aureliusDsId, "approved", aureliusAdminId, isoDaysAgo(7), null);
    insertPart.run(completedHealthcareId, lakeshoreId, lakeshoreDsId, "approved", lakeshoreAdminId, isoDaysAgo(6), null);

    // 3. Pending Fraud Analysis awaiting Coastal Trust Bank org_admin
    const pendingFraudId = Number(
      insertReq.run(
        uuidv4(),
        "Channel-Level Fraud Exposure Study",
        "Compare online, mobile, ATM, and POS fraud incidence across partner banks.",
        "fraud_detection",
        meridianAnalystId,
        meridianId,
        "pending_approval",
        JSON.stringify({
          group_by: "channel",
          metric: "fraud_rate",
          date_from: periodStart,
          date_to: periodEnd,
        }),
        config.minGroupSize,
        isoDaysAgo(2)
      ).lastInsertRowid
    );
    insertPart.run(pendingFraudId, meridianId, meridianDsId, "approved", meridianAdminId, isoDaysAgo(2), null);
    insertPart.run(pendingFraudId, coastalId, coastalDsId, "pending", null, null, null);

    // 4. Rejected Healthcare Analysis
    const rejectedHealthcareId = Number(
      insertReq.run(
        uuidv4(),
        "Procedure Cost Outlier Audit",
        "Cross-hospital procedure cost comparison.",
        "healthcare_benchmarking",
        aureliusAnalystId,
        aureliusId,
        "rejected",
        JSON.stringify({
          group_by: "procedure_category",
          metric: "avg_cost",
          date_from: periodStart,
          date_to: periodEnd,
        }),
        config.minGroupSize,
        isoDaysAgo(14)
      ).lastInsertRowid
    );
    insertPart.run(rejectedHealthcareId, aureliusId, aureliusDsId, "approved", aureliusAdminId, isoDaysAgo(14), null);
    insertPart.run(
      rejectedHealthcareId,
      lakeshoreId,
      lakeshoreDsId,
      "rejected",
      lakeshoreAdminId,
      isoDaysAgo(13),
      "Deferred pending Q2 tariff reconciliation."
    );

    // Seed realistic audit trail entries
    logAudit(db, {
      userId: adminId,
      organizationId: null,
      action: "organization_created",
      entityType: "organization",
      entityId: meridianId,
      metadata: { name: "Meridian National Bank" },
    });
    logAudit(db, {
      userId: meridianAdminId,
      organizationId: meridianId,
      action: "dataset_created",
      entityType: "dataset",
      entityId: meridianDsId,
      metadata: { domain: "fraud" },
    });
    logAudit(db, {
      userId: coastalAdminId,
      organizationId: coastalId,
      action: "analysis_approved",
      entityType: "analysis_request",
      entityId: completedFraudId,
    });
    logAudit(db, {
      userId: lakeshoreAdminId,
      organizationId: lakeshoreId,
      action: "analysis_rejected",
      entityType: "analysis_request",
      entityId: rejectedHealthcareId,
      metadata: { reason: "Deferred pending Q2 tariff reconciliation." },
    });
  })();

  // Execute the two approved analyses through the real AnalysisEngine
  runAnalysis(db, completedFraudId, { actorUserId: userIds.coastalAdminId });
  runAnalysis(db, completedHealthcareId, { actorUserId: userIds.lakeshoreAdminId });

  return { orgIds, userIds, datasetIds, completedFraudId, completedHealthcareId };
}

export function ensureSeeded(db) {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM organizations").get();
  if (!row || row.cnt === 0) {
    seedDatabase(db);
    return true;
  }
  return false;
}

export function reseedFresh(db) {
  resetAllTables(db);
  return seedDatabase(db);
}
