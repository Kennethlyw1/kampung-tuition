import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline, Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createPreviewHandler } from './eval/live-preview/server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 8080);
const DEMO_FILENAME = 'Kampung-Tuition-Final-Oral-Demo.mp4';
const DEMO_URL = `https://github.com/Kennethlyw1/kampung-tuition/releases/download/justbuildlah-2026/${DEMO_FILENAME}`;
const DEMO_BYTES = 10_732_320;

let handleJudges;
if (process.env.KAMPUNG_LIVE_HOSTED === '1') {
  try {
    handleJudges = createPreviewHandler({ hosted: true, live: true, basePath: '/judges', assetRoot: DIST_DIR });
  } catch {
    console.error('Gemini Live judges mode is unavailable. Check the hosted preview configuration.');
  }
}

const JUDGES_UNAVAILABLE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Kampung Tuition | Judges preview unavailable</title>
    <style>
      @font-face {
        font-family: "Instrument Serif";
        src: url("/fonts/InstrumentSerif-Regular.ttf") format("truetype");
        font-weight: 400;
        font-display: swap;
      }
      :root {
        color-scheme: light;
        --canvas: #f5f1e8;
        --ivory: #fdf9f0;
        --evergreen: #102c25;
        --jade: #194f3a;
        --muted: #4a5a50;
        --rule: #d9d0bd;
        --lime: #d5ecab;
        --focus: #0b57d0;
        --display: "Instrument Serif", Georgia, "Times New Roman", serif;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-block-size: 100vh;
        display: flex;
        flex-direction: column;
        background: var(--canvas);
        color: var(--evergreen);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        line-height: 1.52;
        -webkit-font-smoothing: antialiased;
      }
      header {
        background: var(--evergreen);
        color: var(--canvas);
        border-bottom: 1px solid rgb(255 255 255 / 14%);
      }
      .bar {
        max-inline-size: 64rem;
        margin-inline: auto;
        padding: 0.7rem clamp(0.9rem, 4vw, 2rem);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 0.65rem;
        font-family: var(--display);
        font-size: clamp(1.25rem, 3.5vw, 1.65rem);
        line-height: 1;
        white-space: nowrap;
      }
      .mark {
        width: 1.4rem;
        height: 1.4rem;
        color: var(--lime);
        flex: none;
      }
      .tag {
        font-size: 0.8rem;
        font-weight: 600;
        color: #e2e9d8;
        white-space: nowrap;
      }
      main {
        flex: 1;
        display: grid;
        place-items: center;
        padding: clamp(0.85rem, 3.5vw, 3rem) clamp(0.85rem, 4vw, 1.5rem);
      }
      .card {
        width: 100%;
        max-inline-size: 34rem;
        background: var(--ivory);
        border: 1px solid var(--rule);
        border-radius: 1.15rem;
        padding: clamp(1rem, 3.5vw, 2.25rem);
        box-shadow: 0 14px 34px -26px rgb(16 44 37 / 45%);
      }
      h1 {
        margin: 0;
        font-family: var(--display);
        font-weight: 400;
        font-size: clamp(1.6rem, 5.5vw, 2.55rem);
        line-height: 1.08;
        letter-spacing: -0.02em;
        text-wrap: balance;
      }
      p {
        margin: 0.65rem 0 0;
        color: var(--muted);
        font-size: clamp(0.88rem, 2.5vw, 0.95rem);
      }
      .actions {
        margin-top: 1rem;
      }
      .cta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-block-size: 2.85rem;
        padding: 0.6rem 1.2rem;
        border-radius: 0.75rem;
        background: var(--evergreen);
        color: var(--ivory);
        font-size: 0.94rem;
        font-weight: 650;
        text-decoration: none;
        transition: background-color 140ms ease;
      }
      .cta:hover {
        background: var(--jade);
      }
      .cta:focus-visible {
        outline: 3px solid var(--focus);
        outline-offset: 3px;
      }
      .tagline {
        margin-top: 0.95rem;
        padding-top: 0.75rem;
        border-top: 1px solid var(--rule);
        font-size: 0.82rem;
        color: var(--muted);
      }
      @media (prefers-reduced-motion: reduce) {
        .cta { transition: none; }
      }
    </style>
  </head>
  <body>
    <header>
      <div class="bar">
        <span class="brand">
          <svg class="mark" viewBox="0 0 28 28" aria-hidden="true">
            <use href="/images/kampung-house.svg#house"></use>
          </svg>
          Kampung Tuition
        </span>
        <span class="tag">Judges preview</span>
      </div>
    </header>
    <main>
      <section class="card" aria-labelledby="unavailable-title">
        <h1 id="unavailable-title">Gemini 4 Live preview is awaiting project configuration</h1>
        <p>English and Mandarin oral practice are available in the public app.</p>
        <div class="actions">
          <a class="cta" href="/practice/?topic=canteen-recess">Open oral practice</a>
        </div>
        <p class="tagline">Free AI Tutor for Lower Income Students with Limited Access to Tuition</p>
      </section>
    </main>
  </body>
