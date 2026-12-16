/* ══════════════════════════════════════════════════════════════════
   contact-page.jsx — /contact.

   One place for enquiries to land. Before this, the footer gave
   hello@atreox.ai, the legal pages gave a personal Gmail (fixed
   2026-08-27), and customers wrote to whatever they found — one to a
   personal address, one waiting for a reply in Discord.

   Posts to api/contact.js, which emails the enquiry and stores nothing.

   Turnstile is loaded only when this page mounts, not from index.html:
   a visitor reading a guide should not be fetching a spam-check widget
   they will never interact with. It sets no cookies, which is what
   keeps the site free of a consent banner — see the analytics note in
   legal/drafts/privacy-policy.md section 9.
══════════════════════════════════════════════════════════════════ */

const React = window.React;
const { useState, useEffect, useRef } = React;
const { PageHero, PageSection, SectionLockup, FooterBar, CrossLinks, MONO, ArrowUpRight } = window;

const ACCENT = window.ACCENT;
const ACCENT_RGB = window.ACCENT_RGB;

/* Public by design — Turnstile site keys are meant to be in the page.
   The matching secret lives only in the TURNSTILE_SECRET_KEY environment
   variable on Vercel. Replace with the real key from the Cloudflare
   dashboard; until then the widget renders an error and the form cannot
   be submitted, which is the correct failure. */
const TURNSTILE_SITE_KEY = window.TURNSTILE_SITE_KEY || '';
const TURNSTILE_CONFIGURED = /^[A-Za-z0-9_-]{8,}$/.test(TURNSTILE_SITE_KEY);

/* Must match api/contact.js. */
const HONEYPOT_FIELD = 'company_website';

const TOPICS = [
  ['billing', 'Billing'],
  ['technical', 'Technical'],
  ['refund', 'Refund'],
  ['other', 'Other'],
];

/* The site has one label scale and this page was using its own: 0.64rem at
   0.11em against .overline's 0.66rem at 0.24em everywhere else. Close enough
   to look like a mistake rather than a variation, which is most of why the
   page read as a different template. */
const labelStyle = {
  display: 'block',
  fontFamily: MONO, fontWeight: 500, fontSize: '0.66rem',
  letterSpacing: '0.24em', textTransform: 'uppercase',
  color: 'rgba(255,255,255,0.45)', marginBottom: 9,
};

const fieldStyle = {
  width: '100%', boxSizing: 'border-box',
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid var(--g-14)',
  /* 6px and --g-14 are the panel's own radius and border colour (see
     index.html .panel). The form used 3px and a plain white 12% border,
     so every field disagreed with the card it now sits in. */
  borderRadius: 6, padding: '13px 15px',
  fontFamily: 'Barlow, sans-serif', fontWeight: 300, fontSize: '0.92rem',
  // An explicit line box, so <input> and <select> come out the same height.
  // With line-height:normal the two disagree - each browser derives a
  // select's content height from the font's own metrics rather than from
  // the line box - which left the topic control 42px tall between two 44px
  // inputs, i.e. one box in the column visibly shorter than the rest. 18px
  // is what the inputs already computed to, so this moves the select and
  // changes nothing else. The textarea re-declares lineHeight after this
  // spread and keeps its own 1.6.
  lineHeight: '18px',
  color: 'white', outline: 'none',
  transition: 'border-color 0.2s',
};

/* appearance:none strips the native dropdown arrow, and nothing was drawn
   in its place: the topic control rendered as a plain bordered box, pixel
   for pixel a text input, with no sign that it opens a list. The arrow is
   an inline SVG data URI rather than a pseudo-element because a <select>
   cannot carry ::after, and inline rather than a file so it costs no
   request. Colour is the label grey, so it reads as chrome and not as
   content; padding-right clears it so a long option never runs underneath. */
const CHEVRON = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="7" viewBox="0 0 11 7">' +
  '<path d="M1 1l4.5 4.5L10 1" fill="none" stroke="rgba(255,255,255,0.45)" ' +
  'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
);

const selectStyle = {
  ...fieldStyle,
  appearance: 'none', WebkitAppearance: 'none', MozAppearance: 'none',
  cursor: 'pointer',
  backgroundImage: `url("data:image/svg+xml,${CHEVRON}")`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 14px center',
  paddingRight: 38,
};

function Field({ id, label, error, children }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      {children}
      {error && (
        <p role="alert" style={{
          fontFamily: 'Barlow, sans-serif', fontWeight: 400, fontSize: '0.78rem',
          color: '#ff8a7a', marginTop: 7,
        }}>{error}</p>
      )}
    </div>
  );
}

