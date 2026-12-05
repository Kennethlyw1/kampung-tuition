import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { isAbsolute, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const LOOPBACK = '127.0.0.1';
const DEFAULT_PORT = 4196;
const MODEL = 'gemini-4-live';
const MAX_SECONDS = 90;
const MAX_SESSION_BODY = 256;
const DEFAULT_HOSTED_SESSIONS = 3;
const TOKEN_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/auth_tokens';
const GOOGLE_SOCKET = 'wss://generativelanguage.googleapis.com';
const DEFAULT_ASSET_ROOT = fileURLToPath(new URL('../../public/', import.meta.url));

const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/pcm-worklet.js', ['pcm-worklet.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/fonts/InstrumentSerif-Regular.ttf', ['fonts/InstrumentSerif-Regular.ttf', 'font/ttf', true]],
  ['/images/kampung-house.svg', ['images/kampung-house.svg', 'image/svg+xml', true]],
  ['/examiner.jpg', ['images/tutor-examiner.jpg', 'image/jpeg', true]],
  ['/examiner-speaking.jpg', ['images/tutor-examiner-speaking.jpg', 'image/jpeg', true]],
  ['/practice.mp4', ['stimuli/canteen-recess.mp4', 'video/mp4', true]],
  ['/practice.jpg', ['stimuli/canteen-recess.jpg', 'image/jpeg', true]],
  ...[
    'canteen-recess-en.mp3',
    'canteen-recess-zh.mp3',
    'followup-canteen-recess-social-connection-en.mp3',
    'followup-canteen-recess-social-connection-zh.mp3',
  ].map((file) => [`/audio/${file}`, [`oral-audio/${file}`, 'audio/mpeg', true]]),
]);

const instructions = {
  en: [
    'You are an oral-practice examiner for Kampung Tuition in a short adult demonstration. Speak only in English, naturally and calmly.',
    'The fictional practice video shows school students sharing a meal during recess in a Singapore canteen, with a phone on the table. When asked to begin, greet the participant briefly and ask: Do you think students should be allowed to use their phones during recess? Why or why not?',
    'Wait for each spoken response. Ask one brief follow-up at a time, based on a specific point the participant just made. Treat a request to repeat as a clarification and preserve all previous answers. Repeat the pending question, or the specific earlier question they name, without recording the request as an answer or advancing the exam. After repeating an earlier question, keep the current pending question active. Give brief encouragement when finishing. Keep each turn under 30 words and stay on topic. Do not ask for personal or identifying information.',
  ],
  zh: [
    '你是 Kampung Tuition 的口试练习考官。这是面向成年人的简短演示。请全程使用自然、清楚、平静的华语。',
    '虚构的练习短片展示新加坡学校的学生在课间一起吃饭，桌上放着一部手机。收到开始指令后，简短问候，并请对方朗读屏幕上关于学校课间的短文。听完朗读后才问：你认为学生在课间应该可以使用手机吗？为什么？',
    '每次只问一个问题，然后等待对方说完。根据对方刚提到的一个具体观点提出简短的跟进问题。请求重复属于澄清，要保留所有已完成的回答。请重复当前问题，或重复对方明确指出的较早问题。无需把重复请求当作回答，也无需推进考试；复述较早问题后仍然等待当前问题的回答。结束时给一句简短的鼓励。保持在口试话题范围内，不询问个人身份或联络资料。',
  ],
};

function setupFor(language) {
  return {
    model: `models/${MODEL}`,
    generationConfig: { responseModalities: ['AUDIO'] },
    systemInstruction: { parts: instructions[language].map((text) => ({ text })) },
    outputAudioTranscription: {},
  };
}

function hostedAccess(publicOrigin, judgeInvite, maxSessions) {
  let origin;
  try {
    origin = new URL(publicOrigin);
  } catch {
    throw new Error('Set KAMPUNG_LIVE_PUBLIC_ORIGIN to the exact HTTPS origin.');
  }
  if (origin.protocol !== 'https:' || origin.origin !== publicOrigin || origin.port) {
    throw new Error('Set KAMPUNG_LIVE_PUBLIC_ORIGIN to the exact HTTPS origin.');
  }
  if (!/^[A-Za-z0-9_-]{22,256}$/u.test(judgeInvite ?? '')) {
    throw new Error('Set KAMPUNG_JUDGE_INVITE to a private URL-safe invitation.');
  }
  if (!Number.isInteger(maxSessions) || maxSessions < 1 || maxSessions > DEFAULT_HOSTED_SESSIONS) {
    throw new Error('Set KAMPUNG_LIVE_MAX_SESSIONS to a number from 1 to 3.');
  }
  return { host: origin.host, origin: origin.origin, inviteDigest: digest(judgeInvite), maxSessions };
}

