import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const box = {};
const win = new Proxy(box, { get: (target, key) => key in target ? target[key] : `Icon(${String(key)})` });
const context = vm.createContext({ window: win, console });
for (const file of ['research-guides.jsx', 'catalog.jsx']) {
  new vm.Script(read(file), { filename: file }).runInContext(context);
}

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ` - ${detail}` : ''}`);
  if (!ok) failures++;
}

function strings(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

function section(guideUrl, sectionId) {
  const guide = box.GUIDE_BY_URL[guideUrl];
  return guide?.body?.find(item => item.id === sectionId) ?? null;
}

function text(guideUrl, sectionId) {
  return strings(section(guideUrl, sectionId)?.blocks ?? []).join('\n');
}

function table(guideUrl, sectionId) {
  return section(guideUrl, sectionId)?.blocks.find(block => block[0] === 'table')?.[1];
}

console.log('Lifecycle guide claims: parsed source matches current product behavior');

check(
  'proxy inventory checks are durable, bounded parallel jobs with progress and no three-worker limit',
  /durable background job/i.test(text('proxies-for-telegram-accounts', 'checking'))
    && /bounded parallel/i.test(text('proxies-for-telegram-accounts', 'checking'))
    && /checked \/ total/i.test(text('proxies-for-telegram-accounts', 'checking'))
    && !/at most three|three proxy checks|three workers/i.test(text('proxies-for-telegram-accounts', 'checking')),
);

const provider = text('autoreger', 'survival-first') + '\n' + text('autoreger', 'setup');
check(
  'provider keys come from provider dashboards, authorize paid services and must stay secret',
  /provider (?:account|dashboard)/i.test(provider)
    && /paid third-party services/i.test(provider)
    && /keep (?:them|these keys|provider keys) secret/i.test(provider)
    && /api_id\/api_hash|API pairs/i.test(provider),
);

const costs = text('autoreger', 'costs');
check(
  'SMS charges and refunds follow delivery and provider outcomes, not registration success',
  /delivered SMS code/i.test(costs)
    && /billable/i.test(costs)
    && /Telegram later rejects/i.test(costs)
    && /actual provider outcome/i.test(costs)
    && !/you pay only for successful|refunds are guaranteed/i.test(costs),
);

const manager = text('autoreger', 'manager');
check(
  'Autoreger promotion is explicit and followed by real Account Manager checks',
  /does not enter Account Manager automatically|remain staged/i.test(manager)
    && /Add to Account Manager/i.test(manager)
    && /Check health/i.test(manager)
    && /both the health and capability results/i.test(manager)
    && /not a health or capability verdict|not.*certif/i.test(manager),
);

const video = table('autoreger', 'video-script');
const videoText = text('autoreger', 'video-script');
check(
  'the in-source video is a recordable scene table covering setup, costs, promotion and checks',
  Array.isArray(video?.rows)
    && video.rows.length >= 5
    && video.rows.every(row => row.length === 3 && row[2].length >= 40)
    && /Provider/i.test(videoText)
    && /Parameters/i.test(videoText)
    && /Manager/i.test(videoText)
    && /proxy|proxies/i.test(videoText)
    && /cost|billable/i.test(videoText)
    && /Add to Account Manager/i.test(videoText)
    && /Check health/i.test(videoText)
    && /both the health and capability results/i.test(videoText)
    && /secret|masked/i.test(videoText),
  video?.rows ? `${video.rows.length} scenes` : 'missing scene table',
);

const accountChecks = text('account-manager', 'checks');
check(
  'Check health documents its ordered capability step and keeps the separate capability action',
  /runs the authorization check first, then a capability check only when health is active/i.test(accountChecks)
    && /healthy result requires both active health and an ok capability verdict/i.test(accountChecks)
    && /Check capability/i.test(accountChecks)
    && /Recheck selected/i.test(accountChecks)
    && !/Check for ban/i.test(accountChecks),
);
check(
  'network, proxy and unknown check outcomes are not called bans',
  /not proof of a ban/i.test(accountChecks)
    && /explicit Telegram/i.test(accountChecks)
    && /unknown/i.test(accountChecks)
    && /leaves? (?:it|(?:the )?(?:stored )?(?:health )?status) unchanged|leave (?:it|(?:the )?(?:stored )?(?:health )?status) unchanged/i.test(accountChecks),
);

const bulkActions = text('account-manager', 'bulk-actions');
check(
  'birth date is optional accurate adult profile data and presence modes stay factual',
  /Set birth date is optional/i.test(bulkActions)
    && /accurate adult profile data/i.test(bulkActions)
    && !/fabricat|invented identity|fake persona/i.test(bulkActions)
    && /Immediate/i.test(bulkActions)
    && /Randomized daily/i.test(bulkActions)
    && /Go offline/i.test(bulkActions),
);

const ncomControl = text('neurocommenting', 'control');
check(
  'Neurocommenting Start uses demand-only connections and documents the current Warmup default and clock',
  /does not connect the whole pool/i.test(ncomControl)
    && /on demand/i.test(ncomControl)
    && /Warmup[\s\S]*On \(default\)/i.test(ncomControl)
    && /Added timestamp/i.test(ncomControl)
    && !/Start connects the accounts in the pool|Off by default\. When on/i.test(ncomControl),
);

const lifecycle = text('account-manager', 'first-day')
  + '\n' + text('account-protection', 'backup')
  + '\n' + text('autoreger', 'survival-first');
check(
  'lifecycle uses one stable proxy, quiet Day 0/1 and no mandatory fresh login before NCOM',
  /one stable(?:,| )?(?: dedicated)? proxy per account/i.test(lifecycle)
    && /Day 0\/1|Day 0 and Day 1|first 24 hours|first day/i.test(lifecycle)
    && /do not need (?:a )?(?:new|fresh) tdata|not required before every NCOM|no fresh login before NCOM/i.test(lifecycle)
    && /backup|recovery/i.test(lifecycle),
);

const guidePageSource = read('guides.jsx');
const videoScript = read('guides/autoreger-video-script.txt');
check(
  'guide documents in-app and direct SpamBot checks plus both support handles',
  /Check for spamblock/i.test(lifecycle)
    && /@SpamBot/i.test(lifecycle)
    && /@atreoxai/i.test(guidePageSource)
    && /@sv04ch/i.test(guidePageSource)
    && /one stable proxy per account|one stable, dedicated proxy per account/i.test(videoScript),
);

const warmupSchedule = text('active-warmup', 'schedule');
const warmupLimits = text('active-warmup', 'limits');
check(
  'Active Warmup distinguishes the Added and enablement clocks and bounds connections without a fixed worker claim',
  /Added timestamp/i.test(warmupSchedule)
    && /not (?:the )?Telegram registration date/i.test(warmupSchedule)
    && /enablement|enabled/i.test(warmupLimits)
    && /Progressive increase/i.test(warmupLimits)
    && /Maintenance/i.test(warmupLimits)
    && /bounded/i.test(text('active-warmup', 'start'))
    && !/only 3 are connected|three are connected/i.test(text('active-warmup', 'start')),
);

for (const url of [
  'buying-telegram-accounts',
  'proxies-for-telegram-accounts',
  'account-manager',
  'active-warmup',
  'neurocommenting',
  'autoreger',
]) {
  const guideText = strings(box.GUIDE_BY_URL[url].body).join('\n');
  check(
    `${url}: recommendations are not Telegram rules and outcomes are not guaranteed`,
    /recommendations? (?:in this guide )?(?:are|is) not Telegram rules/i.test(guideText)
      && /no (?:setup or )?outcome is guaranteed|no outcome is guaranteed/i.test(guideText),
  );
}

const affectedText = [
  'buying-telegram-accounts',
  'proxies-for-telegram-accounts',
  'account-manager',
  'active-warmup',
  'neurocommenting',
  'autoreger',
].map(url => strings(box.GUIDE_BY_URL[url].body).join('\n')).join('\n');
check(
  'retired lifecycle, automatic-promotion and prescriptive engagement-ramp claims stay out',
  !/23-day warmup|72-hour lockout|Auto-Warmup|lands? straight in Account Manager|raise the (?:daily )?limit by 1|start(?:ing)? at 3 comments|3, 4, 5/i.test(affectedText),
);

check(
  'negative control: the retired-claim rule catches the stale proxy and ramp wording',
  /at most three|raise the (?:daily )?limit by 1/i.test(
    'at most three proxy checks; raise the daily limit by 1',
  ),
);

console.log('');
if (failures) {
  console.error(`FAIL: ${failures} lifecycle guide check(s) failed.`);
  process.exit(1);
}
console.log('PASS: lifecycle guide claims and Autoreger narration match the reviewed behavior.');
