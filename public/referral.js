/* Referral handoff. The dashboard is the source of truth for code validity.
   Keep the first CONFIRMED code for 90 days; retry unconfirmed candidates
   after a network failure instead of letting a typo block a real partner. */
(function () {
  var STORAGE_KEY = 'atreox_ref';
  var PENDING_KEY = 'atreox_ref_pending';
  var MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
  var VALIDATE_URL = 'https://app.atreox.ai/api/referrals/validate?code=';
  var openedAt = typeof performance !== 'undefined' && typeof performance.timeOrigin === 'number'
    ? performance.timeOrigin : Date.now();

  function order(item) {
    // Records written before this fix are older than any new visit.
    return typeof item.openedAt === 'number' ? item.openedAt : 0;
  }

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); }
    catch (_) { return null; }
  }

  function write(key, value) {
    try {
      if (value) localStorage.setItem(key, JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch (_) { /* Storage can be disabled; the current visit still works. */ }
  }

  function active(item) {
    return item && typeof item.code === 'string' && item.code && item.code.length <= 64 &&
      typeof item.exp === 'number' && Date.now() <= item.exp;
  }

  function confirmed() {
    var item = read(STORAGE_KEY);
    if (!active(item)) { write(STORAGE_KEY, null); return null; }
    return item.verified === true ? item : null;
  }

  function candidates() {
    var pending = read(PENDING_KEY);
    var list = Array.isArray(pending) ? pending.filter(active) : [];
    // Storage from the previous site version was not validated. Recheck it
    // before it can win over a later, known-good referral.
    var legacy = read(STORAGE_KEY);
    if (active(legacy) && legacy.verified !== true &&
        !list.some(function (item) { return item.code === legacy.code; })) {
      list.unshift({ code: legacy.code, exp: legacy.exp, openedAt: order(legacy) });
      write(STORAGE_KEY, null);
    }
    return list;
  }

  var pending = candidates();
  confirmed(); // Remove expired confirmed records even on an ordinary visit.
  var params = new URLSearchParams(location.search);
  var incoming = params.get('ref');
  if (incoming) {
    var existing = confirmed();
    if (!existing || openedAt < order(existing)) {
      var code = incoming.trim().toUpperCase();
      if (code && code.length <= 64 && !pending.some(function (item) { return item.code === code; })) {
        pending.push({ code: code, exp: Date.now() + MAX_AGE_MS, openedAt: openedAt });
      }
    }
    params.delete('ref');
    var qs = params.toString();
    history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }
  write(PENDING_KEY, pending.length ? pending : null);

  function refreshPanelLinks() {
    if (!document.querySelectorAll) return;
    document.querySelectorAll('a[href]').forEach(function (anchor) {
      var target = new URL(anchor.href, location.href);
      if (target.hostname !== 'app.atreox.ai') return;
      target.searchParams.delete('ref');
      anchor.href = window.withReferral(target.toString());
    });
  }

  async function validate() {
    while (pending.length) {
      var item = pending[0];
      var winner = confirmed();
      if (winner && order(winner) <= order(item)) {
        pending.shift();
        write(PENDING_KEY, pending.length ? pending : null);
        continue;
      }
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 3000);
      try {
        var response = await fetch(VALIDATE_URL + encodeURIComponent(item.code), {
          credentials: 'omit', cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw new Error('Referral validation unavailable');
        var result = await response.json();
        if (result.valid === true) {
          // Network responses can arrive out of order across tabs. The
          // earliest opened valid source wins, even when it resolves last.
          winner = confirmed();
          if (!winner || order(item) < order(winner)) {
            write(STORAGE_KEY, { code: item.code, exp: item.exp,
              openedAt: order(item), verified: true });
          }
          pending = [];
        } else {
          pending.shift();
        }
        write(PENDING_KEY, pending.length ? pending : null);
        refreshPanelLinks();
      } catch (_) {
        // A 503, timeout, or offline visit must not decide attribution.
        break;
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  var ready = validate();

  window.withReferral = function (url) {
    var item = confirmed() || pending[0];
    if (!item) return url;
    var target = new URL(url);
    target.searchParams.set('ref', item.code);
    return target.toString();
  };

  // React renders CTA hrefs before asynchronous validation finishes. Resolve
  // the current code at activation time so an invalid legacy code cannot be
  // carried forward after the validator has accepted a later valid one.
  async function followPanelLink(event) {
    if (event.defaultPrevented || (event.button !== 0 && event.button !== 1)) return;
    var node = event.target && (event.target.closest ? event.target : event.target.parentElement);
    var anchor = node && node.closest('a[href]');
    if (!anchor || anchor.target && anchor.target !== '_self' && anchor.target !== '_blank') return;
    var target = new URL(anchor.href, location.href);
    if (target.hostname !== 'app.atreox.ai') return;
    var newTab = event.button === 1 || event.metaKey || event.ctrlKey || event.shiftKey ||
      event.altKey || anchor.target === '_blank';
    // Open synchronously under the click's user activation. Opening only
    // after the network check would be blocked as an unsolicited popup.
    var opened = null;
    if (newTab) {
      try { opened = window.open('about:blank', '_blank'); } catch (_) { /* fallback below */ }
    }
    event.preventDefault();
    await ready;
    target.searchParams.delete('ref');
    var href = window.withReferral(target.toString());
    if (opened) opened.location.replace(href);
    else location.assign(href);
  }
  document.addEventListener('click', followPanelLink, true);
  document.addEventListener('auxclick', followPanelLink, true);
})();
