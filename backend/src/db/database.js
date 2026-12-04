import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { config } from "../config/index.js";

let activeDb = null;

export function createSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('bank', 'hospital')),
      registration_number TEXT NOT NULL UNIQUE,
      country TEXT NOT NULL DEFAULT 'India',
      city TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
      role TEXT NOT NULL DEFAULT 'analyst' CHECK (role IN ('consortium_admin', 'org_admin', 'analyst', 'auditor')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS datasets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      domain TEXT NOT NULL CHECK (domain IN ('fraud', 'healthcare')),
      record_count INTEGER NOT NULL DEFAULT 0,
      schema_metadata TEXT NOT NULL DEFAULT '[]',
      data_period_start TEXT NOT NULL,
      data_period_end TEXT NOT NULL,
      access_level TEXT NOT NULL DEFAULT 'aggregate_only',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
      last_refreshed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- INTERNAL TABLE: never expose rows directly via any API route or resource
    CREATE TABLE IF NOT EXISTS bank_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      dataset_id INTEGER NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
      customer_ref TEXT NOT NULL,
      amount REAL NOT NULL,
      merchant_category TEXT NOT NULL,
      channel TEXT NOT NULL CHECK (channel IN ('online', 'pos', 'atm', 'mobile')),
      region TEXT NOT NULL,
      age_band TEXT NOT NULL,
      is_fraud INTEGER NOT NULL DEFAULT 0,
      occurred_at TEXT NOT NULL
    );

    -- INTERNAL TABLE: never expose rows directly via any API route or resource
    CREATE TABLE IF NOT EXISTS patient_encounters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      dataset_id INTEGER NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
      patient_ref TEXT NOT NULL,
      age_band TEXT NOT NULL,
      gender TEXT NOT NULL,
      diagnosis_group TEXT NOT NULL,
      procedure_category TEXT NOT NULL,
      length_of_stay REAL NOT NULL,
      total_cost REAL NOT NULL,
      readmitted_30d INTEGER NOT NULL DEFAULT 0,
      outcome TEXT NOT NULL,
      admitted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analysis_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      type TEXT NOT NULL CHECK (type IN ('fraud_detection', 'healthcare_benchmarking')),
      requested_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requesting_org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN (
        'pending_approval', 'approved', 'running', 'completed', 'rejected', 'failed', 'insufficient_participants'
      )),
      parameters TEXT NOT NULL,
      min_group_size INTEGER NOT NULL DEFAULT 10,
      started_at TEXT,
      completed_at TEXT,
      failure_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS analysis_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      analysis_request_id INTEGER NOT NULL REFERENCES analysis_requests(id) ON DELETE CASCADE,
      organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      dataset_id INTEGER NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      responded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      responded_at TEXT,
      rejection_reason TEXT,
      UNIQUE (analysis_request_id, organization_id)
    );

    CREATE TABLE IF NOT EXISTS analysis_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      analysis_request_id INTEGER NOT NULL REFERENCES analysis_requests(id) ON DELETE CASCADE,
      metric_key TEXT NOT NULL,
      group_label TEXT NOT NULL,
      value REAL,
      sample_size INTEGER NOT NULL,
      participating_orgs INTEGER NOT NULL,
      suppressed INTEGER NOT NULL DEFAULT 0,
      meta TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      ip_address TEXT,
      user_agent TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_orgs_type ON organizations(type);
    CREATE INDEX IF NOT EXISTS idx_orgs_status ON organizations(status);
    CREATE INDEX IF NOT EXISTS idx_users_org ON users(organization_id);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_datasets_org ON datasets(organization_id);
    CREATE INDEX IF NOT EXISTS idx_datasets_status ON datasets(status);
    CREATE INDEX IF NOT EXISTS idx_bank_tx_org ON bank_transactions(organization_id);
    CREATE INDEX IF NOT EXISTS idx_bank_tx_dataset ON bank_transactions(dataset_id);
    CREATE INDEX IF NOT EXISTS idx_bank_tx_occurred ON bank_transactions(occurred_at);
    CREATE INDEX IF NOT EXISTS idx_encounters_org ON patient_encounters(organization_id);
    CREATE INDEX IF NOT EXISTS idx_encounters_dataset ON patient_encounters(dataset_id);
    CREATE INDEX IF NOT EXISTS idx_encounters_admitted ON patient_encounters(admitted_at);
    CREATE INDEX IF NOT EXISTS idx_ar_org ON analysis_requests(requesting_org_id);
    CREATE INDEX IF NOT EXISTS idx_ar_status ON analysis_requests(status);
    CREATE INDEX IF NOT EXISTS idx_ap_req ON analysis_participants(analysis_request_id);
    CREATE INDEX IF NOT EXISTS idx_ap_org ON analysis_participants(organization_id);
    CREATE INDEX IF NOT EXISTS idx_ap_status ON analysis_participants(status);
    CREATE INDEX IF NOT EXISTS idx_results_req ON analysis_results(analysis_request_id);
    CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_logs(organization_id);
    CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  `);
}

export function openDatabase(targetPath = config.dbPath) {
  if (targetPath !== ":memory:") {
    const dir = path.dirname(path.resolve(targetPath));
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(targetPath);
  if (targetPath !== ":memory:") {
    db.pragma("journal_mode = WAL");
  }
  db.pragma("foreign_keys = ON");
  createSchema(db);
  return db;
}

export function getDb() {
  if (!activeDb) {
    activeDb = openDatabase(config.dbPath);
  }
  return activeDb;
}

export function setDb(db) {
  activeDb = db;
}

export function resetAllTables(db) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DROP TABLE IF EXISTS audit_logs;
    DROP TABLE IF EXISTS analysis_results;
    DROP TABLE IF EXISTS analysis_participants;
    DROP TABLE IF EXISTS analysis_requests;
    DROP TABLE IF EXISTS patient_encounters;
    DROP TABLE IF EXISTS bank_transactions;
    DROP TABLE IF EXISTS datasets;
    DROP TABLE IF EXISTS users;
    DROP TABLE IF EXISTS organizations;
    PRAGMA foreign_keys = ON;
  `);
  createSchema(db);
}
