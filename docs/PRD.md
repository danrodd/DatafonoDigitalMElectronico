# PRD — Monopoly Terminal

A phone app that replaces the card-reader unit of **Monopoly Ultimate Banking (Hasbro B6677)**. It reads the physical cards with the camera, runs all the banking rules, and keeps a local history of games and players.

|                    |                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Status             | Draft v1 — 2026-12-11                                                                                                |
| Owner              | danrodd                                                                                                              |
| Behavior prototype | Local single-file prototype (not part of this repo), validated in a real game                                        |
| How it works       | [how-it-works.md](how-it-works.md)                                                                                   |
| Target             | PWA first (Svelte + TS), Android APK later (Capacitor), dedicated device later (cheap Android in a 3D-printed shell) |

---

## Quick path

1. **Rebuild with full parity.** Every behavior in §4 must work exactly as in the prototype before anything new ships. When this PRD and the prototype disagree, the prototype wins and this PRD gets fixed.
2. **Harden the scanner.** Same decoder logic, now as a tested pure module (§5.1).
3. **Add the new features.** Players, game history, stats and backup stored on the device (§5.2–5.5).

> **Implementation rule.** The code is written from scratch from this spec. The prototype is used only to check behavior, never as a source to copy.

---

## 1. Goals and non-goals

### Goals

| #   | Goal                                      | Measured by                                                |
| --- | ----------------------------------------- | ---------------------------------------------------------- |
| G1  | Zero functional loss versus the prototype | Parity checklist (§10) fully green                         |
| G2  | Reads worn original cards reliably        | ≥ 95 % of fixture photos decode correctly, 0 wrong decodes |
| G3  | Maintainable, testable codebase           | Domain + decoder covered by unit tests, Strict TDD         |
| G4  | Our own game history on the device        | Every finished game stored with players, tokens, result    |
| G5  | Ready to become a dedicated terminal      | Portrait phone layout, works offline, Capacitor-ready      |

### Non-goals (for now)

- Server, cloud sync, login. Data lives on the device (§5.3). A repository port keeps the door open.
- Own hardware (ESP32 / IR sensors). Noted as a future option (§11).
- Rules of other Monopoly editions.
- iOS app store distribution.

---

## 2. Context

- The original Hasbro unit fails: corroded battery contacts and worn cards it no longer reads.
- A prototype already proved that a phone camera can read the original cards, including worn ones, and run the whole game.
- The family plays at a table with **one device** acting as the bank terminal.

---

## 3. Architecture and stack

| Topic             | Decision                                         | Why                                                                           |
| ----------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| UI                | **Svelte 5 + Vite + TypeScript** (no SvelteKit)  | Single screen, no routing or server needed                                    |
| Structure         | Hexagonal / screaming architecture               | Domain and decoder testable without a browser                                 |
| Tests             | **Vitest**, Strict TDD                           | Domain rules and decoder are pure functions                                   |
| Local data        | **IndexedDB via Dexie** behind a repository port | Offline, free, no login; swappable later                                      |
| Offline           | Service worker (vite-plugin-pwa or hand-written) | Full game without network                                                     |
| APK (phase 2)     | **Capacitor**                                    | Bundles the web build; keep-awake, haptics; handles WebView camera permission |
| Hosting (phase 1) | Netlify (static, HTTPS)                          | Camera requires HTTPS                                                         |

### Folder layout

```
src/
  domain/      # game rules, pure TS: state, payments, rents, events, debt, ranking
  scanner/     # bar-code decoder, pure TS: grayscale frame -> code | null
  camera/      # adapter: getUserMedia, torch, flip, wake lock, frame grab, worker
  history/     # players, games, stats; repository port + Dexie adapter
  ui/          # Svelte components (terminal, board, scoreboard, sheets, admin)
  i18n/        # Spanish strings (single locale for now, keys ready for more)
tests/
  fixtures/cards/  # real photos of our cards, including worn ones
```

**Rule:** `domain/` and `scanner/` never import from `ui/`, `camera/` or browser APIs.

---

## 4. Parity requirements (from the prototype)

