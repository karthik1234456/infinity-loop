import type { AnalysisStatus, OrgCategory, OrgStatus, ParticipantStatus } from '@/types';

export function StatusBadge({ status }: { status: AnalysisStatus }) {
  const styles: Record<AnalysisStatus, string> = {
    pending_approval: 'bg-amber-50 text-amber-700 border-amber-200',
    approved: 'bg-teal-50 text-teal-700 border-teal-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    running: 'bg-blue-50 text-blue-700 border-blue-200',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    failed: 'bg-red-50 text-red-700 border-red-200',
    insufficient_participants: 'bg-orange-50 text-orange-700 border-orange-200',
  };
  const labels: Record<AnalysisStatus, string> = {
    pending_approval: 'Pending approval',
    approved: 'Approved',
    rejected: 'Rejected',
    running: 'Running',
    completed: 'Completed',
    failed: 'Failed',
    insufficient_participants: 'Insufficient participants',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status] ?? styles.pending_approval}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {labels[status] ?? status}
    </span>
  );
}

export function OrgStatusBadge({ status }: { status: OrgStatus | 'active' | 'inactive' }) {
  const active = status === 'active';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        active
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-red-50 text-red-700 border-red-200'
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {active ? 'Active' : status === 'suspended' ? 'Suspended' : 'Inactive'}
    </span>
  );
}

export function CategoryBadge({ category }: { category: OrgCategory }) {
  const isBank = category === 'bank';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        isBank ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-teal-50 text-teal-700 border-teal-200'
      }`}
    >
      {isBank ? 'Bank' : 'Hospital'}
    </span>
  );
}

export function ApprovalBadge({ action }: { action: ParticipantStatus }) {
  const styles: Record<ParticipantStatus, string> = {
    approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
  };
  const labels: Record<ParticipantStatus, string> = {
    approved: 'Approved',
    rejected: 'Rejected',
    pending: 'Pending',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[action]}`}>
      {labels[action]}
    </span>
  );
}
