import React, { useEffect, useState } from 'react';

export interface KuehTrayProps {
  title: string;
  subtitle: string;
  variant: 'addition' | 'multiplication';
  rows: number;
  cols: number;
  equationLabel?: string;
  waitingMessage?: string;
  highlightRowsSequentially?: boolean;
  ariaDescription: string;
}

export const KuehTray: React.FC<KuehTrayProps> = ({
  title,
  subtitle,
  variant,
  rows,
  cols,
  equationLabel,
  waitingMessage,
  highlightRowsSequentially = false,
  ariaDescription,
}) => {
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (!highlightRowsSequentially) {
      setActiveRow(null);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setActiveRow(null);
      return;
    }

    let step = 0;
    setActiveRow(0);
    const timer = window.setInterval(() => {
      step += 1;
      if (step < rows) {
        setActiveRow(step);
      } else {
        setActiveRow(null);
        window.clearInterval(timer);
      }
    }, 650);

    return () => window.clearInterval(timer);
  }, [highlightRowsSequentially, rows, cols]);

  return (
    <section
      className={`kueh-tray kueh-tray--${variant} ${waitingMessage ? 'kueh-tray--waiting' : ''}`}
      aria-label={ariaDescription}
    >
      <header className="kueh-tray__header">
        <div>
          <h3 className="kueh-tray__title">{title}</h3>
          <p className="kueh-tray__subtitle">{subtitle}</p>
        </div>
        {equationLabel && (
          <span className="kueh-tray__badge" aria-live="polite">
            {equationLabel}
          </span>
        )}
      </header>

      <div className="kueh-tray__rows">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className={`kueh-row kueh-row--${variant} ${
              activeRow === rIdx ? 'kueh-row--active' : ''
            }`}
          >
            <span className="kueh-row__label">Row {rIdx + 1}</span>
            <div className="kueh-row__pieces">
              {Array.from({ length: cols }).map((__, cIdx) =>
                imgError ? (
                  <span
                    key={cIdx}
                    className="kueh-piece-fallback"
                    aria-hidden="true"
                  />
                ) : (
                  <img
                    key={cIdx}
                    src="/images/pandan-kueh.png"
                    alt=""
                    className="kueh-piece"
                    onError={() => setImgError(true)}
                  />
                ),
              )}
            </div>
          </div>
        ))}
      </div>

      {waitingMessage && (
        <p className="kueh-tray__waiting-note" role="status">
          {waitingMessage}
        </p>
      )}
    </section>
  );
};