Everything in this section exists today in the prototype and must be preserved.

### 4.1 Cards and codes

- 49 cards: 4 **Bank** (B1–B4), 22 **Title Deed** (P1–P22, board order), 23 **Event** (E1–E23).
- Each card is identified by its 5-slot bar code (full table in Appendix A).
- A scanned card dispatches to: Bank → `onBank`, Property → `onProp`, Event → `onEvent`.

### 4.2 Tokens and players

- Tokens = Bank cards: **B1 Auto, B2 Helicóptero, B3 Yate, B4 Avión**.
- Player colors match the physical tokens (car, helicopter, yacht, jet).
- The Bank is a pseudo-participant (receives fees, can be a creditor).

### 4.3 Game phases

| Phase   | Behavior                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------ |
| `setup` | Scanning a Bank card toggles that player in/out. Needs ≥ 2 players. "Empezar" gives each joined player **M1,500**. |
| `play`  | Normal game.                                                                                                       |
| `over`  | Ranking screen. "Nueva partida" restarts with the **same players already joined**.                                 |

A separate "Nueva partida" in settings resets everything, behind a confirmation.

### 4.4 Idle screen and balance

- Idle shows: "Partida en curso", player count, prompt to show a card, marathon counter if active, player balances, and the last log line.
- Bank card in idle → **balance screen for 6 s**: cash, wealth (cash + purchase price of properties), each property with level and current rent.

### 4.5 Properties, rent levels, buying

| Rule                                     | Detail                                                                                                                                                                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level                                    | Unowned = 0. Owned = 1..5, always clamped to [1, 5].                                                                                                                                                                                            |
| Rent                                     | `rents[level-1]` from the deed table (Appendix B).                                                                                                                                                                                              |
| Show unowned property                    | Shows price. Next Bank card **buys** it at list price (level 1), or the Auction key starts an auction.                                                                                                                                          |
| Buy blocked                              | Buyer in Jail → refused. Balance < price → refused. Both show a toast and the error sound.                                                                                                                                                      |
| Owner shows own property + own Bank card | Rent level **+1** ("ALQUILER SUBIDO").                                                                                                                                                                                                          |
| Other player lands                       | Pays rent to owner, **then** the property level goes **+1**.                                                                                                                                                                                    |
| Owner in Jail                            | No rent is paid and the level does not rise ("SIN ALQUILER").                                                                                                                                                                                   |
| Colour set bonus                         | Checked **on purchase**. When every property in the group is owned and the group has not had its bonus yet in this game: all members **+2** levels if one owner holds the whole group, **+1** if split between owners. Once per group per game. |

### 4.6 Corner actions (keys / board corners)

| Action                   | Flow                                                                                                                                                                                                                               | Amount |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| **Salida (GO)**          | Key → Bank card                                                                                                                                                                                                                    | +M200  |
| **Cárcel (Jail) exit**   | Key → Bank card of a jailed player; pays through the payment queue (can create debt)                                                                                                                                               | −M100  |
| **Ubicación (Location)** | Key → Bank card (needs balance ≥ 100, otherwise refused) → move token → show the deed of the destination square → buy it / auction it if free, raise level with own Bank card if owned by that player, nothing if owned by another | −M100  |

### 4.7 Jail controls (scoreboard tile)

- "A la Cárcel" button sends a player to Jail (resets tries).
- In Jail: "Sin dobles" adds a failed try; at **3 tries** the terminal enters Jail mode asking that player to pay M100. "Dobles: salir" frees the player without paying.
- Jailed players cannot buy and do not collect rent.

### 4.8 Auctions

- Only for an **unowned** property currently shown (normal show or Location/move flow).
- "Empezar subasta" → bids **+20** or **+100**, called out loud at the table.
- Countdown: 4 ticks of 1.5 s; every bid resets to 4.
- No bids → toast, back to idle.
- Otherwise "VENDIDO M{bid}" → winner shows their Bank card → normal purchase at the bid (same Jail and balance checks).

### 4.9 Event cards