</html>`;
const JUDGES_UNAVAILABLE_BYTES = Buffer.byteLength(JUDGES_UNAVAILABLE_HTML);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
};

function parseByteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || size === 0) return null;

  const [, firstByte, lastByte] = match;
  if (!firstByte) {
    const suffixLength = Number(lastByte);
    if (suffixLength === 0) return null;
    return { start: Math.max(0, size - suffixLength), end: size - 1 };
  }

  const start = Number(firstByte);
  const end = lastByte ? Math.min(Number(lastByte), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

async function streamDemo(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Length': 0 });
    res.end();
    return;
  }

  const range = req.headers.range;
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/i.test(range.trim())) {
    res.writeHead(416, {
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes */${DEMO_BYTES}`,
      'Content-Length': 0,
    });
    res.end();
    return;
  }

  const controller = new AbortController();
  res.once('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  try {
    const upstream = await fetch(DEMO_URL, {
      method: req.method,
      headers: { 'Accept-Encoding': 'identity', ...(range ? { Range: range } : {}) },
      signal: controller.signal,
    });
    if (![200, 206, 416].includes(upstream.status)) {
      await upstream.body?.cancel();
      throw new Error(`Unexpected demo origin status ${upstream.status}`);
    }

    const headers = {
      'Content-Type': 'video/mp4',
      'Content-Disposition': `inline; filename="${DEMO_FILENAME}"`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': upstream.status === 416 ? 'no-store' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    for (const name of ['Content-Length', 'Content-Range', 'ETag', 'Last-Modified']) {
      const value = upstream.headers.get(name);
      if (value !== null) headers[name] = value;
    }
    res.writeHead(upstream.status, headers);
    if (upstream.body) pipeline(Readable.fromWeb(upstream.body), res, () => {});
    else res.end();
  } catch {
    if (controller.signal.aborted) return;
    if (res.headersSent) {
      res.destroy();
    } else {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : 'The demo video is temporarily unavailable.');
    }
  }
}

const server = http.createServer((req, res) => {
  let urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/demo/video.mp4') {
    void streamDemo(req, res);
    return;
  }
  if (urlPath === '/demo' || urlPath === '/demo/') urlPath = '/demo/index.html';
  if (handleJudges && (req.method === 'GET' || req.method === 'HEAD')) {
    const bareHomepage = urlPath === '/' && !new URLSearchParams(req.url?.split('?')[1]).has('topic');
    if (urlPath === '/judges' || bareHomepage) {
      res.writeHead(302, { Location: '/judges/', 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
  }
  if (urlPath === '/judges' || urlPath.startsWith('/judges/')) {
    if (handleJudges) {
      void handleJudges(req, res);
      return;
    }
    if (urlPath === '/judges' || urlPath === '/judges/') {
      res.writeHead(503, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': JUDGES_UNAVAILABLE_BYTES,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      });
      res.end(req.method === 'HEAD' ? undefined : JUDGES_UNAVAILABLE_HTML);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : 'Not found');
    }
    return;
  }
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
  let file = fs.statSync(filePath, { throwIfNoEntry: false });

  const requestedType = MIME_TYPES[path.extname(filePath).toLowerCase()] || '';
  const requestedAsset = /^(image|audio|video|font)\//.test(requestedType);
  if (!file?.isFile() && !requestedAsset) {
    filePath = path.join(DIST_DIR, 'index.html');
    file = fs.statSync(filePath, { throwIfNoEntry: false });
  }
  if (!file?.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(req.method === 'HEAD' ? undefined : 'Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': file.size,
    'X-Content-Type-Options': 'nosniff',
  };
  let range;
  if (ext === '.mp4' || ext === '.mp3') {
    headers['Accept-Ranges'] = 'bytes';
    if (req.method === 'GET' && req.headers.range !== undefined) {
      range = parseByteRange(req.headers.range, file.size);
      if (!range) {
        res.writeHead(416, {
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes */${file.size}`,
          'Content-Length': 0,
        });
        res.end();
        return;
      }
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${file.size}`;
      headers['Content-Length'] = range.end - range.start + 1;
    }
  }

  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  pipeline(fs.createReadStream(filePath, range), res, () => {});
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Kampung Tuition serving dist/ on http://0.0.0.0:${server.address().port}`);
});
