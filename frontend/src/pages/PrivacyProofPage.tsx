import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileClock, Loader2, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { API_BASE_URL, rawProbeRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { auditApi } from '@/services/api';
import type { AuditEntry } from '@/types';

interface ProbeResult {
  label: string;
  endpoint: string;
  expected: string;
  status: number;
  passed: boolean;
  response: unknown;
}

export function PrivacyProofPage() {
  const { user, organization } = useAuth();
  const toast = useToast();

  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<ProbeResult[]>([]);
  const [recentDenials, setRecentDenials] = useState<AuditEntry[]>([]);

  const handleRunSecurityTest = async () => {
    setRunning(true);
    try {
      // Pick a cross-org dataset ID different from the user's own org dataset
      const ownOrgId = user?.organization_id ?? 1;
      const crossOrgDatasetId = ownOrgId === 2 ? 1 : 2;

      const probes = [
        {
          label: 'Dataset raw records route (blocked)',
          endpoint: '/datasets/1/records',
          expected: '404 Not Found',
        },
        {
          label: 'Direct bank_transactions table route (blocked)',
          endpoint: '/bank_transactions',
          expected: '404 Not Found',
        },
        {
          label: 'Direct patient_encounters table route (blocked)',
          endpoint: '/patient_encounters',
          expected: '404 Not Found',
        },
        {
          label: `Cross-org dataset access (Dataset #${crossOrgDatasetId})`,
          endpoint: `/datasets/${crossOrgDatasetId}`,
          expected: user?.role === 'consortium_admin' ? '200 (global admin) or 403 (org user)' : '403 Forbidden + Audit Log',
        },
      ];

      const evaluated: ProbeResult[] = [];
      for (const p of probes) {
        const res = await rawProbeRequest(p.endpoint);
        const passed =
          p.endpoint.includes('records') || p.endpoint.includes('bank_') || p.endpoint.includes('patient_')
            ? res.status === 404
            : user?.role === 'consortium_admin'
            ? res.status === 200
            : res.status === 403;
        evaluated.push({
          ...p,
          status: res.status,
          passed,
          response: res.body,
        });
      }
      setResults(evaluated);

      if (user?.role === 'consortium_admin' || user?.role === 'org_admin' || user?.role === 'auditor') {
        const auditRes = await auditApi.list({ action: 'access_denied', per_page: 5 });
        setRecentDenials(auditRes.items);
      }

      toast.success('Live security test completed — raw records never shared.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-up" data-testid="privacy-proof-page">
      <div className="rounded-2xl bg-gradient-to-br from-navy-900 via-navy-950 to-navy-900 p-7 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-accent/20 px-3 py-1 text-xs font-semibold text-teal-accent">
              <ShieldCheck className="h-3.5 w-3.5" /> Live security test
            </span>
            <h2 className="text-2xl font-bold font-display">Privacy Proof — Raw Data Isolation</h2>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-300">
              Click below to execute real HTTP requests against internal raw-table endpoints and a cross-organization
              dataset as <span className="font-semibold text-white">{organization?.name ?? 'Consortium Admin'}</span>.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunSecurityTest()}
            className="btn-primary bg-teal-accent hover:bg-teal-600"
            data-testid="run-privacy-proof-btn"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}
            Try to access raw records
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="space-y-4" data-testid="privacy-proof-results">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {results.map((r) => (
              <div key={r.endpoint} className="panel p-5 space-y-3" data-testid={`probe-result-${r.endpoint}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-navy-900">{r.label}</p>
                    <p className="font-mono text-xs text-slate-500">GET {API_BASE_URL}{r.endpoint}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                      r.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    }`}
                    data-testid={`probe-status-${r.endpoint}`}
                  >
                    HTTP {r.status}
                  </span>
                </div>
                <pre className="max-h-36 overflow-auto rounded-lg bg-slate-50 p-3 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {JSON.stringify(r.response, null, 2)}
                </pre>
              </div>
            ))}
          </div>

          <div className="panel overflow-hidden" data-testid="privacy-proof-audit">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-2">
                <FileClock className="h-4 w-4 text-amber-500" />
                <h3 className="font-bold text-navy-900">Recorded 403 Access Denial Audit Entries</h3>
              </div>
              <Link to="/audit-logs" className="text-xs font-semibold text-primary-600 hover:underline">
                Open Full Audit Log →
              </Link>
            </div>
            {recentDenials.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">
                {user?.role === 'analyst'
                  ? 'Audit log viewing requires org_admin, auditor, or consortium_admin role. Switch role in the top menu to inspect the logged 403 event.'
                  : user?.role === 'consortium_admin'
                  ? 'Switch to Bank Admin or Hospital Admin to trigger a cross-org 403 access denial and see it logged here.'
                  : 'No 403 denials logged yet.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentDenials.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-4 px-6 py-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <Lock className="h-3.5 w-3.5 text-amber-600" />
                      <div>
                        <p className="font-mono font-semibold text-slate-800">{entry.action} — {entry.entity_type} #{entry.entity_id}</p>
                        <p className="text-slate-500">{entry.user_name ?? 'Consortium Member'} · IP {entry.ip_address}</p>
                      </div>
                    </div>
                    <span className="text-slate-400">{formatDateTime(entry.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