Scanning an Event: blocked while a debt is open; clears the undo snapshot; announces the card; then behaves by type (full list in Appendix C):

| Type                    | What it asks                         | Effect                                                               |
| ----------------------- | ------------------------------------ | -------------------------------------------------------------------- |
| `both`                  | Two different Bank cards             | Each gets **+M200** (same card twice is refused)                     |
| `move`                  | Move to any property, show its deed  | Same as Location flow but no fee; any player's Bank card             |
| `swap`                  | Own deed, then another player's deed | Owners swapped; houses stay on the board squares                     |
| `groupUp` / `groupDown` | An owned deed                        | Every owned property in that colour group ±1                         |
| `sideUp` / `sideDown`   | Any deed                             | Every owned property on that board side ±1                           |
| `partyUp`               | An owned deed                        | That property +1, its owned board neighbours (index ±1, wrapping) −1 |
| `max`                   | An owned deed                        | Level set to 5                                                       |
| `min`                   | Any deed                             | If owned, level set to 1; otherwise nothing changes                  |
| `perProp`               | A Bank card                          | Pays **M50 × properties owned** to the Bank (through the queue)      |
| `jail`                  | Another player's Bank card           | That player goes to Jail, does not pass GO                           |
| `marathon`              | Nothing                              | The next **2 rent payments** are charged at level 1                  |
| `none`                  | Nothing                              | Informational (everyone to Free Parking), "Listo"                    |

- Wrong card type shows a toast explaining which card is needed.
- **Event code correction:** if the screen shows the wrong event, the user picks the right one from a list; the two codes swap and the fix is **persisted** (`codefix`).

### 4.10 Payments, debt and bankruptcy

- All charges go through a **payment queue**.
- If the payer cannot cover a charge: pays what they have, the rest becomes an open **debt** to the creditor (player or Bank). Undo is cleared.
- Debtor with **no properties** → bankrupt immediately.
- Otherwise the debtor **surrenders deeds** (scan or tap) valued at **purchase price**:
  - To the Bank: property becomes unowned, level 0 ("quita la casa").
  - To a player: ownership moves, level kept.
  - Overpayment returns change to the debtor. Then the queue continues.
- While a debt is open, everything except surrendering (and undo, which is disabled) is blocked.
- **Bankruptcy:** player is out with balance 0; if the creditor is a player, the Bank pays them the remaining amount; **the game ends at the first bankruptcy**.

### 4.11 End of game and ranking

- Ranking of remaining players by **wealth = cash + purchase price of owned properties**, descending.
- Tie-break: player holding the most expensive single property.
- Winner fanfare.

### 4.12 Undo

- **One** snapshot (players, properties, colour bonuses, marathon counter).
- Taken by: buy, GO, Jail exit, Location fee, rent raise, rent payment.
- Cleared by: any Event, any debt, applying undo.
- Requires confirmation (second press or "Sí, deshacer").
- Receipt reminds players to put houses and cards back physically.

### 4.13 Receipts, log, feedback

- After each transaction a **receipt** stays on screen ~5 s (longer for set bonus, swaps and many house moves): title, lines, involved players with balances, and **house moves** (level changes and "quita la casa").
- **Log:** newest first, max **80** entries; a ticker shows the latest line.
- **Sounds:** beep (scan), ok, cash, bad, fanfare, tick; global mute toggle.
- **Voice:** spoken announcements, off by default (§5.4 defines the Spanish voice).
- Toasts for refused actions (2.6 s).

### 4.14 Screens and views

- **View A "Terminal"**: red reader unit with LCD screen and keys; players and board by sides.
- **View B "Tablero"**: board around the screen edge with the terminal in the middle; corners act as GO / Jail / Location keys.
- Board squares: colour, owner colour, level pips (1–5), current rent or price; the property on screen and the involved players are highlighted.
- **Side sheet** with tabs: Historial (log), Tarjetas manuales, Ajustes.
- Keys light up only when they apply; unavailable keys explain themselves with a toast.

### 4.15 Manual cards and settings

