import { describe, expect, it, vi } from 'vitest';
import {
  OralSpeechController,
  installLocalPack,
  probeLocalRecognition,
  selectLocalTtsVoice,
} from './oralSpeech';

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
    const installSpy = vi.fn(async (_opts: { langs: string[] }) => true);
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
      static async install(opts: { langs: string[] }) {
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
      expect(installSpy).toHaveBeenCalledWith({ langs: ['zh-SG'] });
      expect(startSpy).not.toHaveBeenCalled();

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
