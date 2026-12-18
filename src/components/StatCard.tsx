import { Link } from 'react-router-dom';
import { cn } from '../utils';
import { AnimatedNumber } from './motion';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'brand' | 'success' | 'warning' | 'danger' | 'action';
  to?: string;
  className?: string;
}

const TONE_VALUE: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'text-ink',
  brand: 'text-brand',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  action: 'text-action',
};

export function StatCard({ label, value, hint, tone = 'default', to, className }: StatCardProps) {
  const inner = (
    <>
      <dt className="text-xs font-medium text-ink-muted">{label}</dt>
      <dd className={cn('mt-1.5 font-mono text-2xl font-semibold tabular-nums', TONE_VALUE[tone])}>
        <AnimatedNumber value={value} />
      </dd>
      {hint && <p className="mt-1 text-xs text-ink-secondary">{hint}</p>}
    </>
  );

  const base = cn(
    'block rounded-xl border border-line bg-surface p-4 shadow-card transition-[border-color,transform] duration-200',
    to && 'hover:border-line-strong hover:-translate-y-0.5',
    className,
  );

  if (to) {
    return (
      <Link to={to} className={base}>
        <dl>{inner}</dl>
      </Link>
    );
  }

  return <dl className={base}>{inner}</dl>;
}
