export type UserRole = 'consortium_admin' | 'org_admin' | 'analyst' | 'auditor';
export type OrgCategory = 'bank' | 'hospital';
export type OrgStatus = 'active' | 'suspended';
export type DatasetDomain = 'fraud' | 'healthcare';
export type DatasetStatus = 'active' | 'inactive';

export interface User {
  id: number;
  name: string;
  email: string;
  organization_id: number | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Organization {
  id: number;
  name: string;
  type: OrgCategory;
  city: string;
  status: OrgStatus;
  registration_number?: string;
  country?: string;
  contact_email?: string;
  description?: string;
  created_at?: string;
  is_own?: boolean;
}

export interface SchemaColumn {
  name: string;
  type?: string;
  description?: string;
}

export interface Dataset {
  id: number;
  organization_id: number;
  organization_name?: string;
  name: string;
  description?: string;
  domain: DatasetDomain;
  record_count: number;
  schema_metadata?: Array<SchemaColumn | string>;
  columns?: string[];
  data_period_start: string;
  data_period_end: string;
  access_level: string;
  status: DatasetStatus;
  last_refreshed_at?: string;
  is_own?: boolean;
}

export type AnalysisType = 'fraud_detection' | 'healthcare_benchmarking';
export type AnalysisStatus =
  | 'pending_approval'
  | 'approved'
  | 'running'
  | 'completed'
  | 'rejected'
  | 'failed'
  | 'insufficient_participants';

export type ParticipantStatus = 'pending' | 'approved' | 'rejected';

export interface AnalysisParticipant {
  id?: number;
  analysis_request_id?: number;
  organization_id: number;
  dataset_id?: number;
  status: ParticipantStatus;
  responded_by?: number | null;
  responded_at: string | null;
  rejection_reason?: string | null;
  organization_name: string;
  organization_type: OrgCategory;
  organization_city?: string;
}

export interface AnalysisParameters {
  group_by: string;
  metric: string;
  date_from: string;
  date_to: string;
}

export interface AnalysisRequest {
  id: number;
  uuid: string;
  title: string;
  description: string;
  type: AnalysisType;
  requested_by: number;
  requesting_org_id: number;
  status: AnalysisStatus;
  parameters: AnalysisParameters;
  min_group_size: number;
  started_at: string | null;
  completed_at: string | null;
  failure_reason: string | null;
  created_at: string;
  participants: AnalysisParticipant[];
  participant_id?: number;
  participant_status?: ParticipantStatus;
  requesting_org_name?: string;
}

export interface AnalysisResultRow {
  id: number;
  metric_key: string;
  group_label: string;
  value: number | null;
  sample_size: number;
  participating_orgs: number;
  suppressed: boolean;
  meta: {
    suppression_reason?: string;
    group_by?: string;
    [key: string]: unknown;
  };
}

export interface PrivacySummary {
  raw_records_shared?: number;
  min_group_size: number;
  groups_total: number;
  groups_suppressed: number;
  participating_orgs_count: number;
}

export interface AnalysisResultsPayload {
  analysis: AnalysisRequest;
  results: AnalysisResultRow[];
  privacy_summary: PrivacySummary;
}

export interface InsightsSummary {
  completed_analyses: number;
  active_analyses: number;
  pending_approvals: number;
  active_organizations: number;
  datasets_count: number;
  suppressed_groups: number;
  avg_fraud_rate: number | null;
  avg_readmission_rate: number | null;
}

export interface InsightPoint {
  label: string;
  value: number | null;
  sample_size: number;
  participating_orgs?: number;
  suppressed: boolean;
}

export interface HealthcareComparisonPoint {
  label: string;
  my_org_value: number | null;
  consortium_value: number | null;
}

export interface HealthcareBenchmarkRow {
  label: string;
  sample_size: number;
  consortium_readmission_rate: number;
  my_readmission_rate: number | null;
  consortium_avg_los: number;
  my_avg_los: number | null;
  consortium_avg_cost: number;
  my_avg_cost: number | null;
}

export interface FraudInsightsPayload {
  analysis: {
    id: number;
    title: string;
    parameters: AnalysisParameters;
    completed_at: string | null;
  } | null;
  series: InsightPoint[];
  by_category: InsightPoint[];
  by_channel: InsightPoint[];
  by_region: InsightPoint[];
}

export interface HealthcareInsightsPayload {
  analysis: {
    id: number;
    title: string;
    parameters: AnalysisParameters;
    completed_at: string | null;
  } | null;
  series: InsightPoint[];
  my_org_vs_consortium: HealthcareComparisonPoint[];
  benchmarks: HealthcareBenchmarkRow[];
}

export interface AuditEntry {
  id: number;
  user_id: number | null;
  user_name: string | null;
  user_email: string | null;
  organization_id: number | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PaginationMeta {
  page?: number;
  per_page?: number;
  total?: number;
  total_pages?: number;
}
