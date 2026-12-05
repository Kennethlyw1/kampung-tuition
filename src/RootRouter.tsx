import { lazy, Suspense, useEffect, useState } from 'react';
import MathApp from './App.tsx';
import { OralPracticeApp } from './OralPracticeApp.tsx';

const OralTrainingApp = lazy(() => import('./OralTrainingApp.tsx'));
const FeedbackHistoryApp = lazy(() => import('./FeedbackHistoryApp.tsx'));

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

export function RootRouter() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/',
  );

  useEffect(() => {
    const onPopState = () => {
      setPathname(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (pathname === '/math') {
    return <MathApp />;
  }

  if (pathname === '/plan') {
    return (
      <Suspense fallback={<p role="status">Loading training plan…</p>}>
        <OralTrainingApp />
      </Suspense>
    );
  }

  if (pathname === '/history') {
    return (
      <Suspense fallback={<p role="status">Loading feedback history…</p>}>
        <FeedbackHistoryApp />
      </Suspense>
    );
  }

  return <OralPracticeApp />;
}
