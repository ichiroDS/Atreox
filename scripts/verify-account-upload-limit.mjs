import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.ENGINE_API_BASE_URL = 'http://example.invalid';
process.env.ENGINE_API_TOKEN = 'test-only';
process.env.TURNSTILE_SECRET_KEY = 'test-only';
const handler = require('../api/tools/account-check.js');
let upstreamCalls = 0;
globalThis.fetch = async (url) => {
  if (!String(url).includes('siteverify')) upstreamCalls += 1;
  return { json: async () => ({ success: true }) };
};

const server = http.createServer((req, res) => {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); return res; };
  res.send = (data) => { res.end(data); return res; };
  void handler(req, res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const agent = new http.Agent({ keepAlive: true });

try {
  const result = await new Promise((resolve, reject) => {
    const request = http.request({
      host: '127.0.0.1', port: server.address().port, method: 'POST',
      agent,
      headers: { 'x-turnstile-token': 'test', 'content-type': 'application/octet-stream' },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString() }));
    });
    request.on('error', reject);
    request.end(Buffer.alloc(2 * 1024 * 1024 + 1));
  });
  assert.equal(result.status, 413);
  assert.match(JSON.parse(result.body).detail, /too large/);
  assert.equal(upstreamCalls, 0);

  // An attacker can send >2 MiB then leave the request open forever. The
  // server must still flush 413 and close that connection, while a following
  // request from the same client agent remains usable on a fresh connection.
  const stalled = await Promise.race([
    new Promise((resolve, reject) => {
      const request = http.request({
        host: '127.0.0.1', port: server.address().port, method: 'POST', agent,
        headers: { 'x-turnstile-token': 'test', 'content-type': 'application/octet-stream' },
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode, connection: response.headers.connection, body: Buffer.concat(chunks).toString() }));
      });
      request.on('error', reject);
      request.write(Buffer.alloc(2 * 1024 * 1024 + 1)); // Deliberately no end().
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('stalled upload got no HTTP response')), 2000)),
  ]);
  assert.equal(stalled.status, 413);
  assert.equal(stalled.connection, 'close');
  assert.match(JSON.parse(stalled.body).detail, /too large/);

  const following = await new Promise((resolve, reject) => {
    const request = http.request({
      host: '127.0.0.1', port: server.address().port, method: 'POST', agent,
      headers: { 'x-turnstile-token': 'test', 'content-type': 'application/octet-stream' },
    }, (response) => { response.resume(); response.on('end', () => resolve(response.statusCode)); });
    request.on('error', reject);
    request.end();
  });
  assert.equal(following, 400); // Empty file, not a wedged connection.
  assert.equal(upstreamCalls, 0);
  console.log('account upload limit: HTTP 413 on full/stalled upload, connection closed, next request works');
} finally {
  agent.destroy();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
