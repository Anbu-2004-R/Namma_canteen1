import { UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../utils';

interface FoodImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function FoodImage({ src, alt, className, fallbackLabel }: FoodImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          'flex flex-col items-center justify-center gap-2 bg-surface-subtle text-ink-muted',
          className,
        )}
      >
        <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
        <span className="px-3 text-center text-xs font-medium text-ink-secondary">
          {fallbackLabel ?? alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn('object-cover', className)}
    />
  );
}
