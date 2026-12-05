import { useEffect, useRef, type ReactNode } from 'react';
import type { OralLanguage } from '../data/oralPractice';
import type { TurnActivityState } from '../lib/oralSpeech';

export interface ExaminerStageProps {
  lang: OralLanguage;
  turnState: TurnActivityState;
  confirmed?: boolean;
  captionText: string;
  learnerTurn?: ReactNode;
  ttsStatusMsg?: string;
  muted: boolean;
  playbackActive: boolean;
  onPlay: () => void;
  onReplay: () => void;
  onStop: () => void;
  onToggleMute: () => void;
  listenLabel: string;
  stopLabel: string;
  replayLabel: string;
  replayAriaLabel: string;
  muteLabel: string;
  unmuteLabel: string;
  muteAriaLabel: string;
  unmuteAriaLabel: string;
}

function PlayLineIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="6 4 20 12 6 20 6 4" />
    </svg>
  );
}

function StopSquareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  if (muted) {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <line x1="23" y1="9" x2="17" y2="15" />
        <line x1="17" y1="9" x2="23" y2="15" />
      </svg>
    );
  }
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

function getStatusBadge(
  lang: OralLanguage,
  turnState: TurnActivityState,
  playbackActive: boolean,
  confirmed?: boolean,
): { label: string; tone: 'starting' | 'speaking' | 'listening' | 'processing' | 'review' | 'idle' } {
  if (turnState === 'speaking' && playbackActive) {
    return {
      label: lang === 'zh' ? '正在朗读提示' : 'Speaking',
      tone: 'speaking',
    };
  }
  if (playbackActive) {
    return {
      label: lang === 'zh' ? '正在加载语音' : 'Starting audio',
      tone: 'starting',
    };
  }
  if (turnState === 'listening') {
    return {
      label: lang === 'zh' ? '正在聆听' : 'Listening',
      tone: 'listening',
    };
  }
  if (turnState === 'processing') {
    return {
      label: lang === 'zh' ? '整理语音中' : 'Processing',
      tone: 'processing',
    };
  }
  if (turnState === 'review') {
    return {
      label: lang === 'zh' ? '请核对回答' : 'Review transcript',
      tone: 'review',
    };
  }
  if (confirmed) {
    return {
      label: lang === 'zh' ? '已收到回答' : 'Response confirmed',
      tone: 'idle',
    };
  }
  return {
    label: lang === 'zh' ? '等待回答' : 'Ready',
    tone: 'idle',
  };
}

export function ExaminerStage({
  lang,
  turnState,
  confirmed,
  captionText,
  learnerTurn,
  ttsStatusMsg,
  muted,
  playbackActive,
  onPlay,
  onReplay,
  onStop,
  onToggleMute,
  listenLabel,
  stopLabel,
  replayLabel,
  replayAriaLabel,
  muteLabel,
  unmuteLabel,
  muteAriaLabel,
  unmuteAriaLabel,
}: ExaminerStageProps) {
  const examinerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (playbackActive && window.matchMedia('(max-width: 839px)').matches) {
      examinerRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [playbackActive]);

  const badge = getStatusBadge(lang, turnState, playbackActive, confirmed);
  const roleLabel = lang === 'zh' ? 'AI 口试练习导师' : 'AI practice tutor';
  const portraitAlt =
    lang === 'zh' ? 'AI 口试练习导师的肖像' : 'Portrait of the AI practice tutor';
  const audioControlsLabel = lang === 'zh' ? '导师语音控制' : 'Tutor audio controls';
  const playbackDisabled = muted || turnState === 'listening' || turnState === 'processing';

  return (
    <section
      ref={examinerRef}
      className={`oral-examiner-card oral-examiner-card--${badge.tone}`}
      aria-label={roleLabel}
    >
      <div className="oral-examiner-media">
        <img
          src="/images/tutor-examiner.jpg"
          alt={portraitAlt}
          className="oral-examiner-img"
        />
        <div className="oral-examiner-gesture" aria-hidden="true">
          <img src="/images/tutor-examiner.jpg" alt="" className="oral-examiner-img" />
          <img src="/images/tutor-examiner-speaking.jpg" alt="" className="oral-examiner-mouth" />
        </div>
        <div className="oral-examiner-overlay">
          <span className="oral-examiner-role">{roleLabel}</span>
          <span
            className={`oral-examiner-badge oral-examiner-badge--${badge.tone}`}
            role="status"
          >
            <span className="oral-examiner-dot" aria-hidden="true" />
            {badge.label}
          </span>
        </div>
      </div>

      <div className="oral-examiner-body">
        {learnerTurn}
        <p className="oral-tutor-caption" aria-live="polite">
          <strong>{roleLabel}</strong> · {captionText}
        </p>

        {ttsStatusMsg && (
          <p className="oral-status-pill" aria-live="polite">
            {ttsStatusMsg}
          </p>
        )}

        <div className="oral-audio-bar" role="group" aria-label={audioControlsLabel}>
          <button
            type="button"
            className="oral-audio-bar__btn oral-audio-bar__btn--accent"
            disabled={!playbackActive && playbackDisabled}
            onClick={playbackActive ? onStop : onPlay}
          >
            {playbackActive ? <StopSquareIcon /> : <PlayLineIcon />}
            <span>{playbackActive ? stopLabel : listenLabel}</span>
          </button>
          <button
            type="button"
            className="oral-audio-bar__btn"
            onClick={onReplay}
            disabled={playbackDisabled}
            aria-label={replayAriaLabel}
          >
            <ReplayIcon />
            <span>{replayLabel}</span>
          </button>
          <button
            type="button"
            className="oral-audio-bar__btn"
            onClick={onToggleMute}
            aria-label={muted ? unmuteAriaLabel : muteAriaLabel}
          >
            <SpeakerIcon muted={muted} />
            <span>{muted ? unmuteLabel : muteLabel}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
