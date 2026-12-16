import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contact = require('../api/contact.js');
const handoff = require('../api/tools/handoff.js');
const original = {
  fetch: globalThis.fetch,
  timeout: AbortSignal.timeout,
  resend: process.env.RESEND_API_KEY,
  turnstile: process.env.TURNSTILE_SECRET_KEY,
  error: console.error,
};
process.env.RESEND_API_KEY = 'test-only';
process.env.TURNSTILE_SECRET_KEY = 'test-only';

function response() {
  return {
    code: 0,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader() {},
  };
}

const FIRST_ID = 'd5496bf4-1688-4293-a514-b08f020408f6';
const SECOND_ID = '653b03a9-ec4f-4c25-99eb-b513eb344355';

try {
  console.error = () => {};
  AbortSignal.timeout = () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('test timeout', 'TimeoutError')), 10);
    return controller.signal;
  };

  for (const [name, handler, body, extraHeaders] of [
    ['contact', contact, {
      name: 'Test', email: 'private@example.com', topic: 'technical', message: 'Help',
      turnstileToken: 'test', elapsedSeconds: 10,
    }, {}],
    ['handoff', handoff, {
      username: '@private_user', tool: 'proxy', verdict: 'tcp_failed',
    }, { 'x-turnstile-token': 'test' }],
  ]) {
    const accepted = new Map();
    const sent = [];
    let firstResponseLost = true;
    globalThis.fetch = async (url, options) => {
      if (String(url).includes('siteverify')) return { json: async () => ({ success: true }) };
      const id = options.headers['Idempotency-Key'];
      assert.match(id, new RegExp(`^${name}-[0-9a-f-]{36}$`));
      assert.equal(id.includes('private'), false, 'idempotency key contains personal data');
      const payload = options.body;
      if (accepted.has(id)) {
        assert.equal(accepted.get(id), payload, 'retry changed Resend payload');
        return { ok: true };
      }
      accepted.set(id, payload);
      sent.push(payload);
      if (firstResponseLost) {
        firstResponseLost = false;
        return new Promise((resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
        });
      }
      return { ok: true };
    };

    const request = (id, ip) => ({
      method: 'POST', body,
      headers: { ...extraHeaders, 'x-submission-id': id },
      socket: { remoteAddress: ip },
    });
    const first = response();
    await handler(request(FIRST_ID, '192.0.2.11'), first);
    assert.equal(first.code, 504, `${name}: ambiguous first response must be retryable`);
    const retry = response();
    await handler(request(FIRST_ID, '192.0.2.12'), retry);
    assert.equal(retry.code, 200, `${name}: same-submission retry failed`);
    assert.equal(sent.length, 1, `${name}: retry delivered a duplicate email`);
    const deliberate = response();
    await handler(request(SECOND_ID, '192.0.2.13'), deliberate);
    assert.equal(deliberate.code, 200, `${name}: new submission failed`);
    assert.equal(sent.length, 2, `${name}: new intentional submission was suppressed`);
    const invalid = response();
    await handler(request('private@example.com', '192.0.2.14'), invalid);
    assert.equal(invalid.code, 400, `${name}: PII submission ID was accepted`);
    assert.equal(sent.length, 2, `${name}: invalid ID reached Resend`);
  }
  console.log('Mail idempotency: ambiguous timeout retry delivers once; new submission delivers again; PII ID rejected.');
} finally {
  globalThis.fetch = original.fetch;
  AbortSignal.timeout = original.timeout;
  console.error = original.error;
  for (const [name, value] of [['RESEND_API_KEY', original.resend], ['TURNSTILE_SECRET_KEY', original.turnstile]]) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
}
