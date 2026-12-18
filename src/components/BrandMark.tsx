import { Link } from 'react-router-dom';
import { cn } from '../utils';

interface BrandMarkProps {
  to?: string;
  className?: string;
}

export function BrandMark({ to = '/', className }: BrandMarkProps) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-2.5 text-ink whitespace-nowrap shrink-0 rounded-md',
        className,
      )}
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="7" fill="#1A1816" />
        <path
          d="M7 15.5C7 19.366 10.134 22.5 14 22.5C17.866 22.5 21 19.366 21 15.5H7Z"
          fill="#E2671F"
        />
        <rect x="6" y="13" width="16" height="2" rx="1" fill="#FAF9F6" />
        <path
          d="M11.25 9.75C11.25 8.5 12.25 8 12.25 6.75M14.75 10.25C14.75 9 15.75 8.5 15.75 7.25"
          stroke="#FAF9F6"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-display text-base font-bold tracking-tight">Namma Canteen</span>
    </Link>
  );
}
