import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, HelpCircle, Loader2, Lock, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ApprovalBadge } from '@/components/ui/Badges';
import { analysesApi } from '@/services/api';
import type { AnalysisResultsPayload } from '@/types';

export function AnalysisResultsPage() {
  const { id } = useParams<{ id: string }>();
  const [payload, setPayload] = useState<AnalysisResultsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    setLoading(true);
    analysesApi
      .getResults(id)
      .then((res) => {
        if (mounted) setPayload(res);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Unable to load results.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="results-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600" data-testid="results-error">
        {error ?? 'Results unavailable.'}
      </div>
    );
  }

  const { analysis, results, privacy_summary } = payload;
  const chartData = results.filter((r) => !r.suppressed && r.value !== null);

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-up" data-testid="analysis-results-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={`/analyses/${analysis.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> Back to Analysis Details
        </Link>
        <Link to="/results" className="text-xs font-semibold text-primary-600 hover:underline">
          All Completed Results →
        </Link>
      </div>

      {/* Privacy Guarantees Panel */}
      <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-5 dark:border-teal-800 dark:bg-teal-950/30" data-testid="privacy-summary-panel">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" />
          <h2 className="font-bold text-teal-950 dark:text-teal-200">{analysis.title} — Privacy Guarantees</h2>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-lg bg-white p-3 shadow-xs dark:bg-slate-900">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Raw Records Shared</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400" data-testid="privacy-raw-shared">
              {privacy_summary.raw_records_shared ?? 0}
            </p>
          </div>
          <div className="rounded-lg bg-white p-3 shadow-xs dark:bg-slate-900">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Minimum Group Size</p>
            <p className="mt-1 font-mono text-xl font-bold text-navy-900" data-testid="privacy-min-group">
              {privacy_summary.min_group_size}
            </p>
          </div>
          <div className="rounded-lg bg-white p-3 shadow-xs dark:bg-slate-900">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Groups Total</p>
            <p className="mt-1 font-mono text-xl font-bold text-navy-900" data-testid="privacy-groups-total">
              {privacy_summary.groups_total}
            </p>
          </div>
          <div className="rounded-lg bg-white p-3 shadow-xs dark:bg-slate-900">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Groups Suppressed</p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-600" data-testid="privacy-groups-suppressed">
              {privacy_summary.groups_suppressed}
            </p>
          </div>
          <div className="rounded-lg bg-white p-3 shadow-xs dark:bg-slate-900">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Orgs Participating</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400" data-testid="privacy-orgs-count">
              {privacy_summary.participating_orgs_count}
            </p>
          </div>
        </div>

        {/* Participant Consent Record */}
        {analysis.participants?.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-teal-200/70 pt-3 dark:border-teal-800/60">
            <span className="text-xs font-semibold text-teal-900 dark:text-teal-300">Participant Approval Status:</span>
            {analysis.participants.map((p) => (
              <span key={p.organization_id} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs shadow-xs dark:bg-slate-900">
                <span className="font-medium text-slate-800 dark:text-slate-200">{p.organization_name}</span>
                <ApprovalBadge action={p.status} />
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Chart */}
      <div className="panel p-6" data-testid="results-chart">
        <h3 className="text-base font-bold text-navy-900">
          Consortium Aggregation ({analysis.parameters.metric} by {analysis.parameters.group_by})
        </h3>
        <p className="text-xs text-slate-500">
          Suppressed cohorts are omitted from chart rendering to protect individual privacy.
        </p>
        <div className="mt-4 h-72">
          {chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-xs text-slate-400">
              All groups were suppressed under minimum cohort size rules.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="group_label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="value" name={analysis.parameters.metric} fill="#2f6fed" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Results Table with "Why suppressed?" tooltip */}
      <div className="panel overflow-hidden" data-testid="results-table">
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="font-bold text-navy-900">Group Breakdown</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="th">Group ({analysis.parameters.group_by})</th>
                <th className="th">Metric ({analysis.parameters.metric})</th>
                <th className="th">Combined Sample Size</th>
                <th className="th">Participating Orgs</th>
                <th className="th">Privacy Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map((row) => {
                const reasonText =
                  row.meta?.suppression_reason === 'single_org_contribution'
                    ? 'Only one participating organization contributed records to this group; suppressed to prevent org-level attribution.'
                    : `Combined sample size (${row.sample_size}) is below minimum group size (${privacy_summary.min_group_size}).`;

                return (
                  <tr key={row.id} data-testid={`result-row-${row.group_label}`}>
                    <td className="td font-medium text-slate-900">{row.group_label}</td>
                    <td className="td font-mono">
                      {row.suppressed ? (
                        <div className="inline-flex items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                            data-testid={`suppressed-badge-${row.group_label}`}
                          >
                            <Lock className="h-3 w-3" />
                            Suppressed: below minimum group size
                          </span>
                          <span className="group relative inline-flex">
                            <button
                              type="button"
                              aria-label={`Why ${row.group_label} is suppressed`}
                              data-testid={`why-suppressed-${row.group_label}`}
                              className="inline-flex items-center gap-1 text-xs font-sans font-medium text-slate-500 underline decoration-dotted hover:text-navy-900"
                            >
                              <HelpCircle className="h-3.5 w-3.5" /> Why suppressed?
                            </button>
                            <span
                              role="tooltip"
                              className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-64 -translate-x-1/2 rounded-lg bg-navy-950 px-3 py-2 text-[11px] font-sans font-normal leading-relaxed text-white shadow-lg group-hover:block group-focus-within:block"
                            >
                              {reasonText}
                            </span>
                          </span>
                        </div>
                      ) : (
                        <span className="font-semibold text-navy-900">{row.value}</span>
                      )}
                    </td>
                    <td className="td font-mono">{row.sample_size}</td>
                    <td className="td font-mono">{row.participating_orgs}</td>
                    <td className="td text-xs">
                      {row.suppressed ? 'Protected' : 'Published'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
