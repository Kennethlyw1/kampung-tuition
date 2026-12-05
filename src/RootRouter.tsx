import { useEffect, useState } from 'react';
import MathApp from './App.tsx';
import { OralPracticeApp } from './OralPracticeApp.tsx';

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

  return <OralPracticeApp />;
}