function useTurnstile(containerRef, onToken, onState, retryKey) {
  useEffect(() => {
    let widgetId = null;
    let cancelled = false;
    let script = document.getElementById('cf-turnstile-script');
    const fail = () => { if (!cancelled) { onToken(''); onState('unavailable'); } };
    const timeout = window.setTimeout(fail, 12000);

    function render() {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      try {
        widgetId = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        // Already dark, and dark is as far as Turnstile goes - the widget is
        // a cross-origin iframe and Cloudflare exposes no colour beyond the
        // three themes, so it will always read a shade lighter than this
        // page. What CAN be fixed is its shape and its language:
        //
        //   size: 'flexible' makes it span the form instead of sitting as a
        //   fixed 300px block against a 680px column, which is what made it
        //   look pasted in rather than part of the form.
        //
        //   language: 'en' because the default is 'auto', i.e. the visitor's
        //   browser - so on a Russian-locale machine the one widget on an
        //   otherwise English page rendered "Успешно." and "Конфиденциальность".
        theme: 'dark',
        //   ...unless the column is under flexible's 300px minimum (a
        //   320px phone), where only the 150px compact widget fits.
        size: containerRef.current.offsetWidth < 300 ? 'compact' : 'flexible',
        language: 'en',
        callback: token => onToken(token),
        // A token is single-use and expires. Clearing it on both paths
        // means a stale token is never posted — the form asks the visitor
        // to solve it again instead of failing at the server with an
        // error they cannot act on.
        'expired-callback': () => onToken(''),
        'error-callback': fail,
      });
        window.clearTimeout(timeout);
        onState('ready');
      } catch (err) { fail(); }
    }

    if (window.turnstile) {
      render();
    } else {
      if (script && retryKey > 0) { script.remove(); script = null; }
      if (!script) {
        script = document.createElement('script');
        script.id = 'cf-turnstile-script';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', render);
      script.addEventListener('error', fail);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      if (script) { script.removeEventListener('load', render); script.removeEventListener('error', fail); }
      if (widgetId !== null && window.turnstile) {
        try { window.turnstile.remove(widgetId); } catch (e) { /* already gone */ }
      }
    };
  }, [retryKey]);
}