function digest(value) {
  return createHash('sha256').update(value).digest();
}

function hasInvite(request, expectedDigest) {
  const authorization = request.headers.authorization ?? '';
  const invite = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  return timingSafeEqual(digest(invite), expectedDigest) && request.headersDistinct.authorization?.length === 1;
}

function writeJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function applyHeaders(response, live) {
  const connectSource = live ? `'self' ${GOOGLE_SOCKET}` : "'self'";
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Security-Policy', [
    "default-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "media-src 'self'",
    "worker-src 'self'",
    `connect-src ${connectSource}`,
  ].join('; '));
}

async function readLanguage(request) {
  if (Number(request.headers['content-length']) > MAX_SESSION_BODY) return { error: 413 };
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > MAX_SESSION_BODY) return { error: 413 };
    chunks.push(chunk);
  }

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if ((body?.language === 'en' || body?.language === 'zh') && Object.keys(body).length === 1) {
      return { language: body.language };
    }
  } catch {
    // Invalid JSON has the same response as an invalid session request.
  }
  return { error: 400 };
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/u.exec(header);
  if (!match || (!match[1] && !match[2]) || size === 0) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end ? { start, end } : null;
}

async function sendFile(request, response, [path, contentType, useAssetRoot], assetRoot) {
  const file = useAssetRoot ? join(assetRoot, path) : new URL(path, import.meta.url);
  const details = await stat(file).catch(() => null);
  if (!details?.isFile()) {
    writeJson(response, 404, { error: 'Preview item not found.' });
    return;
  }

  const streamable = contentType.startsWith('video/') || contentType.startsWith('audio/');
  const range = streamable && request.headers.range ? byteRange(request.headers.range, details.size) : null;
  if (streamable && request.headers.range && !range) {
    response.setHeader('Content-Range', `bytes */${details.size}`);
    writeJson(response, 416, { error: 'Requested media range is unavailable.' });
    return;
  }
  const headers = { 'Content-Type': contentType, 'Content-Length': details.size };
  if (streamable) headers['Accept-Ranges'] = 'bytes';
  if (range) {
    headers['Content-Length'] = range.end - range.start + 1;
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${details.size}`;
  }
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === 'HEAD') response.end();
  else await pipeline(createReadStream(file, range ?? {}), response);
}

async function provisionToken(fetchImpl, apiKey, setup) {
  const now = Date.now();
  const result = await fetchImpl(TOKEN_ENDPOINT, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      uses: 1,
      newSessionExpireTime: new Date(now + 30_000).toISOString(),
      expireTime: new Date(now + MAX_SECONDS * 1000).toISOString(),
      bidiGenerateContentSetup: setup,
    }),
  });
  if (!result.ok) {
    await result.body?.cancel();
    throw new Error('Ephemeral token request failed.');
  }

  const { name: token } = await result.json();
  if (typeof token !== 'string' || !token || token === apiKey || token.length > 8192 || /\s/u.test(token)) {
    throw new Error('Ephemeral token response was invalid.');
  }
  return token;
}

export function createPreviewHandler({
  live = false,
  apiKey = process.env.GEMINI_API_KEY,
  hosted = false,
  publicOrigin = process.env.KAMPUNG_LIVE_PUBLIC_ORIGIN,
  judgeInvite = process.env.KAMPUNG_JUDGE_INVITE,
  maxSessions = Number(process.env.KAMPUNG_LIVE_MAX_SESSIONS ?? DEFAULT_HOSTED_SESSIONS),
  fetchImpl = globalThis.fetch,
  basePath = '',
  assetRoot = DEFAULT_ASSET_ROOT,
} = {}) {
  if (!isAbsolute(assetRoot)) throw new Error('Preview assetRoot must be an absolute path.');
  const key = live ? apiKey?.trim() : undefined;
  if (live && !key) throw new Error('GEMINI_API_KEY is required for live mode.');
  const access = hosted ? hostedAccess(publicOrigin, judgeInvite, maxSessions) : null;
  const sessionLimit = access?.maxSessions ?? 1;
  let tokenAttempts = 0;
  const config = { mode: live ? 'live' : 'mock', model: MODEL, maxSeconds: MAX_SECONDS };
  if (access) config.inviteRequired = true;

  return async (request, response) => {
    applyHeaders(response, live);
    const authority = access?.host ?? `${LOOPBACK}:${request.socket.localPort}`;
    if (request.headers.host !== authority || request.headersDistinct.host?.length !== 1) {
      writeJson(response, 421, { error: 'Use the configured preview address.' });
      return;
    }
    // Hosted mode is intended for Cloud Run behind its TLS termination proxy.
    if (access && request.headers['x-forwarded-proto'] !== 'https') {
      writeJson(response, 403, { error: 'Hosted preview requires HTTPS.' });
      return;
    }
    if (!request.url?.startsWith(`${basePath}/`)) {
      writeJson(response, 404, { error: 'Preview item not found.' });
      return;
    }
    const path = request.url.slice(basePath.length);

    try {
      if (path === '/session' && request.method === 'POST') {
        const origin = access?.origin ?? `http://${authority}`;
        if (request.headers.origin !== origin || request.headersDistinct.origin?.length !== 1) {
          writeJson(response, 403, { error: 'Only this preview page can start a live session.' });
          return;
        }
        if (access && !hasInvite(request, access.inviteDigest)) {
          writeJson(response, 401, { error: 'A private judge invitation is required.' });
          return;
        }
        if (!live) {
          writeJson(response, 409, { error: 'Mock preview does not create live sessions.' });
          return;
        }
        if (tokenAttempts >= sessionLimit) {
          writeJson(response, 409, { error: 'This preview reached its live session limit.' });
          return;
        }
        const contentType = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
        if (contentType !== 'application/json') {
          writeJson(response, 415, { error: 'Send application/json.' });
          return;
        }
        const { language, error } = await readLanguage(request);
        if (error) {
          request.resume();
          writeJson(response, error, { error: 'Provide only the language, en or zh.' });
          return;
        }
        // A second request may have passed validation while this request body was still arriving.
        if (tokenAttempts >= sessionLimit) {
          writeJson(response, 409, { error: 'This preview reached its live session limit.' });
          return;
        }
        tokenAttempts += 1;
        const setup = setupFor(language);
        try {
          const token = await provisionToken(fetchImpl, key, setup);
          writeJson(response, 200, { token, setup });
        } catch {
          writeJson(response, 502, { error: 'Gemini Live could not create the preview token. Check the preview configuration.' });
        }
        return;
      }

      if (request.method === 'GET' || request.method === 'HEAD') {
        if (path === '/config' && request.method === 'GET') {
          writeJson(response, 200, config);
          return;
        }
        const file = staticFiles.get(path);
        if (file) {
          await sendFile(request, response, file, assetRoot);
          return;
        }
      }
      writeJson(response, 404, { error: 'Preview item not found.' });
    } catch {
      if (response.destroyed) return;
      if (!response.headersSent) writeJson(response, 500, { error: 'The preview could not complete this request.' });
      else response.destroy();
    }
  };
}

