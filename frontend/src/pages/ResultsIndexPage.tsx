import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CheckCircle2, Loader2 } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badges';
import { formatDateTime } from '@/lib/format';
import { analysesApi } from '@/services/api';
import type { AnalysisRequest } from '@/types';

export function ResultsIndexPage() {
  const [analyses, setAnalyses] = useState<AnalysisRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    analysesApi
      .list()
      .then((all) => setAnalyses(all.filter((a) => a.status === 'completed')))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load completed analyses.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="results-index-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600">{error}</div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 animate-fade-up" data-testid="results-index-page">
      <div className="panel p-6">
        <h2 className="text-lg font-bold text-navy-900">Completed Consortium Analysis Results</h2>
        <p className="mt-1 text-xs text-slate-500">
          Select a completed joint analysis to inspect aggregated insights, suppressed cells, and privacy guarantees.
        </p>
      </div>

      {analyses.length === 0 ? (
        <div className="panel p-12 text-center text-sm text-slate-500" data-testid="results-index-empty">
          No completed analyses available for your organization yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {analyses.map((a) => (
            <div key={a.id} className="panel flex flex-col justify-between p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-navy-900">{a.title}</h3>
                  <StatusBadge status={a.status} />
                </div>
                <p className="text-xs text-slate-500">
                  {a.type.replace('_', ' ')} · <span className="font-mono">{a.parameters.group_by} / {a.parameters.metric}</span>
                </p>
                <p className="text-[11px] text-slate-400">
                  <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />
                  Completed {a.completed_at ? formatDateTime(a.completed_at) : 'recently'}
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <Link to={`/analyses/${a.id}`} className="text-xs font-medium text-slate-500 hover:underline">
                  Workflow Details
                </Link>
                <Link
                  to={`/analyses/${a.id}/results`}
                  className="btn-primary !px-3 !py-1.5 text-xs"
                  data-testid={`open-results-${a.id}`}
                >
                  <BarChart3 className="h-3.5 w-3.5" /> Open Results
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
