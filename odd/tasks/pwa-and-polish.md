# Worker reader, polish and PWA

Objective: reading never blocks the UI, sheets are light, small UX gaps closed, and the app installs and runs offline from Netlify.

Route: direct inline (user asked for everything at once, no questions). TDD off; runner `pnpm test`.

## Tasks

- [x] T1 Decoder in a Web Worker (ImageBitmap transferred, OffscreenCanvas), main-thread fallback. Checked in Chrome with the real P9 photo: `.RRLL` in 50 ms. Commit 65bdefa.
- [x] T2 Event cards: turn-over cue plus a cue by kind (rent up/down, swap, jail, money, move, marathon). Commit 04479d9.
- [x] T3 Settings deed editor renders inputs only when opened (0 instead of 132); visited sheet tabs stay mounted.
- [x] T4 "Tap for sound" hint, double buzz on refusals, camera starts by itself when permission is granted, clearer denied text. Commit 9a58a7b.
- [x] T5 PWA: manifest, PNG icons, generated precaching service worker (29 files), offline reload verified in Chrome.
- [x] T6 netlify.toml (build, Node 22, cache and security headers) and README deploy steps.
- [ ] T7 Deploy on Netlify and install on the phone (user: needs their Netlify account).
