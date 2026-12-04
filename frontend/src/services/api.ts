import { apiRequest } from '@/lib/api';
import type {
  AnalysisParameters,
  AnalysisRequest,
  AnalysisResultsPayload,
  AnalysisType,
  AuditEntry,
  Dataset,
  DatasetDomain,
  FraudInsightsPayload,
  HealthcareInsightsPayload,
  InsightsSummary,
  OrgCategory,
  Organization,
  PaginationMeta,
  SchemaColumn,
  User,
  UserRole,
} from '@/types';

export interface AuthPayload {
  user: User;
  organization: Organization | null;
  token: string;
}

export const authApi = {
  async login(email: string, password: string): Promise<AuthPayload> {
    const res = await apiRequest<AuthPayload>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    return res.data;
  },

  async register(payload: {
    name: string;
    email: string;
    password: string;
    password_confirmation: string;
    organization_id?: number | null;
    role?: UserRole;
  }): Promise<AuthPayload> {
    const res = await apiRequest<AuthPayload>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async logout(): Promise<void> {
    await apiRequest<null>('/auth/logout', { method: 'POST' });
  },

  async me(): Promise<{ user: User; organization: Organization | null }> {
    const res = await apiRequest<{ user: User; organization: Organization | null }>('/auth/me', {
      skipAuthRedirect: true,
    });
    return res.data;
  },
};

export const organizationsApi = {
  async list(): Promise<Organization[]> {
    const res = await apiRequest<Organization[]>('/organizations');
    return res.data;
  },

  async get(id: number): Promise<Organization> {
    const res = await apiRequest<Organization>(`/organizations/${id}`);
    return res.data;
  },

  async create(payload: {
    name: string;
    type: OrgCategory;
    registration_number: string;
    country: string;
    city: string;
    contact_email: string;
    description?: string;
  }): Promise<Organization> {
    const res = await apiRequest<Organization>('/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async update(
    id: number,
    payload: Partial<Pick<Organization, 'name' | 'city' | 'country' | 'contact_email' | 'description'>>,
  ): Promise<Organization> {
    const res = await apiRequest<Organization>(`/organizations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateStatus(id: number, status: 'active' | 'suspended'): Promise<Organization> {
    const res = await apiRequest<Organization>(`/organizations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },

  async listUsers(orgId: number): Promise<User[]> {
    const res = await apiRequest<User[]>(`/organizations/${orgId}/users`);
    return res.data;
  },

  async addUser(
    orgId: number,
    payload: {
      user_id?: number;
      name?: string;
      email?: string;
      password?: string;
      role: UserRole;
    },
  ): Promise<User> {
    const res = await apiRequest<User>(`/organizations/${orgId}/users`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};

export const datasetsApi = {
  async list(): Promise<Dataset[]> {
    const res = await apiRequest<Dataset[]>('/datasets');
    return res.data;
  },

  async getMetadata(id: number): Promise<Dataset> {
    const res = await apiRequest<Dataset>(`/datasets/${id}/metadata`);
    return res.data;
  },

  async create(payload: {
    organization_id?: number;
    name: string;
    description?: string;
    domain: DatasetDomain;
    record_count: number;
    schema_metadata: Array<SchemaColumn | string>;
    data_period_start: string;
    data_period_end: string;
  }): Promise<Dataset> {
    const res = await apiRequest<Dataset>('/datasets', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async update(
    id: number,
    payload: {
      name?: string;
      description?: string;
      record_count?: number;
      schema_metadata?: Array<SchemaColumn | string>;
      data_period_start?: string;
      data_period_end?: string;
      status?: 'active' | 'inactive';
    },
  ): Promise<Dataset> {
    const res = await apiRequest<Dataset>(`/datasets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async remove(id: number): Promise<void> {
    await apiRequest<null>(`/datasets/${id}`, { method: 'DELETE' });
  },
};

export const analysesApi = {
  async list(): Promise<AnalysisRequest[]> {
    const res = await apiRequest<AnalysisRequest[]>('/analyses');
    return res.data;
  },

  async get(id: number | string): Promise<AnalysisRequest> {
    const res = await apiRequest<AnalysisRequest>(`/analyses/${id}`);
    return res.data;
  },

  async getStatus(id: number | string): Promise<{
    id: number;
    uuid: string;
    status: AnalysisRequest['status'];
    started_at: string | null;
    completed_at: string | null;
    failure_reason: string | null;
    participants: AnalysisRequest['participants'];
  }> {
    const res = await apiRequest<{
      id: number;
      uuid: string;
      status: AnalysisRequest['status'];
      started_at: string | null;
      completed_at: string | null;
      failure_reason: string | null;
      participants: AnalysisRequest['participants'];
    }>(`/analyses/${id}/status`);
    return res.data;
  },

  async create(payload: {
    title: string;
    description?: string;
    type: AnalysisType;
    requesting_org_id?: number;
    participant_org_ids: number[];
    min_group_size?: number;
    parameters: AnalysisParameters;
  }): Promise<AnalysisRequest> {
    const res = await apiRequest<AnalysisRequest>('/analyses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async listApprovals(): Promise<AnalysisRequest[]> {
    const res = await apiRequest<AnalysisRequest[]>('/approvals');
    return res.data;
  },

  async approve(id: number | string): Promise<AnalysisRequest> {
    const res = await apiRequest<AnalysisRequest>(`/analyses/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return res.data;
  },

  async reject(id: number | string, reason: string): Promise<AnalysisRequest> {
    const res = await apiRequest<AnalysisRequest>(`/analyses/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return res.data;
  },

  async getResults(id: number | string): Promise<AnalysisResultsPayload> {
    const res = await apiRequest<AnalysisResultsPayload>(`/analyses/${id}/results`);
    return res.data;
  },
};

export const insightsApi = {
  async summary(): Promise<InsightsSummary> {
    const res = await apiRequest<InsightsSummary>('/insights/summary');
    return res.data;
  },

  async fraud(): Promise<FraudInsightsPayload> {
    const res = await apiRequest<FraudInsightsPayload>('/insights/fraud');
    return res.data;
  },

  async healthcare(): Promise<HealthcareInsightsPayload> {
    const res = await apiRequest<HealthcareInsightsPayload>('/insights/healthcare');
    return res.data;
  },
};

export const auditApi = {
  async list(params: {
    action?: string;
    user_id?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    per_page?: number;
  } = {}): Promise<{ items: AuditEntry[]; meta: PaginationMeta }> {
    const qs = new URLSearchParams();
    if (params.action) qs.set('action', params.action);
    if (params.user_id) qs.set('user_id', params.user_id);
    if (params.date_from) qs.set('date_from', params.date_from);
    if (params.date_to) qs.set('date_to', params.date_to);
    if (params.page) qs.set('page', String(params.page));
    if (params.per_page) qs.set('per_page', String(params.per_page));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<AuditEntry[]>(`/audit-logs${query}`);
    return {
      items: res.data,
      meta: res.meta as PaginationMeta,
    };
  },
};

export const adminApi = {
  async resetDemo(): Promise<{
    organizations: number;
    users: number;
    datasets: number;
  }> {
    const res = await apiRequest<{
      organizations: number;
      users: number;
      datasets: number;
    }>('/admin/reset-demo', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return res.data;
  },
};
