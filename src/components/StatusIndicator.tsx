import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Flame,
  Inbox,
  PackageCheck,
  XCircle,
} from 'lucide-react';
import { ORDER_STATUS_META, STOCK_STATUS_META } from '../styles/tokens';
import type { OrderStatus, StockStatus } from '../types';
import { cn } from '../utils';

interface OrderStatusIndicatorProps {
  status: OrderStatus;
  className?: string;
}

const ORDER_ICONS: Record<OrderStatus, typeof Clock> = {
  pending_payment: Clock,
  received: Inbox,
  accepted: CheckCircle2,
  preparing: Flame,
  ready: PackageCheck,
  collected: CheckCircle2,
  cancelled: XCircle,
  missed_pickup: AlertCircle,
  failed: Ban,
};

export function OrderStatusIndicator({ status, className }: OrderStatusIndicatorProps) {
  const meta = ORDER_STATUS_META[status];
  const Icon = ORDER_ICONS[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap',
        meta.textClass,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

interface StockStatusIndicatorProps {
  status: StockStatus;
  className?: string;
}

const STOCK_ICONS: Record<StockStatus, typeof Clock> = {
  sufficient: CheckCircle2,
  running_low: Clock,
  low_stock: AlertTriangle,
  out_of_stock: XCircle,
};

export function StockStatusIndicator({ status, className }: StockStatusIndicatorProps) {
  const meta = STOCK_STATUS_META[status];
  const Icon = STOCK_ICONS[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap',
        meta.textClass,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