- **Manual cards:** all 49 cards as buttons; tapping one behaves exactly like scanning it.
- **Deed editor:** price and the five rents of every property are editable and persisted.
- Sound and voice toggles. New game with confirmation.

### 4.16 Camera

| Feature           | Behavior                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| Start/stop        | Tap reader or camera button; state remembered, auto-starts on next load                                               |
| Request           | Back camera by default, ideal 1280×720, no audio                                                                      |
| Reading area      | Fixed region of the full frame: x 8 %, y 12 %, w 84 %, h 76 %, downscaled to ≤ 560 px wide                            |
| Frame             | Grayscale `(77R+150G+29B)>>8` plus per-pixel saturation `max−min`                                                     |
| Loop              | ~90 ms between frames, one loop at a time (generation counter)                                                        |
| Fire rule         | Same code in **2 consecutive frames** and different from the last fired code; reset after **4** frames without a code |
| On read           | Green flash, **40 ms vibration**, "✓ {card name}"                                                                     |
| Flip              | Front/back camera, choice persisted                                                                                   |
| Torch             | Shown only if the track supports it                                                                                   |
| Wake lock         | Screen kept on while the camera runs                                                                                  |
| Resume            | Restarts the camera when the app returns to foreground                                                                |
| No HTTPS / denied | Clear message pointing to manual cards                                                                                |

### 4.17 Decoder (algorithm to preserve)

1. **Threshold:** Otsu, biased darker: `t = meanDark + 0.7 × (otsu − meanDark)` so thin white gaps survive blur.
2. **Blobs:** 4-connected components. Bar candidates: `h ≥ 12`, `h > 1.3w`, fill > 0.5, `w ≥ 3`.
3. **Marker:** candidate with aspect `w/h` in [0.30, 0.75]; neighbours of similar height (±22 %), same vertical centre (±15 % h), within 3.4 marker widths. Normal bars are 0.4–0.85 marker widths; two touching bars (fill > 0.8, 1.1–1.7 widths) are split. Any unexplained bar-sized blob → no read.
4. **Orientation:** the tab end of the marker is dark across its whole width (12 % band) → detects upside-down cards and mirrors x.
5. **Marker side:** whether the marker's bar part is L or R.
6. **Scale:** from bar height (0.38 strip widths) with guesses ×{1, 0.9, 0.8, 0.7, 1.12, 1.25, 1.4} plus bar-width estimate; least-squares fit must stay within ±12 % and every bar within 0.022 of its slot.
7. **Geometry:** slots at −2..+2 × 0.2; R = +0.075; bar width 0.105; marker 0.18 wide.
8. **Verification:** re-draw the code and sample, per slot, the L-only, shared and R-only zones (want dark ≥ 0.6, light ≤ 0.25); the white margin must be visible beyond both ends.
9. **Paper check:** every "paper" zone must be ≥ 0.65 × typical paper brightness and not tinted (saturation spread ≤ 25) — rejects fingers and shadows.
10. **Uniqueness:** all scale guesses must agree on exactly one valid code; must exist in the code table.
11. **Skew:** if no read, estimate lean from the median orientation of long thin blobs; retry rotated by lean, lean ±3°. Then retry the whole frame rotated 90°.

### 4.18 Persistence and offline

- State persists across reloads: game, deed edits, code fixes, sound, voice, view, camera on/off, camera facing.
- Service worker: page fetched fresh when online, everything cached for offline play.

---

## 5. New scope

### 5.1 Scanner hardening

| #   | Requirement                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Decoder as a **pure function** `decode(frame) → code \| null` with the §4.17 algorithm.                                                                   |
| S2  | **Fixture tests** with real photos of our cards (clean, worn, tilted, upside down, glare, finger over strip). Zero wrong decodes is a hard gate.          |
| S3  | Run decoding in a **Web Worker** to keep the UI smooth.                                                                                                   |
| S4  | Camera tuning: continuous focus, exposure and zoom where supported.                                                                                       |
| S5  | Better feedback: overlay guide shaped like the strip, "card detected" state, success flash and vibration.                                                 |
| S6  | **Calibration mode:** scan all 49 cards in order and confirm each one; writes code fixes. Needed because the Spanish edition's event order is unverified. |

