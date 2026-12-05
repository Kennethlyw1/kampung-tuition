import { useCallback, useEffect, useRef, useState } from 'react';
import type { OralLanguage } from '../data/oralPractice';

const PREVIEW_DURATION_SEC = 1.8;
const LOAD_TIMEOUT_MS = 8000;

export interface ExaminerSoundCheckProps {
  lang: OralLanguage;
  src: string;
  disabled?: boolean;
}

type SoundCheckFeedback =
  | { state: 'idle'; errorMessage: '' }
  | { state: 'playing'; errorMessage: '' }
  | { state: 'error'; errorMessage: string };

const IDLE_FEEDBACK: SoundCheckFeedback = { state: 'idle', errorMessage: '' };

const COPY = {
  en: {
    testButton: 'Test speaker',
    stopButton: 'Stop speaker test',
    playingStatus: 'Playing a short tutor voice sample…',
    blocked: 'Your browser blocked audio playback. Click Test speaker again and check your volume.',
    failed: 'Could not play the speaker test. Check your device volume or audio output, then try again.',
  },
  zh: {
    testButton: '测试扬声器',
    stopButton: '停止试音',
    playingStatus: '正在播放导师简短试音……',
    blocked: '浏览器阻止了音频播放。请再次点击“测试扬声器”并检查音量。',
    failed: '无法播放扬声器测试音频。请检查设备音量或音频输出后重试。',
  },
} as const;

function SpeakerIcon() {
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

function StopSquareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

export function ExaminerSoundCheck({
  lang,
  src,
  disabled = false,
}: ExaminerSoundCheckProps) {
  const [feedback, setFeedback] = useState<SoundCheckFeedback>(IDLE_FEEDBACK);
  const [trackedProps, setTrackedProps] = useState({ lang, src, disabled });

  if (
    trackedProps.lang !== lang ||
    trackedProps.src !== src ||
    trackedProps.disabled !== disabled
  ) {
    setTrackedProps({ lang, src, disabled });
    if (feedback.state !== 'idle') {
      setFeedback(IDLE_FEEDBACK);
    }
  }

  const runIdRef = useRef(0);
  const cleanupRef = useRef<(() => void) | null>(null);

  const stopResources = useCallback(() => {
    runIdRef.current += 1;
    const cleanup = cleanupRef.current;
    cleanupRef.current = null;
    cleanup?.();
  }, []);

  useEffect(() => {
    stopResources();
  }, [lang, src, disabled, stopResources]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && cleanupRef.current) {
        stopResources();
        setFeedback(IDLE_FEEDBACK);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopResources();
    };
  }, [stopResources]);

  const copy = COPY[lang];
  const isPlaying = !disabled && feedback.state === 'playing';
  const errorMessage = !disabled && feedback.state === 'error' ? feedback.errorMessage : '';

  const handleStop = () => {
    stopResources();
    setFeedback(IDLE_FEEDBACK);
  };

  const handlePlay = () => {
    if (disabled) return;
    stopResources();

    const trimmedSrc = src.trim();
    if (!trimmedSrc || typeof Audio === 'undefined') {
      setFeedback({ state: 'error', errorMessage: copy.failed });
      return;
    }

    const runId = runIdRef.current;
    let audio: HTMLAudioElement;
    try {
      audio = new Audio(trimmedSrc);
      audio.preload = 'auto';
    } catch {
      setFeedback({ state: 'error', errorMessage: copy.failed });
      return;
    }

    let loadTimer: ReturnType<typeof setTimeout> | null = null;
    let stopTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimers = () => {
      if (loadTimer !== null) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      if (stopTimer !== null) {
        clearTimeout(stopTimer);
        stopTimer = null;
      }
    };

    const detach = () => {
      clearTimers();
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      try {
        audio.pause();
      } catch {
        // Ignore media pause errors during teardown.
      }
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors when metadata has not loaded yet.
      }
    };

    const finishIdle = () => {
      if (runIdRef.current !== runId) return;
      runIdRef.current += 1;
      cleanupRef.current = null;
      detach();
      setFeedback(IDLE_FEEDBACK);
    };

    const fail = (message: string) => {
      if (runIdRef.current !== runId) return;
      runIdRef.current += 1;
      cleanupRef.current = null;
      detach();
      setFeedback({ state: 'error', errorMessage: message });
    };

    const handlePlaying = () => {
      if (runIdRef.current !== runId) return;
      if (loadTimer !== null) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      const remainingMs = Math.max(
        0,
        Math.round((PREVIEW_DURATION_SEC - audio.currentTime) * 1000),
      );
      if (remainingMs <= 0) {
        finishIdle();
        return;
      }
      if (stopTimer !== null) {
        clearTimeout(stopTimer);
      }
      stopTimer = setTimeout(finishIdle, remainingMs);
    };

    const handleTimeUpdate = () => {
      if (runIdRef.current !== runId) return;
      if (audio.currentTime >= PREVIEW_DURATION_SEC) {
        finishIdle();
      }
    };

    const handleEnded = () => {
      finishIdle();
    };

    const handleError = () => {
      fail(copy.failed);
    };

    cleanupRef.current = detach;
    setFeedback({ state: 'playing', errorMessage: '' });

    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    loadTimer = setTimeout(() => {
      fail(copy.failed);
    }, LOAD_TIMEOUT_MS);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (runIdRef.current !== runId) return;
          const isBlocked = err instanceof DOMException && err.name === 'NotAllowedError';
          fail(isBlocked ? copy.blocked : copy.failed);
        });
      }
    } catch (err: unknown) {
      if (runIdRef.current !== runId) return;
      const isBlocked = err instanceof DOMException && err.name === 'NotAllowedError';
      fail(isBlocked ? copy.blocked : copy.failed);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      <button
        type="button"
        className="oral-btn-secondary"
        disabled={disabled}
        onClick={isPlaying ? handleStop : handlePlay}
      >
        {isPlaying ? <StopSquareIcon /> : <SpeakerIcon />}
        <span>{isPlaying ? copy.stopButton : copy.testButton}</span>
      </button>
      {isPlaying && (
        <p className="oral-status-pill oral-status-pill--active" role="status">
          {copy.playingStatus}
        </p>
      )}
      {errorMessage && (
        <p className="oral-status-pill oral-status-pill--error" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
