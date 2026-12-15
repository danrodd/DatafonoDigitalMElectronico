<p align="center">
  <a href="https://datafonom.danrodd.dev/">
    <img
      src="docs/assets/banner.svg"
      alt="Datáfono Digital M Electrónico: a card terminal reading a game card's bar code"
      width="100%"
    >
  </a>
</p>

<h1 align="center">Datáfono Digital M Electrónico</h1>

<p align="center">
  <strong>A digital card reader for Monopoly Ultimate Banking.</strong><br>
  Show your original cards to the phone camera and the app runs the bank.
</p>

<p align="center">
  <img
    src="https://img.shields.io/badge/version-1.0.0-e3242f?style=flat-square"
    alt="Version 1.0.0"
  >
  <a href="LICENSE"
    ><img
      src="https://img.shields.io/badge/license-MIT-c9cfc0?style=flat-square&labelColor=20251d"
      alt="MIT license"
    ></a
  >
  <img
    src="https://img.shields.io/badge/PWA-installable-3b82f6?style=flat-square&labelColor=15161a"
    alt="Installable PWA"
  >
  <img
    src="https://img.shields.io/badge/works-offline-3b82f6?style=flat-square&labelColor=15161a"
    alt="Works offline"
  >
  <img
    src="https://img.shields.io/badge/Svelte_5-TypeScript-e3242f?style=flat-square&labelColor=15161a"
    alt="Svelte 5 and TypeScript"
  >
</p>

<p align="center">
  <a href="https://datafonom.danrodd.dev/"><strong>Live app</strong></a>
  &nbsp;•&nbsp;
  <a href="https://datafonom.danrodd.dev/en/about/"><strong>About</strong></a>
  (<a href="https://datafonom.danrodd.dev/acerca/">ES</a>) &nbsp;•&nbsp;
  <a href="docs/manual.es.md"><strong>Manual (ES)</strong></a>
  &nbsp;•&nbsp;
  <a href="docs/how-it-works.md"><strong>How it works</strong></a>
</p>

---

The electronic banking unit of **Monopoly Ultimate Banking** (in Spanish: _Monopoly Banco Electrónico_) is the heart of the game, and it is also its weak spot: battery contacts corrode, worn cards stop reading, and a replacement unit is hard to find. When the reader dies, the whole box is stuck on the shelf.

This app brings it back. Open it on a phone, show the same property, bank and event cards to the camera, and it handles balances, purchases, rent levels, auctions, events, debts and the final ranking. No account, no server, works offline.

**ES:** Datáfono digital para jugar **Monopoly Banco Electrónico** con las tarjetas originales y la cámara del celular, en reemplazo del lector electrónico.

## See it

<p align="center">
  <img
    src="docs/assets/screenshot.png"
    alt="The app on a phone: LCD screen, three red keys and the camera reader"
    width="300"
  >
</p>

## How to play

1. **Open** [datafonom.danrodd.dev](https://datafonom.danrodd.dev/) on your phone (HTTPS, so the camera works).
2. **Install** it with **Add to home screen / Install app**. From then on it opens offline.
3. **Show the cards.** Hold the bar-code strip of each card inside the camera frame: bank cards to start, property cards to buy and charge rent, event cards for events. Upside down is fine.

The full rules, step by step, are in the [player manual (ES)](docs/manual.es.md).

## Features

- **Reads the original cards** with the phone camera, including worn ones, in either orientation.
- **Runs the whole bank:** balances, purchases, rent levels, colour-group bonus, board corners, jail, auctions, events, debt and bankruptcy, final ranking.
- **Manual cards** for any card that will not read.
- **Undo**, receipts and a game log.
- **Sound cues** for payments, vehicles and events.
- **Saves the game** on the device, so closing the app does not lose it.
- **Spanish and English:** follows the phone language automatically; switch it any time in Settings.
- **Installable PWA** that works fully offline. No account, no tracking.

## Docs

| Doc                                  | What it covers                                                       |
| ------------------------------------ | -------------------------------------------------------------------- |
| [Manual de juego](docs/manual.es.md) | Player guide in Spanish: setup, buying, rent, events, auctions, debt |
| [How it works](docs/how-it-works.md) | Card bar-code format, reader pipeline, game engine                   |
| [PRD](docs/PRD.md)                   | Scope, requirements, phases, data model                              |

## Develop

Svelte 5 · Vite · TypeScript 6 · Vitest · Biome · PWA (service worker) · localStorage

Requires Node 22+ (the version Netlify builds with) and pnpm 10 (`corepack enable` picks the pinned version).

```bash
pnpm install
pnpm dev     # local server
pnpm test    # unit tests
pnpm check   # type check (Svelte + TS)
pnpm lint    # Biome lint + format check
pnpm build   # production build in dist/
```

On a phone: `pnpm dev --host` serves HTTPS (self-signed, accept the warning) on the LAN, which the camera requires.

UI strings live in `src/i18n/`: `es.ts` is the source dictionary and `en.ts` must define the same keys (typed as `Messages`, checked by a test). The active locale is reactive, so a language switch updates the UI live.

## Deploy (Netlify)

`netlify.toml` holds everything: `pnpm build`, publish `dist/`, Node 22, cache headers (the service worker and `index.html` are always revalidated; hashed `assets/` are immutable) and one same-origin Content Security Policy for the whole site.

1. Push the repository to GitHub.
2. In Netlify: **Add new site → Import an existing project**, pick the repository. The settings are read from `netlify.toml`.
3. Open the site on the phone (HTTPS, so the camera works) and use **Add to home screen / Install app**.

The production build registers `sw.js`, generated at build time from `pwa/sw.js` with every built and public file, so the installed app opens offline. Each deploy changes the cache version; an installed app picks it up on its next launch.

## License

The code is released under the [MIT License](LICENSE). The MIT license covers the code only:

- Sound recordings keep their own licences, listed in [public/sounds/CREDITS.md](public/sounds/CREDITS.md).
- The Oxanium and Manrope fonts (bundled, and embedded in the banner) are under the SIL Open Font License 1.1: [Manrope](public/licenses/OFL-Manrope.txt), [Oxanium](public/licenses/OFL-Oxanium.txt).
- MONOPOLY and the game's cards are trademarks and copyrighted works of Hasbro.

## Disclaimer

Unofficial fan project, not affiliated with or endorsed by Hasbro. MONOPOLY is a trademark of Hasbro. You need your own copy of the game and its cards to play.
