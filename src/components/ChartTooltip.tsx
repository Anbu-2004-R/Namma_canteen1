interface TooltipEntry {
  name?: string | number;
  value?: string | number;
  color?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<TooltipEntry>;
  valueFormatter?: (value: number, name: string) => string;
}

export function ChartTooltip({ active, label, payload, valueFormatter }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-drawer">
      {label !== undefined && label !== '' && (
        <p className="mb-1 font-medium text-ink">{String(label)}</p>
      )}
      <ul className="space-y-0.5">
        {payload.map((entry, idx) => {
          const name = String(entry.name ?? '');
          const numeric = typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0);
          const formatted = valueFormatter
            ? valueFormatter(numeric, name)
            : Number.isFinite(numeric)
              ? numeric.toLocaleString('en-IN')
              : String(entry.value ?? '');
          return (
            <li key={`${name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="text-ink-secondary">{name}</span>
              <span className="font-mono font-semibold text-ink tabular-nums">{formatted}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
