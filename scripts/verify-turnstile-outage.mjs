import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const handlers = [
  ['contact', require('../api/contact.js'), { name: 'Test', email: 'test@example.com', topic: 'technical', message: 'Please help', turnstileToken: 'test', elapsedSeconds: 10 }],
  ['handoff', require('../api/tools/handoff.js'), { username: '@test_user', tool: 'proxy', verdict: 'tcp_failed' }],
  ['account-check', require('../api/tools/account-check.js'), Buffer.from('session')],
];

const previous = { fetch: global.fetch, resend: process.env.RESEND_API_KEY,
  turnstile: process.env.TURNSTILE_SECRET_KEY, base: process.env.ENGINE_API_BASE_URL,
  token: process.env.ENGINE_API_TOKEN };
process.env.RESEND_API_KEY = 'test';
process.env.TURNSTILE_SECRET_KEY = 'test';
process.env.ENGINE_API_BASE_URL = 'https://engine.invalid';
process.env.ENGINE_API_TOKEN = 'test';

try {
  for (const [name, handler, body] of handlers) {
    let calls = 0;
    global.fetch = async () => { calls++; throw new Error('temporary network outage'); };
    const req = { method: 'POST', headers: { 'x-turnstile-token': 'test' }, body,
      socket: { remoteAddress: `192.0.2.${calls + 1}` } };
    const res = { code: null, status(code) { this.code = code; return this; },
      json(value) { this.body = value; return this; }, setHeader() {} };
    await handler(req, res);
    assert.equal(res.code, 400, `${name} must return a retryable verification response`);
    assert.equal(calls, 1, `${name} must not call Resend or Engine after Turnstile fails`);
  }
  console.log('Turnstile network failures return a response without calling downstream services.');
} finally {
  global.fetch = previous.fetch;
  for (const [key, value] of [['RESEND_API_KEY', previous.resend], ['TURNSTILE_SECRET_KEY', previous.turnstile],
    ['ENGINE_API_BASE_URL', previous.base], ['ENGINE_API_TOKEN', previous.token]]) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
}
