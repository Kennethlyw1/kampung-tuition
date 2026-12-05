import { describe, expect, it, vi } from 'vitest';
import { classifyTopicResponse, PRACTICE_TOPICS } from '../data/practiceTopics';
import {
  ENGLISH_EXAMINER_INTRO,
  MANDARIN_READING_INTRO,
  OralSpeechController,
  installLocalPack,
  probeLocalRecognition,
  selectLocalTtsVoice,
} from './oralSpeech';

describe('bundled examiner questions', () => {
  it.each([
    [PRACTICE_TOPICS['peer-support'].question.zh, 'zh', 'peer-support-zh.mp3'],
    [
      `${ENGLISH_EXAMINER_INTRO} ${PRACTICE_TOPICS['food-waste'].question.en}`,
      'en',
      'food-waste-en.mp3',
    ],
    [MANDARIN_READING_INTRO, 'zh', 'reading-zh.mp3'],
  ] as const)('plays "%s" without an installed synthesis voice', async (cue, lang, file) => {
    let requestedUrl: string | undefined;
    let endPlayback: (() => void) | undefined;
    const playStarted = vi.fn();
    class FakePromptAudio extends EventTarget {
      src: string;
      currentTime = 0;

      constructor(url: string) {
        super();
        this.src = url;
        requestedUrl = url;
        endPlayback = () => this.dispatchEvent(new Event('ended'));
      }

      play() {
        playStarted();
        this.dispatchEvent(new Event('playing'));
        return Promise.resolve();
      }

      pause() {}
    }

    vi.stubGlobal('Audio', FakePromptAudio);
    try {
      const controller = new OralSpeechController();
      const start = vi.fn();
      const end = vi.fn();
      const bundled = vi.fn();
      const playback = controller.speakLocal(cue, lang, false, {
        onStart: start,
        onEnd: end,
        onBundledAudio: bundled,
      });
      expect(requestedUrl).toBe(`/oral-audio/${file}`);
      expect(bundled).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ src: requestedUrl, currentTime: 0 }));
      expect(bundled).toHaveBeenCalledBefore(playStarted);
      expect(playStarted).toHaveBeenCalledBefore(start);
      expect(start).toHaveBeenCalledOnce();
      endPlayback?.();
      await expect(playback).resolves.toEqual({ played: true });
      expect(end).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not start bundled audio if its observer cancels the turn', async () => {
    const play = vi.fn(() => Promise.resolve());
    class FakePromptAudio extends EventTarget {
      play = play;
      pause() {}
    }

    vi.stubGlobal('Audio', FakePromptAudio);
    try {
      const controller = new OralSpeechController();
      const question = `${ENGLISH_EXAMINER_INTRO} ${PRACTICE_TOPICS['food-waste'].question.en}`;
      await expect(controller.speakLocal(question, 'en', false, {
        onBundledAudio: () => controller.cancelAll(),
      })).resolves.toEqual({ played: false, reason: 'cancelled' });
      expect(play).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('stops the clip when the learner leaves the turn', async () => {
    const pause = vi.fn();
    class FakePromptAudio extends EventTarget {
      play() {
        return Promise.resolve();
      }
      pause = pause;
    }

    vi.stubGlobal('Audio', FakePromptAudio);
    try {
      const controller = new OralSpeechController();
      const question = `${ENGLISH_EXAMINER_INTRO} ${PRACTICE_TOPICS['food-waste'].question.en}`;
      const playback = controller.speakLocal(question, 'en', false);
      controller.cancelAll();
      await expect(playback).resolves.toEqual({ played: false, reason: 'cancelled' });
      expect(pause).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('selects different bundled prompts for different learner answers', async () => {
    const requested: string[] = [];
    class FakePromptAudio extends EventTarget {
      constructor(url: string) {
        super();
        requested.push(url);
      }
      play() {
        this.dispatchEvent(new Event('ended'));
        return Promise.resolve();
      }
      pause() {}
    }

    vi.stubGlobal('Audio', FakePromptAudio);
    try {
      const controller = new OralSpeechController();
      for (const reply of ['We would talk to friends.', 'I might need to call my parents.']) {
        const route = classifyTopicResponse('canteen-recess', reply, 'en');
        const cue = `${route.acknowledgement} ${route.followUpQuestion}`;
        await expect(controller.speakLocal(cue, 'en', false)).resolves.toEqual({ played: true });
      }
      expect(new Set(requested).size).toBe(2);
      expect(requested.every((url) => url.startsWith('/oral-audio/'))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

function makeVoice(
  name: string,
  lang: string,
  localService: boolean,
): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    default: false,
    voiceURI: name,
  } as SpeechSynthesisVoice;
}

describe('selectLocalTtsVoice', () => {
  it('ignores non-local (cloud) voices even if they match en-SG', () => {
    const voices = [
      makeVoice('Cloud SG', 'en-SG', false),
      makeVoice('Local US', 'en-US', true),
    ];
    const picked = selectLocalTtsVoice(voices, 'en');
    expect(picked?.name).toBe('Local US');
  });

  it('prefers en-SG over en-US and en-GB when localService is true', () => {
    const voices = [
      makeVoice('Local GB', 'en-GB', true),
      makeVoice('Local US', 'en-US', true),
      makeVoice('Local SG', 'en-SG', true),
    ];
    expect(selectLocalTtsVoice(voices, 'en')?.name).toBe('Local SG');
  });

  it('prefers zh-SG over zh-CN and zh-TW when localService is true', () => {
    const voices = [
      makeVoice('Local TW', 'zh-TW', true),
      makeVoice('Local CN', 'zh-CN', true),
      makeVoice('Local SG', 'zh-SG', true),
    ];
    expect(selectLocalTtsVoice(voices, 'zh')?.name).toBe('Local SG');
  });

  it('returns null when only cloud voices are present', () => {
    const voices = [makeVoice('Cloud CN', 'zh-CN', false)];
    expect(selectLocalTtsVoice(voices, 'zh')).toBeNull();
  });

  it('rejects non-Mandarin zh-HK Cantonese voice even when localService is true', () => {
    const voices = [makeVoice('Local HK Cantonese', 'zh-HK', true)];
    expect(selectLocalTtsVoice(voices, 'zh')).toBeNull();
  });
});

describe('local speech pack availability', () => {
  it('checks another same-language locale after a probe rejects', async () => {
    const available = vi.fn()
      .mockRejectedValueOnce(new Error('Locale check failed'))
      .mockResolvedValueOnce('available');
    vi.stubGlobal('window', {
      SpeechRecognition: class {
        processLocally = false;
        static available = available;
      },
    });

    try {
      await expect(probeLocalRecognition('en')).resolves.toMatchObject({
        status: 'ready',
        matchedLocale: 'en-US',
      });
      expect(available.mock.calls).toEqual([
        [{ langs: ['en-SG'], processLocally: true }],
        [{ langs: ['en-US'], processLocally: true }],
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ['en', 'unavailable', /desktop Chrome/],
    ['zh', 'unavailable', /电脑上的 Chrome/],
    ['en', 'error', /Could not verify on-device voice support/],
  ] as const)('explains %s local voice setup when checks return %s', async (lang, result, message) => {
    const available = vi.fn(async () => {
      if (result === 'error') throw new Error('Locale check failed');
      return result;
    });
    vi.stubGlobal('window', {
      SpeechRecognition: class {
        processLocally = false;
        static available = available;
      },
    });

    try {
      const support = await probeLocalRecognition(lang);
      expect(support).toMatchObject({
        status: 'unavailable',
        matchedLocale: null,
        downloadableLocale: null,
        canInstall: false,
      });
      expect(support.message).toMatch(message);
      expect(available).toHaveBeenCalledTimes(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('processLocally fail-closed enforcement', () => {
  it('fails closed when available() returns available but processLocally is read-only false, and never calls start()', async () => {
    const startSpy = vi.fn();
    class ReadOnlyProcessLocallyRecognition {
      lang = 'en-SG';
      interimResults = true;
      continuous = false;
      onresult = null;
      onerror = null;
      onend = null;
      get processLocally() {
        return false;
      }
      set processLocally(_v: boolean) {
        // Silently ignore writes (simulates read-only false property)
      }
      static async available() {
        return 'available';
      }
      start() {
        startSpy();
      }
      stop() {}
      abort() {}
    }

    const g = globalThis as unknown as { window?: Record<string, unknown> };
    const prevWindow = g.window;
    g.window = { SpeechRecognition: ReadOnlyProcessLocallyRecognition };

    try {
      const probe = await probeLocalRecognition('en');
      expect(probe.status).toBe('unavailable');

      const ctrl = new OralSpeechController();
      const onError = vi.fn();
      ctrl.startListening({
        lang: 'en',
        locale: 'en-SG',
        onTranscript: vi.fn(),
        onStateChange: vi.fn(),
        onError,
      });

      expect(onError).toHaveBeenCalledWith('unavailable', expect.any(String));
      expect(startSpy).not.toHaveBeenCalled();
    } finally {
      g.window = prevWindow;
    }
  });

  it('reports exact downloadableLocale without auto-installing, and installs only on explicit opt-in', async () => {
    const installSpy = vi.fn(async (_opts: { langs: string[]; processLocally?: boolean }) => true);
    const startSpy = vi.fn();
    let installed = false;

    class DownloadableRecognition {
      lang = 'zh-SG';
      interimResults = true;
      continuous = false;
      processLocally = true;
      onresult = null;
      onerror = null;
      onend = null;
      static async available({ langs }: { langs: string[]; processLocally?: boolean }) {
        if (langs.includes('zh-SG')) {
          return installed ? 'available' : 'downloadable';
        }
        return 'unavailable';
      }
      static async install(opts: { langs: string[]; processLocally?: boolean }) {
        installed = true;
        return installSpy(opts);
      }
      start() {
        startSpy();
      }
      stop() {}
      abort() {}
    }

    const g = globalThis as unknown as { window?: Record<string, unknown> };
    const prevWindow = g.window;
    g.window = { SpeechRecognition: DownloadableRecognition };

    try {
      const before = await probeLocalRecognition('zh');
      expect(before.status).toBe('download-needed');
      expect(before.downloadableLocale).toBe('zh-SG');
      expect(before.canInstall).toBe(true);
      expect(installSpy).not.toHaveBeenCalled();

      const ok = await installLocalPack('zh-SG');
      expect(ok).toBe(true);
      expect(installSpy).toHaveBeenCalledWith({ langs: ['zh-SG'], processLocally: true });
      expect(startSpy).not.toHaveBeenCalled();
      expect(before.message).not.toMatch(/type|打字/i);

      const after = await probeLocalRecognition('zh');
      expect(after.status).toBe('ready');
      expect(after.matchedLocale).toBe('zh-SG');
    } finally {
      g.window = prevWindow;
    }
  });

  it('ignores late recognition onresult callbacks after cancelAll()', () => {
    const holder: { onresult: ((ev: unknown) => void) | null } = { onresult: null };
    class LateCallbackRecognition {
      lang = 'en-SG';
      interimResults = true;
      continuous = false;
      processLocally = true;
      onresult: ((ev: unknown) => void) | null = null;
      onerror = null;
      onend = null;
      start() {
        holder.onresult = this.onresult;
      }
      stop() {}
      abort() {}
    }

    const g = globalThis as unknown as { window?: Record<string, unknown> };
    const prevWindow = g.window;
    g.window = { SpeechRecognition: LateCallbackRecognition };

    try {
      const ctrl = new OralSpeechController();
      const onTranscript = vi.fn();
      ctrl.startListening({
        lang: 'en',
        locale: 'en-SG',
        onTranscript,
        onStateChange: vi.fn(),
        onError: vi.fn(),
      });

      ctrl.cancelAll();
      // Simulate a late recognition callback arriving after cancelAll
      holder.onresult?.({
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: 'Stale late text' } },
        },
      });
      expect(onTranscript).not.toHaveBeenCalled();
    } finally {
      g.window = prevWindow;
    }
  });
});

describe('OralSpeechController cancellation & late callbacks', () => {
  it('increments token on cancelAll and ignores late callbacks', () => {
    const ctrl = new OralSpeechController();
    const initial = ctrl.getCurrentToken();
    ctrl.cancelAll();
    expect(ctrl.getCurrentToken()).toBe(initial + 1);
  });

  it('distinguishes gentle stopListening from cancelAll', () => {
    const stopSpy = vi.fn();
    const abortSpy = vi.fn();
    class FakeRecognition {
      lang = 'en-SG';
      interimResults = true;
      continuous = false;
      processLocally = true;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {}
      stop() {
        stopSpy();
      }
      abort() {
        abortSpy();
      }
    }
    const g = globalThis as unknown as { window?: Record<string, unknown> };
    const prevWindow = g.window;
    g.window = { SpeechRecognition: FakeRecognition };

    try {
      const ctrl = new OralSpeechController();
      const onState = vi.fn();
      const onTranscript = vi.fn();
      ctrl.startListening({
        lang: 'en',
        locale: 'en-SG',
        onTranscript,
        onStateChange: onState,
        onError: vi.fn(),
      });

      ctrl.stopListening();
      expect(stopSpy).toHaveBeenCalledTimes(1);
      expect(abortSpy).toHaveBeenCalledTimes(0);

      ctrl.cancelAll();
      expect(abortSpy).toHaveBeenCalledTimes(1);
    } finally {
      g.window = prevWindow;
    }
  });
});

describe('startListening onComplete turn advancement', () => {
  function setupMockRecognition() {
    const holder: {
      instance: {
        onstart: (() => void) | null;
        onaudiostart: (() => void) | null;
        onaudioend: (() => void) | null;
        onresult: ((ev: unknown) => void) | null;
        onerror: ((ev: unknown) => void) | null;
        onend: (() => void) | null;
        stop: ReturnType<typeof vi.fn>;
        abort: ReturnType<typeof vi.fn>;
      } | null;
    } = { instance: null };

    class ControllableRecognition {
      lang = 'en-SG';
      interimResults = true;
      continuous = false;
      processLocally = true;
      onstart: (() => void) | null = null;
      onaudiostart: (() => void) | null = null;
      onaudioend: (() => void) | null = null;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      stop = vi.fn(() => {
        this.onend?.();
      });
      abort = vi.fn();
      start() {
        holder.instance = this;
      }
    }

    const g = globalThis as unknown as { window?: Record<string, unknown> };
    const prevWindow = g.window;
    g.window = { SpeechRecognition: ControllableRecognition };

    return {
      holder,
      restore: () => {
        g.window = prevWindow;
      },
    };
  }

  it('invokes onComplete once with nonempty final text on natural end or stop, preserving review', () => {
    const { holder, restore } = setupMockRecognition();
    try {
      const ctrl = new OralSpeechController();
      const onTranscript = vi.fn();
      const onStateChange = vi.fn();
      const onComplete = vi.fn();

      ctrl.startListening({
        lang: 'en',
        locale: 'en-SG',
        onTranscript,
        onStateChange,
        onError: vi.fn(),
        onComplete,
      });

      holder.instance?.onresult?.({
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: '  We would talk more  ' } },
        },
      });

      ctrl.stopListening();
      // Duplicate late onend must not fire onComplete twice
      holder.instance?.onend?.();

      expect(onTranscript).toHaveBeenCalledWith('  We would talk more  ', true);
      expect(onStateChange).toHaveBeenCalledWith('review');
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(onComplete).toHaveBeenCalledWith('We would talk more');
    } finally {
      restore();
    }
  });

  it('does not invoke onComplete for interim-only results', () => {
    const { holder, restore } = setupMockRecognition();
    try {
      const ctrl = new OralSpeechController();
      const onTranscript = vi.fn();
      const onStateChange = vi.fn();
      const onComplete = vi.fn();

      ctrl.startListening({
        lang: 'en',
        locale: 'en-SG',
        onTranscript,
        onStateChange,
        onError: vi.fn(),
        onComplete,
      });

      holder.instance?.onresult?.({
        results: {
          length: 1,
          0: { isFinal: false, length: 1, 0: { transcript: 'We would...' } },
        },
      });
      holder.instance?.onend?.();

      expect(onTranscript).toHaveBeenCalledWith('We would...', false);
      expect(onStateChange).toHaveBeenCalledWith('review');
      expect(onComplete).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it('ignores errors, cancellations, and stale callbacks without invoking onComplete, and omits typing copy', () => {
    const { holder, restore } = setupMockRecognition();
    try {
      const ctrl = new OralSpeechController();
      const onComplete = vi.fn();
      const onError = vi.fn();

      ctrl.startListening({
        lang: 'zh',
        locale: 'zh-SG',
        onTranscript: vi.fn(),
        onStateChange: vi.fn(),
        onError,
        onComplete,
      });

      const firstRec = holder.instance;
      firstRec?.onresult?.({
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: '我们可以多聊天' } },
        },
      });
      // Cancel before end -> stale onend must be ignored
      ctrl.cancelAll();
      firstRec?.onend?.();
      expect(onComplete).not.toHaveBeenCalled();

      // New turn that errors -> onComplete must not fire and error copy must not mention typing
      ctrl.startListening({
        lang: 'en',
        locale: 'en-SG',
        onTranscript: vi.fn(),
        onStateChange: vi.fn(),
        onError,
        onComplete,
      });
      holder.instance?.onerror?.({ error: 'not-allowed' });
      holder.instance?.onend?.();

      expect(onComplete).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith('denied', expect.any(String));
      const errMsg = onError.mock.calls[0][1] as string;
      expect(errMsg).not.toMatch(/type|打字/i);
    } finally {
      restore();
    }
  });

  function startTimedRecognition(lang: 'en' | 'zh' = 'en') {
    const controller = new OralSpeechController();
    const onError = vi.fn();
    const onComplete = vi.fn();
    const onStateChange = vi.fn();
    controller.startListening({
      lang,
      locale: lang === 'en' ? 'en-SG' : 'zh-SG',
      onTranscript: vi.fn(),
      onStateChange,
      onError,
      onComplete,
    });
    return { controller, onError, onComplete, onStateChange };
  }

  it.each([
    ['en', /interrupted.*try recording again/i],
    ['zh', /中断.*重新录音/],
  ] as const)('reports an unexpected browser abort as a retry in %s', (lang, message) => {
    vi.useFakeTimers();
    const { holder, restore } = setupMockRecognition();
    try {
      const { onError, onComplete } = startTimedRecognition(lang);
      const recognition = holder.instance!;
      const lateEnd = recognition.onend;
      recognition.onerror?.({ error: 'aborted' });
      lateEnd?.();

      expect(onError).toHaveBeenCalledExactlyOnceWith('unavailable', expect.stringMatching(message));
      expect(onComplete).not.toHaveBeenCalled();
      expect(recognition.abort).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      restore();
      vi.useRealTimers();
    }
  });

  it('reports a retry and releases the microphone if capture never starts', () => {
    vi.useFakeTimers();
    const { holder, restore } = setupMockRecognition();
    try {
      const { onError, onComplete } = startTimedRecognition();
      const recognition = holder.instance!;
      const lateStart = recognition.onaudiostart;

      vi.advanceTimersByTime(14_999);
      expect(onError).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      lateStart?.();

      expect(onError).toHaveBeenCalledExactlyOnceWith('unavailable', expect.stringMatching(/did not start/));
      expect(recognition.abort).toHaveBeenCalledOnce();
      expect(onComplete).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      restore();
      vi.useRealTimers();
    }
  });

  it('does not advance on a final transcript if the native end event never arrives', () => {
    vi.useFakeTimers();
    const { holder, restore } = setupMockRecognition();
    try {
      const { onError, onComplete, onStateChange } = startTimedRecognition();
      const recognition = holder.instance!;
      const lateEnd = recognition.onend;
      recognition.onstart?.();
      recognition.onresult?.({
        results: [{ isFinal: true, length: 1, 0: { transcript: 'We would talk more.' } }],
      });

      expect(onStateChange).toHaveBeenLastCalledWith('processing');
      vi.advanceTimersByTime(8_000);
      lateEnd?.();

      expect(onError).toHaveBeenCalledExactlyOnceWith('unavailable', expect.stringMatching(/did not finish/));
      expect(recognition.abort).toHaveBeenCalledOnce();
      expect(onComplete).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      restore();
      vi.useRealTimers();
    }
  });

  it('allows two minutes of capture, then asks the browser to finish with a bounded grace period', () => {
    vi.useFakeTimers();
    const { holder, restore } = setupMockRecognition();
    try {
      const { onError, onComplete } = startTimedRecognition();
      const recognition = holder.instance!;
      recognition.stop.mockImplementation(() => {});
      recognition.onaudiostart?.();

      vi.advanceTimersByTime(119_999);
      expect(recognition.stop).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(recognition.stop).toHaveBeenCalledOnce();
      expect(recognition.abort).not.toHaveBeenCalled();
      vi.advanceTimersByTime(8_000);

      expect(onError).toHaveBeenCalledExactlyOnceWith('unavailable', expect.stringMatching(/did not finish/));
      expect(recognition.abort).toHaveBeenCalledOnce();
      expect(onComplete).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      restore();
      vi.useRealTimers();
    }
  });

  it('cancels silently even if the browser dispatches an abort after the app stops the turn', () => {
    vi.useFakeTimers();
    const { holder, restore } = setupMockRecognition();
    try {
      const { controller, onError, onComplete } = startTimedRecognition();
      const recognition = holder.instance!;
      const lateError = recognition.onerror;
      controller.cancelAll();
      lateError?.({ error: 'aborted' });
      vi.runAllTimers();

      expect(recognition.abort).toHaveBeenCalledOnce();
      expect(onError).not.toHaveBeenCalled();
      expect(onComplete).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      restore();
      vi.useRealTimers();
    }
  });
});
