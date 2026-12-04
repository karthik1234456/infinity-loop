import { ArrowRight, Database, Lock, Server, ShieldCheck, Sigma } from 'lucide-react';

const STEPS = [
  {
    icon: Database,
    title: '1. Org Data Stays Inside the Org',
    desc: 'Internal tables (bank_transactions & patient_encounters) remain isolated per organization. No route or serializer ever returns raw rows.',
  },
  {
    icon: Server,
    title: '2. Local Aggregation',
    desc: 'For each approved participant, AnalysisEngine computes counts and sums inside local SQL GROUP BY queries.',
  },
  {
    icon: ShieldCheck,
    title: '3. Thresholds & Suppression',
    desc: 'Cells with fewer than minimum group size (10) or fewer than 2 contributing orgs are suppressed (value = null).',
  },
  {
    icon: Sigma,
    title: '4. Combined Results Only',
    desc: 'Rates and averages are derived from combined consortium sums and returned with a privacy_summary panel.',
  },
];

export function ArchitecturePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-up" data-testid="architecture-page">
      <div className="panel p-6 sm:p-8">
        <h2 className="text-xl font-bold text-navy-900">Privacy-Preserving Consortium Architecture</h2>
        <p className="mt-1 text-sm text-slate-500">
          How banks and hospitals collaborate on joint analysis while ensuring raw records are never shared.
        </p>

        {/* Visual Pipeline Diagram */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="relative flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600 text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  {idx < STEPS.length - 1 && (
                    <ArrowRight className="hidden h-5 w-5 text-slate-400 md:block" />
                  )}
                </div>
                <h3 className="mt-3 text-sm font-bold text-navy-900">{step.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* How It Works in Production */}
      <div className="panel p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-teal-600" />
          <h3 className="text-lg font-bold text-navy-900">How it works in production</h3>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-sm">
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <h4 className="font-bold text-navy-900">1. Portable Relational Database</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Swap SQLite for MySQL or PostgreSQL with encrypted per-organization schemas or isolated data connectors.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <h4 className="font-bold text-navy-900">2. Secure Aggregation &amp; DP</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Add cryptographic secure multi-party aggregation or calibrated differential privacy noise before releasing counts.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <h4 className="font-bold text-navy-900">3. Require 3+ Organizations</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Set <code className="font-mono">MIN_PARTICIPATING_ORGS=3</code> in production so no participant can subtract
              its own contribution to infer another org&apos;s metrics.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
