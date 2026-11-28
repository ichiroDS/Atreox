import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const catalog = readFileSync('catalog.jsx', 'utf8');
const guide = catalog.slice(catalog.indexOf("slug: 'autoreger'"));

const urls = [
  'https://antisafety.net/',
  'https://5sim.net/',
  'https://hero-sms.com/',
  'https://getsms.shop/',
];
for (const url of urls) assert.ok(guide.includes(url), `missing provider URL: ${url}`);

const figures = {
  '01-device-parameters.png': [789, 522],
  '02-recommended-settings.png': [758, 806],
  '03-antisafety-my-apps.png': [264, 122],
  '04-antisafety-telegram.png': [1400, 413],
  '05-sms-country-price.png': [420, 891],
  '06-provider-country-price.png': [807, 656],
  '07-proxy-inventory.png': [1400, 446],
  '08-params-file.png': [792, 185],
};
for (const [name, [w, h]] of Object.entries(figures)) {
  const src = `/public/screenshots/autoreger/${name}`;
  assert.ok(guide.includes(src), `missing figure: ${src}`);
  const path = `public/screenshots/autoreger/${name}`;
  assert.ok(existsSync(path), `missing image: ${path}`);
  const png = readFileSync(path);
  assert.equal(png.readUInt32BE(16), w, `${name} width`);
  assert.equal(png.readUInt32BE(20), h, `${name} height`);
}

for (const id of [
  'why-autoreger', 'requirements', 'device-fingerprint', 'recommended-settings',
  'antisafety', 'sms-and-price', 'proxies', 'params-file', 'manager',
]) assert.ok(guide.includes(`id: '${id}'`), `missing section: ${id}`);

for (const text of [
  'same proxy from registration through later use',
  'more careful aging',
  'Add Android app',
  'Max price',
  'same proxy',
  'without Atreox metadata',
]) assert.ok(guide.includes(text), `missing guidance: ${text}`);

assert.ok(guide.includes('without Atreox metadata'), 'missing clean export guidance');

const reader = readFileSync('guides.jsx', 'utf8');
const css = readFileSync('index.html', 'utf8');
assert.ok(reader.includes('minmax(0, 1fr) minmax(0, ${READER_MAX}px) minmax(0, 1fr)'), 'article is not in symmetric desktop grid tracks');
assert.ok(reader.includes('gridColumn: compact ? 1 : 2'), 'article does not switch between compact and centered desktop columns');
assert.ok(css.includes('background: #020405;'), 'guide navigation lacks its near-black Atreox surface');

console.log('Autoreger guide content and all eight screenshots verified.');
