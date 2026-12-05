import type { NarrationCue } from '../data/lesson';

export interface PlaybackCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

class TutorAudioPlayer {
  private currentAudio: HTMLAudioElement | null = null;
  private activeToken = 0;

  stop(): void {
    this.activeToken += 1;
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        this.currentAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  async playCue(
    cue: NarrationCue,
    muted: boolean,
    callbacks?: PlaybackCallbacks,
  ): Promise<{ source: 'bundled-wav' | 'local-tts' | 'muted' | 'unavailable'; voiceName?: string }> {
    this.stop();
    if (muted) {
      callbacks?.onEnd?.();
      return { source: 'muted' };
    }

    const token = this.activeToken;
    callbacks?.onStart?.();

    // 1. Try bundled WAV clip first
    if (typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(cue.audioFile);
        this.currentAudio = audio;
        const played = await new Promise<boolean>((resolve) => {
          const onEnded = () => {
            cleanup();
            resolve(true);
          };
          const onError = () => {
            cleanup();
            resolve(false);
          };
          const cleanup = () => {
            audio.removeEventListener('ended', onEnded);
            audio.removeEventListener('error', onError);
          };
          audio.addEventListener('ended', onEnded);
          audio.addEventListener('error', onError);
          audio.play().catch(() => {
            cleanup();
            resolve(false);
          });
        });

        if (token !== this.activeToken) {
          return { source: 'bundled-wav' };
        }
        if (played) {
          callbacks?.onEnd?.();
          return { source: 'bundled-wav', voiceName: 'Bundled SAPI WAV' };
        }
      } catch {
        // Fall through to local SpeechSynthesis
      }
    }

    if (token !== this.activeToken) {
      return { source: 'unavailable' };
    }

    // 2. Fallback to local-service browser SpeechSynthesis
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices();
      const localEn =
        voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('en-sg')) ??
        voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('en')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (localEn || voices.length === 0) {
        const utterance = new SpeechSynthesisUtterance(cue.spokenText);
        if (localEn) utterance.voice = localEn;
        utterance.lang = localEn?.lang || 'en-SG';
        utterance.rate = 0.96;

        return new Promise((resolve) => {
          utterance.onend = () => {
            if (token === this.activeToken) callbacks?.onEnd?.();
            resolve({ source: 'local-tts', voiceName: localEn?.name ?? 'Default local voice' });
          };
          utterance.onerror = () => {
            if (token === this.activeToken) callbacks?.onError?.('Speech playback failed.');
            resolve({ source: 'unavailable' });
          };
          window.speechSynthesis.speak(utterance);
        });
      }
    }

    callbacks?.onError?.('Audio playback is unavailable on this device. Captions remain visible.');
    return { source: 'unavailable' };
  }
}

export const tutorAudio = new TutorAudioPlayer();
