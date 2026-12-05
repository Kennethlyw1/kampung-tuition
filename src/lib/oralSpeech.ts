import type { OralLanguage } from '../data/oralPractice';
import { PRACTICE_TOPICS } from '../data/practiceTopics';
import bundledFollowUps from '../data/bundledFollowUpAudio.json';

export const ENGLISH_EXAMINER_INTRO =
  "Hello. Take your time. When you're ready, tell me what you think and why.";
export const MANDARIN_READING_INTRO = '你好。请先朗读下面的短文。准备好后，我们来谈谈你的看法。';

function normalizeCue(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '');
}

const followUpFiles = new Map(
  bundledFollowUps.map(({ lang, text, file }) => [`${lang}:${normalizeCue(text)}`, file]),
);

function findBundledSpeech(text: string, lang: OralLanguage): string | null {
  const cue = normalizeCue(text);
  if (lang === 'zh' && cue === normalizeCue(MANDARIN_READING_INTRO)) {
    return '/oral-audio/reading-zh.mp3';
  }
  for (const topic of Object.values(PRACTICE_TOPICS)) {
    const prompt = lang === 'en'
      ? `${ENGLISH_EXAMINER_INTRO} ${topic.question.en}`
      : topic.question.zh;
    if (cue === normalizeCue(prompt)) {
      return `/oral-audio/${topic.id}-${lang}.mp3`;
    }
  }
  const followUpFile = followUpFiles.get(`${lang}:${cue}`);
  return followUpFile ? `/oral-audio/${followUpFile}` : null;
}

export type OralVoiceCapability =
  | 'checking'
  | 'ready'
  | 'download-needed'
  | 'denied'
  | 'unavailable';

export type TurnActivityState =
  | 'idle'
  | 'speaking'
  | 'listening'
  | 'processing'
  | 'review';

export interface SpeechSupportResult {
  status: OralVoiceCapability;
  matchedLocale: string | null;
  downloadableLocale?: string | null;
  canInstall?: boolean;
  message: string;
}

export interface LocalTtsResult {
  played: boolean;
  reason?: 'muted' | 'cancelled' | 'no-local-voice' | 'error';
  voiceName?: string;
  voiceLang?: string;
}

interface TutorPlaybackCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onUnavailable?: (message: string) => void;
  onBundledAudio?: (audio: HTMLAudioElement) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  processLocally?: boolean;
  onstart?: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onaudioend?: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface SpeechRecognitionCtorLike {
  new (): SpeechRecognitionLike;
  available?: (opts: { langs: string[]; processLocally?: boolean }) => Promise<string>;
  install?: (opts: { langs: string[]; processLocally?: boolean }) => Promise<boolean>;
}

const LOCALE_PRIORITY: Record<OralLanguage, string[]> = {
  en: ['en-SG', 'en-US', 'en-GB'],
  zh: ['zh-SG', 'zh-CN', 'zh-TW'],
};
const RECOGNITION_START_TIMEOUT_MS = 15_000;
const RECOGNITION_TURN_LIMIT_MS = 120_000;
const RECOGNITION_FINAL_TIMEOUT_MS = 8_000;

export function getLocaleCandidates(lang: OralLanguage): string[] {
  return [...LOCALE_PRIORITY[lang]];
}

function getSpeechCtor(): SpeechRecognitionCtorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  return (win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null) as
    | SpeechRecognitionCtorLike
    | null;
}

const MANDARIN_LOCALES = ['zh-sg', 'zh-cn', 'zh-tw', 'cmn'];

/**
 * Find a confirmed on-device (localService === true) SpeechSynthesisVoice
 * matching the preferred locale order for the selected language.
 * For Mandarin, strictly excludes non-Mandarin Chinese locales such as zh-HK.
 */
