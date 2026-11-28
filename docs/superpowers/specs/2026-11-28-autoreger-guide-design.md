# Autoreger Guide Update Design

## Intent
Replace the long Autoreger reference page with a concise, screenshot-led setup sequence that a first-time user can follow without guessing.

## Approved approach
Keep the existing catalog-driven React and prerendered guide system. Put the workflow in `catalog.jsx`, reuse `figure` blocks for the eight supplied screenshots, and change the shared reader layout rather than creating a one-off page.

## Content order
1. Why self-registration can reduce seller-IP handoff risk, with an explicit warning that fresh accounts need careful aging.
2. Required AntiSafety and SMS provider API keys and official provider links.
3. Device/country fingerprint generation.
4. Recommended registration settings.
5. AntiSafety Android Telegram app and key/AID setup.
6. SMS country and current price, then matching Autoreger country and max price.
7. Shared proxy inventory and country availability.
8. Optional previously downloaded params file.
9. Manager: same-proxy Account Manager promotion or clean exports without Atreox metadata.

## Layout
Use a symmetric three-track desktop grid so the article stays centered in the viewport. The left guide navigation gets a near-black Atreox panel treatment. Compact layouts keep the existing accessible picker above the article.

## Constraints
- English only.
- Short paragraphs and concrete actions.
- No guarantees of registration, deliverability or account survival.
- Do not expose credentials beyond those already visible in supplied screenshots; never add live API keys.
- Keep semantic figures, dimensions, captions and lazy loading.
