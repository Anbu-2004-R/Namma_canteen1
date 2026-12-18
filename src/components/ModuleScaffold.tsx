import { ArrowLeft, CalendarClock, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks';
import { GROUP_LABELS, TRACK_LABELS, isPlannedTrack } from '../navigation';
import type { AppRouteDefinition } from '../types';

interface ModuleScaffoldProps {
  route: AppRouteDefinition;
  nextLink?: { to: string; label: string };
}

export function ModuleScaffold({ route, nextLink }: ModuleScaffoldProps) {
  useDocumentTitle(route.title);
  const planned = isPlannedTrack(route.track);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
        <span>{GROUP_LABELS[route.group]}</span>
        <span aria-hidden="true">·</span>
        <span className={planned ? 'text-ink-muted' : 'font-medium text-brand'}>
          {TRACK_LABELS[route.track]}
        </span>
        <span aria-hidden="true">·</span>
        <span>{route.phase}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{route.requirements}</span>
      </div>

      <h1 className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl text-balance">
        {route.title}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base">
        {route.summary}
      </p>

      <section
        aria-labelledby="scope-heading"
        className="mt-6 rounded-xl border border-line bg-surface p-5 shadow-card sm:p-6"
      >
        <div className="flex items-start gap-3">
          {planned ? (
            <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-action" aria-hidden="true" />
          )}
          <div>
            <h2 id="scope-heading" className="font-display text-base font-semibold text-ink">
              {planned ? 'Planned for Track A — not operational in Track B' : 'Phase 0 route shell ready'}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              {planned
                ? 'This route is registered to preserve all 23 approved system functions and avoid dead navigation links. It will remain inactive until Track A implementation.'
                : `Routing, layout framing, and shared design tokens are wired. Interactive screens and demonstration state for this module will be implemented in ${route.phase}.`}
            </p>
          </div>
        </div>

        <div className="mt-6 border-t border-line pt-5">
          <h3 className="font-display text-sm font-semibold text-ink">
            {planned ? 'Reserved scope from Blueprint v2.2' : 'Scheduled module capabilities'}
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm text-ink-secondary">
            {route.capabilities.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-muted"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-line pt-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-muted">Route path</dt>
            <dd className="mt-0.5 font-mono text-xs text-ink sm:text-sm">{route.path}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Delivery track</dt>
            <dd className="mt-0.5 text-ink">{TRACK_LABELS[route.track]}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">
              {route.requiredPermission ? 'Permission code' : 'Target milestone'}
            </dt>
            <dd className="mt-0.5 font-mono text-xs text-ink sm:text-sm">
              {route.requiredPermission ?? route.phase}
            </dd>
          </div>
        </dl>
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Workspace overview</span>
        </Link>
        {nextLink && (
          <Link
            to={nextLink.to}
            className="inline-flex min-h-11 items-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-action-hover whitespace-nowrap"
          >
            {nextLink.label}
          </Link>
        )}
      </div>
    </div>
  );
}
