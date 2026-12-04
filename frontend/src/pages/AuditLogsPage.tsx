import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileClock,
  Info,
  Loader2,
  Search,
  TriangleAlert,
} from 'lucide-react';
import { formatDateTime } from '@/lib/format';
import { auditApi } from '@/services/api';
import type { AuditEntry, PaginationMeta } from '@/types';

const ACTION_OPTIONS = [
  '',
  'access_denied',
  'organization_created',
  'dataset_created',
  'analysis_created',
  'analysis_approved',
  'analysis_rejected',
  'analysis_run',
  'results_viewed',
];

function ActionIcon({ action }: { action: string }) {
  if (action === 'access_denied' || action === 'analysis_rejected') {
    return <TriangleAlert className="h-4 w-4 text-amber-500" />;
  }
  if (action === 'analysis_approved' || action === 'analysis_run') {
    return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
  }
  return <Info className="h-4 w-4 text-primary-500" />;
}

export function AuditLogsPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, per_page: 20, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actionFilter, setActionFilter] = useState('');
  const [userIdFilter, setUserIdFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await auditApi.list({
        action: actionFilter || undefined,
        user_id: userIdFilter.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        per_page: 20,
      });
      setEntries(res.items);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch audit logs.');
    } finally {
      setLoading(false);
    }
  }, [actionFilter, userIdFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 animate-fade-up" data-testid="audit-logs-page">
      {/* Filters */}
      <div className="panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <select
          className="input"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          data-testid="audit-action-filter"
          aria-label="Filter by action"
        >
          <option value="">All actions</option>
          {ACTION_OPTIONS.filter(Boolean).map((act) => (
            <option key={act} value={act}>{act}</option>
          ))}
        </select>

        <input
          className="input"
          type="number"
          min={1}
          placeholder="Filter by User ID..."
          value={userIdFilter}
          onChange={(e) => {
            setUserIdFilter(e.target.value);
            setPage(1);
          }}
          data-testid="audit-user-filter"
        />

        <input
          className="input"
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          aria-label="From date"
          data-testid="audit-date-from"
        />

        <input
          className="input"
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          aria-label="To date"
          data-testid="audit-date-to"
        />

        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setActionFilter('');
            setUserIdFilter('');
            setDateFrom('');
            setDateTo('');
            setPage(1);
          }}
          data-testid="audit-clear-filters"
        >
          Reset Filters
        </button>
      </div>

      {/* Results */}
      {loading ? (
        <div className="flex h-56 items-center justify-center text-slate-400" data-testid="audit-loading">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : error ? (
        <div className="panel p-8 text-center text-sm text-red-600" data-testid="audit-error">
          {error}
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-6 py-4">
            <div className="flex items-center gap-2">
              <FileClock className="h-4 w-4 text-slate-500" />
              <h3 className="font-bold text-navy-900">
                Consortium Audit Trail ({meta.total ?? entries.length} records)
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              Page {meta.page ?? 1} of {meta.total_pages ?? 1}
            </span>
          </div>

          {entries.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-slate-400" data-testid="audit-empty">
              <Search className="h-8 w-8" />
              <p className="text-sm">No audit records match your filters.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {entries.map((e) => {
                const isOpen = expanded === e.id;
                return (
                  <li key={e.id} data-testid={`audit-row-${e.id}`}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-3 px-6 py-4 text-left transition-colors hover:bg-slate-50/70"
                      onClick={() => setExpanded(isOpen ? null : e.id)}
                    >
                      <div className="mt-0.5"><ActionIcon action={e.action} /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono text-xs font-semibold text-slate-900">{e.action}</p>
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                            {e.entity_type} {e.entity_id ? `#${e.entity_id}` : ''}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {e.organization_id ? `Org #${e.organization_id}` : 'Global Consortium'} · IP {e.ip_address ?? '—'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-medium text-slate-600">{e.user_name ?? 'System'}</p>
                        <p className="text-[11px] text-slate-400">{formatDateTime(e.created_at)}</p>
                      </div>
                    </button>
                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/50 px-6 py-4 text-xs">
                        <pre className="overflow-x-auto font-mono text-slate-700">
                          {JSON.stringify(
                            {
                              id: e.id,
                              user_id: e.user_id,
                              organization_id: e.organization_id,
                              ip_address: e.ip_address,
                              user_agent: e.user_agent,
                              metadata: e.metadata,
                              created_at: e.created_at,
                            },
                            null,
                            2,
                          )}
                        </pre>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {/* Pagination */}
          {(meta.total_pages ?? 1) > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-secondary !px-3 !py-1.5 text-xs"
                data-testid="audit-prev-page"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button
                type="button"
                disabled={page >= (meta.total_pages ?? 1)}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary !px-3 !py-1.5 text-xs"
                data-testid="audit-next-page"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
