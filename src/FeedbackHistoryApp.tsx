import { useState } from 'react';
import type { OralLanguage } from './data/oralPractice';
import { PRACTICE_TOPICS } from './data/practiceTopics';
import {
  DEMO_PROFILES,
  readDemoProfile,
  readFeedbackHistory,
  selectDemoProfile,
  type DemoProfile,
} from './lib/feedbackHistory';
import './feedbackHistory.css';

const COPY = {
  en: {
    title: 'Feedback history',
    demoProfile: 'Demo profile',
    description: 'Choose a fictional profile to save coaching summaries in this browser. The training plan is shared.',
    profiles: { a: 'Demo profile A', b: 'Demo profile B' },
    guest: 'Practice as guest',
    guestStatus: 'Choose a demo profile to start saving feedback. You can practice as a guest anytime.',
    empty: 'Your feedback history is empty. Finish an oral practice session to see your first summary.',
    saved: 'Saved coaching summaries',
    practice: 'Back to practice',
    storageError: 'This browser could not save your profile choice.',
    languages: { en: 'English', zh: 'Mandarin' },
    focus: {
      ideas: { label: 'Organise your ideas', tip: 'State one clear point, give a reason, and add a concrete example.' },
      'follow-up': { label: 'Build on your answer', tip: 'Use the follow-up to add a new detail and explain how it supports your first point.' },
    },
  },
  zh: {
    title: '反馈记录',
    demoProfile: '示例档案',
    description: '选择一个示例档案，将练习反馈摘要保存在当前浏览器中。所有档案共用训练计划。',
    profiles: { a: '示例档案 A', b: '示例档案 B' },
    guest: '以访客身份练习',
    guestStatus: '选择示例档案后即可保存反馈。你也可以随时以访客身份练习。',
    empty: '目前没有反馈记录。完成一次口试练习后，就可以在这里查看反馈摘要。',
    saved: '已保存的反馈摘要',
    practice: '返回练习',
    storageError: '当前浏览器无法保存档案选择。',
    languages: { en: '英语', zh: '华语' },
    focus: {
      ideas: { label: '整理思路', tip: '先说明一个明确的观点，再给出理由和具体例子。' },
      'follow-up': { label: '延伸回答', tip: '回答追问时加入一个新细节，并说明它如何支持你的第一个观点。' },
    },
  },
};

export default function FeedbackHistoryApp() {
  const lang: OralLanguage = new URLSearchParams(window.location.search).get('lang') === 'zh' ? 'zh' : 'en';
  const copy = COPY[lang];
  const practiceUrl = lang === 'zh' ? '/practice/?lang=zh' : '/practice/';
  const [profile, setProfile] = useState(readDemoProfile);
  const [storageFailed, setStorageFailed] = useState(false);
  const history = profile ? readFeedbackHistory(profile) : [];
  const dateFormat = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-SG' : 'en-SG', { dateStyle: 'medium' });

  const choose = (next: DemoProfile | null) => {
    const saved = selectDemoProfile(next);
    setStorageFailed(!saved);
    if (saved) setProfile(next);
  };

  return (
    <div className="oral-shell" lang={lang === 'zh' ? 'zh-SG' : 'en-SG'}>
      <header className="oral-header">
        <div className="oral-header__inner">
          <a className="oral-brand" href={practiceUrl} lang="en">
            <svg className="oral-brand__mark" viewBox="0 0 28 28" aria-hidden="true">
              <use href="/images/kampung-house.svg#house" />
            </svg>
            <span className="oral-brand__name">Kampung Tuition</span>
          </a>
        </div>
      </header>
      <main className="oral-main">
        <section className="feedback-history" aria-labelledby="feedback-history-title">
          <h1 className="oral-question" id="feedback-history-title">{copy.title}</h1>
          <section className="feedback-history__panel" aria-labelledby="feedback-profile-title">
            <h2 id="feedback-profile-title">{copy.demoProfile}</h2>
            <p>{copy.description}</p>
            <div className="feedback-history__profiles" role="group" aria-label={copy.demoProfile}>
              {DEMO_PROFILES.map((item) => (
                <button key={item} type="button" className="oral-btn-secondary" aria-pressed={profile === item} onClick={() => choose(item)}>
                  {copy.profiles[item]}
                </button>
              ))}
              <button type="button" className="oral-btn-secondary" aria-pressed={profile === null} onClick={() => choose(null)}>
                {copy.guest}
              </button>
            </div>
            {storageFailed && <p role="alert">{copy.storageError}</p>}
          </section>
          <section aria-labelledby="feedback-saved-title">
            <h2 id="feedback-saved-title">{copy.saved}</h2>
            {history.length === 0 ? <p role="status">{profile ? copy.empty : copy.guestStatus}</p> : (
              <ol className="feedback-history__list" role="list">
                {history.map((session) => (
                  <li className="feedback-history__panel" key={session.id}>
                    <p className="feedback-history__meta">
                      {copy.languages[session.language]} <span aria-hidden="true">·</span>{' '}
                      <time dateTime={session.completedAt}>{dateFormat.format(new Date(session.completedAt))}</time>
                    </p>
                    <h3>{PRACTICE_TOPICS[session.topicId].title[lang]}</h3>
                    <p><strong>{copy.focus[session.focus].label}.</strong> {copy.focus[session.focus].tip}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <a className="oral-btn-primary" href={practiceUrl}>{copy.practice}</a>
        </section>
      </main>
    </div>
  );
}
