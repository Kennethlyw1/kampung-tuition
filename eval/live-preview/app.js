const LIVE_ENDPOINT = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const openingRequest = {
  en: 'Begin the adult practice now in English. Ask only: Should students put their phones away during recess? Why? Then wait for my spoken answer.',
  zh: '请用华语开始成人模拟口试。先简短问候，并请我朗读屏幕上的短文，等我朗读完后再问关于课间使用手机的问题。',
};

// Keep the judge code only in this page's memory, and remove it from browser history.
let invite = null;
function captureInvite() {
  const code = new URLSearchParams(window.location.hash.slice(1)).get('invite');
  if (code === null) return false;
  invite = /^[A-Za-z0-9_-]{22,256}$/.test(code) ? code : null;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  return true;
}
captureInvite();

const startButton = document.querySelector('#start');
const stopButton = document.querySelector('#stop');
const languageSelect = document.querySelector('#language');
const adultNotice = document.querySelector('#adult-notice');
const adultAcknowledgement = document.querySelector('#adult-ack');
const modeBadge = document.querySelector('#mode');
const modeDescription = document.querySelector('#mode-description');
const examiner = document.querySelector('.examiner');
const status = document.querySelector('#status');
const caption = document.querySelector('#tutor-caption');
const stimulus = document.querySelector('#practice-video');
const portrait = document.querySelector('#examiner-image');
const examinerMouth = document.querySelector('.examiner-mouth');
const readingPassage = document.querySelector('#reading-passage');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

const MOUTH_FFT_SIZE = 256;
const MOUTH_SILENCE_FLOOR = 0.015;
const MOUTH_SPEECH_CEILING = 0.18;
const MOUTH_ATTACK_MS = 45;
const MOUTH_RELEASE_MS = 95;
const MOUTH_REST_EPSILON = 0.015;

let config;
let currentSession;

function setMouthOpacity(level) {
  if (!examinerMouth) return;
  const clamped = level <= MOUTH_REST_EPSILON || reducedMotion?.matches ? 0 : Math.min(1, level);
  examinerMouth.style.opacity = clamped === 0 ? '0' : clamped.toFixed(3);
}

function stopMouthMotion(session) {
  if (session?.mouthFrame) {
    cancelAnimationFrame(session.mouthFrame);
    session.mouthFrame = 0;
  }
  if (session) {
    session.mouthLevel = 0;
    session.mouthTickAt = 0;
  }
  setMouthOpacity(0);
}

function ensureOutputAnalyser(session) {
  if (!session?.context) return null;
  if (session.outputAnalyser) return session.outputAnalyser;
  const analyser = session.context.createAnalyser();
  analyser.fftSize = MOUTH_FFT_SIZE;
  analyser.smoothingTimeConstant = 0;
  analyser.connect(session.context.destination);
  session.outputAnalyser = analyser;
  session.outputSamples = new Float32Array(analyser.fftSize);
  return analyser;
}

function sampleOutputLevel(session) {
  const analyser = session.outputAnalyser;
  const samples = session.outputSamples;
  if (!analyser || !samples) return 0;
  analyser.getFloatTimeDomainData(samples);
  let sumSquares = 0;
  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index];
    sumSquares += sample * sample;
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  if (rms <= MOUTH_SILENCE_FLOOR) return 0;
  const normalized = Math.min(1, (rms - MOUTH_SILENCE_FLOOR) / (MOUTH_SPEECH_CEILING - MOUTH_SILENCE_FLOOR));
  return Math.pow(normalized, 0.72);
}

function isTutorAudioActive(session) {
  if (!session || currentSession !== session || examiner.dataset.state !== 'speaking') return false;
  if (session.sources.size > 0) return true;
  return Boolean(session.player && !session.player.paused && !session.player.ended);
}

function startMouthMotion(session) {
  if (!session || !examinerMouth || examinerMouth.hidden || reducedMotion?.matches) {
    stopMouthMotion(session);
    return;
  }
  if (!session.outputAnalyser || !isTutorAudioActive(session)) {
    stopMouthMotion(session);
    return;
  }
  if (session.mouthFrame) return;

  const step = (now) => {
    if (!isTutorAudioActive(session) || reducedMotion?.matches || !session.outputAnalyser) {
      stopMouthMotion(session);
      return;
    }
    const dtMs = session.mouthTickAt ? Math.min(100, Math.max(1, now - session.mouthTickAt)) : 16;
    session.mouthTickAt = now;
    const target = sampleOutputLevel(session);
    const tauMs = target > session.mouthLevel ? MOUTH_ATTACK_MS : MOUTH_RELEASE_MS;
    const blend = 1 - Math.exp(-dtMs / tauMs);
    let next = session.mouthLevel + (target - session.mouthLevel) * blend;
    if (target === 0 && next < MOUTH_REST_EPSILON) next = 0;
    session.mouthLevel = next;
    setMouthOpacity(next);
    session.mouthFrame = requestAnimationFrame(step);
  };

  session.mouthFrame = requestAnimationFrame(step);
}