function ContactForm() {
  const [values, setValues] = useState({ name: '', email: '', topic: '', message: '' });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle');   // idle | sending | sent | error
  const [serverError, setServerError] = useState('');
  const [token, setToken] = useState('');
  const [turnstileState, setTurnstileState] = useState('loading');
  const [turnstileRetry, setTurnstileRetry] = useState(0);
  const mountedAt = useRef(Date.now());
  const turnstileRef = useRef(null);
  const honeypotRef = useRef(null);
  const submissionRef = useRef(null);

  useTurnstile(turnstileRef, setToken, setTurnstileState, turnstileRetry);

  function set(field, value) {
    if (values[field] !== value) submissionRef.current = null;
    setValues(v => ({ ...v, [field]: value }));
    if (errors[field]) setErrors(e => ({ ...e, [field]: null }));
  }

  function validate() {
    const next = {};
    if (!values.name.trim()) next.name = 'Please tell us your name.';
    if (!values.email.trim()) next.email = 'We need an address to reply to.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) {
      next.email = "That address doesn't look right.";
    }
    if (!values.topic) next.topic = 'Pick the closest one.';
    if (!values.message.trim()) next.message = 'Tell us what you need.';
    return next;
  }

  async function submit(e) {
    e.preventDefault();
    setServerError('');
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    if (!token) {
      setServerError(turnstileState === 'unavailable'
        ? 'The human check is unavailable. Your message was not sent.'
        : 'Please complete the human check below. Your message was not sent.');
      return;
    }

    setStatus('sending');
    if (!submissionRef.current) submissionRef.current = crypto.randomUUID();
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Submission-Id': submissionRef.current },
        body: JSON.stringify({
          ...values,
          turnstileToken: token,
          [HONEYPOT_FIELD]: honeypotRef.current ? honeypotRef.current.value : '',
          elapsedSeconds: (Date.now() - mountedAt.current) / 1000,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus('error');
        setServerError(data.error || 'Something went wrong. Please try again.');
        // The token is spent whether or not the send succeeded.
        if (window.turnstile) { try { window.turnstile.reset(); } catch (err) { /* noop */ } }
        setToken('');
        return;
      }
      setStatus('sent');
    } catch (err) {
      setStatus('error');
      setServerError('Could not reach the server. Please email hello@atreox.ai.');
      if (window.turnstile) { try { window.turnstile.reset(); } catch (resetError) { /* noop */ } }
      setToken('');
    }
  }

  if (status === 'sent') {
    return (
      /* No panel class and no padding of its own: this replaces the form
         INSIDE the panel, so carrying a second one would nest a card in a
         card. */
      <div style={{ padding: '6px 0', textAlign: 'center' }}>
        <p style={{
          fontFamily: MONO, fontWeight: 500, fontSize: '0.66rem', letterSpacing: '0.12em',
          textTransform: 'uppercase', color: ACCENT, marginBottom: 12,
        }}>Message sent</p>
        <p style={{
          fontFamily: 'Barlow, sans-serif', fontWeight: 300, fontSize: '0.95rem',
          color: 'rgba(255,255,255,0.62)', lineHeight: 1.7, maxWidth: 460, margin: '0 auto',
        }}>
          Thanks — we've got it. We answer Mon–Fri, 08:00–20:00 CET; anything
          that arrives over the weekend is answered on Monday.
        </p>
      </div>
    );
  }

  const busy = status === 'sending';

  return (
    <form onSubmit={submit} noValidate>
      {/* Hidden from people and from screen readers; visible to a bot
          reading the DOM. tabIndex -1 keeps it out of keyboard order so
          nobody can land in it by accident and get silently dropped. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}>
        <label htmlFor={HONEYPOT_FIELD}>Company website</label>
        {/* carries contact-field with the real ones — it can never be
            focused, so nothing zooms on it, but a honeypot that is the
            only field in the form styled differently is a honeypot
            worth telling apart */}
        <input ref={honeypotRef} id={HONEYPOT_FIELD} name={HONEYPOT_FIELD} className="contact-field"
          type="text" tabIndex="-1" autoComplete="off" defaultValue="" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '0 20px' }}>
        <Field id="contact-name" label="Your name" error={errors.name}>
          <input id="contact-name" name="name" type="text" className="contact-field" style={fieldStyle}
            value={values.name} onChange={e => set('name', e.target.value)}
            maxLength={100} disabled={busy} autoComplete="name" />
        </Field>
        <Field id="contact-email" label="Email" error={errors.email}>
          <input id="contact-email" name="email" type="email" className="contact-field" style={fieldStyle}
            value={values.email} onChange={e => set('email', e.target.value)}
            maxLength={200} disabled={busy} autoComplete="email" />
        </Field>
      </div>

      <Field id="contact-topic" label="What is this about?" error={errors.topic}>
        <select id="contact-topic" name="topic" className="contact-field"
          style={selectStyle}
          value={values.topic} onChange={e => set('topic', e.target.value)} disabled={busy}>
          <option value="" style={{ background: '#0b0b0d' }}>Choose one…</option>
          {TOPICS.map(([id, label]) => (
            <option key={id} value={id} style={{ background: '#0b0b0d' }}>{label}</option>
          ))}
        </select>
      </Field>

      <Field id="contact-message" label="Message" error={errors.message}>
        <textarea id="contact-message" name="message" rows={7} className="contact-field"
          style={{ ...fieldStyle, resize: 'vertical', minHeight: 150, lineHeight: 1.6 }}
          value={values.message} onChange={e => set('message', e.target.value)}
          maxLength={5000} disabled={busy} />
      </Field>

      <div ref={turnstileRef} style={{ marginBottom: 12, minHeight: 65 }} />
      {turnstileState === 'unavailable' && (
        <div role="alert" style={{ marginBottom: 18, color: 'rgba(255,255,255,0.78)', lineHeight: 1.6 }}>
          The human check did not load. This form has not sent your message.{' '}
          <button type="button" onClick={() => { setToken(''); setTurnstileState('loading'); setTurnstileRetry(n => n + 1); }}
            style={{ color: ACCENT, textDecoration: 'underline', cursor: 'pointer', background: 'none', border: 0 }}>
            Try loading it again
          </button>
          {' '}or email <a href={`mailto:${EMAIL}`} style={{ color: ACCENT }}>{EMAIL}</a>.
        </div>
      )}

      {serverError && (
        <p role="alert" style={{
          fontFamily: 'Barlow, sans-serif', fontWeight: 400, fontSize: '0.85rem',
          color: '#ff8a7a', marginBottom: 16,
        }}>{serverError}</p>
      )}

      <button type="submit" className="btn-solid" disabled={busy}
        style={{ display: 'inline-flex', opacity: busy ? 0.6 : 1, cursor: busy ? 'default' : 'pointer' }}>
        {busy ? 'Sending…' : 'Send message'} <ArrowUpRight size={14} />
      </button>

      <p style={{
        fontFamily: 'Barlow, sans-serif', fontWeight: 300, fontSize: '0.78rem',
        color: 'rgba(255,255,255,0.35)', marginTop: 18, lineHeight: 1.6,
      }}>
        We use what you send only to answer you. Nothing from this form is stored
        on the site — it goes straight to our inbox.
      </p>
    </form>
  );
}

