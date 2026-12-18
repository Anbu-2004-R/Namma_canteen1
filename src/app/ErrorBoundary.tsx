import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled application error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
          <div className="max-w-md rounded-xl border border-line bg-surface p-6 shadow-card">
            <h1 className="font-display text-lg font-semibold text-ink">Something went wrong</h1>
            <p className="mt-2 text-sm text-ink-secondary">
              An unexpected error interrupted this screen. Reload the page to restore the workspace.
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-action-hover"
            >
              Return to overview
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
