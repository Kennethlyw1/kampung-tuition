import { useRef, useState } from 'react';
import { PRACTICE_TOPICS } from './data/practiceTopics';
import { buildTrainingWeek, defaultTrainingSettings, getTrainingDate } from './lib/oralTraining';
import './oralTraining.css';

type Settings = ReturnType<typeof defaultTrainingSettings>;
type Language = Settings['language'];
type Week = ReturnType<typeof buildTrainingWeek>;
type Activity = Week['sessions'][number]['activity'];

type SavedPlan = { settings: Settings; completed: string[] };
type SavedPlans = Record<Language, SavedPlan>;
type SuggestedFocus = 'ideas' | 'follow-up';

const STORAGE_KEY = 'kampung-oral-training-v1';
const FOCUSES = ['balanced', 'ideas', 'delivery', 'follow-up'] as const satisfies readonly Settings['focus'][];

const COPY = {
  en: {
    title: 'Your oral training plan',
    introduction: 'Get a weekly English or Mandarin oral plan that adapts as your exam approaches.',
    switchLabel: 'Training language',
    settings: 'Plan settings',
    examDate: 'Oral exam date (optional)',
    examHint: 'Enter the oral date your school gives you.',
    focus: 'Practice focus',
    focusNames: ['Balanced', 'Develop ideas', 'Speak clearly', 'Answer follow-ups'],
    coachingSuggestion: 'Suggested by your tutor',
    useSuggestion: 'Use this focus',
    focusApplied: (focus: string) => `Your practice focus is “${focus}”.`,
    reset: 'Reset settings',
    saved: 'Settings and completion are saved on this device.',
    storageError: 'This browser could not save your plan. Your changes will last until you leave this page.',
    official: 'SEAB exam overview',
    schedule: 'Practice schedule',
    earlier: 'Previous week',
    later: 'Next week',
    recommendation: 'Recommended this week',
    weeklyTime: 'Practice minutes',
    sessions: 'Sessions',
    completeCount: 'Completed',
    start: 'Open practice',
    done: 'Done',
    mark: 'Mark complete',
    empty: 'There are no scheduled sessions in this week. Go back to an earlier week to see your plan.',
    examToday: 'Your oral exam is today. Follow the arrangements your school gave you.',
    past: 'This exam date has passed. Update it or clear the date to start a new plan.',
    phases: {
      open: 'Ongoing practice', building: 'Build your skills', 'final-week': 'Final week',
      'exam-today': 'Exam day', past: 'Exam date passed',
    },
  },
  zh: {
    title: '你的口试训练计划',
    introduction: '查看英语或华语口试的每周训练计划。练习安排会随考试临近而调整。',
    switchLabel: '练习语言',
    settings: '计划设置',
    examDate: '口试日期（选填）',
    examHint: '请输入学校通知你的口试日期。',
    focus: '练习重点',
    focusNames: ['均衡练习', '组织观点', '清楚表达', '回答追问'],
    coachingSuggestion: '导师建议',
    useSuggestion: '采用这个练习重点',
    focusApplied: (focus: string) => `练习重点已设为「${focus}」。`,
    reset: '恢复默认设置',
    saved: '计划设置和完成进度保存在本设备上。',
    storageError: '浏览器无法保存计划。离开此页面后，本次更改将丢失。',
    official: 'SEAB 考试概览',
    schedule: '练习安排',
    earlier: '上一周',
    later: '下一周',
    recommendation: '本周练习建议',
    weeklyTime: '练习总分钟数',
    sessions: '练习次数',
    completeCount: '已完成',
    start: '打开练习',
    done: '已完成',
    mark: '标记完成',
    empty: '这周没有安排练习。你可以返回上一周查看计划。',
    examToday: '今天是你的口试日。请遵照学校通知的考试安排。',
    past: '这次口试的日期已经过去。更改或清除日期即可开始新的计划。',
    phases: {
      open: '日常练习', building: '能力训练', 'final-week': '考前一周',
      'exam-today': '口试当天', past: '口试日期已过',
    },
  },
};