export function selectLocalTtsVoice(
  voices: SpeechSynthesisVoice[],
  lang: OralLanguage,
): SpeechSynthesisVoice | null {
  const localVoices = voices.filter((v) => v.localService === true);
  if (localVoices.length === 0) return null;

  const priorities = LOCALE_PRIORITY[lang].map((l) => l.toLowerCase());
  for (const target of priorities) {
    const exact = localVoices.find((v) => v.lang.toLowerCase() === target);
    if (exact) return exact;
    const prefix = localVoices.find((v) => v.lang.toLowerCase().startsWith(target));
    if (prefix) return prefix;
  }

  if (lang === 'zh') {
    return (
      localVoices.find((v) => {
        const l = v.lang.toLowerCase();
        return MANDARIN_LOCALES.some((m) => l === m || l.startsWith(`${m}-`));
      }) ?? null
    );
  }

  return (
    localVoices.find((v) => {
      const l = v.lang.toLowerCase();
      return l === 'en' || l.startsWith('en-');
    }) ?? null
  );
}

function canEnforceProcessLocally(Ctor: SpeechRecognitionCtorLike): boolean {
  try {
    const instance = new Ctor();
    if (!('processLocally' in instance)) {
      return false;
    }
    instance.processLocally = true;
    return instance.processLocally === true;
  } catch {
    return false;
  }
}

/**
 * Probe on-device speech recognition packs per locale without ever falling back
 * to silent cloud/network recognition. Fails closed if `available()` is absent
 * or `processLocally` cannot be set and read back as `true`.
 */
export async function probeLocalRecognition(
  lang: OralLanguage,
): Promise<SpeechSupportResult> {
  const Ctor = getSpeechCtor();
  if (!Ctor || typeof Ctor.available !== 'function') {
    return {
      status: 'unavailable',
      matchedLocale: null,
      message:
        lang === 'zh'
          ? '当前浏览器无法确认本地语音包，请检查浏览器版本或本地语音设置后重试。'
          : 'On-device voice input could not be verified in this browser. Check local speech settings and try again.',
    };
  }

  if (!canEnforceProcessLocally(Ctor)) {
    return {
      status: 'unavailable',
      matchedLocale: null,
      message:
        lang === 'zh'
          ? '此浏览器无法强制开启仅本地识别（processLocally），已停用麦克风，请检查本地语音支持后重试。'
          : 'This browser cannot enforce on-device-only recognition. Check local speech support and try again.',
    };
  }

  let firstDownloadableLocale: string | null = null;
  let checkFailed = false;
  for (const locale of LOCALE_PRIORITY[lang]) {
    let availability: string;
    try {
      availability = await Ctor.available({
        langs: [locale],
        processLocally: true,
      });
    } catch {
      checkFailed = true;
      continue;
    }
    if (availability === 'available') {
      return {
        status: 'ready',
        matchedLocale: locale,
        downloadableLocale: null,
        canInstall: false,
        message:
          lang === 'zh'
            ? `已就绪（本地语音包：${locale}）。点击麦克风即可开始说话。`
            : `On-device voice is ready (${locale}). Tap to speak.`,
      };
    }
    if (
      !firstDownloadableLocale &&
      (availability === 'downloadable' || availability === 'downloading')
    ) {
      firstDownloadableLocale = locale;
    }
  }

  if (firstDownloadableLocale) {
    const canInstall = typeof Ctor.install === 'function';
    return {
      status: 'download-needed',
      matchedLocale: null,
      downloadableLocale: firstDownloadableLocale,
      canInstall,
      message:
        lang === 'zh'
          ? canInstall
            ? `可安装本地语音包（${firstDownloadableLocale}）以启用离线语音识别。`
            : '请在电脑上的 Chrome 中打开此页面。如显示「安装本地语音包」按钮，请点击安装。'
          : canInstall
            ? `An on-device speech pack (${firstDownloadableLocale}) is available to install for local recognition.`
            : 'Open this page in desktop Chrome and select Install local voice pack if offered.',
    };
  }

  if (checkFailed) {
    return {
      status: 'unavailable',
      matchedLocale: null,
      downloadableLocale: null,
      canInstall: false,
      message:
        lang === 'zh'
          ? '无法确认本地语音支持，请稍后重试。'
          : 'Could not verify on-device voice support. Please try again.',
    };
  }

  return {
    status: 'unavailable',
    matchedLocale: null,
    downloadableLocale: null,
    canInstall: false,
    message:
      lang === 'zh'
        ? '当前浏览器未提供此语言的本地语音包。请在电脑上的 Chrome 中打开此页面。如显示「安装本地语音包」按钮，请点击安装。'
        : 'This browser doesn’t offer a local voice pack for this language. Open this page in desktop Chrome and select Install local voice pack if offered.',
  };
}

