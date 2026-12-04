import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { subscribeWakeState, type WakeState } from '@/lib/api';

export function WakeUpOverlay() {
  const [wake, setWake] = useState<WakeState>({
    waking: false,
    attempt: 0,
    maxAttempts: 3,
  });

  useEffect(() => {
    return subscribeWakeState(setWake);
  }, []);

  if (!wake.waking) return null;

  const progress = Math.min(95, Math.round((wake.attempt / wake.maxAttempts) * 85));

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950/85 px-4 text-white backdrop-blur-sm"
      role="status"
      aria-live="polite"
      data-testid="wakeup-overlay"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-navy-950 p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-accent/20 text-teal-accent">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-display text-lg font-bold">
          Waking up the secure consortium server...
        </h2>
        <p className="mt-1.5 text-xs text-slate-300">
          Connecting to encrypted aggregation engine (attempt {wake.attempt} of {wake.maxAttempts}).
        </p>
        <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary-500 to-teal-accent transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-4 inline-flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Please wait a few seconds
        </div>
      </div>
    </div>
  );
}
