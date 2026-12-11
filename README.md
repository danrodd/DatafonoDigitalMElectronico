# Datáfono Digital M Electrónico

**Digital card reader for Monopoly Ultimate Banking** (in Spanish: _Monopoly Banco Electrónico_). A phone app that replaces the electronic banking unit: show the original property, bank and event cards to the phone camera and the app runs the bank — balances, purchases, rent levels, auctions, events, debts and the final ranking.

Useful when the original card reader fails (corroded battery contacts, worn cards that no longer read) or is lost. Works offline in the browser; no account needed.

**ES:** Datáfono digital para jugar **Monopoly Banco Electrónico** con las tarjetas originales y la cámara del celular, en reemplazo del lector electrónico.

> Status: in development. See the [PRD](docs/PRD.md) and the [player manual (ES)](docs/manual.es.md).

## Docs

| Doc                                  | What it covers                                                       |
| ------------------------------------ | -------------------------------------------------------------------- |
| [PRD](docs/PRD.md)                   | Scope, requirements, phases, data model                              |
| [How it works](docs/how-it-works.md) | Card bar-code format, reader pipeline, game engine                   |
| [Manual de juego](docs/manual.es.md) | Player guide in Spanish: setup, buying, rent, events, auctions, debt |

## Stack

Svelte 5 · Vite · TypeScript 6 · Vitest · IndexedDB (Dexie) · PWA · Capacitor (later)

## Develop

Requires Node 24+ and pnpm 10 (`corepack enable` picks the pinned version).

```bash
pnpm install
pnpm dev     # local server
pnpm test    # unit tests
pnpm check   # type check (Svelte + TS)
pnpm lint    # Biome lint + format check
pnpm build   # production build in dist/
```

On a phone: `pnpm dev --host` serves HTTPS (self-signed, accept the warning) on the LAN, which the camera requires.

UI strings live in `src/i18n/` (Spanish is the source; add `en.ts` typed as `Messages` for English).

## Disclaimer

Unofficial fan project, not affiliated with or endorsed by Hasbro. MONOPOLY is a trademark of Hasbro.