/**
 * Explicitly install a downloadable on-device speech pack for one exact locale
 * after user opt-in. Does not open the microphone.
 */
export async function installLocalPack(locale: string): Promise<boolean> {
  const Ctor = getSpeechCtor();
  if (!Ctor || typeof Ctor.install !== 'function' || !canEnforceProcessLocally(Ctor)) {
    return false;
  }
  try {
    return Boolean(await Ctor.install({ langs: [locale], processLocally: true }));
  } catch {
    return false;
  }
}

export class OralSpeechController {
  private token = 0;
  private activeRecognition: { cancel: () => void; stop: () => void } | null = null;
  private cancelBundledSpeech: (() => void) | null = null;

  getCurrentToken(): number {
    return this.token;
  }

  /**
   * Hard cancel: invalidates any in-flight TTS or recognition callbacks,
   * stops speechSynthesis, and aborts recognition immediately.
   */
  cancelAll(): void {
    this.token += 1;
    this.cancelBundledSpeech?.();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.activeRecognition?.cancel();
  }

  /**
   * Gentle stop for recognition: asks the recognizer to finalize and deliver
   * any captured transcript, without discarding what was already heard.
   */
  stopListening(): void {
    this.activeRecognition?.stop();
  }

  private playBundledSpeech(
    url: string,
    callbacks?: TutorPlaybackCallbacks,
  ): Promise<LocalTtsResult | null> {
    const player = new Audio(url);
    return new Promise((resolve) => {
      const token = this.token;
      let settled = false;
      const start = () => {
        if (this.token === token) callbacks?.onStart?.();
      };
      const finish = (result: LocalTtsResult | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.cancelBundledSpeech = null;
        player.removeEventListener('playing', start);
        player.removeEventListener('ended', ended);
        player.removeEventListener('error', failed);
        player.pause();
        resolve(result);
      };
      const ended = () => {
        if (this.token !== token) return;
        callbacks?.onEnd?.();
        finish({ played: true });
      };
      const failed = () => finish(null);
      const timeout = setTimeout(failed, 30000);
      this.cancelBundledSpeech = () => finish({ played: false, reason: 'cancelled' });
      player.addEventListener('playing', start, { once: true });
      player.addEventListener('ended', ended, { once: true });
      player.addEventListener('error', failed, { once: true });
      try {
        callbacks?.onBundledAudio?.(player);
      } catch {
        // A playback observer must not prevent the learner from hearing the tutor.
      }
      if (settled) return;
      try {
        player.play().catch(failed);
      } catch {
        failed();
      }
    });
  }

