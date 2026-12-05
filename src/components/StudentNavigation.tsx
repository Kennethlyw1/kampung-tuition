import { createContext, useContext, type ComponentProps } from 'react';
import type { OralLanguage } from '../data/oralPractice';

type StudentPage = 'practice' | 'plan' | 'history';

export const StudentNavigation = createContext<((href: string) => void) | null>(null);

export function StudentLink({ href, onClick, ...props }: ComponentProps<'a'> & { href: string }) {
  const navigate = useContext(StudentNavigation);
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (
          !navigate || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        ) return;
        event.preventDefault();
        if (props['aria-current'] !== 'page') navigate(href);
      }}
    />
  );
}

export function StudentHeader({ current, lang }: { current: StudentPage; lang: OralLanguage }) {
  const zh = lang === 'zh';
  const practiceUrl = zh ? '/practice/?lang=zh' : '/practice/';
  return (
    <header className="oral-header">
      <div className="oral-header__inner">
        <StudentLink className="oral-brand" href={practiceUrl} lang="en">
          <svg className="oral-brand__mark" viewBox="0 0 28 28" aria-hidden="true">
            <use href="/images/kampung-house.svg#house" />
          </svg>
          <span className="oral-brand__name">Kampung Tuition</span>
        </StudentLink>
        <nav className="oral-nav" aria-label={zh ? '主导航' : 'Main navigation'}>
          <StudentLink href={practiceUrl} aria-current={current === 'practice' ? 'page' : undefined}>
            {zh ? '口试练习' : 'Practice'}
          </StudentLink>
          <StudentLink href={`/plan/?lang=${lang}`} aria-current={current === 'plan' ? 'page' : undefined}>
            {zh ? '训练计划' : 'Training plan'}
          </StudentLink>
          <StudentLink
            href={`/history/?lang=${lang}`}
            aria-label={zh ? '示例档案与反馈记录' : 'Demo profile and feedback history'}
            aria-current={current === 'history' ? 'page' : undefined}
          >
            <span className="oral-nav__wide">{zh ? '档案与反馈' : 'Profile & history'}</span>
            <span className="oral-nav__compact">{zh ? '档案' : 'Profile'}</span>
          </StudentLink>
        </nav>
      </div>
    </header>
  );
}
