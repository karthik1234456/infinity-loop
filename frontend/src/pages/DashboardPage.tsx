import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Handshake,
  Loader2,
  Lock,
  Network,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/Badges';
import { useAuth } from '@/context/AuthContext';
import { relativeTime } from '@/lib/format';
import { analysesApi, insightsApi } from '@/services/api';
import type {
  AnalysisRequest,
  FraudInsightsPayload,
  HealthcareInsightsPayload,
  InsightsSummary,
} from '@/types';

const chartTooltipStyle = {
  borderRadius: '0.75rem',
  border: '1px solid #e2e8f0',
  boxShadow: '0 10px 24px rgba(13,21,38,0.10)',
  fontSize: '13px',
};

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<InsightsSummary | null>(null);
  const [fraud, setFraud] = useState<FraudInsightsPayload | null>(null);
  const [healthcare, setHealthcare] = useState<HealthcareInsightsPayload | null>(null);
  const [requests, setRequests] = useState<AnalysisRequest[]>([]);
  const [fraudDim, setFraudDim] = useState<'category' | 'channel' | 'region'>('category');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);

    Promise.all([
      insightsApi.summary(),
      insightsApi.fraud(),
      insightsApi.healthcare(),
      analysesApi.list(),
    ])
      .then(([s, f, h, r]) => {
        if (!mounted) return;
        setSummary(s);
        setFraud(f);
        setHealthcare(h);
        setRequests(r);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Auto-generated plain-English insights from aggregated API data only
  const autoFindings = useMemo(() => {
    const notes: string[] = [];

    const channels = (fraud?.by_channel ?? []).filter((c) => !c.suppressed && c.value !== null);
    if (channels.length >= 2) {
      const sorted = [...channels].sort((a, b) => Number(b.value) - Number(a.value));
      const top = sorted[0];
      const low = sorted[sorted.length - 1];
      if (Number(low.value) > 0) {
        const ratio = (Number(top.value) / Number(low.value)).toFixed(1);
        notes.push(
          `${top.label} channel has a ${ratio}x higher fraud rate (${top.value}%) than ${low.label} (${low.value}%) across ${top.participating_orgs ?? 2} participating banks.`,
        );
      }
    }

    const categories = (fraud?.by_category ?? []).filter((c) => !c.suppressed && c.value !== null);
    if (categories.length >= 1) {
      const topCat = [...categories].sort((a, b) => Number(b.value) - Number(a.value))[0];
      notes.push(
        `Highest consortium fraud category is ${topCat.label} at ${topCat.value}% (${topCat.sample_size} combined transactions).`,
      );
    }

    const benchmarks = healthcare?.benchmarks ?? [];
    if (benchmarks.length >= 1) {
      const firstWithOwn = benchmarks.find((b) => b.my_readmission_rate !== null);
      if (firstWithOwn) {
        const delta = (Number(firstWithOwn.my_readmission_rate) - firstWithOwn.consortium_readmission_rate).toFixed(2);
        notes.push(
          `In ${firstWithOwn.label}, your hospital readmission rate (${firstWithOwn.my_readmission_rate}%) differs by ${Number(delta) >= 0 ? `+${delta}` : delta} pts vs consortium average (${firstWithOwn.consortium_readmission_rate}%).`,
        );
      } else {
        const topDiag = [...benchmarks].sort((a, b) => b.consortium_readmission_rate - a.consortium_readmission_rate)[0];
        notes.push(
          `Consortium healthcare benchmark shows ${topDiag.label} averaging ${topDiag.consortium_avg_los} days length of stay and ${topDiag.consortium_readmission_rate}% readmission rate.`,
        );
      }
    }

    return notes;
  }, [fraud, healthcare]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="dashboard-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel flex flex-col items-center gap-3 p-10 text-center" data-testid="dashboard-error">
        <TriangleAlert className="h-8 w-8 text-red-500" />
        <p className="text-sm font-medium text-slate-700">{error}</p>
      </div>
    );
  }

  const fraudSeries =
    fraudDim === 'channel'
      ? fraud?.by_channel ?? []
      : fraudDim === 'region'
      ? fraud?.by_region ?? []
      : fraud?.by_category ?? [];
  const visibleFraud = fraudSeries.filter((s) => !s.suppressed && s.value !== null);
  const benchmarks = healthcare?.benchmarks ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-fade-up" data-testid="dashboard-page">
      {/* 4 Required KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Network}
          label="Active analyses"
          value={summary?.active_analyses ?? 0}
          sublabel={`${summary?.completed_analyses ?? 0} completed consortium runs`}
        />
        <StatCard
          icon={Handshake}
          label="Pending approvals"
          value={summary?.pending_approvals ?? 0}
          sublabel="Awaiting org_admin consent"
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
        />
        <StatCard
          icon={Building2}
          label="Participating orgs"
          value={summary?.active_organizations ?? 0}
          sublabel={`${summary?.datasets_count ?? 0} active datasets registered`}
          iconBg="bg-teal-soft"
          iconColor="text-teal-600"
        />
        <StatCard
          icon={Lock}
          label="Suppressed groups"
          value={summary?.suppressed_groups ?? 0}
          sublabel="Protected under min group size = 10"
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
        />
      </div>

      {/* Plain-English Consortium Insights Cards */}
      {autoFindings.length > 0 && (
        <section className="space-y-3" data-testid="consortium-insights-cards">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary-600" />
            <h2 className="text-sm font-bold text-navy-900">Consortium Insights (Auto-Generated from Aggregated Results)</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {autoFindings.map((text, idx) => (
              <div key={idx} className="rounded-xl border border-primary-100 bg-primary-50/50 px-4 py-3 text-xs font-medium leading-relaxed text-navy-900 dark:border-primary-900/50 dark:bg-primary-950/30 dark:text-slate-200">
                {text}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts: Cross-Bank Anti-Fraud + Healthcare Benchmarking */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="panel p-6" data-testid="dashboard-fraud-chart">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-navy-900">Cross-Bank Fraud Rate (%)</h3>
              <p className="text-xs text-slate-500">By merchant category, channel, and region (small cells suppressed)</p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
              {(['category', 'channel', 'region'] as const).map((dim) => (
                <button
                  key={dim}
                  type="button"
                  onClick={() => setFraudDim(dim)}
                  data-testid={`dash-fraud-dim-${dim}`}
                  className={`rounded-md px-2.5 py-1 font-semibold capitalize transition-colors ${
                    fraudDim === dim ? 'bg-primary-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {dim}
                </button>
              ))}
            </div>
          </div>
          <div className="h-64">
            {visibleFraud.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
                Switch role to a bank or consortium admin to view cross-bank fraud rates.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={visibleFraud} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Bar dataKey="value" name="Fraud Rate %" fill="#2f6fed" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="panel p-6" data-testid="dashboard-healthcare-chart">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-navy-900">Healthcare Benchmarking</h3>
              <p className="text-xs text-slate-500">Readmission rate, length of stay &amp; cost (my hospital vs consortium)</p>
            </div>
            <Link to="/insights" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700">
              Full Insights <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="h-64">
            {benchmarks.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
                Switch role to a hospital or consortium admin to view healthcare benchmarks.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={benchmarks} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {benchmarks.some((b) => b.my_readmission_rate !== null) && (
                    <Bar dataKey="my_readmission_rate" name="My Hospital %" fill="#2f6fed" radius={[6, 6, 0, 0]} />
                  )}
                  <Bar dataKey="consortium_readmission_rate" name="Consortium Avg %" fill="#0ea5a4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Healthcare Multi-Metric Benchmark Table (Readmission, LOS, Cost) */}
      {benchmarks.length > 0 && (
        <div className="panel overflow-hidden" data-testid="healthcare-benchmark-table">
          <div className="border-b border-slate-100 px-6 py-4">
            <h3 className="text-base font-bold text-navy-900">
              Healthcare Benchmarking Matrix (Readmission Rate, Length of Stay &amp; Cost)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="th">Diagnosis Group</th>
                  <th className="th">Readmission (My Org / Consortium)</th>
                  <th className="th">Length of Stay (My Org / Consortium)</th>
                  <th className="th">Avg Cost (My Org / Consortium)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {benchmarks.map((b) => (
                  <tr key={b.label}>
                    <td className="td font-medium text-slate-900">{b.label}</td>
                    <td className="td font-mono text-xs">
                      {b.my_readmission_rate !== null ? `${b.my_readmission_rate}%` : '—'} /{' '}
                      <span className="font-semibold">{b.consortium_readmission_rate}%</span>
                    </td>
                    <td className="td font-mono text-xs">
                      {b.my_avg_los !== null ? `${b.my_avg_los}d` : '—'} /{' '}
                      <span className="font-semibold">{b.consortium_avg_los}d</span>
                    </td>
                    <td className="td font-mono text-xs">
                      {b.my_avg_cost !== null ? `₹${b.my_avg_cost.toLocaleString()}` : '—'} /{' '}
                      <span className="font-semibold">₹{b.consortium_avg_cost.toLocaleString()}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent Joint Analyses */}
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-bold text-navy-900">Joint Analysis Requests ({requests.length})</h3>
          <div className="flex items-center gap-2">
            <Link to="/privacy-proof" className="btn-secondary !px-3 !py-1.5 text-xs" data-testid="dash-privacy-proof-btn">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-600" /> Privacy Proof
            </Link>
            {user?.role !== 'auditor' && (
              <Link to="/analyses/new" className="btn-primary !px-3 !py-1.5 text-xs" data-testid="dash-new-analysis-btn">
                <Network className="h-3.5 w-3.5" /> New Analysis
              </Link>
            )}
          </div>
        </div>
        {requests.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">No analysis requests yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="th">Request</th>
                  <th className="th">Type</th>
                  <th className="th">Participants</th>
                  <th className="th">Status</th>
                  <th className="th">Created</th>
                  <th className="th text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.slice(0, 6).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="td font-medium text-slate-900">{r.title}</td>
                    <td className="td capitalize">{r.type.replace('_', ' ')}</td>
                    <td className="td">{r.participants?.length ?? 0}</td>
                    <td className="td"><StatusBadge status={r.status} /></td>
                    <td className="td text-slate-500">{relativeTime(r.created_at)}</td>
                    <td className="td text-right">
                      {r.status === 'completed' ? (
                        <Link to={`/analyses/${r.id}/results`} className="text-xs font-semibold text-primary-600 hover:underline">
                          Results →
                        </Link>
                      ) : (
                        <Link to={`/analyses/${r.id}`} className="text-xs font-semibold text-slate-600 hover:underline">
                          Details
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
