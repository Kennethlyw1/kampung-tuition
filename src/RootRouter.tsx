import { lazy, Suspense, useEffect, useState } from 'react';
import MathApp from './App.tsx';
import { OralPracticeApp } from './OralPracticeApp.tsx';
import { StudentNavigation } from './components/StudentNavigation';

const OralTrainingApp = lazy(() => import('./OralTrainingApp.tsx'));
const FeedbackHistoryApp = lazy(() => import('./FeedbackHistoryApp.tsx'));

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

function readLocation() {
  if (typeof window === 'undefined') return { pathname: '/', search: '' };
  return { pathname: normalizePath(window.location.pathname), search: window.location.search };
}

export function RootRouter() {
  const [{ pathname, search }, setLocation] = useState(readLocation);

  useEffect(() => {
    const onPopState = () => setLocation(readLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (href: string) => {
    if (href === window.location.pathname + window.location.search) return;
    window.history.pushState(null, '', href);
    setLocation(readLocation());
    window.scrollTo(0, 0);
  };

  if (pathname === '/math') return <MathApp />;

  const routeKey = pathname + search;
  return (
    <StudentNavigation.Provider value={navigate}>
      {pathname === '/plan' ? (
        <Suspense fallback={<p role="status">Loading training plan…</p>}>
          <OralTrainingApp key={routeKey} />
        </Suspense>
      ) : pathname === '/history' ? (
        <Suspense fallback={<p role="status">Loading feedback history…</p>}>
          <FeedbackHistoryApp key={routeKey} />
        </Suspense>
      ) : <OralPracticeApp key={routeKey} />}
    </StudentNavigation.Provider>
  );
}
