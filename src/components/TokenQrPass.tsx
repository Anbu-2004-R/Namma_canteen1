import { motion } from 'motion/react';
import { cn } from '../utils';

interface TokenQrPassProps {
  token: string;
  canteenName: string;
  pickupLabel?: string;
  studentName?: string;
  signature?: string;
  className?: string;
}

/** Deterministic SVG matrix representing the signed pickup pass payload. */
function buildMatrix(seed: string): boolean[][] {
  const size = 15;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        const edge = r === 0 || r === 4 || c === 0 || c === 4;
        const center = r === 2 && c === 2;
        grid[r0 + r][c0 + c] = edge || center;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 5);
  drawFinder(size - 5, 0);

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inFinder =
        (r < 6 && c < 6) || (r < 6 && c >= size - 6) || (r >= size - 6 && c < 6);
      if (inFinder) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 0) % 3 === 0 || (r + c + (hash & 3)) % 4 === 0;
    }
  }
  return grid;
}

export function TokenQrPass({
  token,
  canteenName,
  pickupLabel,
  studentName,
  signature,
  className,
}: TokenQrPassProps) {
  const payload = signature ? `${token}|${signature}` : `NAMMA-${token}`;
  const matrix = buildMatrix(payload);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'flex flex-col items-center rounded-xl border border-line bg-canvas p-6 text-center',
        className,
      )}
    >
      <p className="text-xs font-medium text-ink-muted">{canteenName}</p>
      <p className="mt-1 font-mono text-4xl font-bold tracking-tight text-ink tabular-nums">
        {token}
      </p>
      {studentName && <p className="mt-1 text-sm font-medium text-ink-secondary">{studentName}</p>}
      {pickupLabel && <p className="text-xs text-ink-muted">{pickupLabel}</p>}

      <div className="mt-5 rounded-lg border border-line bg-surface p-3">
        <svg
          width="150"
          height="150"
          viewBox="0 0 15 15"
          role="img"
          aria-label={`Pickup QR pass for token ${token}`}
          shapeRendering="crispEdges"
        >
          <rect width="15" height="15" fill="#FFFFFF" />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#1A1816" /> : null,
            ),
          )}
        </svg>
      </div>

      {signature && (
        <p className="mt-2 font-mono text-[11px] text-ink-muted break-all">
          Code: {token}|{signature.slice(0, 8)}…
        </p>
      )}
      <p className="mt-2 max-w-xs text-xs text-ink-muted">
        {signature
          ? 'Server-signed HMAC pickup pass · Present this token at the counter or verify in Staff QR Verification.'
          : 'Present this token at the counter or verify in Staff QR Verification.'}
      </p>
    </motion.div>
  );
}
