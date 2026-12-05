import { useRef, useState } from 'react';
import type { OralLanguage } from '../data/oralPractice';

export interface StimulusClipPlayerProps {
  videoUrl: string;
  posterUrl: string;
  title: string;
  description: string;
  lang: OralLanguage;
  compact?: boolean;
}

export function StimulusClipPlayer({
  videoUrl,
  posterUrl,
  title,
  description,
  lang,
  compact = false,
}: StimulusClipPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mediaError, setMediaError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const roleTag = lang === 'zh' ? '练习短片（无声）' : 'Practice clip (silent)';
  const playLabel = lang === 'zh' ? '播放短片' : 'Play clip';
  const pauseLabel = lang === 'zh' ? '暂停' : 'Pause';
  const replayLabel = lang === 'zh' ? '重播短片' : 'Replay clip';
  const fallbackNote =
    lang === 'zh'
      ? '短片暂时无法播放，已显示练习图片与场景说明。'
      : 'Clip unavailable right now; showing the practice poster and scene description.';

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {
        setMediaError(true);
      });
    } else {
      el.pause();
    }
  };

  const handleReplay = () => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {
      setMediaError(true);
    });
  };

  return (
    <figure
      className={`oral-stimulus-card ${compact ? 'oral-stimulus-card--compact' : ''}`}
      style={{ margin: 0 }}
    >
      <div className="oral-clip-header">
        <span className="oral-clip-role">{roleTag}</span>
        <span className="oral-clip-title">{title}</span>
      </div>

      {!mediaError ? (
        <video
          ref={videoRef}
          className="oral-stimulus-video"
          src={videoUrl}
          poster={posterUrl}
          muted
          playsInline
          controls
          preload="metadata"
          aria-label={description}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onError={() => {
            setIsPlaying(false);
            setMediaError(true);
          }}
        />
      ) : (
        <img
          src={posterUrl}
          alt={description}
          className="oral-stimulus-img"
        />
      )}

      {!mediaError && (
        <div className="oral-clip-controls">
          <button
            type="button"
            className="oral-clip-btn"
            onClick={handleTogglePlay}
          >
            {isPlaying ? pauseLabel : playLabel}
          </button>
          <button
            type="button"
            className="oral-clip-btn"
            onClick={handleReplay}
          >
            {replayLabel}
          </button>
        </div>
      )}

      <figcaption className="oral-stimulus-caption">
        {mediaError ? `${fallbackNote} ` : ''}
        {description}
      </figcaption>
    </figure>
  );
}