const ACTIVITY_COPY: Record<Activity, Record<Language, [string, string]>> = {
  structure: {
    en: ['Organise your first answer', 'Give your view, one reason and one specific example.'],
    zh: ['组织第一个回答', '说出你的观点，再给出一个理由和一个具体例子。'],
  },
  delivery: {
    en: ['Practise speaking clearly', 'Say your answer aloud at a steady pace. Pause between ideas.'],
    zh: ['练习清楚表达', '用平稳的语速说出回答，在不同观点之间稍作停顿。'],
  },
  reading: {
    en: ['Practise reading aloud', 'Read the passage once, then repeat it with clear pauses.'],
    zh: ['练习朗读短文', '先读一遍短文，再读一遍，留意标点处的停顿。'],
  },
  conversation: {
    en: ['Answer a follow-up question', 'Respond to the examiner’s specific question and add one detail.'],
    zh: ['回答考官的追问', '针对考官提出的问题作答，再补充一个具体细节。'],
  },
  mock: {
    en: ['Complete a full practice', 'Work through the oral practice from the opening question to the final reply.'],
    zh: ['做一轮完整的口试练习', '从考官的第一个问题练习到最后一个回答。'],
  },
  review: {
    en: ['Review and try again', 'Choose one way to make your response clearer, then try the topic again.'],
    zh: ['回顾后再练一次', '选一个能让回答更清楚的方法，再练习一次这个话题。'],
  },
};

function loadPlan(language: Language, value?: Partial<SavedPlan>): SavedPlan {
  const stored = value?.settings;
  const settings = { ...defaultTrainingSettings(language) };
  if (stored) {
    if (typeof stored.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(stored.examDate)) {
      settings.examDate = stored.examDate;
    }
    if (FOCUSES.some((focus) => focus === stored.focus)) settings.focus = stored.focus;
  }
  const idPattern = new RegExp(`^${language}:\\d{4}-\\d{2}-\\d{2}$`);
  const completed = Array.isArray(value?.completed)
    ? value.completed.filter((id) => typeof id === 'string' && idPattern.test(id))
    : [];
  return { settings, completed };
}

function loadPlans(): SavedPlans {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) as Partial<SavedPlans> | null : null;
    return { en: loadPlan('en', saved?.en), zh: loadPlan('zh', saved?.zh) };
  } catch {
    return { en: loadPlan('en'), zh: loadPlan('zh') };
  }
}

function readPlanLink(): { language: Language; suggestedFocus: SuggestedFocus | null } {
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const languages = params.getAll('lang');
  const focuses = params.getAll('suggestedFocus');
  const [linkLanguage] = languages;
  const [linkFocus] = focuses;
  const validLanguage = languages.length === 1 && (linkLanguage === 'en' || linkLanguage === 'zh');
  const suggestedFocus = validLanguage && focuses.length === 1 && (linkFocus === 'ideas' || linkFocus === 'follow-up')
    ? linkFocus : null;
  return { language: validLanguage ? linkLanguage : 'en', suggestedFocus };
}

function localDate(date: string, offset = 0): Date {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(0);
  result.setFullYear(year, month - 1, day + offset);
  result.setHours(12, 0, 0, 0);
  return result;
}

function countdownLabel(language: Language, examInDays: number | null): string {
  if (examInDays === null) return language === 'zh' ? '填写日期即可查看考试倒数' : 'Enter a date to get an exam countdown';
  if (examInDays < 0) return COPY[language].phases.past;
  if (examInDays === 0) return COPY[language].phases['exam-today'];
  if (language === 'zh') return `距离口试还有 ${examInDays} 天`;
  return `${examInDays} ${examInDays === 1 ? 'day' : 'days'} until the oral exam`;
}