function renderState(state, message) {
  examiner.dataset.state = state;
  status.textContent = message;
  if (state !== 'speaking') stopMouthMotion(currentSession);
}

function refreshControls() {
  const live = config?.mode === 'live';
  startButton.disabled = !config || Boolean(currentSession) || Boolean(live && (
    (config.inviteRequired && !invite) || !adultAcknowledgement.checked
  ));
  stopButton.disabled = !currentSession;
  languageSelect.disabled = Boolean(currentSession);
  adultAcknowledgement.disabled = Boolean(currentSession);
  readingPassage.hidden = !live || languageSelect.value !== 'zh';
}

function clearOutput(session) {
  stopMouthMotion(session);
  for (const source of session.sources) {
    source.onended = null;
    source.stop();
    source.disconnect();
  }
  session.sources.clear();
  session.nextOutputAt = 0;
}

function stopSession(session, message, state = 'idle') {
  if (!session || currentSession !== session) return;
  currentSession = null;
  stopMouthMotion(session);
  clearTimeout(session.deadline);
  clearTimeout(session.mockWait);
  session.abort.abort();
  if (session.mockSource) {
    session.mockSource.disconnect();
    session.mockSource = null;
  }
  if (session.player) {
    session.player.pause();
    session.player.removeAttribute('src');
    session.player.load();
  }
  if (session.stream) {
    session.stream.getTracks().forEach((track) => track.stop());
    session.stream = null;
  }
  if (session.worklet) {
    session.worklet.port.onmessage = null;
    session.worklet.disconnect();
  }
  session.microphone?.disconnect();
  clearOutput(session);
  if (session.outputAnalyser) {
    session.outputAnalyser.disconnect();
    session.outputAnalyser = null;
    session.outputSamples = null;
  }
  if (session.context) void session.context.close().catch(() => {});
  if (session.socket && session.socket.readyState < WebSocket.CLOSING) session.socket.close(1000);
  caption.hidden = true;
  caption.textContent = '';
  renderState(state, message);
  refreshControls();
}

function playMockClip(session, filename, finished) {
  stopMouthMotion(session);
  if (session.mockSource) {
    session.mockSource.disconnect();
    session.mockSource = null;
  }
  const clip = new Audio(`./audio/${filename}`);
  session.player = clip;
  if (window.AudioContext) {
    try {
      session.context ??= new window.AudioContext();
      void session.context.resume().catch(() => {});
      const analyser = ensureOutputAnalyser(session);
      if (analyser) {
        session.mockSource = session.context.createMediaElementSource(clip);
        session.mockSource.connect(analyser);
      }
    } catch {
      // Fall back to direct media playback if Web Audio routing is unavailable.
    }
  }
  const active = () => currentSession === session && session.player === clip;
  const failed = () => {
    if (active()) stopSession(session, 'The mock audio could not play. Try starting again.', 'error');
  };
  clip.addEventListener('playing', () => {
    if (!active()) return;
    renderState('speaking', 'Mock tutor speaking · prerecorded audio');
    startMouthMotion(session);
  }, { once: true });
  clip.addEventListener('ended', () => {
    if (!active()) return;
    stopMouthMotion(session);
    finished();
  }, { once: true });
  clip.addEventListener('error', failed, { once: true });
  void clip.play().catch(failed);
}

function runMock(session) {
  renderState('connecting', 'Loading prerecorded mock audio…');
  playMockClip(session, `canteen-recess-${session.language}.mp3`, () => {
    renderState('listening', 'Simulating a fictional reply · microphone off');
    session.mockWait = setTimeout(() => {
      if (currentSession !== session) return;
      playMockClip(session, `followup-canteen-recess-social-connection-${session.language}.mp3`, () => {
        stopSession(session, 'Mock complete · no microphone or Gemini connection used.');
      });
    }, 950);
  });
}

function updateLiveStatus(session) {
  if (currentSession !== session || !session.ready) return;
  session.listening = session.turnComplete && session.sources.size === 0;
  if (session.sources.size > 0) {
    renderState('speaking', 'Tutor speaking · microphone audio paused');
    startMouthMotion(session);
  } else if (session.listening) {
    renderState('listening', 'Listening · reply aloud when ready');
  } else {
    renderState('connecting', 'Tutor preparing a response…');
  }
}

