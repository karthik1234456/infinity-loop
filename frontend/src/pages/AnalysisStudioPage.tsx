import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Landmark,
  Loader2,
  Network,
  Send,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badges';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { analysesApi, organizationsApi } from '@/services/api';
import type { AnalysisRequest, AnalysisType, Organization } from '@/types';

const GROUP_BY_OPTIONS: Record<AnalysisType, Array<{ value: string; label: string }>> = {
  fraud_detection: [
    { value: 'merchant_category', label: 'Merchant Category' },
    { value: 'channel', label: 'Channel (online/pos/atm/mobile)' },
    { value: 'region', label: 'Region' },
    { value: 'age_band', label: 'Age Band' },
  ],
  healthcare_benchmarking: [
    { value: 'diagnosis_group', label: 'Diagnosis Group' },
    { value: 'procedure_category', label: 'Procedure Category' },
    { value: 'age_band', label: 'Age Band' },
    { value: 'gender', label: 'Gender' },
  ],
};

const METRIC_OPTIONS: Record<AnalysisType, Array<{ value: string; label: string }>> = {
  fraud_detection: [
    { value: 'fraud_rate', label: 'Fraud Rate (%)' },
    { value: 'avg_amount', label: 'Average Transaction Amount' },
    { value: 'txn_count', label: 'Transaction Count' },
  ],
  healthcare_benchmarking: [
    { value: 'readmission_rate', label: '30-Day Readmission Rate (%)' },
    { value: 'avg_length_of_stay', label: 'Average Length of Stay (days)' },
    { value: 'avg_cost', label: 'Average Episode Cost' },
    { value: 'encounter_count', label: 'Encounter Count' },
  ],
};