export default function OralTrainingApp() {
  const [planLink] = useState(readPlanLink);
  const [language, setLanguage] = useState(planLink.language);
  const [plans, setPlans] = useState(loadPlans);
  const [weekOffset, setWeekOffset] = useState(0);
  const [storageError, setStorageError] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const focusSelect = useRef<HTMLSelectElement>(null);

  const { settings, completed } = plans[language];
  const copy = COPY[language];
  const suggestedFocus = language === planLink.language ? planLink.suggestedFocus : null;
  const suggestedFocusName = suggestedFocus ? copy.focusNames[FOCUSES.indexOf(suggestedFocus)] : '';
  const locale = language === 'zh' ? 'zh-SG' : 'en-SG';
  const today = getTrainingDate();
  const week = buildTrainingWeek(settings, today, weekOffset);
  const completedThisWeek = week.sessions.filter((session) => completed.includes(session.id)).length;
  const allComplete = week.sessions.length > 0 && completedThisWeek === week.sessions.length;
  const progressPercent = week.sessions.length > 0 ? Math.round((completedThisWeek / week.sessions.length) * 100) : 0;
  const nextWeek = week.examInDays === null || week.examInDays > (weekOffset + 1) * 7;
  const rangeFormat = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' });
  const dateFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const firstDay = localDate(today, weekOffset * 7);
  const lastDay = localDate(today, weekOffset * 7 + 6);

  function storePlan(plan: SavedPlan) {
    const next = { ...plans, [language]: plan };
    setPlans(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function updateSettings(change: Partial<Settings>) {
    storePlan({ settings: { ...settings, ...change }, completed });
  }

  function selectLanguage(next: Language) {
    setLanguage(next);
    setWeekOffset(0);
  }

  const defaults = defaultTrainingSettings(language);
  const customSettings = settings.examDate !== defaults.examDate || settings.focus !== defaults.focus;
  const recommendation = language === 'zh'
    ? `每天 ${week.minutesPerDay} 分钟，本周练习 ${week.daysPerWeek} 天`
    : `${week.minutesPerDay} min a day over ${week.daysPerWeek} ${week.daysPerWeek === 1 ? 'day' : 'days'}`;
  const emptyMessage = week.phase === 'exam-today' ? copy.examToday : week.phase === 'past' ? copy.past : copy.empty;

  return (
    <main className="training-shell" lang={locale}>
      <div className="training-content">
        <div className="training-topbar">
          <a className="training-brand" href="/practice/" lang="en">
            <svg className="training-brand-mark" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
              <rect x="2" y="2" width="10.5" height="10.5" rx="2.5" />
              <rect x="15.5" y="2" width="10.5" height="10.5" rx="2.5" />
              <rect x="2" y="15.5" width="10.5" height="10.5" rx="2.5" />
              <rect x="15.5" y="15.5" width="10.5" height="10.5" rx="2.5" />
            </svg>
            <span aria-hidden="true">←</span> Kampung Tuition
          </a>
          <div className="training-languages" role="group" aria-label={copy.switchLabel}>
            <button type="button" aria-pressed={language === 'en'} onClick={() => selectLanguage('en')} lang="en">English</button>
            <button type="button" aria-pressed={language === 'zh'} onClick={() => selectLanguage('zh')} lang="zh-SG">华语</button>
          </div>
        </div>
        <header className="training-heading">
          <div>
            <h1>{copy.title}</h1>
            <p>{copy.introduction}</p>
          </div>
        </header>

        <div className="training-layout">
          <section className="training-card training-settings" aria-labelledby="training-settings-title">
            <h2 id="training-settings-title">{copy.settings}</h2>
            <div className="training-fields">
              <div className="training-field">
                <label htmlFor="training-date">{copy.examDate}</label>
                <input id="training-date" ref={dateInput} type="date" value={settings.examDate} aria-describedby="training-date-hint"
                  onChange={(event) => { updateSettings({ examDate: event.currentTarget.value }); setWeekOffset(0); }} />
                <small id="training-date-hint">{copy.examHint} <a href="https://www.seab.gov.sg/secondary-education-certificate-sec/" target="_blank" rel="noreferrer">{copy.official}</a></small>
              </div>
              <div className="training-field">
                <label htmlFor="training-focus">{copy.focus}</label>
                <select id="training-focus" ref={focusSelect} value={settings.focus ?? 'balanced'}
                  onChange={(event) => {
                    const focus = FOCUSES.find((option) => option === event.currentTarget.value);
                    if (focus) updateSettings({ focus });
                  }}>
                  {FOCUSES.map((focus, index) => <option key={focus} value={focus}>{copy.focusNames[index]}</option>)}
                </select>
                {suggestedFocus && (
                  <div className="training-coaching">
                    <p role="status">
                      {settings.focus === suggestedFocus ? copy.focusApplied(suggestedFocusName) : (
                        <>{copy.coachingSuggestion}{' '}<strong>{suggestedFocusName}</strong></>
                      )}
                    </p>
                    {settings.focus !== suggestedFocus && (
                      <button type="button" className="training-secondary" onClick={() => {
                        updateSettings({ focus: suggestedFocus });
                        focusSelect.current?.focus();
                      }}>
                        {copy.useSuggestion}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            {customSettings && <button type="button" className="training-secondary"
              onClick={() => { storePlan({ settings: defaults, completed }); setWeekOffset(0); dateInput.current?.focus(); }}>
              {copy.reset}
            </button>}
            <p className="training-save" role="status">{storageError ? copy.storageError : copy.saved}</p>
          </section>

          <section
            className="training-card training-schedule"
            aria-labelledby="training-schedule-title"
            data-phase={week.phase}
            data-all-complete={allComplete}
          >
            <div className="training-schedule-banner">
              <header className="training-schedule-head">
                <div>
                  <h2 id="training-schedule-title">{copy.schedule}</h2>
                  <p className="training-week-range">{rangeFormat.formatRange(firstDay, lastDay)}</p>
                </div>
                <div className="training-week-buttons">
                  <button type="button" className="training-banner-btn" onClick={() => setWeekOffset(weekOffset - 1)} disabled={weekOffset === 0}>{copy.earlier}</button>
                  <button type="button" className="training-banner-btn" onClick={() => setWeekOffset(weekOffset + 1)} disabled={!nextWeek}>{copy.later}</button>
                </div>
              </header>
              <div className="training-countdown" aria-live="polite">
                <strong>{countdownLabel(language, week.examInDays)}</strong>
                {(week.phase === 'open' || week.phase === 'building' || week.phase === 'final-week') && <span>{copy.phases[week.phase]}</span>}
              </div>
              {week.daysPerWeek > 0 && (
                <p className="training-recommendation"><span>{copy.recommendation}</span><strong>{recommendation}</strong></p>
              )}
              <dl className="training-totals">
                <div><dt>{copy.weeklyTime}</dt><dd>{week.totalMinutes}</dd></div>
                <div><dt>{copy.sessions}</dt><dd>{week.sessions.length}</dd></div>
                <div><dt>{copy.completeCount}</dt><dd>{completedThisWeek}/{week.sessions.length}</dd></div>
              </dl>
              {week.sessions.length > 0 && (
                <div key={language} className="training-progress-track" aria-hidden="true">
                  <div className="training-progress-fill" style={{ width: `${progressPercent}%` }} />
                </div>
              )}
            </div>
            <div className="training-agenda-body">
              {week.sessions.length === 0 ? <p className="training-empty" role="status">{emptyMessage}</p> : (
                <ul className="training-tasks">
                  {week.sessions.map((session) => {
                    const isComplete = completed.includes(session.id);
                    const date = dateFormat.format(localDate(session.date));
                    const [title, description] = ACTIVITY_COPY[session.activity][language];
                    const topic = PRACTICE_TOPICS[session.topicId].title[language];
                    const minutes = language === 'zh' ? `${session.minutes} 分钟` : `${session.minutes} min`;
                    const query = new URLSearchParams({ topic: session.topicId, lang: language });
                    return (
                      <li className="training-task" key={session.id} data-complete={isComplete}>
                        <div className="training-task-date">
                          <time dateTime={session.date}>{date}</time>
                          <span className="training-task-duration">{minutes}</span>
                        </div>
                        <div className="training-task-info">
                          <h3>{title}</h3>
                          <p>{description}</p>
                          <a className="training-task-link" href={`/practice/?${query}`}>
                            <span className="training-task-link-text">{copy.start} · {topic}</span>
                            <span className="training-task-arrow" aria-hidden="true">→</span>
                          </a>
                        </div>
                        <label className="training-complete">
                          <input type="checkbox" checked={isComplete} aria-label={`${copy.mark} · ${date} · ${title}`} onChange={() => {
                            const next = isComplete ? completed.filter((id) => id !== session.id) : [...completed, session.id];
                            storePlan({ settings, completed: next });
                          }} />
                          <span>{isComplete ? copy.done : copy.mark}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
