import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createPreviewHandler } from './eval/live-preview/server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 8080);

let handleJudges;
if (process.env.KAMPUNG_LIVE_HOSTED === '1') {
  try {
    handleJudges = createPreviewHandler({ hosted: true, live: true, basePath: '/judges', assetRoot: DIST_DIR });
  } catch {
    console.error('Gemini Live judges mode is unavailable. Check the hosted preview configuration.');
  }
}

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

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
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
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined :
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kampung Tuition | Judges preview</title><main><h1>Gemini 4 Live judge demo</h1><p>The model connection is awaiting project configuration.</p><p><a href="/practice/">Open on-device oral practice</a></p></main></html>');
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