function enqueueOutput(session, inlineData) {
  if (!inlineData?.mimeType?.startsWith('audio/pcm') || !inlineData.data) return;
  const bytes = Uint8Array.from(atob(inlineData.data), (char) => char.charCodeAt(0));
  const length = Math.floor(bytes.byteLength / 2);
  if (!length) return;
  const pcm = new DataView(bytes.buffer);
  const rate = Number(inlineData.mimeType.match(/(?:^|;)\s*rate=(\d+)/i)?.[1] ?? '24000');
  if (rate < 8000 || rate > 48000) throw new Error('Invalid output rate');
  const buffer = session.context.createBuffer(1, length, rate);
  const output = buffer.getChannelData(0);
  for (let index = 0; index < length; index++) {
    output[index] = pcm.getInt16(index * 2, true) / 32768;
  }

  session.turnComplete = false;
  const source = session.context.createBufferSource();
  source.buffer = buffer;
  source.connect(ensureOutputAnalyser(session) ?? session.context.destination);
  source.onended = () => {
    source.disconnect();
    session.sources.delete(source);
    updateLiveStatus(session);
  };
  const when = Math.max(session.context.currentTime + 0.025, session.nextOutputAt);
  session.nextOutputAt = when + buffer.duration;
  source.start(when);
  session.sources.add(source);
  updateLiveStatus(session);
}

function receiveMessage(session, message) {
  if (currentSession !== session) return;
  if (message.error || message.goAway) {
    stopSession(session, 'The live connection ended. You can start a fresh preview.', 'error');
    return;
  }
  if ('setupComplete' in message && !session.ready) {
    session.ready = true;
    session.socket.send(JSON.stringify({ realtimeInput: { text: openingRequest[session.language] } }));
    updateLiveStatus(session);
  }
  const content = message.serverContent;
  if (!content || !session.ready) return;
  if (content.interrupted) {
    clearOutput(session);
    session.turnComplete = true;
  }
  for (const part of content.modelTurn?.parts ?? []) enqueueOutput(session, part.inlineData);
  if (content.outputTranscription?.text) {
    caption.textContent = (caption.textContent + content.outputTranscription.text).slice(-600);
    caption.hidden = false;
  }
  if (content.turnComplete) session.turnComplete = true;
  updateLiveStatus(session);
}

async function runLive(session) {
  renderState('connecting', 'Preparing the private live session…');
  const Context = window.AudioContext;
  if (!Context || !navigator.mediaDevices?.getUserMedia) {
    stopSession(session, 'Microphone access needs a supported browser and a secure connection.', 'error');
    return;
  }
  session.context = new Context();
  await session.context.resume();
  if (currentSession !== session) return;
  if (document.hidden) {
    stopSession(session, 'Preview stopped when you left this tab.');
    return;
  }

  renderState('connecting', 'Allow microphone access to continue the live preview.');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    video: false,
  });
  if (currentSession !== session || document.hidden) {
    stream.getTracks().forEach((track) => track.stop());
    stopSession(session, 'Preview stopped when you left this tab.');
    return;
  }
  session.stream = stream;
  for (const track of stream.getAudioTracks()) {
    track.addEventListener('ended', () => stopSession(session, 'Microphone disconnected. Start again to resume.', 'error'), { once: true });
  }

  renderState('connecting', 'Preparing the private live session…');
  await session.context.audioWorklet.addModule('./pcm-worklet.js');
  if (currentSession !== session) return;
  if (document.hidden) {
    stopSession(session, 'Preview stopped when you left this tab.');
    return;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (config.inviteRequired) headers.Authorization = `Bearer ${invite}`;
  const response = await fetch('./session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ language: session.language }),
    signal: session.abort.signal,
    mode: 'same-origin',
    redirect: 'error',
  });
  if (currentSession !== session) return;
  if (document.hidden) {
    stopSession(session, 'Preview stopped when you left this tab.');
    return;
  }
  if (!response.ok) {
    const message = response.status === 401 || response.status === 403
      ? 'This judge link is not authorized. Open the current private link and try again.'
      : 'The server could not start a live session. Try again later.';
    stopSession(session, message, 'error');
    return;
  }
  const { token, setup } = await response.json();
  if (currentSession !== session) return;
  if (document.hidden) {
    stopSession(session, 'Preview stopped when you left this tab.');
    return;
  }
  if (typeof token !== 'string' || !token || !setup || typeof setup !== 'object') {
    throw new Error('Invalid session response');
  }

  session.microphone = session.context.createMediaStreamSource(stream);
  session.worklet = new AudioWorkletNode(session.context, 'preview-microphone', { outputChannelCount: [1] });
  session.microphone.connect(session.worklet);
  session.worklet.connect(session.context.destination);
  session.worklet.port.onmessage = ({ data }) => {
    if (currentSession !== session || !session.listening || session.socket?.readyState !== WebSocket.OPEN) return;
    if (session.socket.bufferedAmount > 256_000) {
      stopSession(session, 'The connection is too slow for live speech. Start again to retry.', 'error');
      return;
    }
    let bytes = '';
    for (const sample of new Uint8Array(data)) bytes += String.fromCharCode(sample);
    session.socket.send(JSON.stringify({ realtimeInput: { audio: { data: btoa(bytes), mimeType: 'audio/pcm;rate=16000' } } }));
  };

  renderState('connecting', 'Connecting to Gemini 4 Live…');
  session.socket = new WebSocket(`${LIVE_ENDPOINT}?access_token=${encodeURIComponent(token)}`);
  session.socket.addEventListener('open', () => {
    if (currentSession === session) session.socket.send(JSON.stringify({ setup }));
  });
  session.socket.addEventListener('message', ({ data }) => {
    session.receive = session.receive.then(async () => {
      const text = typeof data === 'string' ? data : await data.text();
      receiveMessage(session, JSON.parse(text));
    }).catch(() => stopSession(session, 'Live audio could not be read. Start again to retry.', 'error'));
  });
  session.socket.addEventListener('error', () => stopSession(session, 'The live connection could not be opened. Start again to retry.', 'error'));
  session.socket.addEventListener('close', () => stopSession(session, 'The live connection closed. Start again to continue.'));
}

