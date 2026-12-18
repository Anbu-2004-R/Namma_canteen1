import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../utils';

interface ScopeNoteProps {
  track: 'track-b' | 'track-a';
  children: ReactNode;
  className?: string;
}

export function ScopeNote({ track, children, className }: ScopeNoteProps) {
  return (
    <p
      className={cn(
        'flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed',
        track === 'track-b'
          ? 'border-line bg-surface-subtle text-ink-secondary'
          : 'border-info-border bg-info-soft text-info',
        className,
      )}
    >
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
