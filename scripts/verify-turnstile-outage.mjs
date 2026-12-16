import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const handlers = [
  ['contact', require('../api/contact.js'), { name: 'Test', email: 'test@example.com', topic: 'technical', message: 'Please help', turnstileToken: 'test', elapsedSeconds: 10 }],
  ['handoff', require('../api/tools/handoff.js'), { username: '@test_user', tool: 'proxy', verdict: 'tcp_failed' }],
  ['proxy-check', require('../api/tools/proxy-check.js'), { host: '127.0.0.1', port: 1 }],
  ['account-check', require('../api/tools/account-check.js'), Buffer.from('session')],
];

const previous = { fetch: global.fetch, timeout: AbortSignal.timeout, resend: process.env.RESEND_API_KEY,
  turnstile: process.env.TURNSTILE_SECRET_KEY, base: process.env.ENGINE_API_BASE_URL,
  token: process.env.ENGINE_API_TOKEN };
process.env.RESEND_API_KEY = 'test';
process.env.TURNSTILE_SECRET_KEY = 'test';
process.env.ENGINE_API_BASE_URL = 'https://engine.invalid';
process.env.ENGINE_API_TOKEN = 'test';

try {
  AbortSignal.timeout = () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('test timeout', 'TimeoutError')), 10);
    return controller.signal;
  };
  for (const mode of ['reject', 'stall']) {
    for (const [name, handler, body] of handlers) {
      let calls = 0;
      global.fetch = async (_url, options) => {
        calls++;
        if (mode === 'reject') throw new Error('temporary network outage');
        return new Promise((resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(options.signal.reason), { once: true });
        });
      };
      const req = { method: 'POST', headers: { 'x-turnstile-token': 'test' }, body,
        socket: { remoteAddress: `192.0.2.${mode === 'reject' ? 11 : 12}` } };
      const res = { code: null, status(code) { this.code = code; return this; },
        json(value) { this.body = value; return this; }, setHeader() {} };
      const completed = await Promise.race([
        handler(req, res).then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), 100)),
      ]);
      assert.equal(completed, true, `${name} hung when Turnstile ${mode}`);
      assert.equal(res.code, 400, `${name} must return a retryable verification response`);
      assert.equal(calls, 1, `${name} must not call Resend or Engine after Turnstile fails`);
    }
  }
  console.log('Turnstile rejects and stalls return 400 without downstream calls.');
} finally {
  global.fetch = previous.fetch;
  AbortSignal.timeout = previous.timeout;
  for (const [key, value] of [['RESEND_API_KEY', previous.resend], ['TURNSTILE_SECRET_KEY', previous.turnstile],
    ['ENGINE_API_BASE_URL', previous.base], ['ENGINE_API_TOKEN', previous.token]]) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
}
