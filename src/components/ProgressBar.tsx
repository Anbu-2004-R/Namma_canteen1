import { cn } from '../utils';

interface ProgressBarProps {
  /** Ratio between 0 and 1 */
  ratio: number;
  tone?: 'success' | 'warning' | 'danger' | 'action' | 'brand';
  label: string;
  className?: string;
}

const WIDTH_STEPS = [
  'w-0',
  'w-[8%]',
  'w-[16%]',
  'w-[25%]',
  'w-[33%]',
  'w-[42%]',
  'w-[50%]',
  'w-[58%]',
  'w-[67%]',
  'w-[75%]',
  'w-[84%]',
  'w-[92%]',
  'w-full',
] as const;

const TONE_CLASS = {
  success: 'bg-success',
  warning: 'bg-brand-accent',
  danger: 'bg-danger',
  action: 'bg-action',
  brand: 'bg-brand',
};

export function ProgressBar({ ratio, tone = 'action', label, className }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const stepIndex = clamped === 0 ? 0 : Math.max(1, Math.round(clamped * (WIDTH_STEPS.length - 1)));
  const percent = Math.round(clamped * 100);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle', className)}
    >
      <div className={cn('h-full rounded-full transition-all', TONE_CLASS[tone], WIDTH_STEPS[stepIndex])} />
    </div>
  );
}
