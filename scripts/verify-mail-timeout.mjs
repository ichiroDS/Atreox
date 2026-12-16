import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contact = require('../api/contact.js');
const handoff = require('../api/tools/handoff.js');
const previous = {
  fetch: globalThis.fetch,
  timeout: AbortSignal.timeout,
  error: console.error,
  resend: process.env.RESEND_API_KEY,
  turnstile: process.env.TURNSTILE_SECRET_KEY,
};
process.env.RESEND_API_KEY = 'test-only';
process.env.TURNSTILE_SECRET_KEY = 'test-only';

function response() {
  return {
    code: 0, body: null,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader() {},
  };
}

try {
  const errorLogs = [];
  console.error = (...args) => errorLogs.push(args);
  // The product timeout is shortened only in this isolated fixture.
  AbortSignal.timeout = () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('test timeout', 'TimeoutError')), 10);
    return controller.signal;
  };
  for (const [name, handler, body, headers] of [
    ['contact', contact, {
      name: 'Test', email: 'test@example.com', topic: 'technical', message: 'Help',
      turnstileToken: 'test', elapsedSeconds: 10,
    }, {}],
    ['handoff', handoff, {
      username: '@test_user', tool: 'proxy', verdict: 'tcp_failed',
    }, { 'x-turnstile-token': 'test' }],
  ]) {
    let sends = 0;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('siteverify')) return { json: async () => ({ success: true }) };
      sends += 1;
      return new Promise((resolve, reject) => {
        options.signal?.addEventListener('abort', () => reject(options.signal.reason), { once: true });
      });
    };
    const res = response();
    const req = { method: 'POST', headers, body, socket: { remoteAddress: name === 'contact' ? '192.0.2.51' : '192.0.2.52' } };
    const completed = await Promise.race([
      handler(req, res).then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 100)),
    ]);
    assert.equal(completed, true, `${name} hung on Resend`);
    assert.equal(res.code, 504, `${name} did not report upstream timeout`);
    assert.equal(sends, 1, `${name} retried a send without idempotency`);

    let successfulSends = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('siteverify')) return { json: async () => ({ success: true }) };
      successfulSends += 1;
      return { ok: true };
    };
    const success = response();
    await handler({ ...req, socket: { remoteAddress: name === 'contact' ? '192.0.2.61' : '192.0.2.62' } }, success);
    assert.equal(success.code, 200, `${name} successful mail send regressed`);
    assert.equal(successfulSends, 1, `${name} successful send was repeated`);

    let rejectedSends = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('siteverify')) return { json: async () => ({ success: true }) };
      rejectedSends += 1;
      return { ok: false, status: 422, text: async () => 'PRIVATE_BODY_test@example.com' };
    };
    const rejected = response();
    await handler({ ...req, socket: { remoteAddress: name === 'contact' ? '192.0.2.71' : '192.0.2.72' } }, rejected);
    assert.equal(rejected.code, 502, `${name} rejected mail did not return 502`);
    assert.equal(rejectedSends, 1, `${name} retried rejected mail`);
  }
  const logged = JSON.stringify(errorLogs);
  for (const secret of ['test@example.com', '192.0.2.51', 'PRIVATE_BODY', 'test timeout']) {
    assert.equal(logged.includes(secret), false, `mail log leaked ${secret}`);
  }
  console.log('Mail timeout: both forms return 504 on stall and 200 on success, with one send each.');
} finally {
  globalThis.fetch = previous.fetch;
  AbortSignal.timeout = previous.timeout;
  console.error = previous.error;
  for (const [name, value] of [['RESEND_API_KEY', previous.resend], ['TURNSTILE_SECRET_KEY', previous.turnstile]]) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
}
