import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EN_MAIN_CAPTION,
  EN_MAIN_QUESTION,
  EN_STRINGS,
  ZH_MAIN_CAPTION,
  ZH_MAIN_QUESTION,
  ZH_READING_LINES,
  ZH_STRINGS,
  type OralLanguage,
  type OralRouteId,
} from './data/oralPractice';
import {
  classifyFirstResponse,
  generateCoachingFeedback,
  type ClassificationOutcome,
} from './lib/oralRules';
import {
  OralSpeechController,
  installLocalPack,
  probeLocalRecognition,
  type OralVoiceCapability,
  type TurnActivityState,
} from './lib/oralSpeech';
import './oral.css';

type OralStage =
  | 'entry'
  | 'en_prep'
  | 'en_planned'
  | 'en_interaction'
  | 'zh_reading'
  | 'zh_conv_1'
  | 'zh_conv_2'
  | 'feedback';

function BrandMark() {
  return (
    <svg
      className="oral-brand__mark"
      viewBox="0 0 28 28"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="10.5" height="10.5" rx="2.5" />
      <rect x="15.5" y="2" width="10.5" height="10.5" rx="2.5" />
      <rect x="2" y="15.5" width="10.5" height="10.5" rx="2.5" />
      <rect x="15.5" y="15.5" width="10.5" height="10.5" rx="2.5" />
    </svg>
  );
}

function ChevronRightIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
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

function MicIcon({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function ImageLineIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m21 15-5-5L5 21" />
    </svg>
  );
}

function MathGridIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="3" width="16" height="18" rx="2.5" />
      <line x1="8" y1="7" x2="16" y2="7" />
      <line x1="8" y1="12" x2="10" y2="12" />
      <line x1="14" y1="12" x2="16" y2="12" />
      <line x1="8" y1="16" x2="10" y2="16" />
      <line x1="14" y1="16" x2="16" y2="16" />
    </svg>
  );
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function OralPracticeApp() {
  const [lang, setLang] = useState<OralLanguage | null>(null);
  const [stage, setStage] = useState<OralStage>('entry');
  const [pendingSwitchLang, setPendingSwitchLang] = useState<OralLanguage | null>(null);

  // Prep timer (English)
  const [prepDurationSec, setPrepDurationSec] = useState<number>(0);
  const [prepRemainingSec, setPrepRemainingSec] = useState<number>(0);

  // Mandarin reading aloud
  const [readingDraft, setReadingDraft] = useState('');
  const [readingMode, setReadingMode] = useState<'idle' | 'voice' | 'done'>('idle');

  // Conversation / Spoken Interaction state (transient, on-device only)
  const [firstAnswer, setFirstAnswer] = useState('');
  const [firstDraft, setFirstDraft] = useState('');
  const [editingFirstFromLaterStage, setEditingFirstFromLaterStage] = useState(false);

  const [classification, setClassification] = useState<ClassificationOutcome | null>(null);
  const [followUpAnswer, setFollowUpAnswer] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState('');

  // UI input mode & validation
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [inputError, setInputError] = useState('');

  // Voice & Audio state
  const [muted, setMuted] = useState(false);
  const [autoListen, setAutoListen] = useState(false);
  const [voiceCap, setVoiceCap] = useState<OralVoiceCapability>('checking');
  const [matchedLocale, setMatchedLocale] = useState<string | null>(null);
  const [downloadableLocale, setDownloadableLocale] = useState<string | null>(null);
  const [canInstallPack, setCanInstallPack] = useState(false);
  const [installingPack, setInstallingPack] = useState(false);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState('');
  const [ttsStatusMsg, setTtsStatusMsg] = useState('');
  const [turnState, setTurnState] = useState<TurnActivityState>('idle');

  const [speechCtrl] = useState(() => new OralSpeechController());
  const sessionEpochRef = useRef(0);

  const activeStrings = lang === 'zh' ? ZH_STRINGS : EN_STRINGS;

  const cancelActiveTurn = useCallback(() => {
    sessionEpochRef.current += 1;
    speechCtrl.cancelAll();
    setTurnState('idle');
  }, [speechCtrl]);

  // Cancel all speech/audio (including processing) on unmount, route change, or tab hide
  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden) {
        cancelActiveTurn();
      }
    };
    const onRouteChange = () => {
      cancelActiveTurn();
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('popstate', onRouteChange);
      sessionEpochRef.current += 1;
      speechCtrl.cancelAll();
    };
  }, [cancelActiveTurn, speechCtrl]);

  // Probe local speech recognition when language changes (never opens mic!)
  useEffect(() => {
    if (!lang) return;
    let active = true;
    const epoch = sessionEpochRef.current;
    setVoiceCap('checking');
    setDownloadableLocale(null);
    setCanInstallPack(false);
    setInstallingPack(false);
    probeLocalRecognition(lang).then((res) => {
      if (!active || epoch !== sessionEpochRef.current) return;
      setVoiceCap(res.status);
      setMatchedLocale(res.matchedLocale);
      setDownloadableLocale(res.downloadableLocale ?? null);
      setCanInstallPack(Boolean(res.canInstall));
      setVoiceStatusMsg(res.message);
      if (res.status !== 'ready') {
        setAutoListen(false);
      }
    });
    return () => {
      active = false;
    };
  }, [lang]);

  // English preparation countdown
  useEffect(() => {
    if (stage !== 'en_prep' || prepDurationSec === 0) return;
    setPrepRemainingSec(prepDurationSec);
    const id = window.setInterval(() => {
      setPrepRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, prepDurationSec]);

  const startFreshSession = useCallback(
    (targetLang: OralLanguage) => {
      cancelActiveTurn();
      setPendingSwitchLang(null);
      setInstallingPack(false);
      setLang(targetLang);
      setStage(targetLang === 'en' ? 'en_prep' : 'zh_reading');
      setPrepDurationSec(0);
      setPrepRemainingSec(0);
      setReadingDraft('');
      setReadingMode('idle');
      setFirstAnswer('');
      setFirstDraft('');
      setEditingFirstFromLaterStage(false);
      setClassification(null);
      setFollowUpAnswer('');
      setFollowUpDraft('');
      setShowTypeBox(false);
      setInputError('');
      setTtsStatusMsg('');
      setAutoListen(false);
    },
    [cancelActiveTurn],
  );

  const handleHeaderLangClick = (targetLang: OralLanguage) => {
    if (lang === null) {
      startFreshSession(targetLang);
      return;
    }
    if (targetLang === lang) return;

    const hasSessionActivity =
      firstAnswer.trim().length > 0 ||
      firstDraft.trim().length > 0 ||
      followUpAnswer.trim().length > 0 ||
      followUpDraft.trim().length > 0 ||
      readingDraft.trim().length > 0 ||
      stage === 'en_interaction' ||
      stage === 'zh_conv_1' ||
      stage === 'zh_conv_2' ||
      stage === 'feedback';

    if (hasSessionActivity) {
      setPendingSwitchLang(targetLang);
    } else {
      startFreshSession(targetLang);
    }
  };

  const startMicForCurrentTurn = useCallback(
    (onTranscriptUpdate: (text: string) => void) => {
      if (turnState === 'processing') return;
      if (!lang || !matchedLocale) {
        setShowTypeBox(true);
        return;
      }
      const epoch = sessionEpochRef.current;
      setInputError('');
      setShowTypeBox(true);
      speechCtrl.startListening({
        lang,
        locale: matchedLocale,
        onTranscript: (text) => {
          if (epoch !== sessionEpochRef.current) return;
          onTranscriptUpdate(text);
        },
        onStateChange: (nextState) => {
          if (epoch !== sessionEpochRef.current) return;
          setTurnState(nextState);
        },
        onError: (kind, message) => {
          if (epoch !== sessionEpochRef.current) return;
          setTurnState('idle');
          setVoiceStatusMsg(message);
          if (kind === 'denied') {
            setVoiceCap('denied');
            setAutoListen(false);
          }
          setShowTypeBox(true);
        },
      });
    },
    [lang, matchedLocale, speechCtrl, turnState],
  );

  const playTutorPrompt = useCallback(
    async (
      spokenText: string,
      targetLang: OralLanguage,
      options?: { allowAutoListen?: boolean; onTranscriptUpdate?: (t: string) => void },
    ) => {
      const epoch = sessionEpochRef.current;
      setTtsStatusMsg('');
      const res = await speechCtrl.speakLocal(spokenText, targetLang, muted, {
        onStart: () => {
          if (epoch !== sessionEpochRef.current) return;
          setTurnState('speaking');
        },
        onEnd: () => {
          if (epoch !== sessionEpochRef.current) return;
          setTurnState('idle');
        },
        onUnavailable: (msg) => {
          if (epoch !== sessionEpochRef.current) return;
          setTurnState('idle');
          setTtsStatusMsg(msg);
        },
      });

      if (epoch !== sessionEpochRef.current) return;
      if (
        res.played &&
        options?.allowAutoListen &&
        autoListen &&
        voiceCap === 'ready' &&
        options.onTranscriptUpdate
      ) {
        startMicForCurrentTurn(options.onTranscriptUpdate);
      }
    },
    [autoListen, muted, speechCtrl, startMicForCurrentTurn, voiceCap],
  );

  const handleStopButton = () => {
    if (turnState === 'listening') {
      speechCtrl.stopListening();
    } else {
      cancelActiveTurn();
    }
  };

  const handleInstallPack = async () => {
    if (!lang || !downloadableLocale || installingPack) return;
    const targetLang = lang;
    const targetLocale = downloadableLocale;
    const epoch = sessionEpochRef.current;

    setInstallingPack(true);
    setVoiceStatusMsg(activeStrings.installingPackStatus);

    const installed = await installLocalPack(targetLocale);
    if (epoch !== sessionEpochRef.current) return;

    const probed = await probeLocalRecognition(targetLang);
    if (epoch !== sessionEpochRef.current) return;

    setInstallingPack(false);
    setVoiceCap(probed.status);
    setMatchedLocale(probed.matchedLocale);
    setDownloadableLocale(probed.downloadableLocale ?? null);
    setCanInstallPack(Boolean(probed.canInstall));
    setVoiceStatusMsg(
      !installed && probed.status !== 'ready'
        ? activeStrings.installPackFailed
        : probed.message,
    );
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (nextMuted && turnState === 'speaking') {
      cancelActiveTurn();
    }
  };

  const submitFirstAnswer = (rawText: string) => {
    if (!lang) return;
    const trimmed = rawText.trim();
    if (!trimmed) {
      setInputError(activeStrings.emptyInputError);
      return;
    }
    cancelActiveTurn();
    setInputError('');
    setFirstAnswer(trimmed);
    setFirstDraft(trimmed);
    setEditingFirstFromLaterStage(false);

    const outcome = classifyFirstResponse(trimmed, lang);
    setClassification(outcome);
    setFollowUpAnswer('');
    setFollowUpDraft('');
    setShowTypeBox(voiceCap !== 'ready');

    const nextStage = lang === 'en' ? 'en_interaction' : 'zh_conv_2';
    setStage(nextStage);

    const spoken = `${outcome.acknowledgement} ${outcome.followUpQuestion}`;
    void playTutorPrompt(spoken, lang, {
      allowAutoListen: true,
      onTranscriptUpdate: setFollowUpDraft,
    });
  };

  const submitFollowUpAnswer = (rawText: string) => {
    if (!lang) return;
    const trimmed = rawText.trim();
    if (!trimmed) {
      setInputError(activeStrings.emptyInputError);
      return;
    }
    cancelActiveTurn();
    setInputError('');
    setFollowUpAnswer(trimmed);
    setFollowUpDraft(trimmed);
    setStage('feedback');
  };

  const handleEditFirstAnswer = () => {
    cancelActiveTurn();
    setEditingFirstFromLaterStage(true);
    setFirstDraft(firstAnswer);
    setShowTypeBox(true);
    setInputError('');
    setStage(lang === 'en' ? 'en_planned' : 'zh_conv_1');
  };

  const renderStimulusImage = () => (
    <figure className="oral-stimulus-card" style={{ margin: 0 }}>
      <img
        src="/images/canteen-recess.jpg"
        alt={activeStrings.imageAlt}
        className="oral-stimulus-img"
      />
      <figcaption className="oral-stimulus-caption">
        {activeStrings.imageCaption}
      </figcaption>
    </figure>
  );

  const renderMobileImageDisclosure = () => (
    <details className="oral-image-disclosure">
      <summary className="oral-image-disclosure__summary">
        <span className="oral-image-disclosure__left">
          <ImageLineIcon />
          <span>{activeStrings.viewPracticeImage}</span>
        </span>
        <ChevronRightIcon className="oral-image-disclosure__chevron" />
      </summary>
      <div className="oral-image-disclosure__body">{renderStimulusImage()}</div>
    </details>
  );

  const renderTutorControls = (
    captionText: string,
    spokenText: string,
    onTranscriptUpdate?: (t: string) => void,
  ) => (
    <div className="oral-tutor-block">
      <p className="oral-tutor-caption" aria-live="polite">
        <strong>{activeStrings.tutorPrefix}</strong> · {captionText}
      </p>
      <div className="oral-audio-bar" role="group" aria-label={activeStrings.listenPrompt}>
        <button
          type="button"
          className="oral-audio-bar__btn oral-audio-bar__btn--accent"
          onClick={() =>
            lang &&
            void playTutorPrompt(spokenText, lang, {
              allowAutoListen: Boolean(onTranscriptUpdate),
              onTranscriptUpdate,
            })
          }
        >
          <PlayLineIcon />
          <span>{activeStrings.listenPrompt}</span>
        </button>
        <button
          type="button"
          className="oral-audio-bar__btn"
          onClick={() =>
            lang &&
            void playTutorPrompt(spokenText, lang, {
              allowAutoListen: Boolean(onTranscriptUpdate),
              onTranscriptUpdate,
            })
          }
          aria-label={activeStrings.replayAudio}
        >
          <ReplayIcon />
          <span>{activeStrings.replayShort}</span>
        </button>
        <button
          type="button"
          className="oral-audio-bar__btn"
          onClick={handleToggleMute}
          aria-pressed={muted}
          aria-label={muted ? activeStrings.unmuteAudio : activeStrings.muteAudio}
        >
          <SpeakerIcon muted={muted} />
          <span>{muted ? activeStrings.unmuteShort : activeStrings.muteShort}</span>
        </button>
      </div>
    </div>
  );

  const renderVoiceAndTypeControls = (
    draftValue: string,
    setDraftValue: (v: string) => void,
    onSubmit: (v: string) => void,
  ) => {
    const canSpeak = voiceCap === 'ready';
    const isActiveAudio = turnState === 'speaking' || turnState === 'listening';
    const isBusy = isActiveAudio || turnState === 'processing';

    return (
      <div className="oral-panel">
        {turnState === 'speaking' && (
          <p className="oral-status-pill oral-status-pill--active" aria-live="polite">
            {activeStrings.speakingStatus}
          </p>
        )}
        {turnState === 'listening' && (
          <p className="oral-status-pill oral-status-pill--active" aria-live="polite">
            {activeStrings.listeningStatus}
          </p>
        )}
        {turnState === 'processing' && (
          <p className="oral-status-pill" aria-live="polite">
            {activeStrings.processingStatus}
          </p>
        )}
        {turnState === 'review' && (
          <p className="oral-status-pill" aria-live="polite">
            {activeStrings.reviewStatus}
          </p>
        )}
        {ttsStatusMsg && (
          <p className="oral-status-pill" aria-live="polite">
            {ttsStatusMsg}
          </p>
        )}

        {isActiveAudio && (
          <button type="button" className="oral-btn-stop" onClick={handleStopButton}>
            {activeStrings.stopAction}
          </button>
        )}

        {canSpeak && !isBusy && !showTypeBox && draftValue.trim().length === 0 && (
          <div className="oral-voice-stage">
            <button
              type="button"
              className="oral-mic-orb"
              aria-label={activeStrings.answerByVoice}
              onClick={() => startMicForCurrentTurn(setDraftValue)}
            >
              <MicIcon size={30} />
            </button>
            <span className="oral-mic-label">{activeStrings.answerByVoice}</span>
            {voiceStatusMsg && (
              <p className="oral-status-pill" aria-live="polite">
                {voiceStatusMsg}
              </p>
            )}
            <button
              type="button"
              className="oral-link-btn"
              onClick={() => setShowTypeBox(true)}
            >
              {activeStrings.typeInstead}
            </button>
          </div>
        )}

        {canSpeak && !isBusy && (
          <label className="oral-toggle-row">
            <input
              type="checkbox"
              checked={autoListen}
              onChange={(e) => setAutoListen(e.target.checked)}
            />
            <span>
              <strong>{activeStrings.voiceSessionToggle}</strong>
              <br />
              {activeStrings.voiceSessionHint}
            </span>
          </label>
        )}

        {(showTypeBox || !canSpeak || draftValue.trim().length > 0) && (
          <div className="oral-textarea-wrap">
            <label className="oral-label" htmlFor="oral-response-input">
              {activeStrings.yourResponseLabel}
            </label>
            <textarea
              id="oral-response-input"
              className="oral-textarea"
              value={draftValue}
              onChange={(e) => {
                if (turnState === 'listening' || turnState === 'processing') {
                  cancelActiveTurn();
                }
                setDraftValue(e.target.value);
                if (inputError) setInputError('');
              }}
              placeholder={activeStrings.responsePlaceholder}
            />
            {inputError && (
              <p className="oral-status-pill oral-status-pill--error" role="alert">
                {inputError}
              </p>
            )}
            <button
              type="button"
              className="oral-btn-primary"
              onClick={() => onSubmit(draftValue)}
            >
              {activeStrings.submitResponse}
            </button>
            {canSpeak && !isBusy && (
              <button
                type="button"
                className="oral-btn-secondary"
                onClick={() => startMicForCurrentTurn(setDraftValue)}
              >
                <MicIcon size={17} />
                <span>
                  {draftValue.trim() ? activeStrings.retryVoice : activeStrings.answerByVoice}
                </span>
              </button>
            )}
          </div>
        )}

        {!canSpeak && turnState === 'idle' && (voiceStatusMsg || (voiceCap === 'download-needed' && downloadableLocale && canInstallPack)) && (
          <div className="oral-voice-notice">
            {voiceStatusMsg && (
              <p
                className={
                  voiceCap === 'denied'
                    ? 'oral-status-pill oral-status-pill--error'
                    : 'oral-status-pill'
                }
                role={voiceCap === 'denied' ? 'alert' : undefined}
                aria-live="polite"
              >
                {voiceStatusMsg}
              </p>
            )}
            {voiceCap === 'download-needed' && downloadableLocale && canInstallPack && (
              <button
                type="button"
                className="oral-btn-secondary"
                disabled={installingPack}
                onClick={() => void handleInstallPack()}
              >
                {installingPack
                  ? activeStrings.installingPackStatus
                  : `${activeStrings.installPackBtn} (${downloadableLocale})`}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="oral-shell" lang={lang === 'zh' ? 'zh-SG' : 'en-SG'}>
      <header className="oral-header">
        <div className="oral-header__inner">
          <div className="oral-brand">
            <BrandMark />
            <h1 className="oral-brand__name">{activeStrings.brandName}</h1>
          </div>
          {stage !== 'entry' && (
            <span className="oral-header__pill">{activeStrings.modeTag}</span>
          )}
        </div>
      </header>

      <main className="oral-main">
        {stage !== 'entry' && (
          <div className="oral-segment-wrap">
            <div className="oral-lang-switch" role="group" aria-label="Language selection">
              <button
                type="button"
                className="oral-lang-btn"
                aria-pressed={lang === 'en'}
                onClick={() => handleHeaderLangClick('en')}
              >
                English
              </button>
              <button
                type="button"
                className="oral-lang-btn"
                aria-pressed={lang === 'zh'}
                onClick={() => handleHeaderLangClick('zh')}
              >
                华语
              </button>
            </div>
          </div>
        )}

        {pendingSwitchLang && lang && (
          <div
            className="oral-confirm-banner"
            role="alertdialog"
            aria-labelledby="switch-lang-title"
          >
            <div className="oral-confirm-banner__text">
              <strong id="switch-lang-title">{activeStrings.switchLangConfirmTitle}</strong>
              <span>{activeStrings.switchLangConfirmBody}</span>
            </div>
            <div className="oral-confirm-banner__actions">
              <button
                type="button"
                className="oral-btn-primary"
                style={{ width: 'auto', padding: '0.5rem 0.95rem', fontSize: '0.9rem', minHeight: '40px' }}
                onClick={() => startFreshSession(pendingSwitchLang)}
              >
                {activeStrings.switchLangConfirmAction}
              </button>
              <button
                type="button"
                className="oral-btn-secondary"
                style={{ minHeight: '40px' }}
                onClick={() => setPendingSwitchLang(null)}
              >
                {activeStrings.switchLangCancelAction}
              </button>
            </div>
          </div>
        )}

        {stage === 'entry' && (
          <section className="oral-entry-layout" aria-labelledby="entry-heading">
            <div className="oral-entry-primary">
              <div className="oral-entry-heading-group">
                <h2 id="entry-heading" className="oral-entry__title">
                  Oral practice
                </h2>
                <p className="oral-entry__zh">口试练习</p>
              </div>

              <p className="oral-entry__prompt">
                Choose your language · 请选择语言
              </p>

              <div className="oral-entry__choices">
                <button
                  type="button"
                  className="oral-choice-row"
                  onClick={() => startFreshSession('en')}
                >
                  <span className="oral-choice-row__glyph" aria-hidden="true">
                    Aa
                  </span>
                  <span className="oral-choice-row__body">
                    <span className="oral-choice-row__title">English</span>
                    <span className="oral-choice-row__desc">
                      {EN_STRINGS.entryEnglishDesc}
                    </span>
                  </span>
                  <ChevronRightIcon className="oral-choice-row__chevron" />
                </button>

                <button
                  type="button"
                  className="oral-choice-row"
                  onClick={() => startFreshSession('zh')}
                >
                  <span className="oral-choice-row__glyph" aria-hidden="true">
                    中
                  </span>
                  <span className="oral-choice-row__body">
                    <span className="oral-choice-row__title">华语</span>
                    <span className="oral-choice-row__desc">
                      {ZH_STRINGS.entryMandarinDesc}
                    </span>
                  </span>
                  <ChevronRightIcon className="oral-choice-row__chevron" />
                </button>
              </div>
            </div>

            <div className="oral-entry-image">{renderStimulusImage()}</div>

            <div className="oral-entry-footer">
              <a className="oral-math-row" href="/math">
                <span className="oral-math-row__left">
                  <MathGridIcon />
                  <span>Maths practice</span>
                </span>
                <ChevronRightIcon />
              </a>

              <p className="oral-entry__privacy">{EN_STRINGS.entryPrivacyNote}</p>
            </div>
          </section>
        )}

        {stage === 'en_prep' && lang === 'en' && (
          <section className="oral-workspace" aria-labelledby="prep-heading">
            <div>
              <p className="oral-eyebrow">{EN_STRINGS.prepEyebrow}</p>
              <h2 id="prep-heading" className="oral-question">
                {EN_STRINGS.prepTitle}
              </h2>
            </div>

            <div className="oral-workspace--desktop-split">
              <div>{renderStimulusImage()}</div>
              <div className="oral-panel">
                <div className="oral-prev-card">
                  <div className="oral-prev-card__label" style={{ marginBottom: '0.25rem' }}>
                    {EN_STRINGS.prepPromptLabel}
                  </div>
                  <p className="oral-prev-card__body">{EN_MAIN_QUESTION}</p>
                </div>

                <div>
                  <div className="oral-label" style={{ marginBottom: '0.45rem' }}>
                    {EN_STRINGS.prepTimerLabel}
                  </div>
                  <div className="oral-timer-row">
                    <button
                      type="button"
                      className="oral-chip"
                      aria-pressed={prepDurationSec === 0}
                      onClick={() => setPrepDurationSec(0)}
                    >
                      {EN_STRINGS.prepUntimed}
                    </button>
                    <button
                      type="button"
                      className="oral-chip"
                      aria-pressed={prepDurationSec === 60}
                      onClick={() => setPrepDurationSec(60)}
                    >
                      {EN_STRINGS.prepOneMin}
                    </button>
                    <button
                      type="button"
                      className="oral-chip"
                      aria-pressed={prepDurationSec === 120}
                      onClick={() => setPrepDurationSec(120)}
                    >
                      {EN_STRINGS.prepTwoMin}
                    </button>
                  </div>
                  {prepDurationSec > 0 && (
                    <p
                      className="oral-status-pill"
                      aria-live="polite"
                      style={{ marginTop: '0.5rem' }}
                    >
                      {prepRemainingSec > 0
                        ? `${EN_STRINGS.prepTimeLeft}: ${formatSeconds(prepRemainingSec)}`
                        : EN_STRINGS.prepTimeUp}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className="oral-btn-primary"
                  onClick={() => {
                    setStage('en_planned');
                    void playTutorPrompt(EN_MAIN_QUESTION, 'en', {
                      allowAutoListen: true,
                      onTranscriptUpdate: setFirstDraft,
                    });
                  }}
                >
                  {EN_STRINGS.prepStartBtn}
                </button>
              </div>
            </div>
          </section>
        )}

        {stage === 'en_planned' && lang === 'en' && (
          <section className="oral-workspace" aria-labelledby="en-planned-q">
            <div>
              <p className="oral-eyebrow">{EN_STRINGS.plannedEyebrow}</p>
              <h2 id="en-planned-q" className="oral-question">
                {EN_MAIN_QUESTION}
              </h2>
            </div>

            <div className="oral-workspace--desktop-split">
              <div className="oral-panel">
                {renderTutorControls(EN_MAIN_CAPTION, EN_MAIN_QUESTION, setFirstDraft)}
                {renderVoiceAndTypeControls(firstDraft, setFirstDraft, submitFirstAnswer)}
                {editingFirstFromLaterStage && classification && (
                  <button
                    type="button"
                    className="oral-link-btn"
                    onClick={() => {
                      cancelActiveTurn();
                      setFirstDraft(firstAnswer);
                      setEditingFirstFromLaterStage(false);
                      setStage('en_interaction');
                    }}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
              <div>{renderStimulusImage()}</div>
            </div>
          </section>
        )}

        {stage === 'en_interaction' && lang === 'en' && classification && (
          <section className="oral-workspace" aria-labelledby="en-followup-q">
            <div>
              <p className="oral-eyebrow">{EN_STRINGS.interactionEyebrow}</p>
              <h2 id="en-followup-q" className="oral-question">
                {classification.followUpQuestion}
              </h2>
            </div>

            <div className="oral-workspace--desktop-split">
              <div className="oral-panel">
                <div className="oral-prev-card">
                  <div className="oral-prev-card__header">
                    <span className="oral-prev-card__label">
                      {EN_STRINGS.previousAnswerLabel}
                    </span>
                    <button
                      type="button"
                      className="oral-link-btn oral-link-btn--sm"
                      onClick={handleEditFirstAnswer}
                    >
                      {EN_STRINGS.editPreviousAnswer}
                    </button>
                  </div>
                  <p className="oral-prev-card__body">{firstAnswer}</p>
                </div>

                {renderTutorControls(
                  `${classification.acknowledgement} ${classification.tutorCaption}`,
                  `${classification.acknowledgement} ${classification.followUpQuestion}`,
                  setFollowUpDraft,
                )}

                {renderVoiceAndTypeControls(
                  followUpDraft,
                  setFollowUpDraft,
                  submitFollowUpAnswer,
                )}

                {renderMobileImageDisclosure()}
              </div>

              <div className="oral-followup-desktop-image">{renderStimulusImage()}</div>
            </div>
          </section>
        )}

        {stage === 'zh_reading' && lang === 'zh' && (
          <section className="oral-workspace" aria-labelledby="zh-reading-title">
            <div>
              <p className="oral-eyebrow">{ZH_STRINGS.readingEyebrow}</p>
              <h2 id="zh-reading-title" className="oral-question">
                {ZH_STRINGS.readingTitle}
              </h2>
            </div>

            <div className="oral-workspace--desktop-split">
              <div className="oral-passage-card">
                <div className="oral-passage-lines">
                  {ZH_READING_LINES.map((line, i) => (
                    <p key={i} className="oral-passage-line">
                      {line}
                    </p>
                  ))}
                </div>
              </div>

              <div className="oral-panel">
                <p className="oral-status-pill">{ZH_STRINGS.readingInstruction}</p>

                {turnState === 'listening' && (
                  <>
                    <p className="oral-status-pill oral-status-pill--active" aria-live="polite">
                      {ZH_STRINGS.listeningStatus}
                    </p>
                    <button type="button" className="oral-btn-stop" onClick={handleStopButton}>
                      {ZH_STRINGS.stopAction}
                    </button>
                  </>
                )}
                {turnState === 'processing' && (
                  <p className="oral-status-pill" aria-live="polite">
                    {ZH_STRINGS.processingStatus}
                  </p>
                )}
                {turnState === 'review' && (
                  <p className="oral-status-pill" aria-live="polite">
                    {ZH_STRINGS.reviewStatus}
                  </p>
                )}

                {voiceCap === 'ready' &&
                  turnState !== 'listening' &&
                  turnState !== 'processing' && (
                    <div className="oral-voice-stage">
                      <button
                        type="button"
                        className="oral-mic-orb"
                        aria-label={ZH_STRINGS.readingReadAloudBtn}
                        onClick={() => {
                          setReadingMode('voice');
                          startMicForCurrentTurn(setReadingDraft);
                        }}
                      >
                        <MicIcon size={30} />
                      </button>
                      <span className="oral-mic-label">{ZH_STRINGS.readingReadAloudBtn}</span>
                    </div>
                  )}

                {(readingMode === 'voice' ||
                  readingDraft.trim().length > 0 ||
                  voiceCap === 'denied' ||
                  voiceCap === 'unavailable' ||
                  voiceCap === 'download-needed') && (
                  <div className="oral-textarea-wrap">
                    <label className="oral-label" htmlFor="zh-reading-transcript">
                      {ZH_STRINGS.readingTranscriptLabel}
                    </label>
                    <textarea
                      id="zh-reading-transcript"
                      className="oral-textarea"
                      value={readingDraft}
                      onChange={(e) => {
                        if (turnState === 'listening' || turnState === 'processing') {
                          cancelActiveTurn();
                        }
                        setReadingDraft(e.target.value);
                      }}
                      placeholder={ZH_STRINGS.responsePlaceholder}
                    />
                  </div>
                )}

                {voiceCap !== 'ready' && turnState === 'idle' && (voiceStatusMsg || (voiceCap === 'download-needed' && downloadableLocale && canInstallPack)) && (
                  <div className="oral-voice-notice">
                    {voiceStatusMsg && (
                      <p
                        className={
                          voiceCap === 'denied'
                            ? 'oral-status-pill oral-status-pill--error'
                            : 'oral-status-pill'
                        }
                        role={voiceCap === 'denied' ? 'alert' : undefined}
                        aria-live="polite"
                      >
                        {voiceStatusMsg}
                      </p>
                    )}
                    {voiceCap === 'download-needed' && downloadableLocale && canInstallPack && (
                      <button
                        type="button"
                        className="oral-btn-secondary"
                        disabled={installingPack}
                        onClick={() => void handleInstallPack()}
                      >
                        {installingPack
                          ? ZH_STRINGS.installingPackStatus
                          : `${ZH_STRINGS.installPackBtn}（${downloadableLocale}）`}
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  className={
                    readingDraft.trim().length > 0 || voiceCap !== 'ready'
                      ? 'oral-btn-primary'
                      : 'oral-btn-secondary'
                  }
                  onClick={() => {
                    cancelActiveTurn();
                    setReadingMode('done');
                    setStage('zh_conv_1');
                    void playTutorPrompt(ZH_MAIN_QUESTION, 'zh', {
                      allowAutoListen: true,
                      onTranscriptUpdate: setFirstDraft,
                    });
                  }}
                >
                  {readingDraft.trim().length > 0
                    ? ZH_STRINGS.readingConfirmBtn
                    : ZH_STRINGS.readingSilentDoneBtn}
                </button>
              </div>
            </div>
          </section>
        )}

        {stage === 'zh_conv_1' && lang === 'zh' && (
          <section className="oral-workspace" aria-labelledby="zh-conv1-q">
            <div>
              <p className="oral-eyebrow">{ZH_STRINGS.conversation1Eyebrow}</p>
              <h2 id="zh-conv1-q" className="oral-question">
                {ZH_MAIN_QUESTION}
              </h2>
            </div>

            <div className="oral-workspace--desktop-split">
              <div className="oral-panel">
                {renderTutorControls(ZH_MAIN_CAPTION, ZH_MAIN_QUESTION, setFirstDraft)}
                {renderVoiceAndTypeControls(firstDraft, setFirstDraft, submitFirstAnswer)}
              </div>
              <div>{renderStimulusImage()}</div>
            </div>
          </section>
        )}

        {stage === 'zh_conv_2' && lang === 'zh' && classification && (
          <section className="oral-workspace" aria-labelledby="zh-conv2-q">
            <div>
              <p className="oral-eyebrow">{ZH_STRINGS.conversation2Eyebrow}</p>
              <h2 id="zh-conv2-q" className="oral-question">
                {classification.followUpQuestion}
              </h2>
            </div>

            <div className="oral-workspace--desktop-split">
              <div className="oral-panel">
                <div className="oral-prev-card">
                  <div className="oral-prev-card__header">
                    <span className="oral-prev-card__label">
                      {ZH_STRINGS.previousAnswerLabel}
                    </span>
                    <button
                      type="button"
                      className="oral-link-btn oral-link-btn--sm"
                      onClick={handleEditFirstAnswer}
                    >
                      {ZH_STRINGS.editPreviousAnswer}
                    </button>
                  </div>
                  <p className="oral-prev-card__body">{firstAnswer}</p>
                </div>

                {renderTutorControls(
                  `${classification.acknowledgement} ${classification.tutorCaption}`,
                  `${classification.acknowledgement} ${classification.followUpQuestion}`,
                  setFollowUpDraft,
                )}

                {renderVoiceAndTypeControls(
                  followUpDraft,
                  setFollowUpDraft,
                  submitFollowUpAnswer,
                )}

                {renderMobileImageDisclosure()}
              </div>

              <div className="oral-followup-desktop-image">{renderStimulusImage()}</div>
            </div>
          </section>
        )}

        {stage === 'feedback' && lang && classification && (
          <FeedbackView
            lang={lang}
            route={classification.route}
            firstAnswer={firstAnswer}
            followUpQuestion={classification.followUpQuestion}
            followUpAnswer={followUpAnswer}
            onRetryFollowUp={() => {
              cancelActiveTurn();
              setStage(lang === 'en' ? 'en_interaction' : 'zh_conv_2');
            }}
            onEditFirst={handleEditFirstAnswer}
            onRestart={() => startFreshSession(lang)}
          />
        )}

        {stage !== 'entry' && (
          <div className="oral-footer-link">
            <a href="/math">{activeStrings.mathLinkLabel}</a>
          </div>
        )}
      </main>
    </div>
  );
}

function FeedbackView({
  lang,
  route,
  firstAnswer,
  followUpQuestion,
  followUpAnswer,
  onRetryFollowUp,
  onEditFirst,
  onRestart,
}: {
  lang: OralLanguage;
  route: OralRouteId;
  firstAnswer: string;
  followUpQuestion: string;
  followUpAnswer: string;
  onRetryFollowUp: () => void;
  onEditFirst: () => void;
  onRestart: () => void;
}) {
  const strings = lang === 'zh' ? ZH_STRINGS : EN_STRINGS;
  const feedback = generateCoachingFeedback(route, firstAnswer, followUpAnswer, lang);

  return (
    <section className="oral-feedback-card" aria-labelledby="feedback-heading">
      <div>
        <p className="oral-eyebrow">{strings.feedbackEyebrow}</p>
        <h2 id="feedback-heading" className="oral-question" style={{ marginBottom: '0.4rem' }}>
          {strings.feedbackTitle}
        </h2>
      </div>

      <div className="oral-prev-card">
        <div className="oral-prev-card__header">
          <span className="oral-prev-card__label">{strings.previousAnswerLabel}</span>
          <button
            type="button"
            className="oral-link-btn oral-link-btn--sm"
            onClick={onEditFirst}
          >
            {strings.editPreviousAnswer}
          </button>
        </div>
        <p className="oral-prev-card__body">{firstAnswer}</p>
      </div>

      <div className="oral-prev-card">
        <div className="oral-prev-card__label" style={{ marginBottom: '0.25rem' }}>
          {followUpQuestion}
        </div>
        <p className="oral-prev-card__body">{followUpAnswer}</p>
      </div>

      <div>
        <p style={{ margin: '0 0 0.45rem', fontWeight: 600 }}>{feedback.acknowledgement}</p>
        <p style={{ margin: 0 }}>{feedback.suggestion}</p>
      </div>

      <div className="oral-example-box">{feedback.exampleSentence}</div>

      <div className="oral-actions-row">
        <button type="button" className="oral-btn-primary" onClick={onRetryFollowUp}>
          {strings.feedbackRetryBtn}
        </button>
        <button type="button" className="oral-btn-secondary" onClick={onEditFirst}>
          {strings.feedbackEditFirstBtn}
        </button>
        <button type="button" className="oral-btn-secondary" onClick={onRestart}>
          {strings.feedbackRestartBtn}
        </button>
      </div>
    </section>
  );
}
