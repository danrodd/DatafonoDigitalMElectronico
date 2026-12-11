# Monopoly Banco Electrónico Terminal

A phone app that replaces the card-reader unit of **Monopoly Ultimate Banking**. Show the original cards to the camera and the app runs the bank: balances, purchases, rent levels, auctions, events, debts and the final ranking. It also keeps a local history of games and players.

> Status: planning. See the [PRD](docs/PRD.md).

## Docs

| Doc                                  | What it covers                                     |
| ------------------------------------ | -------------------------------------------------- |
| [PRD](docs/PRD.md)                   | Scope, requirements, phases, data model            |
| [How it works](docs/how-it-works.md) | Card bar-code format, reader pipeline, game engine |

## Stack

Svelte 5 · Vite · TypeScript 6 · Vitest · IndexedDB (Dexie) · PWA · Capacitor (later)

## Develop

Requires Node 24+.

```bash
npm install
npm run dev      # local server
npm test         # unit tests
npm run check    # type check (Svelte + TS)
npm run build    # production build in dist/
```

UI strings live in `src/i18n/` (Spanish is the source; add `en.ts` typed as `Messages` for English).

## Disclaimer

Unofficial fan project, not affiliated with or endorsed by Hasbro. MONOPOLY is a trademark of Hasbro.
