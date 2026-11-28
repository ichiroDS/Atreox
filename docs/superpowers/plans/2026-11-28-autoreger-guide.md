# Autoreger Guide Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a concise, screenshot-led Autoreger setup guide with a centered article and black left navigation.

**Architecture:** Keep content in `catalog.jsx` and reuse the existing React/prerender block renderers. Store screenshots under `public/screenshots/autoreger`, update shared guide CSS/layout, and pin the new contract with one verification script.

**Tech Stack:** Static HTML/CSS, React 18 through the existing browser bundle, Node verification scripts, Sharp image optimization, Vercel production.

**Spec:** `docs/superpowers/specs/2026-11-28-autoreger-guide-design.md`

## Global Constraints
- English only, concise steps, no account-survival guarantees.
- Use the eight supplied workflow screenshots, not the final site-layout reference screenshot.
- Keep the existing prerendered catalog architecture and accessible navigation.
- No new runtime dependency.

## Review Focus
- Narrow mobile screens must not inherit the desktop three-track layout; verify compact mode in the build and browser.
- Every figure must have real intrinsic dimensions, alt text and a caption; assert all eight assets and fields.
- Provider links must be the exact official HTTPS URLs supplied by the user; assert each URL.
- Export wording must distinguish downloaded copies from live account changes; assert clean metadata export and same-proxy promotion text.
- Fresh-account aging must be presented as care and observation, not a guaranteed survival schedule; run existing survival-claim verification.

---

### Task 1: Guide contract and content

**Files:**
- Create: `scripts/verify-autoreger-guide.mjs`
- Create: `public/screenshots/autoreger/01-device-parameters.png` through `08-params-file.png`
- Modify: `catalog.jsx:1928-2124`
- Modify: `package.json:8`

- [ ] **Step 1: Write the failing verification** asserting the AntiSafety and three SMS URLs, all eight screenshot paths, required section IDs, same-proxy promotion, clean metadata exports and fresh-account aging warning.
- [ ] **Step 2: Run `node scripts/verify-autoreger-guide.mjs` and verify it fails on the old guide.**
- [ ] **Step 3: Copy the eight supplied images with descriptive filenames and intrinsic dimensions.**
- [ ] **Step 4: Replace the Autoreger body with the approved nine-section sequence and add the verification to `npm run build`.**
- [ ] **Step 5: Run the verification and confirm PASS.**

### Task 2: Centered reader and black left navigation

**Files:**
- Modify: `guides.jsx:670-776`
- Modify: `index.html:1113-1255`

- [ ] **Step 1: Extend the verification to require symmetric desktop grid tracks and near-black navigation surfaces; run it RED.**
- [ ] **Step 2: Replace the offset flex row with symmetric grid tracks and place the article in the center track; preserve compact one-column mode.**
- [ ] **Step 3: Restyle desktop navigation as a black Atreox panel with subtle cyan borders and visible active/hover states.**
- [ ] **Step 4: Run the verification and `npm run build`; confirm all checks and prerender pass.**

### Task 3: Verify and deploy

**Files:**
- Modify generated guide HTML/OG/build outputs only through the standard build.

- [ ] **Step 1: Serve the built site and inspect `/guides/autoreger` at desktop and mobile widths. Confirm centered text, black left rail, image readability and no horizontal overflow.**
- [ ] **Step 2: Run `npm run verify:build` and confirm the checked-in output is current.**
- [ ] **Step 3: Commit the guide, assets, layout, verification and generated production files; push `main`.**
- [ ] **Step 4: Confirm the Vercel production deployment is READY and inspect the live guide URL.**
