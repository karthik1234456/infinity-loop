import {
  BarChart3,
  Building2,
  Eye,
  FileText,
  Gauge,
  Lock,
  Server,
  ShieldCheck,
  Sigma,
  Users,
} from 'lucide-react';

const safeguards = [
  {
    icon: Server,
    title: 'Local partial aggregation',
    description:
      'Each approved organization computes counts and sums locally against its internal table. Raw customer and patient rows never leave the aggregation engine.',
  },
  {
    icon: Sigma,
    title: 'Consortium-wide combination',
    description:
      'Partial aggregates from approved organizations are summed across the consortium before deriving rates and averages—other members’ org-level inputs are never stored or returned.',
  },
  {
    icon: Gauge,
    title: 'Minimum group-size suppression',
    description:
      'Any cohort with fewer than 10 combined records (MIN_GROUP_SIZE=10) or backed by only a single organization is automatically suppressed (value: null).',
  },
  {
    icon: Eye,
    title: 'Strict route & schema isolation',
    description:
      'No controller, serializer, or API route ever exposes bank_transactions, patient_encounters rows, or internal credential hashes.',
  },
];

const policies = [
  {
    icon: Building2,
    title: 'Data ownership and custody',
    body: 'Every dataset remains scoped to its owning organization. Partner organizations only see schema column names and record counts in the catalog.',
  },
  {
    icon: FileText,
    title: 'Explicit participant consent',
    body: 'Every collaborative analysis requires approval from each participating org_admin before the engine runs. Rejected organizations are excluded from queries.',
  },
  {
    icon: Users,
    title: 'Role-based & org-scoped access',
    body: 'Enforces consortium_admin, org_admin, analyst, and auditor roles. Cross-organization access attempts return HTTP 403 and are logged immediately.',
  },
  {
    icon: BarChart3,
    title: 'Immutable audit trail',
    body: 'Sessions, approvals, rejections, engine executions, results views, and 403 denials are recorded with IP and user-agent metadata.',
  },
];

export function PrivacyCenterPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-fade-up" data-testid="privacy-page">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-navy-900 via-navy-950 to-navy-900 p-8 text-white sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-accent/20">
            <ShieldCheck className="h-6 w-6 text-teal-accent" />
          </div>
          <h2 className="text-2xl font-bold font-display">Privacy by architecture</h2>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
          ConsortiumIQ enables banks and hospitals to collaborate on joint statistical analysis without sharing raw
          records. Every endpoint enforces organization scoping, participant consent, and small-cell suppression.
        </p>
        <div className="mt-6 flex flex-wrap gap-6">
          {[
            { value: '0', label: 'raw rows returned by any API endpoint' },
            { value: '10', label: 'minimum combined cohort size (MIN_GROUP_SIZE)' },
            { value: '2+', label: 'contributing organizations required per cell' },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-2xl font-bold font-display text-teal-accent">{s.value}</p>
              <p className="text-xs text-slate-400">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      <section>
        <h3 className="mb-4 text-lg font-bold text-navy-900">Core safeguards</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {safeguards.map(({ icon: Icon, title, description }) => (
            <div key={title} className="stat-card">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50">
                  <Icon className="h-5 w-5 text-primary-600" />
                </div>
                <h4 className="font-semibold text-navy-900">{title}</h4>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-4 text-lg font-bold text-navy-900">Consortium governance</h3>
        <div className="panel divide-y divide-slate-100">
          {policies.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-4 px-6 py-5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-soft">
                <Icon className="h-4 w-4 text-teal-600" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-navy-900">{title}</h4>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-5">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
        <p className="text-sm leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-800">Deployment note.</span> For production deployments with
          strict anonymity guarantees across competing institutions, configure at least 3 participating organizations
          (`MIN_PARTICIPATING_ORGS=3`) so individual contributions cannot be inferred by subtraction.
        </p>
      </div>
    </div>
  );
}
