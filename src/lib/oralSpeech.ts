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
  install?: (opts: { langs: string[] }) => Promise<boolean>;
}

const LOCALE_PRIORITY: Record<OralLanguage, string[]> = {
  en: ['en-SG', 'en-US', 'en-GB'],
  zh: ['zh-SG', 'zh-CN', 'zh-TW'],
};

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
          ? '当前浏览器无法确认本地语音包，请直接打字输入回答。'
          : 'On-device voice input could not be verified in this browser. You can type your response below.',
    };
  }

  if (!canEnforceProcessLocally(Ctor)) {
    return {
      status: 'unavailable',
      matchedLocale: null,
      message:
        lang === 'zh'
          ? '此浏览器无法强制开启仅本地识别（processLocally），已停用麦克风，请直接打字。'
          : 'This browser cannot enforce on-device-only recognition. Please type your response below.',
    };
  }

  const candidates = LOCALE_PRIORITY[lang];

  try {
    let firstDownloadableLocale: string | null = null;
    for (const locale of candidates) {
      const availability = await Ctor.available({
        langs: [locale],
        processLocally: true,
      });
      if (availability === 'available') {
        return {
          status: 'ready',
          matchedLocale: locale,
          downloadableLocale: null,
          canInstall: false,
          message:
            lang === 'zh'
              ? `已就绪（本地语音包：${locale}）。点击即可开始说话，也可改用打字。`
              : `On-device voice is ready (${locale}). Tap to speak, or type below.`,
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
              ? `可安装本地语音包（${firstDownloadableLocale}）以启用离线识别，也可直接打字练习。`
              : `需要本地语音包（${firstDownloadableLocale}）才能离线识别，请直接打字练习。`
            : canInstall
              ? `An on-device speech pack (${firstDownloadableLocale}) is available to install, or you can type below.`
              : `An on-device speech pack (${firstDownloadableLocale}) is needed for local recognition. You can type below.`,
      };
    }

    return {
      status: 'unavailable',
      matchedLocale: null,
      downloadableLocale: null,
      canInstall: false,
      message:
        lang === 'zh'
          ? '未检测到可用的本地语音包，请改用打字完成练习。'
          : 'No on-device speech pack is available for this language. Please type below.',
    };
  } catch {
    return {
      status: 'unavailable',
      matchedLocale: null,
      downloadableLocale: null,
      canInstall: false,
      message:
        lang === 'zh'
          ? '无法确认本地语音支持，请直接打字输入。'
          : 'Could not verify on-device voice support. Please type below.',
    };
  }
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
    return Boolean(await Ctor.install({ langs: [locale] }));
  } catch {
    return false;
  }
}

export class OralSpeechController {
  private token = 0;
  private activeRecognition: SpeechRecognitionLike | null = null;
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
    if (this.activeRecognition) {
      const rec = this.activeRecognition;
      this.activeRecognition = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
  }

  /**
   * Gentle stop for recognition: asks the recognizer to finalize and deliver
   * any captured transcript, without discarding what was already heard.
   */
  stopListening(): void {
    if (this.activeRecognition) {
      try {
        this.activeRecognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }

  private playBundledSpeech(
    url: string,
    callbacks?: { onStart?: () => void; onEnd?: () => void },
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
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onUnavailable?: (message: string) => void;
    },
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
  }): () => void {
    this.cancelAll();
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      opts.onError(
        'unavailable',
        opts.lang === 'zh'
          ? '语音识别不可用，请改用打字。'
          : 'Voice recognition is unavailable. Please type instead.',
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
          ? '此浏览器无法强制开启仅本地识别，已停用麦克风，请改用打字。'
          : 'This browser cannot enforce on-device-only recognition. Please type instead.',
      );
      return () => {};
    }

    this.activeRecognition = recognition;
    let receivedTranscript = false;
    let hadError = false;

    recognition.onresult = (ev) => {
      if (myToken !== this.token) return;
      let combined = '';
      let hasFinal = false;
      for (let i = 0; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        if (res.length > 0) {
          combined += res[0].transcript;
        }
        if (res.isFinal) {
          hasFinal = true;
        }
      }
      if (combined.trim()) {
        receivedTranscript = true;
      }
      opts.onTranscript(combined, hasFinal);
      if (hasFinal) {
        opts.onStateChange('processing');
      }
    };

    recognition.onerror = (ev) => {
      if (myToken !== this.token) return;
      hadError = true;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        opts.onError(
          'denied',
          opts.lang === 'zh'
            ? '麦克风权限被拒绝，你可以直接打字输入回答。'
            : 'Microphone permission was denied. You can type your response below.',
        );
      } else if (ev.error === 'no-speech') {
        opts.onError(
          'no-speech',
          opts.lang === 'zh'
            ? '没有听到声音，你可以再试一次，或改用打字。'
            : 'No speech was detected. Try recording again or type below.',
        );
      } else if (ev.error === 'aborted') {
        // Intentional cancel; ignore
      } else {
        opts.onError(
          'unavailable',
          opts.lang === 'zh'
            ? '本地语音识别中断，请改用打字或重试。'
            : 'On-device recognition stopped. You can type below or try again.',
        );
      }
    };

    recognition.onend = () => {
      if (myToken !== this.token) return;
      if (this.activeRecognition === recognition) {
        this.activeRecognition = null;
      }
      if (!hadError) {
        if (receivedTranscript) {
          opts.onStateChange('review');
        } else {
          opts.onError(
            'no-speech',
            opts.lang === 'zh'
              ? '没有识别到内容，请再试一次或直接打字。'
              : 'Nothing was heard. Try again or type your response below.',
          );
        }
      }
    };

    opts.onStateChange('listening');
    try {
      recognition.start();
    } catch {
      if (myToken === this.token) {
        this.activeRecognition = null;
        opts.onError(
          'unavailable',
          opts.lang === 'zh'
            ? '无法启动麦克风，请改用打字。'
            : 'Could not start the microphone. Please type below.',
        );
      }
    }

    return () => {
      if (myToken === this.token) {
        this.cancelAll();
      }
    };
  }
}
