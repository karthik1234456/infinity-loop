import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { openDatabase, setDb } from "../src/db/database.js";
import { seedDatabase } from "../src/db/seed.js";

let app;
let db;
let seedMeta;

async function loginAs(email, password = "Password@123") {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  expect(res.status).toBe(200);
  expect(res.body.success).toBe(true);
  return res.body.data;
}

beforeAll(() => {
  db = openDatabase(":memory:");
  setDb(db);
  seedMeta = seedDatabase(db);
  app = createApp({ enableLogging: false });
});

describe("ConsortiumIQ Privacy-Preserving API", () => {
  it("returns standard envelope on GET /api/v1/health", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      data: {
        status: "ok",
        min_group_size: 10,
        min_participating_orgs: 2,
      },
    });
  });

  it("authenticates valid users, rejects invalid credentials, and never leaks password_hash", async () => {
    const data = await loginAs("meridian.admin@consortiumiq.test");
    expect(data.token).toBeTruthy();
    expect(data.user.email).toBe("meridian.admin@consortiumiq.test");
    expect(data.user.password_hash).toBeUndefined();
    expect(data.organization.name).toBe("Meridian National Bank");

    const bad = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "meridian.admin@consortiumiq.test", password: "wrong" });
    expect(bad.status).toBe(401);
    expect(bad.body.success).toBe(false);

    const meUnauth = await request(app).get("/api/v1/auth/me");
    expect(meUnauth.status).toBe(401);
  });

  it("denies cross-org dataset and analysis access with 403 and logs audit entry", async () => {
    const { token } = await loginAs("meridian.analyst@consortiumiq.test");
    const coastalDsId = seedMeta.datasetIds.coastalDsId;

    // Cross-org direct dataset metadata access must be 403
    const crossDs = await request(app)
      .get(`/api/v1/datasets/${coastalDsId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(crossDs.status).toBe(403);
    expect(crossDs.body.success).toBe(false);

    // Cross-org analysis results (bank trying to read hospital analysis) must be 403
    const crossAnalysis = await request(app)
      .get(`/api/v1/analyses/${seedMeta.completedHealthcareId}/results`)
      .set("Authorization", `Bearer ${token}`);
    expect(crossAnalysis.status).toBe(403);

    // Auditor of Meridian sees the 403 access_denied audit record
    const { token: auditorToken } = await loginAs("auditor@consortiumiq.test");
    const logs = await request(app)
      .get("/api/v1/audit-logs?action=access_denied")
      .set("Authorization", `Bearer ${auditorToken}`);
    expect(logs.status).toBe(200);
    expect(logs.body.data.length).toBeGreaterThanOrEqual(1);
    expect(logs.body.data[0].action).toBe("access_denied");
  });

  it("never exposes raw record endpoints (404) or raw fields in dataset catalog", async () => {
    const { token } = await loginAs("meridian.admin@consortiumiq.test");
    const meridianDsId = seedMeta.datasetIds.meridianDsId;

    const r1 = await request(app)
      .get(`/api/v1/datasets/${meridianDsId}/records`)
      .set("Authorization", `Bearer ${token}`);
    expect(r1.status).toBe(404);

    const r2 = await request(app)
      .get("/api/v1/bank_transactions")
      .set("Authorization", `Bearer ${token}`);
    expect(r2.status).toBe(404);

    const r3 = await request(app)
      .get("/api/v1/patient_encounters")
      .set("Authorization", `Bearer ${token}`);
    expect(r3.status).toBe(404);

    const catalog = await request(app)
      .get("/api/v1/datasets")
      .set("Authorization", `Bearer ${token}`);
    expect(catalog.status).toBe(200);
    const otherOrgCatalog = catalog.body.data.filter((d) => !d.is_own);
    expect(otherOrgCatalog.length).toBeGreaterThanOrEqual(1);
    for (const entry of otherOrgCatalog) {
      expect(Array.isArray(entry.columns)).toBe(true);
      expect(entry.schema_metadata).toBeUndefined();
      expect(entry.rows).toBeUndefined();
      expect(entry.records).toBeUndefined();
    }
  });

  it("suppresses small groups (< min_group_size) in completed analysis results", async () => {
    const { token } = await loginAs("meridian.analyst@consortiumiq.test");

    const res = await request(app)
      .get(`/api/v1/analyses/${seedMeta.completedFraudId}/results`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.privacy_summary.min_group_size).toBe(10);
    expect(res.body.data.privacy_summary.groups_suppressed).toBeGreaterThanOrEqual(1);

    const rareGroup = res.body.data.results.find(
      (r) => r.group_label === "Crypto Exchange"
    );
    expect(rareGroup).toBeDefined();
    expect(rareGroup.suppressed).toBe(true);
    expect(rareGroup.value).toBeNull();
    expect(rareGroup.sample_size).toBeLessThan(10);

    const payloadText = JSON.stringify(res.body);
    expect(payloadText).not.toContain("customer_ref");
  });

  it("runs the full create -> pending -> org_admin approve -> engine execution workflow", async () => {
    const { token: meridianAnalystToken } = await loginAs(
      "meridian.analyst@consortiumiq.test"
    );
    const { token: coastalAnalystToken } = await loginAs(
      "coastal.analyst@consortiumiq.test"
    );
    const { token: coastalAdminToken } = await loginAs(
      "coastal.admin@consortiumiq.test"
    );

    const today = new Date().toISOString().slice(0, 10);
    const yearAgo = new Date(Date.now() - 365 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    // 1. Meridian analyst creates a new fraud analysis requesting Coastal Trust Bank
    const createRes = await request(app)
      .post("/api/v1/analyses")
      .set("Authorization", `Bearer ${meridianAnalystToken}`)
      .send({
        title: "Regional Fraud Comparison",
        description: "Test workflow run",
        type: "fraud_detection",
        participant_org_ids: [seedMeta.orgIds.coastalId],
        parameters: {
          group_by: "region",
          metric: "avg_amount",
          date_from: yearAgo,
          date_to: today,
        },
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe("pending_approval");
    const analysisId = createRes.body.data.id;

    // 2. Non-admin analyst at Coastal cannot approve (403)
    const forbiddenApprove = await request(app)
      .post(`/api/v1/analyses/${analysisId}/approve`)
      .set("Authorization", `Bearer ${coastalAnalystToken}`);
    expect(forbiddenApprove.status).toBe(403);

    // 3. Coastal org_admin sees it in /approvals and approves -> triggers engine synchronously
    const approvalsRes = await request(app)
      .get("/api/v1/approvals")
      .set("Authorization", `Bearer ${coastalAdminToken}`);
    expect(approvalsRes.status).toBe(200);
    expect(approvalsRes.body.data.some((a) => a.id === analysisId)).toBe(true);

    const approveRes = await request(app)
      .post(`/api/v1/analyses/${analysisId}/approve`)
      .set("Authorization", `Bearer ${coastalAdminToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe("completed");

    // 4. Both participants can read aggregated results
    const resultsRes = await request(app)
      .get(`/api/v1/analyses/${analysisId}/results`)
      .set("Authorization", `Bearer ${coastalAnalystToken}`);
    expect(resultsRes.status).toBe(200);
    expect(resultsRes.body.data.results.length).toBeGreaterThanOrEqual(1);

    // 5. Healthcare insights returns my_org_vs_consortium for hospital user
    const { token: aureliusToken } = await loginAs(
      "aurelius.analyst@consortiumiq.test"
    );
    const insightsRes = await request(app)
      .get("/api/v1/insights/healthcare")
      .set("Authorization", `Bearer ${aureliusToken}`);
    expect(insightsRes.status).toBe(200);
    expect(insightsRes.body.data.my_org_vs_consortium.length).toBeGreaterThanOrEqual(1);
    expect(insightsRes.body.data.benchmarks.length).toBeGreaterThanOrEqual(1);
  });

  it("allows consortium_admin to reset demo data and blocks non-admins (403)", async () => {
    const { token: analystToken } = await loginAs("meridian.analyst@consortiumiq.test");
    const denied = await request(app)
      .post("/api/v1/admin/reset-demo")
      .set("Authorization", `Bearer ${analystToken}`);
    expect(denied.status).toBe(403);

    const { token: adminToken } = await loginAs("admin@consortiumiq.test");
    const reset = await request(app)
      .post("/api/v1/admin/reset-demo")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(reset.status).toBe(200);
    expect(reset.body.data.organizations).toBe(4);
  });
});
