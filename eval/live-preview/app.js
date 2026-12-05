const LIVE_ENDPOINT = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const openingRequest = {
  en: 'Begin the adult practice now in English. Ask only: Should students put their phones away during recess? Why? Then wait for my spoken answer.',
  zh: '请用华语开始成人模拟口试。只问：你认为学生在课间休息时应该把手机收起来吗？为什么？然后等我用语音回答。',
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
const readingPassage = document.querySelector('#reading-passage');

let config;
let currentSession;

function renderState(state, message) {
  examiner.dataset.state = state;
  status.textContent = message;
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
  clearTimeout(session.deadline);
  clearTimeout(session.mockWait);
  session.abort.abort();
  if (session.player) {
    session.player.pause();
    session.player.removeAttribute('src');
    session.player.load();
  }
  session.stream?.getTracks().forEach((track) => track.stop());
  if (session.worklet) {
    session.worklet.port.onmessage = null;
    session.worklet.disconnect();
  }
  session.microphone?.disconnect();
  clearOutput(session);
  if (session.context) void session.context.close().catch(() => {});
  if (session.socket && session.socket.readyState < WebSocket.CLOSING) session.socket.close(1000);
  caption.hidden = true;
  caption.textContent = '';
  renderState(state, message);
  refreshControls();
}

function playMockClip(session, filename, finished) {
  const clip = new Audio(`./audio/${filename}`);
  session.player = clip;
  const active = () => currentSession === session && session.player === clip;
  const failed = () => {
    if (active()) stopSession(session, 'The mock audio could not play. Try starting again.', 'error');
  };
  clip.addEventListener('playing', () => {
    if (active()) renderState('speaking', 'Mock tutor speaking · prerecorded audio');
  }, { once: true });
  clip.addEventListener('ended', () => {
    if (active()) finished();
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
  source.connect(session.context.destination);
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
  if (!response.ok) {
    const message = response.status === 401 || response.status === 403
      ? 'This judge link is not authorized. Open the current private link and try again.'
      : 'The server could not start a live session. Try again later.';
    stopSession(session, message, 'error');
    return;
  }
  const { token, setup } = await response.json();
  if (currentSession !== session) return;
  if (typeof token !== 'string' || !token || !setup || typeof setup !== 'object') {
    throw new Error('Invalid session response');
  }

  renderState('connecting', 'Allow microphone access to continue the live preview.');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    video: false,
  });
  if (currentSession !== session) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  session.stream = stream;
  for (const track of stream.getAudioTracks()) {
    track.addEventListener('ended', () => stopSession(session, 'Microphone disconnected. Start again to resume.', 'error'), { once: true });
  }
  await session.context.audioWorklet.addModule('./pcm-worklet.js');
  if (currentSession !== session) return;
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
    language: languageSelect.value,
    abort: new AbortController(),
    sources: new Set(),
    nextOutputAt: 0,
    receive: Promise.resolve(),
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
  if (document.hidden && currentSession?.socket) stopSession(currentSession, 'Preview stopped when you left this tab.');
});
stimulus.addEventListener('error', () => { stimulus.hidden = true; });
portrait.addEventListener('error', () => { portrait.hidden = true; });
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