function startSession() {
  if (startButton.disabled) return;
  const session = {
    live: config.mode === 'live',
    language: languageSelect.value,
    abort: new AbortController(),
    sources: new Set(),
    nextOutputAt: 0,
    receive: Promise.resolve(),
    mouthFrame: 0,
    mouthLevel: 0,
    mouthTickAt: 0,
  };
  currentSession = session;
  refreshControls();
  stimulus.pause();
  session.deadline = setTimeout(() => {
    stopSession(session, `Preview ended after ${config.maxSeconds} seconds.`);
  }, config.maxSeconds * 1000);
  if (config.mode === 'mock') {
    runMock(session);
    return;
  }
  void runLive(session).catch((error) => {
    const message = error.name === 'NotAllowedError' || error.name === 'NotFoundError'
      ? 'Microphone access is unavailable. Check the browser permission and device, then start again.'
      : 'The browser could not start the live audio preview. Start again to retry.';
    stopSession(session, message, 'error');
  });
}

startButton.addEventListener('click', startSession);
stopButton.addEventListener('click', () => stopSession(currentSession, 'Preview stopped.'));
adultAcknowledgement.addEventListener('change', refreshControls);
window.addEventListener('hashchange', () => {
  if (!captureInvite()) return;
  if (currentSession) stopSession(currentSession, 'Preview stopped.');
  adultAcknowledgement.checked = false;
  if (config?.mode === 'live' && config.inviteRequired) {
    renderState('idle', invite ? 'Choose a language to begin.' : 'Open the private judge link to start the live preview.');
  }
  refreshControls();
});
window.addEventListener('pagehide', () => {
  if (currentSession) stopSession(currentSession, 'Preview stopped.');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && currentSession?.live) {
    stopSession(currentSession, 'Preview stopped when you left this tab.');
  }
});
stimulus.addEventListener('error', () => { stimulus.hidden = true; });
portrait.addEventListener('error', () => {
  portrait.hidden = true;
  if (examinerMouth) examinerMouth.hidden = true;
  stopMouthMotion(currentSession);
});
examinerMouth?.addEventListener('error', () => {
  examinerMouth.hidden = true;
  stopMouthMotion(currentSession);
});
reducedMotion?.addEventListener?.('change', () => {
  if (reducedMotion.matches) {
    stopMouthMotion(currentSession);
  } else if (currentSession && examiner.dataset.state === 'speaking') {
    startMouthMotion(currentSession);
  }
});
languageSelect.addEventListener('change', refreshControls);

async function loadConfig() {
  try {
    const response = await fetch('./config', { cache: 'no-store', mode: 'same-origin', redirect: 'error' });
    if (!response.ok) throw new Error('Config unavailable');
    const options = await response.json();
    if (!['mock', 'live'].includes(options.mode)) throw new Error('Invalid mode');
    config = { ...options, maxSeconds: Math.min(90, Math.max(1, Number(options.maxSeconds) || 90)) };
    const live = config.mode === 'live';
    adultNotice.hidden = !live;
    modeBadge.textContent = live ? 'Gemini 4 Live' : 'Offline mock';
    startButton.textContent = live ? 'Start live preview' : 'Play mock preview';
    modeDescription.textContent = live
      ? 'For an adult playing the learner. Use fictional answers. Audio is streamed to Google Gemini during the session.'
      : 'For an adult playing the learner. This mock plays a prerecorded question and follow-up without opening the microphone.';
    renderState('idle', live && config.inviteRequired && !invite
      ? 'Open the private judge link to start the live preview.'
      : 'Choose a language to begin.');
    refreshControls();
  } catch {
    modeBadge.textContent = 'Unavailable';
    renderState('error', 'The preview server could not be reached. Reload to try again.');
  }
}

void loadConfig();
