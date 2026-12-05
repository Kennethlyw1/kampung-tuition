import assert from 'node:assert/strict';
import { createServer, request as httpRequest } from 'node:http';
import { fileURLToPath } from 'node:url';
import { onTestFinished, test } from 'vitest';
import { createPreviewHandler, startLivePreview } from './server.mjs';

const fakeApiKey = 'only—the—mock—sees—this—key';
const invite = 'test_invite_value_not_a_real_secret';
const hostedOrigin = 'https://judge-test.example';

function request(server, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const client = httpRequest({ hostname: '127.0.0.1', port: server.address().port, path, method, headers }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
      response.on('error', reject);
    });
    client.on('error', reject);
    client.end(body);
  });
}

function stopAfter(server) {
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
}

function post(server, path, headers, body = JSON.stringify({ language: 'en' })) {
  return request(server, path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });
}

test('mock binds to loopback, allows known media and never provisions a token', async () => {
  let fetchCalls = 0;
  const server = await startLivePreview({ port: 0, apiKey: fakeApiKey, fetchImpl: () => { fetchCalls += 1; } });
  stopAfter(server);
  assert.equal(server.address().address, '127.0.0.1');
  const origin = `http://127.0.0.1:${server.address().port}`;

  const config = await request(server, '/config');
  assert.equal(config.status, 200);
  assert.deepEqual(JSON.parse(config.body), { mode: 'mock', model: 'gemini-4-live', maxSeconds: 90 });
  assert.equal(config.headers['cache-control'], 'no-store');
  assert.equal(config.headers['access-control-allow-origin'], undefined);
  assert.doesNotMatch(config.headers['content-security-policy'], /googleapis/u);
  assert.equal((await post(server, '/session', { Origin: origin })).status, 409);
  assert.equal((await request(server, '/config', { headers: { Host: 'unexpected.example' } })).status, 421);
  assert.equal((await request(server, '/server.mjs')).status, 404);
  assert.equal((await request(server, '/audio/%2e%2e/.env')).status, 404);

  const media = await request(server, '/practice.mp4', { headers: { Range: 'bytes=0-15' } });
  assert.equal(media.status, 206);
  assert.equal(media.headers['content-type'], 'video/mp4');
  assert.match(media.headers['content-range'], /^bytes 0-15\//u);
  assert.equal((await request(server, '/audio/canteen-recess-zh.mp3', { method: 'HEAD' })).status, 200);
  assert.equal(fetchCalls, 0);
});

test('loopback live requires exact origin and body and provisions one constrained token', async () => {
  const calls = [];
  const server = await startLivePreview({
    port: 0,
    live: true,
    apiKey: fakeApiKey,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return Response.json({ name: 'test-only-ephemeral-token' });
    },
  });
  stopAfter(server);
  const Origin = `http://127.0.0.1:${server.address().port}`;

  assert.equal((await post(server, '/session', {})).status, 403);
  assert.equal((await post(server, '/session', { Origin: 'http://elsewhere.example' })).status, 403);
  assert.equal((await post(server, '/session', { Origin, 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post(server, '/session', { Origin }, '{invalid')).status, 400);
  assert.equal((await post(server, '/session', { Origin }, '{"language":"en","extra":true}')).status, 400);
  assert.equal((await post(server, '/session', { Origin }, 'x'.repeat(257))).status, 413);
  assert.equal(calls.length, 0);

  const body = JSON.stringify({ language: 'zh' });
  const attempts = await Promise.all([post(server, '/session', { Origin }, body), post(server, '/session', { Origin }, body)]);
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
  assert.equal(calls.length, 1);
  const [{ url, options }] = calls;
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/auth_tokens');
  assert.equal(options.headers['x-goog-api-key'], fakeApiKey);
  assert.equal(options.redirect, 'error');
  assert.equal(options.method, 'POST');
  const wireRequest = JSON.parse(options.body);
  assert.equal(wireRequest.uses, 1);
  assert.equal(Date.parse(wireRequest.expireTime) - Date.parse(wireRequest.newSessionExpireTime), 60_000);

  const success = attempts.find(({ status }) => status === 200);
  const response = JSON.parse(success.body);
  assert.equal(response.token, 'test-only-ephemeral-token');
  assert.equal(response.setup.model, 'models/gemini-4-live');
  assert.deepEqual(response.setup.generationConfig.responseModalities, ['AUDIO']);
  assert.match(response.setup.systemInstruction.parts[0].text, /华语/u);
  assert.deepEqual(response.setup, wireRequest.bidiGenerateContentSetup);
  assert.equal(wireRequest.fieldMask, undefined);
  assert.equal(success.body.includes(fakeApiKey), false);
});

test('provider failures are opaque and do not reopen the local mint limit', async () => {
  let fetchCalls = 0;
  const server = await startLivePreview({
    port: 0,
    live: true,
    apiKey: fakeApiKey,
    fetchImpl: async () => {
      fetchCalls += 1;
      return new Response(fakeApiKey, { status: 400 });
    },
  });
  stopAfter(server);
  const Origin = `http://127.0.0.1:${server.address().port}`;
  const failure = await post(server, '/session', { Origin });
  assert.equal(failure.status, 502);
  assert.equal(failure.body.includes(fakeApiKey), false);
  assert.equal((await post(server, '/session', { Origin })).status, 409);
  assert.equal(fetchCalls, 1);
});

test('mounted hosted preview requires proxy HTTPS and a private invite and caps concurrent provisioning', async () => {
  let fetchCalls = 0;
  const handler = createPreviewHandler({
    hosted: true,
    live: true,
    basePath: '/judges',
    assetRoot: fileURLToPath(new URL('../../public/', import.meta.url)),
    publicOrigin: hostedOrigin,
    judgeInvite: invite,
    apiKey: fakeApiKey,
    maxSessions: 2,
    fetchImpl: async () => Response.json({ name: `local-test-token-${++fetchCalls}` }),
  });
  const server = createServer((req, res) => {
    if (req.url.startsWith('/judges/')) return handler(req, res);
    res.end('independent route');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  stopAfter(server);

  const Host = new URL(hostedOrigin).host;
  const headers = { Host, 'X-Forwarded-Proto': 'https' };
  assert.equal((await request(server, '/')).body, 'independent route');
  assert.equal((await request(server, '/judges/config', { headers: { Host } })).status, 403);
  const config = await request(server, '/judges/config', { headers });
  assert.equal(config.status, 200);
  assert.equal(config.body.includes(invite), false);
  assert.deepEqual(JSON.parse(config.body), { mode: 'live', model: 'gemini-4-live', maxSeconds: 90, inviteRequired: true });
  assert.equal((await request(server, '/judges/examiner.jpg', { headers, method: 'HEAD' })).status, 200);
  assert.equal((await post(server, '/judges/session', { ...headers, Origin: hostedOrigin })).status, 401);
  assert.equal((await post(server, '/judges/session', { ...headers, Origin: hostedOrigin, Authorization: 'Bearer wrong' })).status, 401);
  const authorized = { ...headers, Origin: hostedOrigin, Authorization: `Bearer ${invite}` };
  assert.equal((await post(server, '/judges/session', { ...authorized, Origin: `${hostedOrigin}/judges` })).status, 403);
  assert.equal(fetchCalls, 0);

  const attempts = await Promise.all(Array.from({ length: 3 }, () => post(server, '/judges/session', authorized)));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 200, 409]);
  assert.equal(fetchCalls, 2);
  assert.ok(attempts.every(({ body }) => !body.includes(invite) && !body.includes(fakeApiKey)));
});