export async function startLivePreview({ port = DEFAULT_PORT, hosted = false, ...options } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error('Invalid preview port.');
  }
  const handle = createPreviewHandler({ hosted, ...options });
  const server = createServer({ headersTimeout: 5000, requestTimeout: 10000, connectionsCheckingInterval: 1000 }, handle);

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, hosted ? '0.0.0.0' : LOOPBACK, () => {
      server.off('error', reject);
      resolve();
    });
  });
  return server;
}

async function runCli() {
  let values;
  let port;
  const hosted = process.env.KAMPUNG_LIVE_HOSTED === '1';
  let maxSessions = DEFAULT_HOSTED_SESSIONS;
  try {
    ({ values } = parseArgs({ options: {
      live: { type: 'boolean', default: false },
      port: { type: 'string', default: String(DEFAULT_PORT) },
    } }));
    const requestedPort = hosted ? process.env.PORT : values.port;
    port = Number(requestedPort);
    if (!/^\d{1,5}$/u.test(requestedPort ?? '') || port === 0 || port > 65_535) throw new Error();
  } catch {
    process.stderr.write('Usage: node eval/live-preview/server.mjs [--port <1–65535>] [--live]\n');
    process.exitCode = 1;
    return;
  }

  if (values.live && !process.env.GEMINI_API_KEY?.trim()) {
    process.stderr.write('GEMINI_API_KEY is required for live mode.\n');
    process.exitCode = 1;
    return;
  }
  if (hosted) {
    maxSessions = Number(process.env.KAMPUNG_LIVE_MAX_SESSIONS ?? DEFAULT_HOSTED_SESSIONS);
    try {
      hostedAccess(process.env.KAMPUNG_LIVE_PUBLIC_ORIGIN, process.env.KAMPUNG_JUDGE_INVITE, maxSessions);
    } catch (error) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
      return;
    }
  }
  try {
    const server = await startLivePreview({ live: values.live, port, hosted, maxSessions });
    const origin = hosted ? process.env.KAMPUNG_LIVE_PUBLIC_ORIGIN : `http://${LOOPBACK}:${server.address().port}`;
    process.stdout.write(`Gemini preview (${values.live ? 'live' : 'mock'}) at ${origin}\n`);
  } catch {
    process.stderr.write('Could not bind the preview to the selected port.\n');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runCli();
