import { MotionConfig } from 'motion/react';
import { AppRouter } from './app/AppRouter';
import { ErrorBoundary } from './app/ErrorBoundary';
import { ToastViewport } from './components';
import { AppStateProvider } from './state';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AppStateProvider>
          <AppRouter />
          <ToastViewport />
        </AppStateProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
