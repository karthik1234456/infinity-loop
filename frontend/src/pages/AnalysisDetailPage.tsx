import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { ApprovalBadge, StatusBadge } from '@/components/ui/Badges';
import { formatDateTime } from '@/lib/format';
import { analysesApi } from '@/services/api';
import type { AnalysisRequest } from '@/types';

const FINAL_STATUSES = new Set([
  'completed',
  'rejected',
  'failed',
  'insufficient_participants',
]);

export function AnalysisDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [analysis, setAnalysis] = useState<AnalysisRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    setLoading(true);
    analysesApi
      .get(id)
      .then((data) => {
        if (mounted) setAnalysis(data);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Unable to load analysis.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  // Poll /analyses/:id/status every 3s while not final
  useEffect(() => {
    if (!id || !analysis || FINAL_STATUSES.has(analysis.status)) return;
    const timer = window.setInterval(async () => {
      try {
        const st = await analysesApi.getStatus(id);
        setAnalysis((prev) =>
          prev
            ? {
                ...prev,
                status: st.status,
                started_at: st.started_at,
                completed_at: st.completed_at,
                failure_reason: st.failure_reason,
                participants: st.participants,
              }
            : prev,
        );
      } catch {
        // Ignore transient poll errors
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [id, analysis]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error || !analysis) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600" data-testid="analysis-detail-error">
        {error ?? 'Analysis not found.'}
      </div>
    );
  }

  // Compute stepper stage
  const stageIdx =
    analysis.status === 'completed'
      ? 3
      : analysis.status === 'running'
      ? 2
      : analysis.status === 'approved'
      ? 2
      : 1;

  const steps = [
    { label: 'Requested', done: true },
    {
      label: 'Approvals',
      done: stageIdx >= 2,
      active: analysis.status === 'pending_approval',
    },
    {
      label: 'Running',
      done: stageIdx >= 3,
      active: analysis.status === 'running' || analysis.status === 'approved',
    },
    {
      label:
        analysis.status === 'rejected'
          ? 'Rejected'
          : analysis.status === 'insufficient_participants'
          ? 'Insufficient Orgs'
          : analysis.status === 'failed'
          ? 'Failed'
          : 'Completed',
      done: analysis.status === 'completed',
      active: false,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-up" data-testid="analysis-detail-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/analyses" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> Back to Analyses
        </Link>
        {analysis.status === 'completed' && (
          <Link
            to={`/analyses/${analysis.id}/results`}
            className="btn-primary"
            data-testid="detail-view-results-btn"
          >
            <BarChart3 className="h-4 w-4" /> View Aggregated Results
          </Link>
        )}
      </div>

      {/* Stepper */}
      <div className="panel p-5" data-testid="analysis-stepper">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {steps.map((s, idx) => (
            <div
              key={s.label}
              className={`flex items-center gap-2.5 rounded-xl border p-3 ${
                s.done
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : s.active
                  ? 'border-primary-300 bg-primary-50 text-primary-800 dark:border-primary-700 dark:bg-primary-950/30 dark:text-primary-200'
                  : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40'
              }`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-navy-900 shadow-xs">
                {s.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : idx + 1}
              </span>
              <span className="text-xs font-semibold">{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="panel p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-navy-900">{analysis.title}</h2>
            <p className="mt-1 text-xs text-slate-500">
              UUID: <span className="font-mono">{analysis.uuid}</span> · Created {formatDateTime(analysis.created_at)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!FINAL_STATUSES.has(analysis.status) && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <RefreshCw className="h-3 w-3 animate-spin" /> Polling live
              </span>
            )}
            <StatusBadge status={analysis.status} />
          </div>
        </div>

        {analysis.description && <p className="text-sm text-slate-600">{analysis.description}</p>}

        <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-4">
          <div>
            <p className="font-semibold uppercase text-slate-400">Type</p>
            <p className="mt-1 font-medium text-slate-800 capitalize">{analysis.type.replace('_', ' ')}</p>
          </div>
          <div>
            <p className="font-semibold uppercase text-slate-400">Group By</p>
            <p className="mt-1 font-mono font-medium text-slate-800">{analysis.parameters.group_by}</p>
          </div>
          <div>
            <p className="font-semibold uppercase text-slate-400">Metric</p>
            <p className="mt-1 font-mono font-medium text-slate-800">{analysis.parameters.metric}</p>
          </div>
          <div>
            <p className="font-semibold uppercase text-slate-400">Min Group Size</p>
            <p className="mt-1 font-mono font-medium text-slate-800">{analysis.min_group_size} rows</p>
          </div>
        </div>
      </div>

      {/* Participant Approvals */}
      <div className="panel overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="font-bold text-navy-900">Participant Approval Statuses</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="th">Organization</th>
                <th className="th">City</th>
                <th className="th">Status</th>
                <th className="th">Responded</th>
                <th className="th">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analysis.participants.map((p) => (
                <tr key={p.organization_id} data-testid={`detail-participant-${p.organization_id}`}>
                  <td className="td font-medium text-slate-900">{p.organization_name}</td>
                  <td className="td text-slate-500">{p.organization_city ?? '—'}</td>
                  <td className="td"><ApprovalBadge action={p.status} /></td>
                  <td className="td text-xs text-slate-500">{p.responded_at ? formatDateTime(p.responded_at) : '—'}</td>
                  <td className="td text-xs text-slate-500">{p.rejection_reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
