import { Check, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import type { OrderStatus } from '../types';
import { cn } from '../utils';

const STEPS: Array<{ key: OrderStatus; label: string; hint: string }> = [
  { key: 'received', label: 'Order Placed', hint: 'Token issued' },
  { key: 'accepted', label: 'Confirmed', hint: 'Accepted by counter' },
  { key: 'preparing', label: 'Preparing', hint: 'Kitchen in progress' },
  { key: 'ready', label: 'Ready for Pickup', hint: 'Collect within 15 min' },
  { key: 'collected', label: 'Completed', hint: 'Order collected' },
];

export function OrderTimeline({ status, prepStarted }: { status: OrderStatus; prepStarted: boolean }) {
  const isTerminalError = status === 'cancelled' || status === 'missed_pickup' || status === 'failed';
  const currentIdx = STEPS.findIndex((s) => s.key === status);

  if (isTerminalError) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger">
        <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-medium">
            {status === 'cancelled'
              ? 'Order cancelled'
              : status === 'missed_pickup'
                ? 'Marked missed pickup'
                : 'Payment failed'}
          </p>
          <p className="text-xs opacity-90">
            See the event log below for exact timestamps and any wallet refund status.
          </p>
        </div>
      </div>
    );
  }

  const progressFraction =
    currentIdx <= 0 ? 0.1 : status === 'collected' ? 1 : (currentIdx + 0.5) / STEPS.length;

  return (
    <div className="space-y-3">
      <div className="hidden h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle sm:block">
        <motion.div
          className="h-full origin-left rounded-full bg-action"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: progressFraction }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        {STEPS.map((step, idx) => {
          const done = currentIdx > idx || (status === 'collected' && idx === STEPS.length - 1);
          const active = currentIdx === idx && status !== 'collected';
          const skippedPrep = step.key === 'preparing' && currentIdx > idx && !prepStarted;
          return (
            <motion.li
              key={step.key}
              initial={{ opacity: 0.65, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              className={cn(
                'flex items-start gap-3 rounded-lg border p-3 transition-colors sm:flex-col sm:gap-2',
                active
                  ? 'border-action bg-action-soft'
                  : done
                    ? 'border-success-border bg-success-soft'
                    : 'border-line bg-canvas',
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold transition-colors',
                  active
                    ? 'bg-action text-white'
                    : done
                      ? 'bg-success text-white'
                      : 'border border-line-strong bg-surface text-ink-muted',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
              </span>
              <div className="min-w-0">
                <p className={cn('text-xs font-semibold', active ? 'text-action' : done ? 'text-success' : 'text-ink')}>
                  {step.label}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-secondary">
                  {skippedPrep ? 'Skipped (packaged snack)' : step.hint}
                </p>
              </div>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
