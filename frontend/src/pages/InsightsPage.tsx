import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info, Landmark, Loader2, Lock, Sparkles, Stethoscope } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { insightsApi } from '@/services/api';
import type { FraudInsightsPayload, HealthcareInsightsPayload } from '@/types';

const tooltipStyle = {
  borderRadius: '0.75rem',
  border: '1px solid #e2e8f0',
  boxShadow: '0 10px 24px rgba(13,21,38,0.10)',
  fontSize: '13px',
};

const PIE_COLORS = ['#2f6fed', '#0ea5a4', '#5c84c1', '#94a3b8', '#1c3156'];

export function InsightsPage() {
  const { organization } = useAuth();
  const initialTab = organization?.type === 'hospital' ? 'healthcare' : 'fraud';
  const [tab, setTab] = useState<'fraud' | 'healthcare'>(initialTab);
  const [fraud, setFraud] = useState<FraudInsightsPayload | null>(null);
  const [healthcare, setHealthcare] = useState<HealthcareInsightsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([insightsApi.fraud(), insightsApi.healthcare()])
      .then(([f, h]) => {
        if (!mounted) return;
        setFraud(f);
        setHealthcare(h);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load insights.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const plainEnglishFindings = useMemo(() => {
    const items: string[] = [];
    const channels = (fraud?.by_channel ?? []).filter((c) => !c.suppressed && c.value !== null);
    if (channels.length >= 2) {
      const sorted = [...channels].sort((a, b) => Number(b.value) - Number(a.value));
      const top = sorted[0];
      const low = sorted[sorted.length - 1];
      if (Number(low.value) > 0) {
        const ratio = (Number(top.value) / Number(low.value)).toFixed(1);
        items.push(
          `${top.label} channel has a ${ratio}x higher fraud rate (${top.value}%) than ${low.label} (${low.value}%) across ${top.participating_orgs ?? 2} banks.`,
        );
      }
    }

    const regions = (fraud?.by_region ?? []).filter((r) => !r.suppressed && r.value !== null);
    if (regions.length >= 1) {
      const topRegion = [...regions].sort((a, b) => Number(b.value) - Number(a.value))[0];
      items.push(
        `${topRegion.label} region records the highest cross-bank fraud incidence at ${topRegion.value}% (${topRegion.sample_size} transactions).`,
      );
    }

    const benchmarks = healthcare?.benchmarks ?? [];
    if (benchmarks.length >= 1) {
      const sorted = [...benchmarks].sort(
        (a, b) => b.consortium_readmission_rate - a.consortium_readmission_rate,
      );
      items.push(
        `${sorted[0].label} exhibits the highest consortium 30-day readmission rate (${sorted[0].consortium_readmission_rate}%) with ${sorted[0].consortium_avg_los} avg stay days.`,
      );
    }
    return items;
  }, [fraud, healthcare]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="insights-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600" data-testid="insights-error">
        {error}
      </div>
    );
  }

  const fraudVisible = (fraud?.series ?? []).filter((r) => !r.suppressed && r.value !== null);
  const fraudByChannel = (fraud?.by_channel ?? []).filter((r) => !r.suppressed && r.value !== null);
  const benchmarks = healthcare?.benchmarks ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-fade-up" data-testid="insights-page">
      {plainEnglishFindings.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3" data-testid="insights-plain-english">
          {plainEnglishFindings.map((text, idx) => (
            <div key={idx} className="rounded-xl border border-primary-100 bg-primary-50/50 p-4 text-xs font-medium leading-relaxed text-navy-900 dark:border-primary-900/50 dark:bg-primary-950/30 dark:text-slate-200">
              <Sparkles className="mb-1.5 h-4 w-4 text-primary-600" />
              {text}
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-card dark:border-slate-700 dark:bg-slate-900">
          {(
            [
              { key: 'fraud', label: 'Fraud Detection', icon: Landmark },
              { key: 'healthcare', label: 'Healthcare Benchmarking', icon: Stethoscope },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              type="button"
              key={key}
              onClick={() => setTab(key)}
              data-testid={`insights-tab-${key}`}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-150 ${
                tab === key ? 'bg-navy-900 text-white shadow-sm dark:bg-primary-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className={`h-4 w-4 ${tab === key ? 'text-teal-accent' : 'text-slate-400'}`} />
              {label}
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <Info className="h-3.5 w-3.5" />
          Live aggregated insights only — raw records never shared.
        </div>
      </div>

      {tab === 'fraud' ? (
        !fraud?.analysis ? (
          <div className="panel p-12 text-center text-sm text-slate-500" data-testid="insights-fraud-empty">
            No completed fraud analyses found for your organization.
          </div>
        ) : (
          <div className="space-y-6" data-testid="insights-fraud-view">
            <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <h2 className="font-bold text-navy-900">{fraud.analysis.title}</h2>
                <p className="text-xs text-slate-500">
                  Metric: <span className="font-mono">{fraud.analysis.parameters.metric}</span> · Group by{' '}
                  <span className="font-mono">{fraud.analysis.parameters.group_by}</span>
                </p>
              </div>
              <Link
                to={`/analyses/${fraud.analysis.id}/results`}
                className="btn-secondary !px-3 !py-1.5 text-xs"
                data-testid="insights-fraud-full-results"
              >
                Full Privacy Table →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
              <div className="panel p-6 xl:col-span-3">
                <h3 className="font-bold text-navy-900">Cross-Bank Fraud Rate by Category</h3>
                <div className="mt-4 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={fraudVisible} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="value" name="Fraud Rate %" fill="#2f6fed" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="panel p-6 xl:col-span-2">
                <h3 className="font-bold text-navy-900">Channel Fraud Breakdown</h3>
                <div className="mt-4 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={fraudByChannel} dataKey="value" nameKey="label" innerRadius={55} outerRadius={90} paddingAngle={3}>
                        {fraudByChannel.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {(fraud.series ?? []).some((s) => s.suppressed) && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                <Lock className="h-4 w-4 shrink-0" />
                <span>
                  {fraud.series.filter((s) => s.suppressed).map((s) => s.label).join(', ')} suppressed: below minimum group size.
                </span>
              </div>
            )}
          </div>
        )
      ) : !healthcare?.analysis ? (
        <div className="panel p-12 text-center text-sm text-slate-500" data-testid="insights-health-empty">
          No completed healthcare analyses found for your organization.
        </div>
      ) : (
        <div className="space-y-6" data-testid="insights-health-view">
          <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <h2 className="font-bold text-navy-900">{healthcare.analysis.title}</h2>
              <p className="text-xs text-slate-500">
                My hospital vs consortium average for readmission rate, length of stay, and cost
              </p>
            </div>
            <Link
              to={`/analyses/${healthcare.analysis.id}/results`}
              className="btn-secondary !px-3 !py-1.5 text-xs"
              data-testid="insights-health-full-results"
            >
              Full Privacy Table →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="panel p-6">
              <h3 className="font-bold text-navy-900">Readmission Rate (%): My Org vs Consortium</h3>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={benchmarks} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {benchmarks.some((b) => b.my_readmission_rate !== null) && (
                      <Bar dataKey="my_readmission_rate" name="My Hospital %" fill="#2f6fed" radius={[6, 6, 0, 0]} />
                    )}
                    <Bar dataKey="consortium_readmission_rate" name="Consortium Avg %" fill="#0ea5a4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel p-6">
              <h3 className="font-bold text-navy-900">Average Episode Cost: My Org vs Consortium</h3>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={benchmarks} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {benchmarks.some((b) => b.my_avg_cost !== null) && (
                      <Bar dataKey="my_avg_cost" name="My Hospital Cost" fill="#2f6fed" radius={[6, 6, 0, 0]} />
                    )}
                    <Bar dataKey="consortium_avg_cost" name="Consortium Avg Cost" fill="#0ea5a4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
