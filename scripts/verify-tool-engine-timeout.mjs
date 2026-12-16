import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);
const proxyCheck = require('../api/tools/proxy-check.js');
const accountCheck = require('../api/tools/account-check.js');
const saved = {
  fetch: globalThis.fetch,
  base: process.env.ENGINE_API_BASE_URL,
  token: process.env.ENGINE_API_TOKEN,
  turnstile: process.env.TURNSTILE_SECRET_KEY,
  error: console.error,
  timeout: AbortSignal.timeout,
};
process.env.ENGINE_API_BASE_URL = 'https://engine.example.invalid';
process.env.ENGINE_API_TOKEN = 'test';
process.env.TURNSTILE_SECRET_KEY = 'test';

function response() {
  return {
    statusCode: 0,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader() {},
    send() {},
  };
}

try {
  console.error = () => {};
  let expectedTimeout;
  let failure = 'timeout';
  let lastTimeout;
  AbortSignal.timeout = (ms) => {
    lastTimeout = ms;
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('test timeout', 'TimeoutError')), 10);
    return controller.signal;
  };
  globalThis.fetch = async (url, options) => {
    if (String(url).includes('siteverify')) return { json: async () => ({ success: true }) };
    assert.equal(options.signal instanceof AbortSignal, true, 'Engine fetch has no deadline');
    assert.equal(options.signal.aborted, false);
    assert.equal(lastTimeout, expectedTimeout, 'incorrect Engine deadline');
    if (failure === 'timeout') {
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
      });
    }
    throw new TypeError('connection refused');
  };

  const proxyReq = (batch, ip) => ({ method: 'POST', headers: { 'x-turnstile-token': 'test' },
    body: batch ? { lines: ['socks5:proxy.example.invalid:1080'] } : { host: 'proxy.example.invalid', port: 1080 },
    socket: { remoteAddress: ip }, });
  for (const [batch, ip] of [[false, '192.0.2.21'], [true, '192.0.2.22']]) {
    expectedTimeout = batch ? 120_000 : 45_000;
    const res = response();
    await proxyCheck(proxyReq(batch, ip), res);
    assert.equal(res.statusCode, 504);
  }

  const accountReq = (ip) => Object.assign(new EventEmitter(), {
    method: 'POST', headers: { 'x-turnstile-token': 'test' },
    body: Buffer.from('SQLite format 3\0test'), socket: { remoteAddress: ip },
  });
  expectedTimeout = 75_000;
  const accountRes = response();
  await accountCheck(accountReq('192.0.2.23'), accountRes);
  assert.equal(accountRes.statusCode, 504);

  failure = 'network';
  for (const [handler, req] of [[proxyCheck, proxyReq(false, '192.0.2.24')],
    [accountCheck, accountReq('192.0.2.25')]]) {
    const res = response();
    await handler(req, res);
    assert.equal(res.statusCode, 503, 'network error must retain existing status');
  }
  console.log('Tool Engine deadlines: single, batch, account timeout 504; network failure 503.');
} finally {
  globalThis.fetch = saved.fetch;
  AbortSignal.timeout = saved.timeout;
  console.error = saved.error;
  for (const [key, value] of [['ENGINE_API_BASE_URL', saved.base], ['ENGINE_API_TOKEN', saved.token],
    ['TURNSTILE_SECRET_KEY', saved.turnstile]]) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
}