  async speakLocal(
    text: string,
    lang: OralLanguage,
    muted: boolean,
    callbacks?: TutorPlaybackCallbacks,
  ): Promise<LocalTtsResult> {
    this.cancelAll();
    if (muted) {
      callbacks?.onEnd?.();
      return { played: false, reason: 'muted' };
    }

    const myToken = this.token;
    const bundledSpeech = typeof Audio !== 'undefined' ? findBundledSpeech(text, lang) : null;
    if (bundledSpeech) {
      const result = await this.playBundledSpeech(bundledSpeech, callbacks);
      if (result) return result;
      if (myToken !== this.token) return { played: false, reason: 'cancelled' };
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      const msg =
        lang === 'zh'
          ? '当前设备不支持本地语音朗读，请直接阅读屏幕上的导师字幕。'
          : 'Local voice playback is unavailable on this device. Captions remain visible.';
      callbacks?.onUnavailable?.(msg);
      return { played: false, reason: 'no-local-voice' };
    }

    const voices = window.speechSynthesis.getVoices();
    const localVoice = selectLocalTtsVoice(voices, lang);
    if (!localVoice) {
      const msg =
        lang === 'zh'
          ? '未检测到本地华语语音包（仅使用本地语音，不调用云端朗读），请阅读字幕继续练习。'
          : 'No local on-device English voice pack found. Captions remain visible.';
      callbacks?.onUnavailable?.(msg);
      return { played: false, reason: 'no-local-voice' };
    }

    return new Promise<LocalTtsResult>((resolve) => {
      if (myToken !== this.token) {
        resolve({ played: false, reason: 'cancelled' });
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = localVoice;
      utterance.lang = localVoice.lang;
      utterance.rate = lang === 'zh' ? 0.92 : 0.95;

      let settled = false;
      const finish = (result: LocalTtsResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      utterance.onstart = () => {
        if (myToken !== this.token) return;
        callbacks?.onStart?.();
      };

      utterance.onend = () => {
        if (myToken !== this.token) {
          finish({ played: false, reason: 'cancelled' });
          return;
        }
        callbacks?.onEnd?.();
        finish({
          played: true,
          voiceName: localVoice.name,
          voiceLang: localVoice.lang,
        });
      };

      utterance.onerror = () => {
        if (myToken !== this.token) {
          finish({ played: false, reason: 'cancelled' });
          return;
        }
        const msg =
          lang === 'zh'
            ? '本地语音朗读失败，请阅读屏幕上的字幕。'
            : 'Local voice playback failed. Captions remain visible.';
        callbacks?.onUnavailable?.(msg);
        finish({ played: false, reason: 'error' });
      };

      callbacks?.onStart?.();
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        if (myToken === this.token) {
          callbacks?.onUnavailable?.(
            lang === 'zh'
              ? '无法启动本地朗读，请阅读字幕。'
              : 'Could not start local voice playback. Captions remain visible.',
          );
        }
        finish({ played: false, reason: 'error' });
      }
    });
  }

  startListening(opts: {
    lang: OralLanguage;
    locale: string;
    onTranscript: (text: string, isFinal: boolean) => void;
    onStateChange: (state: TurnActivityState, message?: string) => void;
    onError: (kind: 'denied' | 'no-speech' | 'unavailable', message: string) => void;
    onComplete?: (finalText: string) => void;
  }): () => void {
    this.cancelAll();
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      opts.onError(
        'unavailable',
        opts.lang === 'zh'
          ? '本地语音识别不可用，请检查本地语音支持后重试。'
          : 'On-device voice recognition is unavailable. Check local speech support and try again.',
      );
      return () => {};
    }

    const myToken = this.token;
    const recognition = new Ctor();
    recognition.lang = opts.locale;
    recognition.interimResults = true;
    recognition.continuous = false;

    let enforcedLocal = false;
    try {
      if ('processLocally' in recognition) {
        recognition.processLocally = true;
        enforcedLocal = recognition.processLocally === true;
      }
    } catch {
      enforcedLocal = false;
    }

    if (!enforcedLocal) {
      opts.onError(
        'unavailable',
        opts.lang === 'zh'
          ? '此浏览器无法强制开启仅本地识别，已停用麦克风，请检查本地语音支持后重试。'
          : 'This browser cannot enforce on-device-only recognition. Check local speech support and try again.',
      );
      return () => {};
    }

    let receivedTranscript = false;
    let latestFinalText = '';
    let settled = false;
    let phase: 'starting' | 'active' | 'finalizing' = 'starting';
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const isCurrent = () => !settled && myToken === this.token;

    const release = () => {
      settled = true;
      clearTimeout(watchdog);
      this.activeRecognition = null;
      if ('onstart' in recognition) recognition.onstart = null;
      if ('onaudiostart' in recognition) recognition.onaudiostart = null;
      if ('onaudioend' in recognition) recognition.onaudioend = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
    };

    const cancel = () => {
      release();
      try {
        recognition.abort();
      } catch {
        // The native turn may have already closed.
      }
    };

    const fail = (kind: 'denied' | 'no-speech' | 'unavailable', message: string) => {
      if (!isCurrent()) return;
      cancel();
      opts.onError(kind, message);
    };

    const schedule = (delay: number, callback: () => void) => {
      clearTimeout(watchdog);
      watchdog = setTimeout(callback, delay);
    };

    const awaitFinalResult = () => {
      if (!isCurrent() || phase === 'finalizing') return;
      phase = 'finalizing';
      schedule(RECOGNITION_FINAL_TIMEOUT_MS, () =>
        fail('unavailable', opts.lang === 'zh'
          ? '本地语音识别未能完成，请重新录音。'
          : 'On-device recognition did not finish. Please try recording again.'),
      );
    };

    const stop = () => {
      if (!isCurrent()) return;
      awaitFinalResult();
      try {
        recognition.stop();
      } catch {
        // The finalization timer also covers a failed native stop.
      }
    };

    const markStarted = () => {
      if (!isCurrent() || phase !== 'starting') return;
      phase = 'active';
      schedule(RECOGNITION_TURN_LIMIT_MS, stop);
    };

    this.activeRecognition = { cancel, stop };
    if ('onstart' in recognition) recognition.onstart = markStarted;
    if ('onaudiostart' in recognition) recognition.onaudiostart = markStarted;
    if ('onaudioend' in recognition) recognition.onaudioend = awaitFinalResult;

    recognition.onresult = (ev) => {
      if (!isCurrent()) return;
      markStarted();
      let combined = '';
      let finalCombined = '';
      let hasFinal = false;
      for (let i = 0; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        if (res.length > 0) {
          const piece = res[0].transcript;
          combined += piece;
          if (res.isFinal) {
            finalCombined += piece;
          }
        }
        if (res.isFinal) {
          hasFinal = true;
        }
      }
      if (combined.trim()) {
        receivedTranscript = true;
      }
      latestFinalText = finalCombined.trim();
      opts.onTranscript(combined, hasFinal);
      if (hasFinal && isCurrent()) {
        awaitFinalResult();
        opts.onStateChange('processing');
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        fail(
          'denied',
          opts.lang === 'zh'
            ? '麦克风权限被拒绝，请在浏览器设置中允许麦克风后重试。'
            : 'Microphone permission was denied. Allow microphone access in browser settings and try again.',
        );
      } else if (ev.error === 'no-speech') {
        fail(
          'no-speech',
          opts.lang === 'zh'
            ? '没有听到声音，请靠近麦克风再试一次。'
            : 'No speech was detected. Please try speaking again.',
        );
      } else {
        // Our own cancel removes the handler before calling abort().
        fail(
          'unavailable',
          opts.lang === 'zh'
            ? '本地语音识别中断，请重新录音。'
            : 'On-device recognition was interrupted. Please try recording again.',
        );
      }
    };

    recognition.onend = () => {
      if (!isCurrent()) return;
      release();
      if (receivedTranscript) {
        opts.onStateChange('review');
        if (latestFinalText && myToken === this.token) opts.onComplete?.(latestFinalText);
      } else {
        opts.onError(
          'no-speech',
          opts.lang === 'zh'
            ? '没有识别到内容，请再试一次。'
            : 'Nothing was heard. Please try speaking again.',
        );
      }
    };

    schedule(RECOGNITION_START_TIMEOUT_MS, () =>
      fail('unavailable', opts.lang === 'zh'
        ? '麦克风未能开始录音，请检查麦克风后重试。'
        : 'The microphone did not start. Check your microphone and try recording again.'),
    );
    opts.onStateChange('listening');
    try {
      if (isCurrent()) recognition.start();
    } catch {
      fail(
        'unavailable',
        opts.lang === 'zh'
          ? '无法启动麦克风，请检查麦克风权限或连接后重试。'
          : 'Could not start the microphone. Check permissions or microphone connection and try again.',
      );
    }

    return () => {
      if (isCurrent()) {
        this.cancelAll();
      }
    };
  }
}
