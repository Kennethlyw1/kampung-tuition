import React, { useEffect, useRef, useState } from 'react';
import { KuehTray } from './components/KuehTray';
import {
  DOUBLING_QUESTIONS,
  GUESS_QUESTIONS,
  OPENING_QUESTION,
  SQUARING_QUESTIONS,
  computeTrayCount,
  computeTripleComparison,
  validateAnswer,
} from './data/lesson';
import { tutorAudio } from './lib/audioPlayer';
import {
  deleteSavedProgress,
  hasSavedProgress,
  isStorageAvailable,
  loadProgressEncrypted,
  saveProgressEncrypted,
  type SavedProgressRecord,
} from './lib/encryptedProgress';
import {
  buildDefaultNotes,
  confirmExplanation,
  createInitialState,
  getCueIdForState,
  getVisibleCue,
  isPredictionRevealed,
  type LessonState,
} from './lib/lessonState';
import {
  checkLocalVoiceSupport,
  installLocalVoicePack,
  startLocalRecognition,
  type VoiceSupportStatus,
} from './lib/voiceInput';

export function App() {
  const [state, setState] = useState<LessonState>(() => createInitialState());
  const [muted, setMuted] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isPlayingCue, setIsPlayingCue] = useState(false);
  const [audioStatusNote, setAudioStatusNote] = useState('');
  const [showWhy, setShowWhy] = useState(false);

  // Opening inputs
  const [openingInput, setOpeningInput] = useState('');
  const [openingFeedback, setOpeningFeedback] = useState('');
  const [showSubBoxes, setShowSubBoxes] = useState(false);
  const [subBoxA, setSubBoxA] = useState('');
  const [subBoxB, setSubBoxB] = useState('');

  // Explanation & voice inputs
  const [explanationDraft, setExplanationDraft] = useState('');
  const [voiceStatus, setVoiceStatus] = useState<VoiceSupportStatus>('checking');
  const [voiceMessage, setVoiceMessage] = useState('Checking on-device voice support…');
  const stopVoiceRef = useRef<(() => void) | null>(null);

  // Teaching step inputs
  const [stepInput, setStepInput] = useState('');
  const [stepFeedback, setStepFeedback] = useState('');
  const [showApplyHint, setShowApplyHint] = useState(false);

  // Save & resume
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const [resumeCodeInput, setResumeCodeInput] = useState('');
  const [resumeError, setResumeError] = useState('');
  const [unlockedRecord, setUnlockedRecord] = useState<SavedProgressRecord | null>(null);
  const [resumeAnswerInput, setResumeAnswerInput] = useState('');
  const [resumeAnswerFeedback, setResumeAnswerFeedback] = useState('');
  const [showResumeSupport, setShowResumeSupport] = useState(false);

  const storageOk = isStorageAvailable();
  const visibleCue = getVisibleCue(state);
  const revisionRef = useRef(state.revision);
  revisionRef.current = state.revision;

  // Check local voice support when entering explanation screen
  useEffect(() => {
    if (state.screen !== 'explanation') {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      return;
    }
    let active = true;
    setVoiceStatus('checking');
    checkLocalVoiceSupport().then((res) => {
      if (!active) return;
      setVoiceStatus(res.status);
      setVoiceMessage(res.message);
    });
    return () => {
      active = false;
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
    };
  }, [state.screen]);

  // Stop audio on unmount or when leaving teaching screen
  useEffect(() => {
    if (state.screen !== 'teaching') {
      tutorAudio.stop();
      setIsPlayingCue(false);
    }
  }, [state.screen]);

  // Play current cue automatically when soundEnabled && !muted and cue changes
  useEffect(() => {
    if (state.screen !== 'teaching' || !visibleCue) return;
    if (!soundEnabled || muted) {
      tutorAudio.stop();
      setIsPlayingCue(false);
      return;
    }

    const revAtStart = state.revision;
    tutorAudio
      .playCue(visibleCue, muted, {
        onStart: () => {
          if (revisionRef.current === revAtStart) {
            setIsPlayingCue(true);
            setAudioStatusNote('');
          }
        },
        onEnd: () => {
          if (revisionRef.current === revAtStart) {
            setIsPlayingCue(false);
          }
        },
        onError: (reason) => {
          if (revisionRef.current === revAtStart) {
            setIsPlayingCue(false);
            setAudioStatusNote(reason);
          }
        },
      })
      .catch(() => {
        if (revisionRef.current === revAtStart) {
          setIsPlayingCue(false);
        }
      });

    return () => {
      tutorAudio.stop();
    };
  }, [state.screen, state.revision, visibleCue?.id, soundEnabled, muted]);

  const handleListenOrReplay = () => {
    if (!visibleCue) return;
    setMuted(false);
    setSoundEnabled(true);
    const revAtStart = state.revision;
    tutorAudio.playCue(visibleCue, false, {
      onStart: () => {
        if (revisionRef.current === revAtStart) {
          setIsPlayingCue(true);
          setAudioStatusNote('');
        }
      },
      onEnd: () => {
        if (revisionRef.current === revAtStart) setIsPlayingCue(false);
      },
      onError: (reason) => {
        if (revisionRef.current === revAtStart) {
          setIsPlayingCue(false);
          setAudioStatusNote(reason);
        }
      },
    });
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (nextMuted) {
      tutorAudio.stop();
      setIsPlayingCue(false);
    }
  };

  const handleCheckOpening = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateAnswer(openingInput, OPENING_QUESTION)) {
      setOpeningFeedback('');
      setState((prev) => ({
        ...prev,
        screen: 'explanation',
        openingAnswer: openingInput.trim(),
      }));
    } else {
      setShowSubBoxes(true);
      setOpeningFeedback(
        'Not quite 4. Try substituting 2 into each x box below, then check again.',
      );
      setState((prev) => ({ ...prev, openingSupportUsed: true }));
    }
  };

  const handleSubBoxCheck = () => {
    const a = Number(subBoxA.trim());
    const b = Number(subBoxB.trim());
    if (a === 2 && b === 2) {
      setOpeningInput('4');
      setOpeningFeedback('Each x is 2, so 2 + 2 = 4. Tap "Check my answer" to continue.');
    } else {
      setOpeningFeedback('Since x = 2, put 2 into both boxes.');
    }
  };

  const handleShowWorkedOpening = () => {
    setOpeningInput('4');
    setOpeningFeedback('Worked addition: x + x = 2 + 2 = 4.');
    setState((prev) => ({
      ...prev,
      openingSupportUsed: true,
      openingWorkedShown: true,
    }));
  };

  const handleToggleVoice = () => {
    if (voiceStatus === 'recording') {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      return;
    }
    setVoiceStatus('recording');
    stopVoiceRef.current = startLocalRecognition({
      onTranscript: (text) => setExplanationDraft(text),
      onStateChange: (status, msg) => {
        setVoiceStatus(status);
        setVoiceMessage(msg);
      },
    });
  };

  const handleInstallVoicePack = async () => {
    setVoiceStatus('processing');
    setVoiceMessage('Downloading on-device English speech pack…');
    const ok = await installLocalVoicePack();
    if (ok) {
      const check = await checkLocalVoiceSupport();
      setVoiceStatus(check.status);
      setVoiceMessage(check.message);
    } else {
      setVoiceStatus('unavailable');
      setVoiceMessage('Could not install speech pack. Type your explanation below.');
    }
  };

  const handleConfirmExplanation = (textToUse?: string) => {
    stopVoiceRef.current?.();
    stopVoiceRef.current = null;
    tutorAudio.stop();
    setShowWhy(false);
    setStepInput('');
    setStepFeedback('');
    setShowApplyHint(false);

    const finalExp = (textToUse ?? explanationDraft).trim();
    setExplanationDraft(finalExp);
    setState((prev) => confirmExplanation(prev, finalExp));
  };

  const handleChangeExplanation = () => {
    tutorAudio.stop();
    setIsPlayingCue(false);
    setShowWhy(false);
    setStepInput('');
    setStepFeedback('');
    setShowApplyHint(false);
    setState((prev) => ({
      ...prev,
      screen: 'explanation',
      revision: prev.revision + 1,
    }));
  };

  const goToCheckpoint = (nextStatePatch?: Partial<LessonState>) => {
    tutorAudio.stop();
    setIsPlayingCue(false);
    setState((prev) => {
      const merged = { ...prev, ...nextStatePatch };
      return {
        ...merged,
        screen: 'checkpoint',
        checkpointNotes: buildDefaultNotes(merged),
      };
    });
  };

  const handleSavePlace = async () => {
    setSaveError('');
    try {
      const record: SavedProgressRecord = {
        lessonVersion: '1.0.0',
        savedAt: new Date().toISOString(),
        route: state.route,
        hintUsed: state.hintUsed,
        notes: state.checkpointNotes,
        nextQuestionPrompt: state.nextQuestionPrompt,
        nextQuestionAnswer: state.nextQuestionAnswer,
      };
      const { code } = await saveProgressEncrypted(record, recoveryCode ?? undefined);
      setRecoveryCode(code);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save progress.');
    }
  };

  const handleFinishAndClear = () => {
    tutorAudio.stop();
    stopVoiceRef.current?.();
    stopVoiceRef.current = null;
    setState(createInitialState());
    setMuted(false);
    setSoundEnabled(false);
    setIsPlayingCue(false);
    setAudioStatusNote('');
    setShowWhy(false);
    setOpeningInput('');
    setOpeningFeedback('');
    setShowSubBoxes(false);
    setSubBoxA('');
    setSubBoxB('');
    setExplanationDraft('');
    setStepInput('');
    setStepFeedback('');
    setShowApplyHint(false);
    setRecoveryCode(null);
    setSaveError('');
    setResumeCodeInput('');
    setResumeError('');
    setUnlockedRecord(null);
    setResumeAnswerInput('');
    setResumeAnswerFeedback('');
    setShowResumeSupport(false);
  };

  const handleUnlockLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setResumeError('');
    try {
      const rec = await loadProgressEncrypted(resumeCodeInput);
      setUnlockedRecord(rec);
      setResumeAnswerInput('');
      setResumeAnswerFeedback('');
      setShowResumeSupport(false);
    } catch (err) {
      setUnlockedRecord(null);
      setResumeError(err instanceof Error ? err.message : 'Could not unlock lesson.');
    }
  };

  const handleDeleteSaved = () => {
    deleteSavedProgress();
    setUnlockedRecord(null);
    setResumeCodeInput('');
    setResumeError('Saved lesson deleted from this device.');
  };

  // Arithmetic values verified from lesson helpers
  const trayAdd2 = computeTrayCount('x_plus_x', 2);
  const trayMul2 = computeTrayCount('x_times_x', 2);
  const trayAdd3 = computeTrayCount('x_plus_x', 3);
  const trayMul3 = computeTrayCount('x_times_x', 3);
  const dblAt2 = computeTripleComparison(2);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__dot" aria-hidden="true" />
          <h1>Kampung Tuition</h1>
        </div>
        <span className="app-header__tag">Sec 1 Algebra · 10-Min Check</span>
      </header>

      <main className="app-main">
        {/* 1. OPENING SCREEN */}
        {state.screen === 'opening' && (
          <section className="card card--hero" aria-labelledby="opening-heading">
            <p className="eyebrow">Question 1</p>
            <h2 id="opening-heading" className="question-title">
              {OPENING_QUESTION.prompt}
            </h2>

            <form onSubmit={handleCheckOpening} className="stack-md">
              <label htmlFor="opening-answer" className="field-label">
                Your answer
              </label>
              <div className="input-row">
                <input
                  id="opening-answer"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className="text-input text-input--lg"
                  placeholder="Enter a number"
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                />
                <button type="submit" className="btn btn--primary">
                  Check my answer
                </button>
              </div>
            </form>

            {openingFeedback && (
              <p className="feedback-box" role="status">
                {openingFeedback}
              </p>
            )}

            {showSubBoxes && (
              <div className="support-panel">
                <p className="support-panel__title">Substitute x = 2 into each box:</p>
                <div className="sub-boxes">
                  <input
                    aria-label="First x value"
                    type="text"
                    inputMode="numeric"
                    className="text-input text-input--sm"
                    value={subBoxA}
                    onChange={(e) => setSubBoxA(e.target.value)}
                    placeholder="x"
                  />
                  <span className="math-op">+</span>
                  <input
                    aria-label="Second x value"
                    type="text"
                    inputMode="numeric"
                    className="text-input text-input--sm"
                    value={subBoxB}
                    onChange={(e) => setSubBoxB(e.target.value)}
                    placeholder="x"
                  />
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={handleSubBoxCheck}
                  >
                    Fill boxes
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleShowWorkedOpening}
                >
                  Show worked addition
                </button>
              </div>
            )}

            <div className="card-footer-actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setResumeError('');
                  setUnlockedRecord(null);
                  setState((prev) => ({ ...prev, screen: 'resume' }));
                }}
              >
                Resume a lesson
              </button>
              {!storageOk && (
                <span className="muted-note">
                  Browser storage is unavailable; this session works without saving.
                </span>
              )}
            </div>
          </section>
        )}

        {/* 2. EXPLANATION SCREEN */}
        {state.screen === 'explanation' && (
          <section className="card" aria-labelledby="explain-heading">
            <div className="context-pill">
              <span>{OPENING_QUESTION.prompt}</span>
              <strong>Your answer: {state.openingAnswer || '4'}</strong>
            </div>

            <h2 id="explain-heading" className="question-title">
              You got 4. How did you get four?
            </h2>
            <p className="helper-text">
              Tell us in your own words. Two students can both get 4 using different methods.
            </p>

            <div className="voice-bar" role="region" aria-label="Voice explanation">
              <span className={`status-pill status-pill--${voiceStatus}`}>
                {voiceStatus === 'recording'
                  ? 'Recording'
                  : voiceStatus === 'processing'
                    ? 'Processing'
                    : voiceStatus === 'ready'
                      ? 'Mic ready'
                      : voiceStatus === 'download-needed'
                        ? 'Pack needed'
                        : 'Mic unavailable'}
              </span>
              <span className="voice-bar__msg">{voiceMessage}</span>
              {voiceStatus === 'ready' || voiceStatus === 'recording' ? (
                <button
                  type="button"
                  className={`btn ${voiceStatus === 'recording' ? 'btn--danger' : 'btn--secondary'}`}
                  onClick={handleToggleVoice}
                >
                  {voiceStatus === 'recording' ? 'Stop recording' : 'Speak explanation'}
                </button>
              ) : null}
              {voiceStatus === 'download-needed' && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleInstallVoicePack}
                >
                  Install English pack
                </button>
              )}
            </div>

            <div className="stack-md">
              <label htmlFor="explanation-box" className="field-label">
                Your explanation (editable)
              </label>
              <textarea
                id="explanation-box"
                rows={3}
                className="text-area"
                placeholder='For example: "I doubled it", "I squared it", or "I guessed"'
                value={explanationDraft}
                onChange={(e) => setExplanationDraft(e.target.value)}
              />
              <div className="action-row">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => handleConfirmExplanation()}
                >
                  Use this explanation
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() =>
                    setState((prev) => ({ ...prev, screen: 'opening' }))
                  }
                >
                  Back
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 3. TEACHING SCREEN */}
        {state.screen === 'teaching' && state.route && (
          <section className="card card--teaching" aria-labelledby="teaching-heading">
            <div className="teaching-topbar">
              <div className="audio-controls" role="group" aria-label="Tutor audio controls">
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={handleListenOrReplay}
                >
                  {soundEnabled && !muted ? 'Replay' : 'Listen'}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={handleListenOrReplay}
                >
                  Replay
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleToggleMute}
                  aria-pressed={muted}
                >
                  {muted ? 'Unmute' : 'Mute'}
                </button>
              </div>

              <div className="meta-controls">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setShowWhy((v) => !v)}
                  aria-expanded={showWhy}
                >
                  Why this question?
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleChangeExplanation}
                >
                  Change my explanation
                </button>
              </div>
            </div>

            {showWhy && (
              <div className="why-drawer" role="region" aria-label="Why this question">
                <p>
                  <strong>Your explanation:</strong> “{state.explanationText || '(empty)'}”
                </p>
                <p>{state.routeReasonSummary}</p>
              </div>
            )}

            {visibleCue && (
              <div className="caption-bar" role="status" aria-live="polite">
                <span className="caption-bar__speaker">
                  {isPlayingCue ? 'Tutor speaking:' : 'Tutor caption:'}
                </span>{' '}
                <span>{visibleCue.caption}</span>
                {audioStatusNote && <p className="muted-note">{audioStatusNote}</p>}
              </div>
            )}

            {/* ROUTE A: SQUARING */}
            {state.route === 'squaring' && (
              <div className="stack-lg">
                {state.squaringStep === 'start' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      At x = 2, both x + x and x × x give 4.
                    </h2>
                    <div className="action-row">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            squaringStep: 'predict-add',
                            activeCueId: getCueIdForState({
                              ...prev,
                              squaringStep: 'predict-add',
                            }),
                          }))
                        }
                      >
                        See what happens at x = 3
                      </button>
                    </div>
                  </>
                )}

                {state.squaringStep === 'predict-add' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      {SQUARING_QUESTIONS.predictAddAt3.prompt}
                    </h2>
                    <form
                      className="predict-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (validateAnswer(stepInput, SQUARING_QUESTIONS.predictAddAt3)) {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({ ...prev, squaringStep: 'reveal-add' }));
                        } else {
                          setStepFeedback('Count 2 rows of 3 pieces, or tap "Show me".');
                        }
                      }}
                    >
                      <input
                        aria-label="Prediction for x + x at x = 3"
                        type="text"
                        inputMode="numeric"
                        className="text-input text-input--md"
                        placeholder="Predict x + x"
                        value={stepInput}
                        onChange={(e) => setStepInput(e.target.value)}
                      />
                      <button type="submit" className="btn btn--primary">
                        Check prediction
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({
                            ...prev,
                            hintUsed: true,
                            squaringStep: 'reveal-add',
                          }));
                        }}
                      >
                        Show me
                      </button>
                    </form>
                    {stepFeedback && <p className="feedback-box">{stepFeedback}</p>}
                  </>
                )}

                {state.squaringStep === 'reveal-add' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      x + x at x = 3 is 2 rows of 3: 3 + 3 = 6
                    </h2>
                    <div className="action-row">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() =>
                          setState((prev) => ({ ...prev, squaringStep: 'predict-mul' }))
                        }
                      >
                        Predict the second tray
                      </button>
                    </div>
                  </>
                )}

                {state.squaringStep === 'predict-mul' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      {SQUARING_QUESTIONS.predictMulAt3.prompt}
                    </h2>
                    <form
                      className="predict-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (validateAnswer(stepInput, SQUARING_QUESTIONS.predictMulAt3)) {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({ ...prev, squaringStep: 'compare' }));
                        } else {
                          setStepFeedback('Think of 3 rows with 3 pieces in each, or tap "Show me".');
                        }
                      }}
                    >
                      <input
                        aria-label="Prediction for x × x at x = 3"
                        type="text"
                        inputMode="numeric"
                        className="text-input text-input--md"
                        placeholder="Predict x × x"
                        value={stepInput}
                        onChange={(e) => setStepInput(e.target.value)}
                      />
                      <button type="submit" className="btn btn--primary">
                        Check prediction
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({
                            ...prev,
                            hintUsed: true,
                            squaringStep: 'compare',
                          }));
                        }}
                      >
                        Show me
                      </button>
                    </form>
                    {stepFeedback && <p className="feedback-box">{stepFeedback}</p>}
                  </>
                )}

                {state.squaringStep === 'compare' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      First tray: 6. Second tray: 9. What changed was the number of rows.
                    </h2>
                    <div className="action-row">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({ ...prev, squaringStep: 'apply' }));
                        }}
                      >
                        Try one on your own
                      </button>
                    </div>
                  </>
                )}

                {state.squaringStep === 'apply' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      {SQUARING_QUESTIONS.applyAddAt4.prompt}
                    </h2>
                    <form
                      className="predict-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (validateAnswer(stepInput, SQUARING_QUESTIONS.applyAddAt4)) {
                          setStepFeedback('');
                          goToCheckpoint();
                        } else {
                          setStepFeedback('Try adding 4 + 4, or use the grouping hint.');
                        }
                      }}
                    >
                      <input
                        aria-label="Answer for x + x at x = 4"
                        type="text"
                        inputMode="numeric"
                        className="text-input text-input--md"
                        placeholder="Enter answer"
                        value={stepInput}
                        onChange={(e) => setStepInput(e.target.value)}
                      />
                      <button type="submit" className="btn btn--primary">
                        Check answer
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => {
                          setShowApplyHint(true);
                          setState((prev) => ({ ...prev, hintUsed: true }));
                        }}
                      >
                        Grouping hint
                      </button>
                    </form>
                    {showApplyHint && (
                      <p className="feedback-box">{SQUARING_QUESTIONS.applyAddAt4.hintText}</p>
                    )}
                    {stepFeedback && <p className="feedback-box">{stepFeedback}</p>}
                  </>
                )}

                {/* Trays grid — stacked on phone, side-by-side on projector */}
                {state.squaringStep !== 'apply' && (
                  <div className="trays-grid">
                    <KuehTray
                      title="x + x"
                      subtitle={
                        isPredictionRevealed(state, 'sq-add-3')
                          ? 'At x = 3 (2 rows of 3)'
                          : 'Frozen at x = 2'
                      }
                      variant="addition"
                      rows={
                        isPredictionRevealed(state, 'sq-add-3') ? trayAdd3.rows : trayAdd2.rows
                      }
                      cols={
                        isPredictionRevealed(state, 'sq-add-3') ? trayAdd3.cols : trayAdd2.cols
                      }
                      equationLabel={
                        isPredictionRevealed(state, 'sq-add-3') ? '3 + 3 = 6' : '2 + 2 = 4'
                      }
                      highlightRowsSequentially={state.squaringStep === 'reveal-add'}
                      ariaDescription={
                        isPredictionRevealed(state, 'sq-add-3')
                          ? 'Tray x plus x at x equals 3 showing 2 rows of 3 pieces totalling 6'
                          : 'Tray x plus x frozen at x equals 2 showing 2 rows of 2 pieces totalling 4'
                      }
                    />

                    <KuehTray
                      title="x × x"
                      subtitle={
                        isPredictionRevealed(state, 'sq-mul-3')
                          ? 'At x = 3 (3 rows of 3)'
                          : 'Frozen at x = 2'
                      }
                      variant="multiplication"
                      rows={
                        isPredictionRevealed(state, 'sq-mul-3') ? trayMul3.rows : trayMul2.rows
                      }
                      cols={
                        isPredictionRevealed(state, 'sq-mul-3') ? trayMul3.cols : trayMul2.cols
                      }
                      equationLabel={
                        isPredictionRevealed(state, 'sq-mul-3') ? '3 × 3 = 9' : '2 × 2 = 4'
                      }
                      waitingMessage={
                        state.squaringStep === 'reveal-add' || state.squaringStep === 'predict-mul'
                          ? 'Waiting for your prediction at x = 3'
                          : undefined
                      }
                      highlightRowsSequentially={state.squaringStep === 'compare'}
                      ariaDescription={
                        isPredictionRevealed(state, 'sq-mul-3')
                          ? 'Tray x times x at x equals 3 showing 3 rows of 3 pieces totalling 9'
                          : 'Tray x times x frozen at x equals 2 showing 2 rows of 2 pieces totalling 4'
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {/* ROUTE B: DOUBLING */}
            {state.route === 'doubling' && (
              <div className="stack-lg">
                {state.doublingStep === 'predict' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      {DOUBLING_QUESTIONS.identityChoice.prompt}
                    </h2>
                    <div className="choice-row">
                      <button
                        type="button"
                        className={`btn btn--choice ${
                          state.doublingChoice === '3y' ? 'btn--primary' : 'btn--secondary'
                        }`}
                        onClick={() =>
                          setState((prev) => ({ ...prev, doublingChoice: '3y' }))
                        }
                      >
                        3y
                      </button>
                      <button
                        type="button"
                        className={`btn btn--choice ${
                          state.doublingChoice === 'y3' ? 'btn--primary' : 'btn--secondary'
                        }`}
                        onClick={() =>
                          setState((prev) => ({ ...prev, doublingChoice: 'y3' }))
                        }
                      >
                        y³
                      </button>
                    </div>

                    <form
                      className="predict-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!state.doublingChoice) {
                          setStepFeedback('Choose 3y or y³ first.');
                          return;
                        }
                        if (validateAnswer(stepInput, DOUBLING_QUESTIONS.testYAt2)) {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({ ...prev, doublingStep: 'reveal' }));
                        } else {
                          setStepFeedback('Try adding 2 + 2 + 2 when y = 2.');
                        }
                      }}
                    >
                      <input
                        aria-label="Test y + y + y at y = 2"
                        type="text"
                        inputMode="numeric"
                        className="text-input text-input--md"
                        placeholder="At y = 2, y + y + y ="
                        value={stepInput}
                        onChange={(e) => setStepInput(e.target.value)}
                      />
                      <button type="submit" className="btn btn--primary">
                        Check y = 2
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({
                            ...prev,
                            hintUsed: true,
                            doublingStep: 'reveal',
                          }));
                        }}
                      >
                        Show visual
                      </button>
                    </form>
                    {stepFeedback && <p className="feedback-box">{stepFeedback}</p>}
                  </>
                )}

                {state.doublingStep === 'reveal' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      3y means three copies of y added together
                    </h2>
                    <div className="trays-grid">
                      <KuehTray
                        title="y + y + y = 3y"
                        subtitle="Three groups of 2 at y = 2"
                        variant="addition"
                        rows={3}
                        cols={2}
                        equationLabel={`2 + 2 + 2 = ${dblAt2.threeY}`}
                        highlightRowsSequentially
                        ariaDescription="Three rows of 2 pieces totalling 6"
                      />
                      <section className="kueh-tray kueh-tray--multiplication">
                        <header className="kueh-tray__header">
                          <div>
                            <h3 className="kueh-tray__title">y³ (y cubed)</h3>
                            <p className="kueh-tray__subtitle">2 × 2 × 2 at y = 2</p>
                          </div>
                          <span className="kueh-tray__badge">{`2³ = ${dblAt2.yCubed}`}</span>
                        </header>
                        <p className="identity-note">
                          At y = 2, <strong>y + y + y = 6</strong> while <strong>y³ = 8</strong>.
                          One counterexample disproves y + y + y = y³. (A single number check
                          alone does not prove 3y for every y; 3y holds because 3y means three
                          copies of y added together.)
                        </p>
                      </section>
                    </div>
                    <div className="action-row">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          setStepInput('');
                          setStepFeedback('');
                          setState((prev) => ({ ...prev, doublingStep: 'apply' }));
                        }}
                      >
                        Try a fresh question
                      </button>
                    </div>
                  </>
                )}

                {state.doublingStep === 'apply' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      {DOUBLING_QUESTIONS.applyTripleA4.prompt}
                    </h2>
                    <form
                      className="predict-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (validateAnswer(stepInput, DOUBLING_QUESTIONS.applyTripleA4)) {
                          setStepFeedback('');
                          goToCheckpoint();
                        } else {
                          setStepFeedback('Try adding three copies of 4: 4 + 4 + 4.');
                        }
                      }}
                    >
                      <input
                        aria-label="Answer for a + a + a at a = 4"
                        type="text"
                        inputMode="numeric"
                        className="text-input text-input--md"
                        placeholder="Enter answer"
                        value={stepInput}
                        onChange={(e) => setStepInput(e.target.value)}
                      />
                      <button type="submit" className="btn btn--primary">
                        Check answer
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => {
                          setShowApplyHint(true);
                          setState((prev) => ({ ...prev, hintUsed: true }));
                        }}
                      >
                        Show hint
                      </button>
                    </form>
                    {showApplyHint && (
                      <p className="feedback-box">{DOUBLING_QUESTIONS.applyTripleA4.hintText}</p>
                    )}
                    {stepFeedback && <p className="feedback-box">{stepFeedback}</p>}
                  </>
                )}
              </div>
            )}

            {/* ROUTE C: EXPLICIT GUESS */}
            {state.route === 'guess' && (
              <div className="stack-lg">
                {state.guessStep === 'slots-2' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      {GUESS_QUESTIONS.combineAt2.prompt}
                    </h2>
                    <div className="trays-grid">
                      <section className="kueh-tray kueh-tray--addition">
                        <header className="kueh-tray__header">
                          <h3 className="kueh-tray__title">First slot: x</h3>
                          <span className="kueh-tray__badge">{state.guessSlotA} pieces</span>
                        </header>
                        <div className="kueh-row__pieces">
                          {Array.from({ length: state.guessSlotA }).map((_, i) => (
                            <img
                              key={i}
                              src="/images/pandan-kueh.png"
                              alt=""
                              className="kueh-piece"
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() =>
                            setState((prev) => ({
                              ...prev,
                              guessSlotA: Math.min(4, prev.guessSlotA + 1),
                            }))
                          }
                        >
                          + Add piece to first x
                        </button>
                      </section>

                      <section className="kueh-tray kueh-tray--addition">
                        <header className="kueh-tray__header">
                          <h3 className="kueh-tray__title">Second slot: x</h3>
                          <span className="kueh-tray__badge">{state.guessSlotB} pieces</span>
                        </header>
                        <div className="kueh-row__pieces">
                          {Array.from({ length: state.guessSlotB }).map((_, i) => (
                            <img
                              key={i}
                              src="/images/pandan-kueh.png"
                              alt=""
                              className="kueh-piece"
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() =>
                            setState((prev) => ({
                              ...prev,
                              guessSlotB: Math.min(4, prev.guessSlotB + 1),
                            }))
                          }
                        >
                          + Add piece to second x
                        </button>
                      </section>
                    </div>

                    <div className="action-row">
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={state.guessSlotA !== 2 || state.guessSlotB !== 2}
                        onClick={() =>
                          setState((prev) => ({ ...prev, guessStep: 'apply-3' }))
                        }
                      >
                        Combine: 2 + 2 = 4 → Try x = 3
                      </button>
                    </div>
                  </>
                )}

                {state.guessStep === 'apply-3' && (
                  <>
                    <h2 id="teaching-heading" className="question-title">
                      {GUESS_QUESTIONS.tryAt3.prompt}
                    </h2>
                    <KuehTray
                      title="x + x at x = 3"
                      subtitle="Two slots with 3 pieces each"
                      variant="addition"
                      rows={2}
                      cols={3}
                      ariaDescription="Two rows of 3 pieces"
                    />
                    <form
                      className="predict-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (validateAnswer(stepInput, GUESS_QUESTIONS.tryAt3)) {
                          setStepFeedback('');
                          goToCheckpoint();
                        } else {
                          setStepFeedback('Count 3 pieces in the first slot plus 3 in the second.');
                        }
                      }}
                    >
                      <input
                        aria-label="Answer for x + x at x = 3"
                        type="text"
                        inputMode="numeric"
                        className="text-input text-input--md"
                        placeholder="Enter total"
                        value={stepInput}
                        onChange={(e) => setStepInput(e.target.value)}
                      />
                      <button type="submit" className="btn btn--primary">
                        Check answer
                      </button>
                    </form>
                    {stepFeedback && <p className="feedback-box">{stepFeedback}</p>}
                  </>
                )}
              </div>
            )}

            {/* ROUTE D: UNCLEAR OR CONFLICTING */}
            {state.route === 'unclear' && (
              <div className="stack-lg">
                <h2 id="teaching-heading" className="question-title">
                  Did you add x to itself, multiply x by itself, or try something else?
                </h2>
                <p className="helper-text">
                  Pick the one that matches what you meant, or edit your explanation.
                </p>
                <div className="choice-column">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => handleConfirmExplanation('I added x to itself')}
                  >
                    I added x to itself (2 + 2)
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => handleConfirmExplanation('I multiplied x by itself')}
                  >
                    I multiplied x by itself (2 × 2)
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => handleConfirmExplanation('I guessed')}
                  >
                    I guessed
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4. CHECKPOINT & RETURN SCREEN */}
        {state.screen === 'checkpoint' && (
          <section className="card" aria-labelledby="checkpoint-heading">
            <p className="eyebrow">Lesson checkpoint</p>
            <h2 id="checkpoint-heading" className="question-title">
              Review your notes before leaving
            </h2>
            <p className="helper-text">
              One correct answer is evidence from this attempt only. Edit your notes below if
              you would like to save them for next time.
            </p>

            <div className="stack-md">
              <label className="field-label" htmlFor="note-tried">
                What I tried
              </label>
              <textarea
                id="note-tried"
                rows={2}
                className="text-area"
                value={state.checkpointNotes.whatITried}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    checkpointNotes: {
                      ...prev.checkpointNotes,
                      whatITried: e.target.value,
                    },
                  }))
                }
              />

              <label className="field-label" htmlFor="note-helped">
                What helped
              </label>
              <textarea
                id="note-helped"
                rows={2}
                className="text-area"
                value={state.checkpointNotes.whatHelped}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    checkpointNotes: {
                      ...prev.checkpointNotes,
                      whatHelped: e.target.value,
                    },
                  }))
                }
              />

              <label className="field-label" htmlFor="note-next">
                Next time
              </label>
              <textarea
                id="note-next"
                rows={2}
                className="text-area"
                value={state.checkpointNotes.nextTime}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    checkpointNotes: {
                      ...prev.checkpointNotes,
                      nextTime: e.target.value,
                    },
                  }))
                }
              />

              <p className="context-pill">
                <span>Hint used in this session:</span>
                <strong>{state.hintUsed ? 'Yes' : 'No'}</strong>
              </p>
            </div>

            {recoveryCode && (
              <div className="recovery-box" role="status">
                <p>
                  <strong>Saved on this device.</strong> Keep this recovery code privately to
                  resume next time:
                </p>
                <p className="recovery-code">{recoveryCode}</p>
                <p className="muted-note">
                  Losing this code or clearing browser data removes access to your saved lesson.
                </p>
              </div>
            )}

            {saveError && <p className="feedback-box">{saveError}</p>}

            <div className="action-row">
              {storageOk && (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={handleSavePlace}
                >
                  Save my place
                </button>
              )}
              <button
                type="button"
                className="btn btn--secondary"
                onClick={handleFinishAndClear}
              >
                Finish and clear this screen
              </button>
            </div>
          </section>
        )}

        {/* 5. RESUME SCREEN */}
        {state.screen === 'resume' && (
          <section className="card" aria-labelledby="resume-heading">
            <h2 id="resume-heading" className="question-title">
              Resume a saved lesson
            </h2>

            {!unlockedRecord ? (
              <form onSubmit={handleUnlockLesson} className="stack-md">
                <p className="helper-text">
                  {hasSavedProgress()
                    ? 'Enter your private recovery code to unlock your notes on this device.'
                    : 'No saved lesson was found on this device.'}
                </p>
                <label htmlFor="recovery-code-input" className="field-label">
                  Recovery code
                </label>
                <input
                  id="recovery-code-input"
                  type="text"
                  autoComplete="off"
                  className="text-input text-input--lg"
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  value={resumeCodeInput}
                  onChange={(e) => setResumeCodeInput(e.target.value)}
                />
                <div className="action-row">
                  <button type="submit" className="btn btn--primary">
                    Unlock my lesson
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() =>
                      setState((prev) => ({ ...prev, screen: 'opening' }))
                    }
                  >
                    Back
                  </button>
                </div>
                {resumeError && <p className="feedback-box">{resumeError}</p>}
              </form>
            ) : (
              <div className="stack-lg">
                <div className="why-drawer">
                  <p>
                    <strong>What I tried:</strong> {unlockedRecord.notes.whatITried}
                  </p>
                  <p>
                    <strong>What helped:</strong> {unlockedRecord.notes.whatHelped}
                  </p>
                  <p>
                    <strong>Next time:</strong> {unlockedRecord.notes.nextTime}
                  </p>
                  <p className="muted-note">
                    Hint used last time: {unlockedRecord.hintUsed ? 'Yes' : 'No'}
                  </p>
                </div>

                <div className="stack-md">
                  <h3 className="question-title">{unlockedRecord.nextQuestionPrompt}</h3>
                  <form
                    className="predict-bar"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = Number(resumeAnswerInput.trim());
                      if (
                        resumeAnswerInput.trim() !== '' &&
                        val === unlockedRecord.nextQuestionAnswer
                      ) {
                        setResumeAnswerFeedback(
                          `Spot on — ${unlockedRecord.nextQuestionAnswer} is right.`,
                        );
                      } else {
                        setResumeAnswerFeedback(
                          'Not yet. Tap "Show support" if you want a reminder.',
                        );
                      }
                    }}
                  >
                    <input
                      aria-label="Fresh question answer"
                      type="text"
                      inputMode="numeric"
                      className="text-input text-input--md"
                      placeholder="Enter answer"
                      value={resumeAnswerInput}
                      onChange={(e) => setResumeAnswerInput(e.target.value)}
                    />
                    <button type="submit" className="btn btn--primary">
                      Check answer
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={() => setShowResumeSupport((v) => !v)}
                    >
                      Show support
                    </button>
                  </form>
                  {showResumeSupport && (
                    <p className="feedback-box">
                      Write out each copy of the variable and add them together.
                    </p>
                  )}
                  {resumeAnswerFeedback && (
                    <p className="feedback-box">{resumeAnswerFeedback}</p>
                  )}
                </div>

                <div className="action-row">
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={handleDeleteSaved}
                  >
                    Delete my saved lesson
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={handleFinishAndClear}
                  >
                    Finish and clear this screen
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
