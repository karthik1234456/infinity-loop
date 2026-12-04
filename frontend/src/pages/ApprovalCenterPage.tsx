import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Handshake,
  History,
  Loader2,
  MessageSquare,
  XCircle,
} from 'lucide-react';
import { ApprovalBadge, StatusBadge } from '@/components/ui/Badges';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { formatDateTime, relativeTime } from '@/lib/format';
import { analysesApi } from '@/services/api';
import type { AnalysisRequest } from '@/types';

export function ApprovalCenterPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canApprove = user?.role === 'org_admin';

  const [pendingApprovals, setPendingApprovals] = useState<AnalysisRequest[]>([]);
  const [allAnalyses, setAllAnalyses] = useState<AnalysisRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<number | null>(null);

  const [rejectTarget, setRejectTarget] = useState<AnalysisRequest | null>(null);
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pending, all] = await Promise.all([
        analysesApi.listApprovals(),
        analysesApi.list(),
      ]);
      setPendingApprovals(pending);
      setAllAnalyses(all);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load approvals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decided = useMemo(
    () =>
      allAnalyses
        .filter((r) => r.status !== 'pending_approval')
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [allAnalyses],
  );

  const handleApprove = async (reqItem: AnalysisRequest) => {
    setActingId(reqItem.id);
    try {
      const updated = await analysesApi.approve(reqItem.id);
      toast.success(
        updated.status === 'completed'
          ? `Approved "${reqItem.title}" — consortium engine finished!`
          : `Approved participation for "${reqItem.title}".`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Approval failed.');
    } finally {
      setActingId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setReasonErr(null);
    if (reason.trim().length < 3) {
      setReasonErr('Please provide a rejection reason (at least 3 characters).');
      return;
    }
    setActingId(rejectTarget.id);
    try {
      await analysesApi.reject(rejectTarget.id, reason.trim());
      toast.info(`Rejected "${rejectTarget.title}".`);
      setRejectTarget(null);
      setReason('');
      await load();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Rejection failed.';
      setReasonErr(msg);
      toast.error(msg);
    } finally {
      setActingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="approvals-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600" data-testid="approvals-error">
        {error}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-fade-up" data-testid="approvals-page">
      {/* Pending */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Handshake className="h-5 w-5 text-primary-600" />
          <h2 className="text-lg font-bold text-navy-900">Pending requests for your organization</h2>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700" data-testid="approvals-pending-count">
            {pendingApprovals.length}
          </span>
        </div>

        {pendingApprovals.length === 0 ? (
          <div className="panel flex flex-col items-center gap-2 py-14 text-slate-400" data-testid="approvals-empty">
            <CheckCircle2 className="h-8 w-8 text-emerald-400" />
            <p className="text-sm">No requests are waiting for your organization&apos;s approval.</p>
          </div>
        ) : (
          pendingApprovals.map((r) => {
            const approvedCount = r.participants.filter((p) => p.status === 'approved').length;
            const totalParticipants = r.participants.length || 1;
            const busy = actingId === r.id;

            return (
              <div key={r.id} className="panel p-6" data-testid={`approval-card-${r.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link to={`/analyses/${r.id}`} className="font-bold text-navy-900 hover:underline">
                        {r.title}
                      </Link>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Requested by <span className="font-semibold">{r.requesting_org_name ?? `Org #${r.requesting_org_id}`}</span> · {relativeTime(r.created_at)} ·{' '}
                      <span className="font-mono">{r.parameters.group_by} / {r.parameters.metric}</span>
                    </p>
                  </div>
                  {canApprove && (
                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleApprove(r)}
                        className="btn-primary"
                        data-testid={`approve-btn-${r.id}`}
                      >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectTarget(r);
                          setReason('');
                          setReasonErr(null);
                        }}
                        className="btn-danger-ghost"
                        data-testid={`reject-btn-${r.id}`}
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Participating organizations
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {r.participants.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 text-sm text-slate-700">
                          <span>{p.organization_name}</span>
                          <ApprovalBadge action={p.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Approval progress
                    </p>
                    <p className="mt-2 text-sm text-slate-700">
                      {approvedCount} of {totalParticipants} participants approved
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary-500 to-teal-accent transition-all duration-500"
                        style={{ width: `${(approvedCount / totalParticipants) * 100}%` }}
                      />
                    </div>
                    <p className="mt-3 text-[11px] text-slate-400">
                      Min group size: {r.min_group_size} · date window {r.parameters.date_from} → {r.parameters.date_to}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* History */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-slate-500" />
          <h2 className="text-lg font-bold text-navy-900">Approval history</h2>
        </div>
        <div className="panel overflow-hidden">
          {decided.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">No finalized analyses yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="th">Request</th>
                    <th className="th">Decisions</th>
                    <th className="th">Final status</th>
                    <th className="th">Date</th>
                    <th className="th text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {decided.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/60">
                      <td className="td font-medium text-slate-900">{r.title}</td>
                      <td className="td">
                        <div className="flex flex-wrap gap-1.5">
                          {r.participants.map((p) => (
                            <ApprovalBadge key={p.id} action={p.status} />
                          ))}
                        </div>
                      </td>
                      <td className="td"><StatusBadge status={r.status} /></td>
                      <td className="td text-xs text-slate-500">{formatDateTime(r.created_at)}</td>
                      <td className="td text-right">
                        {r.status === 'completed' ? (
                          <Link
                            to={`/analyses/${r.id}/results`}
                            className="text-xs font-semibold text-primary-600 hover:underline"
                            data-testid={`history-results-${r.id}`}
                          >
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
      </section>

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-testid="reject-reason-modal">
          <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={() => setRejectTarget(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl animate-fade-up">
            <h3 className="text-lg font-bold text-navy-900">
              Reject &ldquo;{rejectTarget.title}&rdquo;?
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Provide a clear governance reason for declining participation.
            </p>
            <form onSubmit={handleRejectSubmit} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="reject-reason">
                  <span className="inline-flex items-center gap-1"><MessageSquare className="h-3 w-3" /> Rejection reason</span>
                </label>
                <textarea
                  id="reject-reason"
                  rows={3}
                  className="input"
                  placeholder="e.g. Deferred pending Q2 data governance audit"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  data-testid="reject-reason-input"
                />
                {reasonErr && (
                  <p className="mt-1 text-xs font-medium text-red-600" role="alert" data-testid="reject-reason-error">
                    {reasonErr}
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={() => setRejectTarget(null)}>Cancel</button>
                <button
                  type="submit"
                  disabled={actingId === rejectTarget.id}
                  className="btn-primary !bg-red-600 hover:!bg-red-700"
                  data-testid="confirm-reject-btn"
                >
                  {actingId === rejectTarget.id && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
