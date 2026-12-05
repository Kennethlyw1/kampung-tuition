export type VoiceSupportStatus =
  | 'checking'
  | 'ready'
  | 'recording'
  | 'processing'
  | 'download-needed'
  | 'denied'
  | 'unavailable';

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

interface SpeechRecognitionLike {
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

interface SpeechRecognitionConstructorLike {
  new (): SpeechRecognitionLike;
  available?: (opts: { langs: string[]; processLocally?: boolean }) => Promise<string>;
  install?: (opts: { langs: string[] }) => Promise<boolean>;
}

function getSpeechCtor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  return (win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null) as
    | SpeechRecognitionConstructorLike
    | null;
}

/**
 * Detect whether on-device speech recognition is supported and has a local
 * English language pack available, without silently enabling cloud speech.
 */
export async function checkLocalVoiceSupport(): Promise<{
  status: VoiceSupportStatus;
  message: string;
}> {
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    return {
      status: 'unavailable',
      message: 'Voice input is unavailable in this browser. Type your explanation below.',
    };
  }

  if (typeof Ctor.available === 'function') {
    try {
      const availability = await Ctor.available({
        langs: ['en-SG', 'en-US', 'en-GB'],
        processLocally: true,
      });
      if (availability === 'available') {
        return {
          status: 'ready',
          message: 'On-device voice input is ready. Tap Speak to record, or type below.',
        };
      }
      if (availability === 'downloadable' || availability === 'downloading') {
        return {
          status: 'download-needed',
          message:
            'An on-device English speech pack is needed for local recognition. You can install it or type below.',
        };
      }
      return {
        status: 'unavailable',
        message: 'On-device speech pack is unavailable. Type your explanation below.',
      };
    } catch {
      return {
        status: 'unavailable',
        message: 'Could not verify on-device voice support. Type your explanation below.',
      };
    }
  }

  // Older Web Speech implementations do not expose `available()` or `processLocally`;
  // do not silently route student speech to a remote server.
  const testInstance = new Ctor();
  if ('processLocally' in testInstance) {
    return {
      status: 'ready',
      message: 'On-device voice input is ready. Tap Speak to record, or type below.',
    };
  }

  return {
    status: 'unavailable',
    message:
      'This browser does not confirm on-device-only speech recognition. Type your explanation below.',
  };
}

export async function installLocalVoicePack(): Promise<boolean> {
  const Ctor = getSpeechCtor();
  if (!Ctor || typeof Ctor.install !== 'function') return false;
  try {
    return await Ctor.install({ langs: ['en-SG', 'en-US'] });
  } catch {
    return false;
  }
}

export function startLocalRecognition(handlers: {
  onTranscript: (text: string) => void;
  onStateChange: (status: VoiceSupportStatus, message: string) => void;
}): () => void {
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    handlers.onStateChange('unavailable', 'Voice input is unavailable. Type below.');
    return () => {};
  }

  const recognition = new Ctor();
  recognition.lang = 'en-SG';
  recognition.interimResults = true;
  recognition.continuous = false;
  if ('processLocally' in recognition) {
    recognition.processLocally = true;
  }

  let cancelled = false;
  let captured = '';

  recognition.onresult = (event) => {
    if (cancelled) return;
    let combined = '';
    for (let i = 0; i < event.results.length; i++) {
      combined += event.results[i][0]?.transcript ?? '';
    }
    captured = combined.trim();
    if (captured) {
      handlers.onTranscript(captured);
    }
  };

  recognition.onerror = (event) => {
    if (cancelled) return;
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      handlers.onStateChange(
        'denied',
        'Microphone permission was denied. You can type your explanation below.',
      );
      return;
    }
    if (event.error === 'no-speech') {
      handlers.onStateChange(
        'ready',
        'No speech was heard. Tap Speak again or type your explanation below.',
      );
      return;
    }
    handlers.onStateChange(
      'unavailable',
      'Voice recognition stopped. You can edit or type your explanation below.',
    );
  };

  recognition.onend = () => {
    if (cancelled) return;
    handlers.onStateChange(
      'ready',
      captured
        ? 'Transcript ready below. Edit it if needed, then tap "Use this explanation".'
        : 'Recording finished. Type or edit your explanation below.',
    );
  };

  try {
    handlers.onStateChange('recording', 'Listening on this device… tap Stop when done.');
    recognition.start();
  } catch {
    handlers.onStateChange('unavailable', 'Could not start microphone. Type below.');
  }

  return () => {
    cancelled = true;
    try {
      recognition.abort();
    } catch {
      // Ignore abort errors
    }
  };
}