export function AnalysisStudioPage() {
  const { user, organization } = useAuth();
  const toast = useToast();

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [requests, setRequests] = useState<AnalysisRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const defaultType: AnalysisType =
    organization?.type === 'hospital' ? 'healthcare_benchmarking' : 'fraud_detection';

  const [type, setType] = useState<AnalysisType>(defaultType);
  const [selectedOrgs, setSelectedOrgs] = useState<number[]>(() =>
    user?.organization_id ? [user.organization_id] : [],
  );
  const [groupBy, setGroupBy] = useState(GROUP_BY_OPTIONS[defaultType][0].value);
  const [metric, setMetric] = useState(METRIC_OPTIONS[defaultType][0].value);
  const [dateFrom, setDateFrom] = useState(() =>
    new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10),
  );
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [minGroupSize, setMinGroupSize] = useState(10);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, r] = await Promise.all([organizationsApi.list(), analysesApi.list()]);
      setOrgs(o);
      setRequests(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analyses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTypeChange = (nextType: AnalysisType) => {
    setType(nextType);
    setGroupBy(GROUP_BY_OPTIONS[nextType][0].value);
    setMetric(METRIC_OPTIONS[nextType][0].value);
    setSelectedOrgs(
      user?.organization_id && organization?.type === (nextType === 'fraud_detection' ? 'bank' : 'hospital')
        ? [user.organization_id]
        : [],
    );
  };

  const eligibleOrgs = useMemo(
    () =>
      orgs.filter(
        (o) =>
          o.status === 'active' &&
          o.type === (type === 'fraud_detection' ? 'bank' : 'hospital'),
      ),
    [orgs, type],
  );

  const toggleOrg = (id: number) => {
    if (id === user?.organization_id) return; // requester is auto-included
    setSelectedOrgs((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);

    if (title.trim().length < 3) {
      setFormErr('Please enter an analysis title (at least 3 characters).');
      return;
    }
    const allParticipants = user?.organization_id
      ? Array.from(new Set([user.organization_id, ...selectedOrgs]))
      : selectedOrgs;
    if (allParticipants.length < 2) {
      setFormErr('Select at least 2 participating organizations.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await analysesApi.create({
        title: title.trim(),
        description: description.trim(),
        type,
        participant_org_ids: allParticipants,
        min_group_size: minGroupSize,
        parameters: {
          group_by: groupBy,
          metric,
          date_from: dateFrom,
          date_to: dateTo,
        },
      });
      setRequests((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      toast.success(`Analysis "${created.title}" created and sent for partner approval.`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to create analysis.';
      setFormErr(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="analyses-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600" data-testid="analyses-error">
        {error}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-fade-up" data-testid="analyses-page">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {/* Create Analysis Form */}
        <form onSubmit={handleSubmit} className="panel space-y-6 p-6 xl:col-span-3" data-testid="create-analysis-form">
          <div>
            <h2 className="text-lg font-bold text-navy-900">Create Collaborative Analysis</h2>
            <p className="text-xs text-slate-500">
              All participants must approve before the privacy-preserving engine runs.
            </p>
          </div>

          {formErr && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700" role="alert" data-testid="analysis-form-error">
              {formErr}
            </div>
          )}

          {/* Type */}
          <section>
            <p className="label">1. Analysis Type</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  { value: 'fraud_detection', label: 'Fraud Detection', desc: 'Banks only', icon: Landmark },
                  { value: 'healthcare_benchmarking', label: 'Healthcare Benchmarking', desc: 'Hospitals only', icon: Stethoscope },
                ] as const
              ).map(({ value, label, desc, icon: Icon }) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => handleTypeChange(value)}
                  data-testid={`analysis-type-${value}`}
                  className={`rounded-xl border-2 p-3.5 text-left transition-all ${
                    type === value
                      ? 'border-primary-500 bg-primary-50/60'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${type === value ? 'text-primary-600' : 'text-slate-400'}`} />
                  <p className="mt-1.5 text-sm font-semibold text-navy-900">{label}</p>
                  <p className="text-xs text-slate-500">{desc}</p>
                </button>
              ))}
            </div>
          </section>

          {/* Participants */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <p className="label !mb-0">2. Participating Organizations (min 2)</p>
              <span className="text-xs text-slate-500">{selectedOrgs.length} selected</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {eligibleOrgs.map((org) => {
                const isMine = org.id === user?.organization_id;
                const checked = isMine || selectedOrgs.includes(org.id);
                return (
                  <label
                    key={org.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${
                      checked ? 'border-primary-400 bg-primary-50/60' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isMine}
                      onChange={() => toggleOrg(org.id)}
                      data-testid={`participant-checkbox-${org.id}`}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{org.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {org.city} {isMine ? '· Auto-approved (yours)' : ''}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>

          {/* Parameters */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="analysis-group-by" className="label">3. Group By</label>
              <select
                id="analysis-group-by"
                className="input"
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
                data-testid="analysis-groupby-select"
              >
                {GROUP_BY_OPTIONS[type].map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="analysis-metric" className="label">Metric</label>
              <select
                id="analysis-metric"
                className="input"
                value={metric}
                onChange={(e) => setMetric(e.target.value)}
                data-testid="analysis-metric-select"
              >
                {METRIC_OPTIONS[type].map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="analysis-date-from" className="label">Date From</label>
              <input
                id="analysis-date-from"
                type="date"
                className="input"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                data-testid="analysis-date-from"
              />
            </div>
            <div>
              <label htmlFor="analysis-date-to" className="label">Date To</label>
              <input
                id="analysis-date-to"
                type="date"
                className="input"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                data-testid="analysis-date-to"
              />
            </div>
            <div>
              <label htmlFor="analysis-min-group" className="label">Minimum Group Size</label>
              <input
                id="analysis-min-group"
                type="number"
                min={5}
                max={100}
                className="input"
                value={minGroupSize}
                onChange={(e) => setMinGroupSize(Number(e.target.value) || 10)}
                data-testid="analysis-min-group-input"
              />
            </div>
          </section>

          {/* Inference Risk Meter */}
          {(() => {
            const count = user?.organization_id
              ? Array.from(new Set([user.organization_id, ...selectedOrgs])).length
              : selectedOrgs.length;
            const risk =
              count < 2 || minGroupSize < 10
                ? 'High'
                : count === 2
                ? 'Medium'
                : 'Low';
            return (
              <div
                data-testid="inference-risk-meter"
                className={`rounded-xl border p-4 text-xs ${
                  risk === 'Low'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : risk === 'Medium'
                    ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    {risk === 'Low' ? <ShieldCheck className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                    Inference Risk Meter: <span data-testid="inference-risk-level">{risk}</span>
                  </span>
                  <span className="font-mono">
                    {count} orgs · min_group_size={minGroupSize}
                  </span>
                </div>
                <p className="mt-1">
                  {count <= 2
                    ? 'With 2 parties each can infer the other\'s value by subtraction — 3+ participating organizations recommended.'
                    : minGroupSize < 10
                    ? 'Minimum group size below 10 increases small-cell re-identification risk.'
                    : '3+ organizations with min_group_size >= 10 protects against subtraction inference.'}
                </p>
              </div>
            );
          })()}

          {/* Title & Description */}
          <section className="space-y-3">
            <div>
              <label htmlFor="analysis-title" className="label">4. Analysis Title</label>
              <input
                id="analysis-title"
                className="input"
                placeholder="e.g. Q1 Cross-Bank Channel Fraud Benchmark"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                data-testid="analysis-title-input"
              />
            </div>
            <div>
              <label htmlFor="analysis-desc" className="label">Description (optional)</label>
              <input
                id="analysis-desc"
                className="input"
                placeholder="Brief purpose for partner org admins..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                data-testid="analysis-desc-input"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary"
                data-testid="analysis-submit-btn"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {submitting ? 'Submitting...' : 'Submit Analysis Request'}
              </button>
            </div>
          </section>
        </form>

        {/* Recent Summary */}
        <div className="panel overflow-hidden xl:col-span-2">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="font-bold text-navy-900">Recent Requests ({requests.length})</h3>
          </div>
          {requests.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-400">No analysis requests found.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {requests.slice(0, 6).map((r) => (
                <li key={r.id} className="space-y-2 px-5 py-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/analyses/${r.id}`}
                      className="text-sm font-semibold text-navy-900 hover:text-primary-600 hover:underline"
                      data-testid={`analysis-link-${r.id}`}
                    >
                      {r.title}
                    </Link>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>{r.parameters.group_by} · {r.parameters.metric}</span>
                    {r.status === 'completed' && (
                      <Link
                        to={`/analyses/${r.id}/results`}
                        className="font-semibold text-primary-600 hover:underline"
                        data-testid={`analysis-results-link-${r.id}`}
                      >
                        Results →
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* All Requests Table */}
      <div className="panel overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4">
          <Network className="h-4 w-4 text-primary-600" />
          <h3 className="font-bold text-navy-900">All Analysis Requests</h3>
        </div>
        {requests.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400" data-testid="analyses-empty">
            No analyses yet. Submit your first request above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px]">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="th">Title</th>
                  <th className="th">Type</th>
                  <th className="th">Group By / Metric</th>
                  <th className="th">Status</th>
                  <th className="th">Created</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60" data-testid={`analysis-row-${r.id}`}>
                    <td className="td font-medium text-slate-900">{r.title}</td>
                    <td className="td capitalize">{r.type.replace('_', ' ')}</td>
                    <td className="td font-mono text-xs text-slate-600">
                      {r.parameters.group_by} / {r.parameters.metric}
                    </td>
                    <td className="td"><StatusBadge status={r.status} /></td>
                    <td className="td text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> {relativeTime(r.created_at)}
                      </span>
                    </td>
                    <td className="td text-right space-x-3">
                      <Link to={`/analyses/${r.id}`} className="text-xs font-semibold text-slate-600 hover:underline">
                        Details
                      </Link>
                      {r.status === 'completed' && (
                        <Link
                          to={`/analyses/${r.id}/results`}
                          className="text-xs font-semibold text-primary-600 hover:underline"
                          data-testid={`table-results-link-${r.id}`}
                        >
                          Results
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
