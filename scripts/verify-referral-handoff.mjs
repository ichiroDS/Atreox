import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../public/referral.js', import.meta.url), 'utf8');
const day = 24 * 60 * 60 * 1000;

function visit(storage, search, validate, links = [], timeOrigin = Date.now()) {
  let click;
  let auxclick;
  const opened = [];
  const location = {
    href: 'https://atreox.ai/tools/proxy-checker' + search,
    pathname: '/tools/proxy-checker', search, hash: '#details',
    assign(url) { this.assigned = url; },
  };
  const history = { state: null, replaceState(_state, _title, url) { this.url = url; } };
  const context = {
    performance: { timeOrigin },
    window: { open() {
      const tab = { location: { replace(url) { this.href = url; } } };
      opened.push(tab);
      return tab;
    } }, location, history, URL, URLSearchParams, AbortController,
    setTimeout, clearTimeout, Date,
    document: {
      addEventListener(name, handler) {
        if (name === 'click') click = handler;
        if (name === 'auxclick') auxclick = handler;
      },
      querySelectorAll() { return links; },
    },
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); },
      removeItem(key) { storage.delete(key); },
    },
    async fetch(url) {
      const result = await validate(new URL(url).searchParams.get('code'));
      if (result === 'unavailable') return { ok: false, status: 503 };
      return { ok: true, async json() { return { valid: result }; } };
    },
  };
  vm.runInNewContext(script, context);
  return { ...context, click, auxclick, opened };
}

async function settle() { await new Promise(resolve => setImmediate(resolve)); }
function stored(storage) { return JSON.parse(storage.get('atreox_ref') || 'null'); }

{
  const storage = new Map();
  const page = visit(storage, '?ref=ABCDEFGH&campaign=x', async code => code === 'ABCDEFGH');
  await settle();
  assert.equal(page.history.url, '/tools/proxy-checker?campaign=x#details');
  assert.equal(stored(storage).code, 'ABCDEFGH');
  assert.equal(stored(storage).verified, true);
  assert.equal(page.window.withReferral('https://app.atreox.ai/billing?modules=proxy_checker'),
    'https://app.atreox.ai/billing?modules=proxy_checker&ref=ABCDEFGH');
  const later = visit(storage, '?ref=JKMNPQRS', async () => true);
  await settle();
  assert.equal(stored(storage).code, 'ABCDEFGH');
  assert.equal(later.window.withReferral('https://app.atreox.ai'), 'https://app.atreox.ai/?ref=ABCDEFGH');
}

{
  const storage = new Map();
  visit(storage, '?ref=HJKMNPQR', async () => false);
  await settle();
  assert.equal(stored(storage), null);
  const page = visit(storage, '?ref=ABCDEFGH', async code => code === 'ABCDEFGH');
  await settle();
  assert.equal(stored(storage).code, 'ABCDEFGH');
  assert.equal(page.window.withReferral('https://app.atreox.ai'), 'https://app.atreox.ai/?ref=ABCDEFGH');
}

{
  const storage = new Map();
  storage.set('atreox_ref', JSON.stringify({ code: 'HJKMNPQR', exp: Date.now() + day }));
  const anchor = { href: 'https://app.atreox.ai/billing?modules=proxy_checker&ref=HJKMNPQR', target: '_self' };
  const page = visit(storage, '?ref=ABCDEFGH', async code => code === 'ABCDEFGH', [anchor]);
  const event = { button: 0, target: { closest() { return anchor; } }, preventDefault() { this.defaultPrevented = true; } };
  await page.click(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(page.location.assigned, 'https://app.atreox.ai/billing?modules=proxy_checker&ref=ABCDEFGH');
  assert.equal(anchor.href, page.location.assigned);
}

for (const mode of ['metaKey', 'ctrlKey', 'targetBlank', 'middleButton']) {
  const storage = new Map();
  storage.set('atreox_ref', JSON.stringify({ code: 'HJKMNPQR', exp: Date.now() + day }));
  const anchor = {
    href: 'https://app.atreox.ai/billing?modules=proxy_checker&ref=HJKMNPQR',
    target: mode === 'targetBlank' ? '_blank' : '_self',
  };
  const page = visit(storage, '?ref=ABCDEFGH', async code => code === 'ABCDEFGH', [anchor]);
  const event = {
    button: mode === 'middleButton' ? 1 : 0,
    ctrlKey: mode === 'ctrlKey',
    metaKey: mode === 'metaKey',
    target: { closest() { return anchor; } },
    preventDefault() { this.defaultPrevented = true; },
  };
  const action = mode === 'middleButton' ? page.auxclick : page.click;
  const navigation = action(event);
  assert.equal(page.opened.length, 1, `${mode}: blank tab opened under click`);
  assert.equal(page.opened[0].location.href, undefined, `${mode}: no unvalidated navigation`);
  await navigation;
  assert.equal(event.defaultPrevented, true);
  assert.equal(page.opened[0].location.href,
    'https://app.atreox.ai/billing?modules=proxy_checker&ref=ABCDEFGH', mode);
  assert.equal(page.location.assigned, undefined, `${mode}: current tab stays`);
}

for (const late of ['ABCDEFGH', 'JKMNPQRS']) {
  const storage = new Map();
  let resolveA;
  let resolveB;
  visit(storage, '?ref=ABCDEFGH', () => new Promise(resolve => { resolveA = resolve; }), [], 1000);
  // Simulate two tabs reading their own pending candidate before either
  // server response. The confirmed record remains shared localStorage.
  storage.delete('atreox_ref_pending');
  visit(storage, '?ref=JKMNPQRS', () => new Promise(resolve => { resolveB = resolve; }), [], 2000);
  const first = late === 'ABCDEFGH' ? resolveB : resolveA;
  const second = late === 'ABCDEFGH' ? resolveA : resolveB;
  first(true);
  await settle();
  second(true);
  await settle();
  assert.equal(stored(storage).code, 'ABCDEFGH',
    'earlier opened valid tab must win regardless of response order');
}

{
  const storage = new Map();
  visit(storage, '?ref=ABCDEFGH', async () => 'unavailable');
  await settle();
  assert.equal(stored(storage), null);
  assert.equal(JSON.parse(storage.get('atreox_ref_pending'))[0].code, 'ABCDEFGH');
  visit(storage, '', async () => true);
  await settle();
  assert.equal(stored(storage).code, 'ABCDEFGH');
}

{
  const storage = new Map();
  storage.set('atreox_ref', JSON.stringify({ code: 'ABCDEFGH', exp: Date.now() - 1, verified: true }));
  const page = visit(storage, '', async () => { throw new Error('unexpected lookup'); });
  await settle();
  assert.equal(stored(storage), null);
  assert.equal(page.window.withReferral('https://app.atreox.ai'), 'https://app.atreox.ai');
}

console.log('Referral handoff synthetic checks passed');
