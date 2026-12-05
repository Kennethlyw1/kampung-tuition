import { useCallback, useEffect, useRef, useState } from 'react';
import { ExaminerSoundCheck } from './components/ExaminerSoundCheck';
import { ExaminerStage } from './components/ExaminerStage';
import { StimulusClipPlayer } from './components/StimulusClipPlayer';
import { EN_STRINGS, ZH_STRINGS, type OralLanguage } from './data/oralPractice';
import {
  PRACTICE_TOPICS,
  classifyTopicResponse,
  drawPracticeTopic,
  generateTopicFeedback,
  parsePracticeTopic,
  type PracticeTopicId,
  type TopicFollowUp,
} from './data/practiceTopics';
import { getCoachingFocus, readDemoProfile, saveFeedbackSummary, type FeedbackSummary } from './lib/feedbackHistory';
import { getSpokenRepeatTarget } from './lib/oralRepeat';
import {
  ENGLISH_EXAMINER_INTRO,
  MANDARIN_READING_INTRO,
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

function ArrowRightIcon() {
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
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </svg>
  );
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ExamProgress({ stage, lang }: { stage: OralStage; lang: OralLanguage }) {
  const steps = lang === 'zh'
    ? [
        { stage: 'zh_reading', label: '朗读短文' },
        { stage: 'zh_conv_1', label: '会话' },
        { stage: 'zh_conv_2', label: '追问' },
      ]
    : [
        { stage: 'en_prep', label: 'Preparation' },
        { stage: 'en_planned', label: 'Planned response' },
        { stage: 'en_interaction', label: 'Spoken interaction' },
      ];

  return (
    <ol className="oral-progress" aria-label={lang === 'zh' ? '口试进度' : 'Exam progress'}>
      {steps.map((step) => (
        <li key={step.stage} aria-current={stage === step.stage ? 'step' : undefined}>
          {step.label}
        </li>
      ))}
    </ol>
  );
}

function getInitialTopicState(): { id: PracticeTopicId; pinned: boolean } {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('topic');
    const parsed = parsePracticeTopic(param);
    if (parsed) {
      return { id: parsed, pinned: true };
    }
  }
  return { id: drawPracticeTopic(null), pinned: false };
}

function stopMediaStreamTracks(stream: MediaStream | null | undefined): void {
  if (!stream || typeof stream.getTracks !== 'function') return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore track cleanup errors
    }
  }
}

function classifyMicPermissionError(
  err: unknown,
): 'denied' | 'not-found' | 'in-use' | 'unavailable' {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';
  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError'
  ) {
    return 'denied';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'not-found';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'in-use';
  }
  return 'unavailable';
}

