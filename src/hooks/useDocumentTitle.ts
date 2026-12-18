import { useEffect } from 'react';

const APP_SUFFIX = 'Namma Canteen';

export function useDocumentTitle(pageTitle?: string): void {
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} — ${APP_SUFFIX}` : APP_SUFFIX;
  }, [pageTitle]);
}