/* Until the Turnstile site key is set, the form cannot be submitted -
   the server refuses anything without a verified token, correctly. Render
   the address instead of a widget stuck on an error: a visibly broken
   contact form is worse than none, and this way the page can ship before
   the keys exist and starts working the moment they do, with no second
   deploy. */
/* The page's own words, at module scope so scripts/prerender.mjs can
   read them. The FORM is not here and must not be: app.jsx deletes the
   prerendered block the moment React mounts, so a form inside it would
   be a form nobody could ever submit. What a crawler needs from this
   page is who to write to, about what, and when it is answered. */
const HERO = {
  badge: 'Contact',
  title: 'Tell us what you need.',
  sub: 'One form, one inbox. Billing, something broken, a refund, or anything else.',
};

const EMAIL = 'hello@atreox.ai';
const HOURS = 'Mon–Fri, 08:00–20:00 CET — weekend messages are answered Monday.';

function ContactFallback() {
  return (
    <div style={{ padding: '6px 0', textAlign: 'center' }}>
      <p style={{
        fontFamily: 'Barlow, sans-serif', fontWeight: 300, fontSize: '0.95rem',
        color: 'rgba(255,255,255,0.62)', lineHeight: 1.7, maxWidth: 470, margin: '0 auto 20px',
      }}>
        Email us and it reaches the same place.
      </p>
      <a href="mailto:hello@atreox.ai" className="btn-solid" style={{ display: 'inline-flex' }}>
        hello@atreox.ai <ArrowUpRight size={14} />
      </a>
    </div>
  );
}

function ContactPage({ setPage }) {
  return (
    <div>
      <PageHero {...HERO} />

      <PageSection style={{ paddingBottom: 40 }}>
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          {/* SectionLockup, not a Pill. Every other section on the site opens
              with the // glyph, a serif heading and the hairline running to
              the edge; this page opened with a lone pill and then bare form
              fields on the page background, which is why it read as a
              different template rather than another page of the same site. */}
          <SectionLockup title="Get in touch">
            Billing, something broken, a refund, or anything else. One form,
            one inbox.
          </SectionLockup>
          {/* The form now sits in a panel, like every other block of content
              on the site. Bare fields directly on the page background were
              the other half of the problem. */}
          <div className="panel" style={{ padding: '34px 32px' }}>
            {TURNSTILE_CONFIGURED ? <ContactForm /> : <ContactFallback />}
          </div>

          <p className="g-note" style={{ marginTop: 32 }}>
            Prefer email? <a href={`mailto:${EMAIL}`} style={{ color: ACCENT, textDecoration: 'none' }}>{EMAIL}</a> reaches
            the same place. {HOURS}
          </p>
        </div>
      </PageSection>

      <CrossLinks current="contact" setPage={setPage} />
      <div style={{ padding: '0 5% 64px' }}><FooterBar setPage={setPage} /></div>
    </div>
  );
}

Object.assign(window, { ContactPage });

/* ── The same words, as data, for scripts/prerender.mjs ─────────── */
(window.PAGE_COPY || (window.PAGE_COPY = {}))['/contact'] = {
  kicker: HERO.badge,
  h1: HERO.title.replace(/\.$/, ''),
  lead: HERO.sub,
  sections: [
    {
      title: 'What to write about',
      blocks: [
        ['p', 'The form asks you to pick one of four, so the message lands with the right context attached.'],
        ['bullets', TOPICS.map(([, label]) => label)],
      ],
    },
    {
      title: 'Reaching us without the form',
      blocks: [
        ['p', 'Email reaches the same inbox as the form: ' + EMAIL + '.'],
        ['p', HOURS],
        ['linkout', { href: 'mailto:' + EMAIL, label: EMAIL }],
      ],
    },
  ],
};