export function OralPracticeApp() {
  const [initialTopic] = useState(getInitialTopicState);
  const [topicId, setTopicId] = useState<PracticeTopicId>(initialTopic.id);
  const [isTopicPinned, setIsTopicPinned] = useState<boolean>(initialTopic.pinned);
  const [keyboardMode] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'keyboard',
  );
  const [initialLanguage] = useState<OralLanguage | null>(() => {
    if (typeof window === 'undefined') return null;
    const selectedLanguage = new URLSearchParams(window.location.search).get('lang');
    return selectedLanguage === 'en' || selectedLanguage === 'zh' ? selectedLanguage : null;
  });

  const [lang, setLang] = useState<OralLanguage | null>(initialLanguage);
  const [entryLanguage, setEntryLanguage] = useState<OralLanguage>('en');
  const [stage, setStage] = useState<OralStage>(() => {
    if (initialLanguage === 'en') return 'en_prep';
    if (initialLanguage === 'zh') return 'zh_reading';
    return 'entry';
  });
  const [pendingSwitchLang, setPendingSwitchLang] = useState<OralLanguage | null>(null);

  // Prep timer (English)
  const [prepDurationSec, setPrepDurationSec] = useState<number>(0);
  const [prepRemainingSec, setPrepRemainingSec] = useState<number>(0);

  // Mandarin reading aloud
  const [readingDraft, setReadingDraft] = useState('');

  // Conversation / Spoken Interaction state (transient, on-device only)
  const [firstAnswer, setFirstAnswer] = useState('');
  const [firstDraft, setFirstDraft] = useState('');
  const [editingFirstFromLaterStage, setEditingFirstFromLaterStage] = useState(false);

  const [classification, setClassification] = useState<TopicFollowUp | null>(null);
  const [followUpAnswer, setFollowUpAnswer] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState('');

  // UI input mode & validation
  const [inputError, setInputError] = useState('');

  // Voice & Audio state
  const [muted, setMuted] = useState(false);
  const [voiceExamStarted, setVoiceExamStarted] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 839px)').matches
      : false,
  );
  const [requestingMicPermission, setRequestingMicPermission] = useState(false);
  const [micPermissionError, setMicPermissionError] = useState('');
  const [voiceCap, setVoiceCap] = useState<OralVoiceCapability>('checking');
  const [matchedLocale, setMatchedLocale] = useState<string | null>(null);
  const [downloadableLocale, setDownloadableLocale] = useState<string | null>(null);
  const [canInstallPack, setCanInstallPack] = useState(false);
  const [installingPack, setInstallingPack] = useState(false);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState('');
  const [ttsStatusMsg, setTtsStatusMsg] = useState('');
  const [tutorPlaybackActive, setTutorPlaybackActive] = useState(false);
  const [tutorAudio, setTutorAudio] = useState<HTMLAudioElement | null>(null);
  const [tutorCaptionOverride, setTutorCaptionOverride] = useState<string | null>(null);
  const [turnState, setTurnState] = useState<TurnActivityState>('idle');

  const [speechCtrl] = useState(() => new OralSpeechController());
  const sessionEpochRef = useRef(0);
  const voiceCheckEpochRef = useRef(0);
  const activeLanguageRef = useRef<OralLanguage | null>(initialLanguage);
  const activeTopicRef = useRef<PracticeTopicId>(initialTopic.id);
  const installInterruptedByHideRef = useRef(false);
  const installingPackRef = useRef(false);
  const requestingMicPermissionRef = useRef(false);
  const mutedRef = useRef(false);
  const readingPassageRef = useRef<HTMLDivElement>(null);
  const firstQuestionRef = useRef('');
  const [initialDemoProfile] = useState(readDemoProfile);
  const sessionProfileRef = useRef(initialDemoProfile);
  const sessionSummaryRef = useRef<Pick<FeedbackSummary, 'id' | 'completedAt'> | null>(null);
  const playTutorPromptRef = useRef<
    ((spokenText: string, targetLang: OralLanguage, onVoiceAnswer?: (text: string) => void, resumePrompt?: string) => Promise<void>) | null
  >(null);

  const activeStrings = lang === 'zh' ? ZH_STRINGS : EN_STRINGS;
  const activeTopic = PRACTICE_TOPICS[topicId];
  const displayLang: OralLanguage = lang ?? entryLanguage;
  const entryMandarin = entryLanguage === 'zh';
  const englishOpeningPrompt = `${ENGLISH_EXAMINER_INTRO} ${activeTopic.question.en}`;
  const followUpPrompt = classification
    ? `${classification.acknowledgement} ${classification.followUpQuestion}`
    : '';
  const feedback = stage === 'feedback' && lang && classification
    ? generateTopicFeedback(topicId, classification.route, firstAnswer, followUpAnswer, lang)
    : null;
  const coachingFocus = classification ? getCoachingFocus(classification.route) : null;
  const recognitionBusy = turnState === 'listening' || turnState === 'processing';
  const readingPassageTurnActive =
    stage === 'zh_reading' &&
    lang === 'zh' &&
    voiceExamStarted &&
    !keyboardMode &&
    isMobileViewport &&
    recognitionBusy;

  useEffect(() => {
    const profile = sessionProfileRef.current;
    if (stage !== 'feedback' || !profile || !lang || !coachingFocus || !globalThis.crypto?.randomUUID) return;
    sessionSummaryRef.current ??= {
      id: crypto.randomUUID(),
      completedAt: new Date().toISOString(),
    };
    saveFeedbackSummary(profile, {
      ...sessionSummaryRef.current,
      language: lang,
      topicId,
      focus: coachingFocus,
    });
  }, [stage, lang, topicId, coachingFocus]);

  const stopTutorPlayback = useCallback(() => {
    speechCtrl.cancelAll();
    setTutorAudio(null);
    setTutorCaptionOverride(null);
    setTutorPlaybackActive(false);
    setTurnState('idle');
  }, [speechCtrl]);

  const setMicRequesting = useCallback((requesting: boolean) => {
    requestingMicPermissionRef.current = requesting;
    setRequestingMicPermission(requesting);
  }, []);

  const cancelActiveTurn = useCallback(() => {
    sessionEpochRef.current += 1;
    setMicRequesting(false);
    stopTutorPlayback();
  }, [setMicRequesting, stopTutorPlayback]);

  const setPackInstalling = useCallback((installing: boolean) => {
    installingPackRef.current = installing;
    setInstallingPack(installing);
  }, []);

  const runVoiceProbe = useCallback((targetLang: OralLanguage) => {
    const epoch = ++voiceCheckEpochRef.current;
    setVoiceCap('checking');
    setMatchedLocale(null);
    setDownloadableLocale(null);
    setCanInstallPack(false);
    setPackInstalling(false);
    setMicPermissionError('');
    setVoiceStatusMsg('');
    probeLocalRecognition(targetLang).then((res) => {
      if (epoch !== voiceCheckEpochRef.current) return;
      setVoiceCap(res.status);
      setMatchedLocale(res.matchedLocale);
      setDownloadableLocale(res.downloadableLocale ?? null);
      setCanInstallPack(Boolean(res.canInstall));
      setVoiceStatusMsg(res.status === 'ready' ? '' : res.message);
    });
  }, [setPackInstalling]);

  useEffect(() => {
    if (initialLanguage && !keyboardMode) runVoiceProbe(initialLanguage);
  }, [initialLanguage, keyboardMode, runVoiceProbe]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 839px)');
    const onChange = (event: MediaQueryListEvent) => setIsMobileViewport(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (readingPassageTurnActive) {
      readingPassageRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [readingPassageTurnActive]);

  // Cancel all speech/audio (including processing) on unmount, route change, or tab hide;
  // clear stuck install UI and reprobe on return if install was interrupted by a hidden tab.
  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden) {
        if (installingPackRef.current) {
          voiceCheckEpochRef.current += 1;
          installInterruptedByHideRef.current = true;
          setPackInstalling(false);
        }
        cancelActiveTurn();
      } else if (installInterruptedByHideRef.current && activeLanguageRef.current) {
        installInterruptedByHideRef.current = false;
        runVoiceProbe(activeLanguageRef.current);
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
      voiceCheckEpochRef.current += 1;
      requestingMicPermissionRef.current = false;
      speechCtrl.cancelAll();
    };
  }, [cancelActiveTurn, runVoiceProbe, setPackInstalling, speechCtrl]);

  // English preparation countdown
  useEffect(() => {
    if (stage !== 'en_prep' || prepDurationSec === 0) return;
    setPrepRemainingSec(prepDurationSec);
    const id = window.setInterval(() => {
      setPrepRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, prepDurationSec]);

  const startMicForCurrentTurn = useCallback(
    (promptText: string, onVoiceAnswer: (text: string) => void) => {
      if (keyboardMode || voiceCap !== 'ready' || !lang || !matchedLocale) return;
      const epoch = sessionEpochRef.current;
      const listenLang = lang;
      const listenTopic = activeTopicRef.current;
      let hasFinalTranscript = false;
      setInputError('');
      setVoiceStatusMsg('');
      speechCtrl.startListening({
        lang: listenLang,
        locale: matchedLocale,
        onTranscript: (text, isFinal) => {
          if (epoch !== sessionEpochRef.current) return;
          if (isFinal && text.trim()) hasFinalTranscript = true;
        },
        onComplete: (text: string) => {
          if (
            epoch !== sessionEpochRef.current ||
            activeLanguageRef.current !== listenLang ||
            activeTopicRef.current !== listenTopic ||
            document.hidden ||
            !text.trim()
          ) {
            return;
          }
          const repeatTarget = getSpokenRepeatTarget(text, listenLang);
          if (repeatTarget) {
            if (mutedRef.current || !promptText.trim()) {
              setTurnState('idle');
              return;
            }
            const repeatedText = repeatTarget === 'earlier' && firstQuestionRef.current
              ? firstQuestionRef.current
              : promptText;
            void playTutorPromptRef.current?.(repeatedText, listenLang, onVoiceAnswer, promptText);
            return;
          }
          onVoiceAnswer(text);
        },
        onStateChange: (nextState) => {
          if (epoch !== sessionEpochRef.current) return;
          if (nextState === 'review' && !hasFinalTranscript) {
            setVoiceStatusMsg(activeStrings.voiceCaptureFailed);
            setTurnState('idle');
            return;
          }
          setTurnState(nextState);
        },
        onError: (kind) => {
          if (epoch !== sessionEpochRef.current) return;
          setTurnState('idle');
          if (kind === 'denied') {
            setVoiceCap('denied');
          } else {
            setVoiceStatusMsg(
              kind === 'no-speech' ? activeStrings.voiceNoSpeech : activeStrings.voiceCaptureFailed,
            );
          }
        },
      });
    },
    [activeStrings, keyboardMode, lang, matchedLocale, speechCtrl, voiceCap],
  );

  const playTutorPrompt = useCallback(
    async (
      spokenText: string,
      targetLang: OralLanguage,
      onVoiceAnswer?: (text: string) => void,
      resumePrompt = spokenText,
    ) => {
      const epoch = sessionEpochRef.current;
      const startLang = targetLang;
      const startTopic = activeTopicRef.current;
      if (muted) {
        setTurnState('idle');
        return;
      }
      setTtsStatusMsg('');
      setTutorAudio(null);
      setTutorCaptionOverride(resumePrompt === spokenText ? null : spokenText);
      setTutorPlaybackActive(true);
      setTurnState('idle');
      const playback = speechCtrl.speakLocal(spokenText, targetLang, muted, {
        onBundledAudio: (audio) => {
          if (epoch === sessionEpochRef.current) setTutorAudio(audio);
        },
        onStart: () => {
          if (epoch !== sessionEpochRef.current) return;
          setTurnState('speaking');
        },
        onUnavailable: (msg) => {
          if (epoch !== sessionEpochRef.current) return;
          setTtsStatusMsg(msg);
        },
      });
      const playbackToken = speechCtrl.getCurrentToken();
      const res = await playback;

      if (
        epoch !== sessionEpochRef.current ||
        playbackToken !== speechCtrl.getCurrentToken() ||
        activeLanguageRef.current !== startLang ||
        activeTopicRef.current !== startTopic ||
        document.hidden
      ) {
        return;
      }
      setTutorAudio(null);
      setTutorCaptionOverride(null);
      setTutorPlaybackActive(false);
      setTurnState('idle');
      if (res.played && onVoiceAnswer) {
        startMicForCurrentTurn(resumePrompt, onVoiceAnswer);
      }
    },
    [muted, speechCtrl, startMicForCurrentTurn],
  );

  useEffect(() => {
    playTutorPromptRef.current = playTutorPrompt;
  }, [playTutorPrompt]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const startFreshSession = useCallback(
    (targetLang: OralLanguage, nextTopicId?: PracticeTopicId) => {
      cancelActiveTurn();
      firstQuestionRef.current = '';
      sessionProfileRef.current = readDemoProfile();
      sessionSummaryRef.current = null;
      setPendingSwitchLang(null);
      if (activeLanguageRef.current !== targetLang) {
        installInterruptedByHideRef.current = false;
        if (!keyboardMode) runVoiceProbe(targetLang);
      }
      if (nextTopicId) {
        activeTopicRef.current = nextTopicId;
        setTopicId(nextTopicId);
      }
      activeLanguageRef.current = targetLang;
      setLang(targetLang);
      setStage(targetLang === 'en' ? 'en_prep' : 'zh_reading');
      setPrepDurationSec(0);
      setPrepRemainingSec(0);
      setReadingDraft('');
      setFirstAnswer('');
      setFirstDraft('');
      setEditingFirstFromLaterStage(false);
      setClassification(null);
      setFollowUpAnswer('');
      setFollowUpDraft('');
      setInputError('');
      setMicPermissionError('');
      setTtsStatusMsg('');
      setVoiceExamStarted(false);
    },
    [cancelActiveTurn, keyboardMode, runVoiceProbe],
  );

  const handleTryAnotherTopic = () => {
    const nextId = drawPracticeTopic(topicId);
    setIsTopicPinned(false);
    if (typeof window !== 'undefined' && window.location.search.includes('topic=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('topic');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
    if (lang) {
      startFreshSession(lang, nextId);
    } else {
      cancelActiveTurn();
      activeTopicRef.current = nextId;
      setTopicId(nextId);
    }
  };

  const handleEntryTopicChange = (value: string) => {
    const nextTopic = parsePracticeTopic(value);
    if (!nextTopic) return;

    activeTopicRef.current = nextTopic;
    setTopicId(nextTopic);
    setIsTopicPinned(true);
    const url = new URL(window.location.href);
    url.searchParams.set('topic', nextTopic);
    window.history.replaceState(null, '', url);
  };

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

  const handleInstallPack = async () => {
    if (!lang || !downloadableLocale || installingPack) return;
    const targetLang = lang;
    const targetLocale = downloadableLocale;
    const epoch = voiceCheckEpochRef.current;

    setPackInstalling(true);
    setVoiceStatusMsg(activeStrings.installingPackStatus);

    const installed = await installLocalPack(targetLocale);
    if (epoch !== voiceCheckEpochRef.current) return;

    const probed = await probeLocalRecognition(targetLang);
    if (epoch !== voiceCheckEpochRef.current) return;

    setPackInstalling(false);
    setVoiceCap(probed.status);
    setMatchedLocale(probed.matchedLocale);
    setDownloadableLocale(probed.downloadableLocale ?? null);
    setCanInstallPack(Boolean(probed.canInstall));
    if (probed.status === 'ready') {
      setVoiceStatusMsg('');
    } else {
      setVoiceStatusMsg(installed ? probed.message : activeStrings.installPackFailed);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (nextMuted && tutorPlaybackActive) {
      stopTutorPlayback();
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

    const outcome = classifyTopicResponse(topicId, trimmed, lang);
    setClassification(outcome);
    setFollowUpAnswer('');
    setFollowUpDraft('');

    const nextStage = lang === 'en' ? 'en_interaction' : 'zh_conv_2';
    setStage(nextStage);

    const spoken = `${outcome.acknowledgement} ${outcome.followUpQuestion}`;
    void playTutorPrompt(spoken, lang, submitFollowUpAnswer);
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

  const finishMandarinReading = (text: string) => {
    cancelActiveTurn();
    setReadingDraft(text);
    setStage('zh_conv_1');
    const question = activeTopic.question.zh;
    firstQuestionRef.current = question;
    void playTutorPrompt(question, 'zh', submitFirstAnswer);
  };

  const startEnglishExam = () => {
    setVoiceExamStarted(true);
    setStage('en_planned');
    firstQuestionRef.current = englishOpeningPrompt;
    void playTutorPrompt(englishOpeningPrompt, 'en', submitFirstAnswer);
  };

  const startMandarinExam = () => {
    setVoiceExamStarted(true);
    void playTutorPrompt(MANDARIN_READING_INTRO, 'zh', finishMandarinReading);
  };

  const beginVoiceExamWithMicPermission = async (onReady: () => void) => {
    if (
      keyboardMode ||
      voiceCap !== 'ready' ||
      !lang ||
      !matchedLocale ||
      voiceExamStarted ||
      requestingMicPermissionRef.current ||
      installingPackRef.current ||
      recognitionBusy
    ) {
      return;
    }

    if (tutorPlaybackActive) {
      stopTutorPlayback();
    }

    const epoch = sessionEpochRef.current;
    const voiceEpoch = voiceCheckEpochRef.current;
    const startLang = lang;
    const startTopic = activeTopicRef.current;

    setMicPermissionError('');
    setVoiceStatusMsg('');
    setMicRequesting(true);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setMicRequesting(false);
      setMicPermissionError(activeStrings.voiceMicUnavailable);
      return;
    }

    let granted = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stopMediaStreamTracks(stream);
      granted = true;
    } catch (err) {
      if (
        epoch !== sessionEpochRef.current ||
        voiceEpoch !== voiceCheckEpochRef.current ||
        activeLanguageRef.current !== startLang ||
        activeTopicRef.current !== startTopic
      ) {
        return;
      }
      setMicRequesting(false);
      if (document.hidden) {
        return;
      }
      const kind = classifyMicPermissionError(err);
      if (kind === 'denied') {
        setVoiceCap('denied');
        setMicPermissionError('');
      } else if (kind === 'not-found') {
        setMicPermissionError(activeStrings.voiceMicNotFound);
      } else if (kind === 'in-use') {
        setMicPermissionError(activeStrings.voiceMicInUse);
      } else {
        setMicPermissionError(activeStrings.voiceMicUnavailable);
      }
      return;
    }

    if (
      epoch !== sessionEpochRef.current ||
      voiceEpoch !== voiceCheckEpochRef.current ||
      activeLanguageRef.current !== startLang ||
      activeTopicRef.current !== startTopic
    ) {
      return;
    }

    setMicRequesting(false);
    if (!granted || document.hidden) {
      return;
    }
    onReady();
  };

  const handleEditFirstAnswer = () => {
    cancelActiveTurn();
    setEditingFirstFromLaterStage(true);
    setFirstDraft(firstAnswer);
    setInputError('');
    setStage(lang === 'en' ? 'en_planned' : 'zh_conv_1');
  };

  const renderStimulusClip = (compact = false) => (
    <StimulusClipPlayer
      key={activeTopic.id}
      videoUrl={activeTopic.video}
      posterUrl={activeTopic.poster}
      title={activeTopic.title[displayLang]}
      description={activeTopic.description[displayLang]}
      lang={displayLang}
      compact={compact}
    />
  );

  const renderMobileClipDisclosure = () => (
    <details className="oral-image-disclosure">
      <summary className="oral-image-disclosure__summary">
        <span className="oral-image-disclosure__left">
          <ImageLineIcon />
          <span>{lang === 'zh' ? '查看练习短片' : 'View practice clip'}</span>
        </span>
        <ChevronRightIcon className="oral-image-disclosure__chevron" />
      </summary>
      <div className="oral-image-disclosure__body">{renderStimulusClip(true)}</div>
    </details>
  );

  const renderActiveTurnPanel = () => (
    <div className="oral-active-turn">
      <p className="oral-status-pill oral-status-pill--active" role="status">
        <MicIcon size={19} />
        {turnState === 'listening' ? activeStrings.listeningStatus : activeStrings.processingStatus}
      </p>
      <button type="button" className="oral-btn-stop" onClick={cancelActiveTurn}>
        {activeStrings.cancelRecording}
      </button>
    </div>
  );

  const renderExaminer = (
    spokenText: string,
    onVoiceAnswer?: (text: string) => void,
    confirmed = false,
  ) => {
    if (!lang) return null;
    const play = () => {
      if (requestingMicPermissionRef.current) return;
      void playTutorPrompt(spokenText, lang, voiceExamStarted ? onVoiceAnswer : undefined);
    };

    return (
      <ExaminerStage
        lang={lang}
        turnState={turnState}
        confirmed={confirmed}
        captionText={tutorCaptionOverride ?? spokenText}
        tutorAudio={tutorAudio}
        learnerTurn={recognitionBusy && !readingPassageTurnActive ? renderActiveTurnPanel() : undefined}
        ttsStatusMsg={ttsStatusMsg || (tutorCaptionOverride
          ? (lang === 'zh' ? '正在重播第一道题。请继续回答追问。' : 'Repeating the first question. Your follow-up is still open.')
          : '')}
        muted={muted}
        playbackActive={tutorPlaybackActive}
        onPlay={play}
        onReplay={play}
        onStop={stopTutorPlayback}
        onToggleMute={handleToggleMute}
        listenLabel={activeStrings.listenPrompt}
        stopLabel={activeStrings.stopAction}
        replayLabel={activeStrings.replayShort}
        replayAriaLabel={activeStrings.replayAudio}
        muteLabel={activeStrings.muteShort}
        unmuteLabel={activeStrings.unmuteShort}
        muteAriaLabel={activeStrings.muteAudio}
        unmuteAriaLabel={activeStrings.unmuteAudio}
      />
    );
  };

  const renderVoiceSetup = () => {
    if (voiceCap === 'ready') return null;
    const canDownload = voiceCap === 'download-needed' && downloadableLocale && canInstallPack;
    const notice =
      voiceCap === 'checking' ? activeStrings.checkingVoice
        : voiceCap === 'denied' ? activeStrings.voicePermissionDenied
        : canDownload && voiceStatusMsg !== activeStrings.installPackFailed ? activeStrings.voicePackRequired
        : voiceStatusMsg || activeStrings.voiceUnsupported;

    return (
      <div className="oral-voice-notice">
        {(!installingPack || !canDownload) && <p className="oral-status-pill" role="status">{notice}</p>}
        {canDownload && (
          <button
            type="button"
            className="oral-btn-primary"
            disabled={installingPack}
            onClick={() => void handleInstallPack()}
          >
            {installingPack
              ? activeStrings.installingPackStatus
              : `${activeStrings.installPackBtn} (${downloadableLocale})`}
          </button>
        )}
        {!canDownload && voiceCap !== 'checking' && lang && (
          <button type="button" className="oral-btn-secondary" onClick={() => runVoiceProbe(lang)}>
            {activeStrings.retryVoiceSetup}
          </button>
        )}
      </div>
    );
  };

  const renderVoiceStart = (onStart: () => void) => (
    <div className="oral-panel">
      {renderVoiceSetup()}
      {voiceCap === 'ready' && micPermissionError && (
        <div className="oral-voice-notice">
          <p className="oral-status-pill oral-status-pill--error" role="alert">
            {micPermissionError}
          </p>
        </div>
      )}
      <button
        type="button"
        className="oral-btn-primary"
        aria-describedby="oral-start-mic-hint"
        aria-busy={requestingMicPermission}
        disabled={voiceCap !== 'ready' || requestingMicPermission || installingPack}
        onClick={() => void beginVoiceExamWithMicPermission(onStart)}
      >
        {requestingMicPermission ? activeStrings.requestingMicPermission : activeStrings.startVoiceExam}
      </button>
      <p id="oral-start-mic-hint" className="oral-status-pill">
        {activeStrings.startVoiceExamHint}
      </p>
      {lang === 'en' && (
        <ExaminerSoundCheck
          lang={lang}
          src={`/oral-audio/${activeTopic.id}-en.mp3`}
          disabled={requestingMicPermission}
        />
      )}
    </div>
  );

  const renderVoiceTurn = (
    promptText: string,
    onVoiceAnswer: (text: string) => void,
    recordLabel = activeStrings.answerByVoice,
  ) => {
    if (voiceCap !== 'ready') return renderVoiceSetup();
    if (tutorPlaybackActive || recognitionBusy) return null;

    const actionLabel = voiceStatusMsg ? activeStrings.retryVoice : recordLabel;
    return (
      <div className="oral-voice-stage">
        {voiceStatusMsg && <p className="oral-status-pill" role="status">{voiceStatusMsg}</p>}
        <button
          type="button"
          className="oral-mic-orb"
          aria-label={actionLabel}
          onClick={() => startMicForCurrentTurn(promptText, onVoiceAnswer)}
        >
          <MicIcon size={30} />
        </button>
        <span className="oral-mic-label">{actionLabel}</span>
      </div>
    );
  };

  const renderAnswerControls = (
    promptText: string,
    draftValue: string,
    setDraftValue: (text: string) => void,
    onSubmit: (text: string) => void,
  ) => {
    if (!keyboardMode) return renderVoiceTurn(promptText, onSubmit);

    return (
      <div className="oral-textarea-wrap">
        <label className="oral-label" htmlFor="oral-response-input">
          {activeStrings.yourResponseLabel}
        </label>
        <textarea
          id="oral-response-input"
          className="oral-textarea"
          value={draftValue}
          onChange={(event) => {
            setDraftValue(event.target.value);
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
      </div>
    );
  };

  const newTopicLabel =
    lang === 'zh'
      ? isTopicPinned
        ? '换一个练习题目'
        : '换一题'
      : isTopicPinned
        ? 'Try another topic'
        : 'New topic';

  return (
    <div className="oral-shell" lang={displayLang === 'zh' ? 'zh-SG' : 'en-SG'}>
      <header className="oral-header">
        <div className="oral-header__inner">
          <a className="oral-brand" href="/practice/">
            <svg className="oral-brand__mark" viewBox="0 0 28 28" aria-hidden="true">
              <use href="/images/kampung-house.svg#house" />
            </svg>
            <span className="oral-brand__name">{activeStrings.brandName}</span>
          </a>
          <nav className="oral-nav" aria-label={displayLang === 'zh' ? '主导航' : 'Main navigation'}>
            <a className="oral-nav__practice" href="/practice/" aria-current="page">
              {displayLang === 'zh' ? '口试练习' : 'Practice'}
            </a>
            <a href={`/plan/?lang=${displayLang}`} aria-label={displayLang === 'zh' ? '训练计划' : 'Training plan'}>
              <span className="oral-nav__wide">{displayLang === 'zh' ? '训练计划' : 'Training plan'}</span>
              <span className="oral-nav__compact">{displayLang === 'zh' ? '计划' : 'Plan'}</span>
            </a>
            <a href={`/history/?lang=${displayLang}`} aria-label={displayLang === 'zh' ? '反馈记录' : 'Feedback history'}>
              {displayLang === 'zh' ? '记录' : 'History'}
            </a>
          </nav>
        </div>
      </header>

      <main className="oral-main">
        {stage !== 'entry' && (
          <div className="oral-top-controls">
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

            <div className="oral-topic-pill-row">
              <span className="oral-topic-badge">{activeTopic.title[displayLang]}</span>
              <button
                type="button"
                className="oral-topic-switch-btn"
                onClick={handleTryAnotherTopic}
              >
                {newTopicLabel}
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
                style={{
                  width: 'auto',
                  padding: '0.5rem 0.95rem',
                  fontSize: '0.9rem',
                  minHeight: '40px',
                }}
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
              <div>
                <h1 id="entry-heading" className="oral-entry__title">
                  {entryMandarin ? '准备你的口试。' : 'Practise for your oral exam.'}
                </h1>
                <p className="oral-entry__subtitle">
                  {entryMandarin
                    ? '为补习机会有限的低收入家庭学生提供免费 AI 导师。'
                    : 'Free AI Tutor for Lower Income Students with Limited Access to Tuition'}
                </p>
              </div>
              <div className="oral-lang-switch oral-entry__languages" role="group" aria-label={entryMandarin ? '选择语言' : 'Language selection'}>
                <button
                  type="button"
                  className="oral-lang-btn"
                  lang="en"
                  aria-pressed={!entryMandarin}
                  onClick={() => setEntryLanguage('en')}
                >
                  English
                </button>
                <button
                  type="button"
                  className="oral-lang-btn"
                  lang="zh-SG"
                  aria-pressed={entryMandarin}
                  onClick={() => setEntryLanguage('zh')}
                >
                  华语
                </button>
              </div>
              <div className="oral-entry__topic">
                <label htmlFor="oral-entry-topic">{entryMandarin ? '选择题目' : 'Choose a topic'}</label>
                <select id="oral-entry-topic" value={topicId} onChange={(event) => handleEntryTopicChange(event.target.value)}>
                  {Object.values(PRACTICE_TOPICS).map((topic) => (
                    <option key={topic.id} value={topic.id}>{topic.title[entryLanguage]}</option>
                  ))}
                </select>
              </div>
              <button
                className="oral-btn-primary oral-entry__start"
                type="button"
                onClick={() => {
                  startFreshSession(entryLanguage);
                  requestAnimationFrame(() => {
                    document.getElementById(entryMandarin ? 'zh-reading-title' : 'prep-heading')?.focus({ preventScroll: true });
                    window.scrollTo(0, 0);
                  });
                }}
              >
                {entryMandarin ? '进入练习' : 'Start practice'} <ArrowRightIcon />
              </button>
            </div>

            <div className="oral-entry-image">
              <img className="oral-entry__portrait" src="/images/tutor-examiner.jpg" alt={entryMandarin ? 'AI 口试练习导师的肖像' : 'Portrait of the AI practice tutor'} fetchPriority="high" />
              <figure className="oral-entry__scene">
                <img src={activeTopic.poster} alt="" />
                <figcaption>{activeTopic.title[entryLanguage]}</figcaption>
              </figure>
              <span className="oral-entry__role">{entryMandarin ? 'AI 口试练习导师' : 'AI practice tutor'}</span>
            </div>

            <ol className="oral-entry__flow" aria-label={entryMandarin ? '练习流程' : 'Practice steps'}>
              <li>{entryMandarin ? '准备短文' : 'Watch the clip'}</li>
              <li>{entryMandarin ? '和导师对话' : 'Speak with the tutor'}</li>
              <li>{entryMandarin ? '查看反馈' : 'Review your feedback'}</li>
            </ol>
          </section>
        )}

        {stage === 'en_prep' && lang === 'en' && (
          <section className="oral-workspace" aria-labelledby="prep-heading">
            <div className="oral-room-heading">
              <h1 id="prep-heading" className="oral-question" tabIndex={-1}>
                {EN_STRINGS.prepTitle}
              </h1>
              <ExamProgress stage={stage} lang={lang} />
            </div>

            <div className="oral-workspace--desktop-split">
              <div>{renderStimulusClip()}</div>
              <div className="oral-panel oral-prep-panel">
                <div className="oral-prev-card">
                  <div className="oral-prev-card__label" style={{ marginBottom: '0.25rem' }}>
                    {EN_STRINGS.prepPromptLabel}
                  </div>
                  <p className="oral-prev-card__body">{activeTopic.question.en}</p>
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

                {keyboardMode ? (
                  <button type="button" className="oral-btn-primary" onClick={startEnglishExam}>
                    {EN_STRINGS.prepStartBtn}
                  </button>
                ) : renderVoiceStart(startEnglishExam)}
              </div>
            </div>
          </section>
        )}

        {stage === 'en_planned' && lang === 'en' && (
          <section className="oral-workspace oral-room" aria-labelledby="en-planned-q">
            <div className="oral-room-heading">
              <h1 className="oral-question">Oral practice</h1>
              <ExamProgress stage={stage} lang={lang} />
            </div>

            <div className="oral-workspace--desktop-split oral-room-grid">
              <div className="oral-panel oral-room-tutor">
                {renderExaminer(englishOpeningPrompt, submitFirstAnswer)}
                {renderAnswerControls(englishOpeningPrompt, firstDraft, setFirstDraft, submitFirstAnswer)}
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
              <div className="oral-room-context">
                <h2 id="en-planned-q" className="oral-context-question">{activeTopic.question.en}</h2>
                {renderStimulusClip(true)}
              </div>
            </div>
          </section>
        )}

        {stage === 'en_interaction' && lang === 'en' && classification && (
          <section className="oral-workspace oral-room" aria-labelledby="en-followup-q">
            <div className="oral-room-heading">
              <h1 className="oral-question">Oral practice</h1>
              <ExamProgress stage={stage} lang={lang} />
            </div>

            <div className="oral-workspace--desktop-split oral-room-grid">
              <div className="oral-panel oral-room-tutor">
                {keyboardMode && <div className="oral-prev-card">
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
                </div>}

                {renderExaminer(followUpPrompt, submitFollowUpAnswer)}

                {renderAnswerControls(
                  followUpPrompt,
                  followUpDraft,
                  setFollowUpDraft,
                  submitFollowUpAnswer,
                )}

              </div>

              <div className="oral-room-context">
                <h2 id="en-followup-q" className="oral-context-question">{classification.followUpQuestion}</h2>
                {renderMobileClipDisclosure()}
                <div className="oral-followup-desktop-image">{renderStimulusClip(true)}</div>
              </div>
            </div>
          </section>
        )}

        {stage === 'zh_reading' && lang === 'zh' && (
          <section className={`oral-workspace${voiceExamStarted ? ' oral-room' : ''}`} aria-labelledby="zh-reading-title">
            <div className="oral-room-heading">
              <h1 id="zh-reading-title" className="oral-question" tabIndex={-1}>
                {ZH_STRINGS.readingTitle}
              </h1>
              <ExamProgress stage={stage} lang={lang} />
            </div>

            <div className={`oral-workspace--desktop-split${voiceExamStarted ? ' oral-room-grid oral-reading-grid' : ''}`}>
              <div ref={readingPassageRef} className="oral-panel oral-reading-passage">
                {readingPassageTurnActive && renderActiveTurnPanel()}
                <div className="oral-passage-card">
                  <div className="oral-passage-lines">
                    {activeTopic.readingLines.map((line, i) => (
                      <p key={i} className="oral-passage-line">
                        {line}
                      </p>
                    ))}
                  </div>
                </div>
                {!voiceExamStarted && renderStimulusClip()}
              </div>

              <div className={`oral-panel${voiceExamStarted ? ' oral-room-tutor' : ' oral-prep-panel'}`}>
                {renderExaminer(MANDARIN_READING_INTRO, finishMandarinReading)}
                {keyboardMode ? (
                  <>
                    <div className="oral-textarea-wrap">
                      <label className="oral-label" htmlFor="zh-reading-transcript">
                        {ZH_STRINGS.readingTranscriptLabel}
                      </label>
                      <textarea
                        id="zh-reading-transcript"
                        className="oral-textarea"
                        value={readingDraft}
                        onChange={(event) => setReadingDraft(event.target.value)}
                        placeholder={ZH_STRINGS.responsePlaceholder}
                      />
                    </div>
                    <button
                      type="button"
                      className="oral-btn-primary"
                      onClick={() => finishMandarinReading(readingDraft)}
                    >
                      {readingDraft.trim() ? ZH_STRINGS.readingConfirmBtn : ZH_STRINGS.readingSilentDoneBtn}
                    </button>
                  </>
                ) : voiceExamStarted
                  ? renderVoiceTurn(MANDARIN_READING_INTRO, finishMandarinReading, ZH_STRINGS.readingReadAloudBtn)
                  : renderVoiceStart(startMandarinExam)}
              </div>
            </div>
          </section>
        )}

        {stage === 'zh_conv_1' && lang === 'zh' && (
          <section className="oral-workspace oral-room" aria-labelledby="zh-conv1-q">
            <div className="oral-room-heading">
              <h1 className="oral-question">口试练习</h1>
              <ExamProgress stage={stage} lang={lang} />
            </div>

            <div className="oral-workspace--desktop-split oral-room-grid">
              <div className="oral-panel oral-room-tutor">
                {renderExaminer(activeTopic.question.zh, submitFirstAnswer)}
                {renderAnswerControls(activeTopic.question.zh, firstDraft, setFirstDraft, submitFirstAnswer)}
              </div>
              <div className="oral-room-context">
                <h2 id="zh-conv1-q" className="oral-context-question">{activeTopic.question.zh}</h2>
                {renderStimulusClip(true)}
              </div>
            </div>
          </section>
        )}

        {stage === 'zh_conv_2' && lang === 'zh' && classification && (
          <section className="oral-workspace oral-room" aria-labelledby="zh-conv2-q">
            <div className="oral-room-heading">
              <h1 className="oral-question">口试练习</h1>
              <ExamProgress stage={stage} lang={lang} />
            </div>

            <div className="oral-workspace--desktop-split oral-room-grid">
              <div className="oral-panel oral-room-tutor">
                {keyboardMode && <div className="oral-prev-card">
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
                </div>}

                {renderExaminer(followUpPrompt, submitFollowUpAnswer)}

                {renderAnswerControls(
                  followUpPrompt,
                  followUpDraft,
                  setFollowUpDraft,
                  submitFollowUpAnswer,
                )}

              </div>

              <div className="oral-room-context">
                <h2 id="zh-conv2-q" className="oral-context-question">{classification.followUpQuestion}</h2>
                {renderMobileClipDisclosure()}
                <div className="oral-followup-desktop-image">{renderStimulusClip(true)}</div>
              </div>
            </div>
          </section>
        )}

        {stage === 'feedback' && lang && classification && feedback && (
          <FeedbackView
            lang={lang}
            topicId={topicId}
            route={classification.route}
            firstAnswer={firstAnswer}
            followUpQuestion={classification.followUpQuestion}
            followUpAnswer={followUpAnswer}
            examinerNode={renderExaminer(`${feedback.acknowledgement} ${feedback.suggestion}`, undefined, true)}
            onRetryFollowUp={() => {
              cancelActiveTurn();
              setStage(lang === 'en' ? 'en_interaction' : 'zh_conv_2');
              if (!keyboardMode) void playTutorPrompt(followUpPrompt, lang, submitFollowUpAnswer);
            }}
            onEditFirst={keyboardMode ? handleEditFirstAnswer : undefined}
            onRestart={() => startFreshSession(lang)}
            onNewTopic={handleTryAnotherTopic}
          />
        )}

        <footer className="oral-footer-link">
          <p>{displayLang === 'zh' ? ZH_STRINGS.entryPrivacyNote : EN_STRINGS.entryPrivacyNote}</p>
          <a href="/math">{displayLang === 'zh' ? ZH_STRINGS.mathsPracticeLabel : EN_STRINGS.mathsPracticeLabel}</a>
        </footer>
      </main>
    </div>
  );
}

function FeedbackView({
  lang,
  topicId,
  route,
  firstAnswer,
  followUpQuestion,
  followUpAnswer,
  examinerNode,
  onRetryFollowUp,
  onEditFirst,
  onRestart,
  onNewTopic,
}: {
  lang: OralLanguage;
  topicId: PracticeTopicId;
  route: string;
  firstAnswer: string;
  followUpQuestion: string;
  followUpAnswer: string;
  examinerNode: React.ReactNode;
  onRetryFollowUp: () => void;
  onEditFirst?: () => void;
  onRestart: () => void;
  onNewTopic: () => void;
}) {
  const strings = lang === 'zh' ? ZH_STRINGS : EN_STRINGS;
  const feedback = generateTopicFeedback(topicId, route, firstAnswer, followUpAnswer, lang);
  const suggestedFocus = getCoachingFocus(route);

  return (
    <section className="oral-workspace oral-coaching" aria-labelledby="feedback-heading">
      <h1 id="feedback-heading" className="oral-question">{strings.feedbackEyebrow}</h1>

      <div className="oral-workspace--desktop-split">
        <div className="oral-coaching-notes">
          <div className="oral-coaching-lead">
            <h2>{lang === 'zh' ? '下一步' : 'Your next step'}</h2>
            <p>{feedback.suggestion}</p>
          </div>
          <div className="oral-feedback-card">
            <p className="oral-feedback-acknowledgement">{feedback.acknowledgement}</p>
            <div className="oral-prev-card">
              <div className="oral-prev-card__header">
                <span className="oral-prev-card__label">{strings.previousAnswerLabel}</span>
                {onEditFirst && (
                  <button
                    type="button"
                    className="oral-link-btn oral-link-btn--sm"
                    onClick={onEditFirst}
                  >
                    {strings.editPreviousAnswer}
                  </button>
                )}
              </div>
              <p className="oral-prev-card__body">{firstAnswer}</p>
            </div>

            <div className="oral-prev-card">
              <div className="oral-prev-card__label" style={{ marginBottom: '0.25rem' }}>
                {followUpQuestion}
              </div>
              <p className="oral-prev-card__body">{followUpAnswer}</p>
            </div>

            <div className="oral-example-box">{feedback.exampleSentence}</div>
          </div>

          <div className="oral-actions-row">
            <a className="oral-btn-secondary oral-coaching-plan" href={`/plan/?lang=${lang}&suggestedFocus=${suggestedFocus}`}>
              {lang === 'zh' ? '根据建议制定计划' : 'Use this feedback in my plan'}
            </a>
            <a className="oral-btn-secondary" href={`/history/?lang=${lang}`}>
              {lang === 'zh' ? '查看反馈记录' : 'View feedback history'}
            </a>
            <button type="button" className="oral-btn-primary" onClick={onRestart}>
              {strings.feedbackRestartBtn} <ArrowRightIcon />
            </button>
            <button type="button" className="oral-btn-secondary" onClick={onRetryFollowUp}>
              {strings.feedbackRetryBtn}
            </button>
            {onEditFirst && (
              <button type="button" className="oral-btn-secondary" onClick={onEditFirst}>
                {strings.feedbackEditFirstBtn}
              </button>
            )}
            <button type="button" className="oral-btn-secondary" onClick={onNewTopic}>
              {lang === 'zh' ? '换一个题目练习' : 'Try another topic'}
            </button>
          </div>
        </div>

        <div>{examinerNode}</div>
      </div>
    </section>
  );
}