### 5.2 Players and history (admin section)

- **People** separate from **tokens**: "Daniel played with the Yate".
- At game start: after joining by Bank card, assign a person to each token (pick existing or create).
- **History:** list of games (date, duration, players, winner); detail view with ranking and the full log.
- **Stats:** wins per person, favourite token, longest game, biggest wealth, bankruptcies.
- **Backup:** export and import all data as a JSON file.

### 5.3 Data model (IndexedDB)

| Store            | Fields                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| `people`         | id, name, colour/avatar, createdAt, archived                                                                      |
| `games`          | id, startedAt, endedAt, status (`in_progress` / `finished` / `abandoned`), settings snapshot (deeds, start money) |
| `participations` | id, gameId, personId, token (B1–B4), finalCash, finalWealth, rank, bankrupt                                       |
| `movements`      | id, gameId, seq, at, text, type, amount?, from?, to?                                                              |

- Access only through a `HistoryRepository` port; Dexie is one adapter.
- Live game state keeps working as today; on game end it is written to history.

### 5.4 Voice in Spanish

- Use the device voice (`speechSynthesis`, `es-*`): no recorded audio files. Off by default, toggle in settings.

### 5.5 Other improvements

| #   | Improvement                                                                                  |
| --- | -------------------------------------------------------------------------------------------- |
| N1  | **Editable property names**, so they match our Spanish cards.                                |
| N2  | **Multi-level undo** (stack) with the same confirmation rules.                               |
| N3  | **Portrait phone layout first** (6–6.8"), the target device. Tablet landscape keeps working. |
| N4  | Our own visual identity.                                                                     |

---

## 6. Non-functional requirements

| Area          | Requirement                                                                         |
| ------------- | ----------------------------------------------------------------------------------- |
| Offline       | Full game without network after the first load                                      |
| Performance   | Scan to feedback < 300 ms on a budget Android phone                                 |
| Device        | Android 10+, rear camera with **autofocus**                                         |
| Accessibility | Large touch targets, readable balances across the table, colour not the only signal |
| Language      | UI in Spanish; code, comments and docs in English                                   |
| Privacy       | No data leaves the device                                                           |

---

## 7. Phases

| Phase          | Scope                                | Done when                                                      |
| -------------- | ------------------------------------ | -------------------------------------------------------------- |
| **1. Parity**  | Svelte rebuild of §4                 | Parity checklist green; real game played end to end            |
| **2. Scanner** | §5.1                                 | Fixture suite passes; calibration done with our cards          |
| **3. History** | §5.2–5.3                             | Games and stats stored; backup round-trips                     |
| **4. Polish**  | §5.4–5.5                             | Spanish voice, names, undo stack, own design                   |
| **5. APK**     | Capacitor                            | Installed on the terminal phone, camera works, screen stays on |
| **6. Device**  | 3D-printed shell for a cheap Android | Used in a real game                                            |

---

## 8. Risks and open questions

| Risk / question                                         | Mitigation                                      |
| ------------------------------------------------------- | ----------------------------------------------- |
| Event order and codes may differ in the Spanish edition | Calibration mode (S6)                           |
| Prices or rents may differ from the prototype values    | Compare with our deeds; editable table          |
| Wrong decode is worse than no decode                    | Keep every rejection rule; zero-false-read gate |
| Cheap phones with fixed-focus cameras                   | Test the PWA on the phone before buying         |
| Android WebView camera permission in Capacitor          | Spike early in phase 5                          |

---

## 9. Constants

| Constant                 | Value                           |
| ------------------------ | ------------------------------- |
| Start money              | M1,500 per player               |
| GO                       | +M200                           |
| Jail exit / Location fee | M100                            |
| Auction increments       | +20 / +100                      |
| Auction countdown        | 4 ticks × 1.5 s                 |
| Max rent level           | 5                               |
| Event `both`             | +M200 each                      |
| Event `perProp`          | M50 per property                |
| Marathon                 | next 2 rents at level 1         |
| Log size                 | 80                              |
| Receipt time             | 5 s (6–7 s for bigger receipts) |
| Balance screen           | 6 s                             |
| Toast                    | 2.6 s                           |

---

## 10. Parity checklist

- [ ] Join/leave by Bank card, ≥ 2 players, M1,500 start
- [ ] Balance screen with wealth and properties
- [ ] Buy at list price, refused in Jail or without funds
- [ ] Rent payment then level +1; owner in Jail → no rent
- [ ] Own Bank card raises own property level
- [ ] Colour set bonus (+2 single owner, +1 split, once per group)
- [ ] GO, Jail exit, Location flows
- [ ] Jail tile: send, failed tries, 3rd try prompt, doubles release
- [ ] Auction with countdown, +20/+100, no-bid exit, winner payment
- [ ] All 12 event types (Appendix C)
- [ ] Event code correction persisted
- [ ] Payment queue, debt, surrender to Bank/player, change returned
- [ ] Bankruptcy ends game, Bank covers creditor, ranking + tie-break
- [ ] Undo with confirmation and its clearing rules
- [ ] Receipts with house moves; log (80) and ticker
- [ ] Views A and B, board highlights, scoreboard tiles
- [ ] Manual cards (49) and deed editor
- [ ] Camera: start/stop, flip, torch, wake lock, resume, fire rule
- [ ] Decoder §4.17 steps 1–11
- [ ] Persistence of all settings and state; offline play

---

## Appendix A — Bar-code table

Format: 5 slots, left to right; `.` empty, `L`/`R` bar position; the middle character is the marker's side.

| Card | Code    | Card | Code    | Card | Code    |
| ---- | ------- | ---- | ------- | ---- | ------- |
| B1   | `..R.R` | P9   | `.RRLL` | E1   | `L.LLL` |
| B2   | `..L.L` | P10  | `.LL..` | E2   | `L.RR.` |
| B3   | `..RR.` | P11  | `.LR.R` | E3   | `L.RLR` |
| B4   | `..LRR` | P12  | `.LL.L` | E4   | `RLLRL` |
| P1   | `.RR..` | P13  | `.LRR.` | E5   | `LRR..` |
| P2   | `.RL.R` | P14  | `.LLRR` | E6   | `LRLRL` |
| P3   | `.RR.L` | P15  | `.LRRL` | E7   | `RLLLR` |
| P4   | `.RLR.` | P16  | `.LLL.` | E8   | `RLR..` |
| P5   | `.RRRR` | P17  | `.LRLR` | E9   | `LRL.R` |
| P6   | `.RLRL` | P18  | `.LLLL` | E10  | `LRLR.` |
| P7   | `.RRL.` | P19  | `R.R..` | E11  | `L.LL.` |
| P8   | `.RLLR` | P20  | `R.L.R` | E12  | `LRR.L` |
|      |         | P21  | `R.R.L` | E13  | `LRRRR` |
|      |         | P22  | `R.LR.` | E14  | `L.L..` |
|      |         |      |         | E15  | `L.L.L` |
|      |         |      |         | E16  | `RLR.L` |
|      |         |      |         | E17  | `RLRL.` |
|      |         |      |         | E18  | `L.RRL` |
|      |         |      |         | E19  | `RLLR.` |
|      |         |      |         | E20  | `RLL.R` |
|      |         |      |         | E21  | `L.LRR` |
|      |         |      |         | E22  | `RLRRR` |
|      |         |      |         | E23  | `RLRLL` |

## Appendix B — Deeds (prototype values)

Board sides: P1–P5, P6–P11, P12–P17, P18–P22.

| #   | Name (Spanish ed.)         | Group      | Price | L1  | L2  | L3  | L4  | L5   |
| --- | -------------------------- | ---------- | ----- | --- | --- | --- | --- | ---- |
| 1   | Avenida Mediterráneo       | brown      | 60    | 70  | 130 | 220 | 370 | 750  |
| 2   | Avenida Báltica            | brown      | 60    | 70  | 130 | 220 | 370 | 750  |
| 3   | Avenida Oriental           | light blue | 100   | 80  | 140 | 240 | 410 | 800  |
| 4   | Avenida Vermont            | light blue | 100   | 80  | 140 | 240 | 410 | 800  |
| 5   | Avenida Connecticut        | light blue | 120   | 100 | 160 | 260 | 440 | 860  |
| 6   | Plaza San Carlos           | pink       | 140   | 110 | 180 | 290 | 460 | 900  |
| 7   | Avenida Estados            | pink       | 140   | 110 | 180 | 290 | 460 | 900  |
| 8   | Avenida Virginia           | pink       | 160   | 130 | 200 | 310 | 490 | 980  |
| 9   | Plaza St. James            | orange     | 180   | 140 | 210 | 330 | 520 | 1000 |
| 10  | Avenida Tennessee          | orange     | 180   | 140 | 210 | 330 | 520 | 1000 |
| 11  | Avenida Nueva York         | orange     | 200   | 160 | 230 | 350 | 550 | 1100 |
| 12  | Avenida Kentucky           | red        | 220   | 170 | 250 | 380 | 580 | 1160 |
| 13  | Avenida Indiana            | red        | 220   | 170 | 250 | 380 | 580 | 1160 |
| 14  | Avenida Illinois           | red        | 240   | 190 | 270 | 400 | 610 | 1200 |
| 15  | Avenida Atlántico          | yellow     | 260   | 200 | 280 | 420 | 640 | 1300 |
| 16  | Avenida Ventnor            | yellow     | 260   | 200 | 280 | 420 | 640 | 1300 |
| 17  | Jardines Marvin            | yellow     | 280   | 220 | 300 | 440 | 670 | 1340 |
| 18  | Avenida Pacífico           | green      | 300   | 230 | 320 | 460 | 700 | 1400 |
| 19  | Avenida Carolina del Norte | green      | 300   | 230 | 320 | 460 | 700 | 1400 |
| 20  | Avenida Pensilvania        | green      | 320   | 250 | 340 | 480 | 730 | 1440 |
| 21  | Plaza Park                 | dark blue  | 350   | 270 | 360 | 510 | 740 | 1500 |
| 22  | El Muelle                  | dark blue  | 400   | 300 | 400 | 560 | 810 | 1600 |

> Verify names and values against our Spanish cards (open question §8).

## Appendix C — Events (prototype order)

| #   | Title (Spanish translation)           | Type      | Value |
| --- | ------------------------------------- | --------- | ----- |
| E1  | ¡Buenas acciones!                     | both      | 200   |
| E2  | ¡La ciudad crece!                     | move      |       |
| E3  | Casa embrujada                        | swap      |       |
| E4  | Ciudad segura                         | groupUp   |       |
| E5  | Mariposas en el estómago              | both      | 200   |
| E6  | Haz las maletas                       | groupUp   |       |
| E7  | Fiesta en casa                        | partyUp   |       |
| E8  | Premio gordo                          | max       |       |
| E9  | Peaje                                 | perProp   | 50    |
| E10 | Atasco                                | none      |       |
| E11 | Dinero en el bolsillo                 | swap      |       |
| E12 | Recupera lo tuyo                      | jail      |       |
| E13 | Temporada de resfriados               | groupDown |       |
| E14 | ¡¿Qué es ese olor?!                   | sideDown  |       |
| E15 | Corre, amigo... corre                 | marathon  |       |
| E16 | Edificio demolido                     | min       |       |
| E17 | ¡Es un niño!                          | partyUp   |       |
| E18 | Oferta de la semana                   | move      |       |
| E19 | La venganza del perro                 | min       |       |
| E20 | Huracán inesperado                    | min       |       |
| E21 | Escándalos. Intrigas. Investigaciones | move      |       |
| E22 | Una estrella en el barrio             | groupUp   |       |
| E23 | Paseo con brisa                       | sideUp    |       |

---

## Next step

Approve this PRD, then start **Phase 1** with the domain model and its tests (TDD), followed by the decoder module with the first fixture photos of our cards.
