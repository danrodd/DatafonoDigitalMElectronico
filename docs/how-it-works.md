# How it works

The Hasbro Ultimate Banking unit identifies every card by a small **printed bar code**. This app reads that same code with a phone camera and runs the banking rules in software. There is no chip, NFC or electronics inside the cards: everything below is about ink on paper.

| Part        | One-line summary                                                                                                   | Section                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| Card code   | 5 slots, a reference marker in the middle, each other slot holds a bar on the left, a bar on the right, or nothing | [1](#1-the-card-bar-code)    |
| Reader      | Camera frame → black/white → find bars → locate marker → measure slots → verify → code                             | [2](#2-the-reader-pipeline)  |
| Game engine | Pure state machine: cards and keys in, state changes and receipts out                                              | [3](#3-the-game-engine)      |
| Data        | Live game in local storage, history in IndexedDB                                                                   | [4](#4-data-and-persistence) |

---

## 1. The card bar code

### 1.1 Layout

Every card has a white strip at one end with up to five black bars:

```
   slot:   -2      -1       0       +1      +2
          ┌──┐    ┌──┐   ┌──┬──┐   ┌──┐    ┌──┐
          │  │    │  │   │  ▀▀▀│   │  │    │  │      ← the middle bar has a "tab"
          │  │    │  │   │  │  │   │  │    │  │        across its top
          │  │    │  │   │  │  │   │  │    │  │
          └──┘    └──┘   └──┘  │   └──┘    └──┘
           L or R or empty  marker   L or R or empty
```

- **Slot 0 is the marker.** It is always present and is wider than a normal bar, because its tab covers both the left and the right position.
- **Slots −2, −1, +1, +2** each hold a bar in the **left (L)** position, the **right (R)** position, or **no bar (.)**.
- The marker also has a side (L or R): the side where its full-height part sits.

A card's code is the five characters from left to right, for example `.RR..` or `RLRLL`.

### 1.2 Geometry

All measures are fractions of the strip width, so the code is readable at any distance.

| Measure                                  | Value  |
| ---------------------------------------- | ------ |
| Distance between slots                   | 0.200  |
| Right position offset from left position | 0.075  |
| Bar width                                | 0.105  |
| Marker width (bar + tab)                 | 0.180  |
| Bar height                               | ≈ 0.38 |

### 1.3 What the marker gives us

| Information     | How                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Orientation** | The tab end is dark across the whole marker width. If it is at the bottom, the card is upside down and the image is mirrored. |
| **Scale**       | Bar height (and bar width) give the strip width in pixels.                                                                    |
| **Origin**      | Every other bar is measured from the marker's own bar.                                                                        |

### 1.4 Card set

49 cards share the format: 4 Bank cards, 22 Title Deeds (in board order) and 23 Events. The full table is in [PRD Appendix A](PRD.md#appendix-a--bar-code-table).

> Some Event codes may differ between editions. The app includes a **calibration / correction** flow: if a card is read as the wrong Event, the user picks the right one and the mapping is saved.

---

## 2. The reader pipeline

```
camera frame
   │  crop the reading area (84 % × 76 % of the frame), scale to ≤ 560 px
   ▼
grayscale + colourfulness per pixel
   │  adaptive threshold (Otsu, biased darker)
   ▼
black/white image
   │  connected components → tall thin blobs = bar candidates
   ▼
find the marker and its neighbours
   │  orientation (tab), side (L/R), scale
   ▼
assign every bar to a slot ──► code candidate
   │
   ▼
verify against the picture ──► reject if anything looks wrong
   │
   ▼
same code in 2 consecutive frames ──► fire once
```

### 2.1 Step by step

| #   | Step                                                                                                                                                                                                                              | Why                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | **Adaptive threshold.** Otsu's method picks the gray level that best separates ink from paper; the threshold is then moved towards the dark side (`meanDark + 0.7 × (otsu − meanDark)`).                                          | Works in any light; the thin white gap between two neighbouring bars survives camera blur.   |
| 2   | **Blobs.** Group touching black pixels. Keep shapes that are tall, thin and solid (`h ≥ 12 px`, `h > 1.3 w`, fill > 50 %).                                                                                                        | Bars are the only tall thin solid shapes on the strip.                                       |
| 3   | **Marker.** A candidate about twice as tall as wide, with neighbours of the same height on the same line. Neighbours are either normal bars or two touching bars seen as one. Any unexplained bar-sized blob means "don't guess". | Anchors everything else.                                                                     |
| 4   | **Orientation and side.** Look at the top and bottom 12 % of the marker to find the tab; find where its full-height part sits.                                                                                                    | Cards can be shown upside down.                                                              |
| 5   | **Scale.** Estimate the strip width from the bar height, trying several factors (a card tilted towards the camera looks squashed).                                                                                                | Distance and tilt vary every frame.                                                          |
| 6   | **Slots.** Convert each bar's left edge into a position on the strip and snap it to the nearest slot/side. Two bars in one slot, or a poor least-squares fit, reject the candidate.                                               | Precise and tolerant at the same time.                                                       |
| 7   | **Verify.** Re-draw the code and sample the picture: in every slot, the L-only, shared and R-only zones must be dark or light exactly as the code says; the white card margin must be visible beyond both ends.                   | Catches almost every false read.                                                             |
| 8   | **Paper check.** Every zone the code calls "paper" must be close to the paper's brightness and neutral in colour.                                                                                                                 | A finger or shadow over the strip is lighter than ink but darker and more orange than paper. |
| 9   | **Uniqueness.** All scale guesses must agree on one code that exists in the card table.                                                                                                                                           | Two different answers mean "don't guess".                                                    |
| 10  | **Skew.** If nothing was read, measure how much the bars lean and retry with the image straightened (and ±3°); finally retry rotated 90°.                                                                                         | The card does not need to be held straight.                                                  |
| 11  | **Fire rule.** A code fires only after 2 identical consecutive frames, and only once until the card leaves the view (4 empty frames).                                                                                             | One "tap" = one action.                                                                      |

### 2.2 Design principle

**A wrong read is worse than no read.** A missed card costs a second try; a wrong card moves money. Every rule above rejects when in doubt, and the manual card list is always available as a fallback.

### 2.3 Camera details

| Topic     | Behavior                                                  |
| --------- | --------------------------------------------------------- |
| Stream    | Back camera, ideal 1280×720, no audio                     |
| Torch     | Offered only if the camera supports it                    |
| Wake lock | Screen stays on while reading                             |
| Resume    | Camera restarts when the app comes back to the foreground |
| Feedback  | Green flash, 40 ms vibration, card name on screen         |
| HTTPS     | Required by browsers for camera access                    |

---

## 3. The game engine

The engine is a pure state machine. Inputs are **card scans** (Bank, Deed, Event) and **keys** (GO, Jail, Location, Auction, Bid, Undo, Exit). Outputs are a new state, a **receipt** to show and sounds.

### 3.1 State

| Part       | Content                                                    |
| ---------- | ---------------------------------------------------------- |
| Phase      | `setup` → `play` → `over`                                  |
| Players    | cash, joined, in jail, jail tries, bankrupt                |
| Properties | owner and rent level (0 = unowned, 1–5 = owned)            |
| Game flags | colour-group bonus given, discounted rents left (marathon) |
| Payments   | queue of pending charges, open debt                        |
| Undo       | snapshot of the last undoable action                       |
| Log        | last 80 lines                                              |

### 3.2 Terminal modes

The terminal waits for different cards depending on what happened last:

```
idle ──Deed──► property ──Bank──► buy / pay rent / raise level
  │                └──Auction──► auction ──timeout──► sold ──Bank──► buy at bid
  ├──Bank──► balance (6 s)
  ├──GO──► go ──Bank──► +200
  ├──Jail──► jail ──Bank──► pay 100, leave jail
  ├──Location──► loc ──Bank──► pay 100 ──► move ──Deed──► buy / raise / nothing
  └──Event──► event ──Bank or Deed (by type)──► effect
```

### 3.3 Rent levels: the core mechanic

- Buying a property sets its level to 1.
- **Every time rent is paid, the level goes up by 1** (max 5). Properties get more expensive as people land on them.
- The owner can also raise their own property by showing its deed and their Bank card.
- Completing a colour group gives a one-time bonus: +2 levels if one player owns the whole group, +1 if it is split.
- Events push levels up or down for one property, a colour group, a board side or a property's neighbours.
- The physical houses on the board show each level; every receipt says which houses to move.

### 3.4 Money that is not there

Charges go through a queue. If a player cannot pay, they pay what they have and an open **debt** blocks the game until they hand over deeds (valued at purchase price). With nothing left to hand over, the player is **bankrupt** and **the game ends**: remaining players are ranked by cash plus property purchase prices.

Full rules: [PRD §4](PRD.md#4-parity-requirements-from-the-prototype).

---

## 4. Data and persistence

| Data                                     | Where                          | Lifetime                   |
| ---------------------------------------- | ------------------------------ | -------------------------- |
| Live game, settings, code corrections    | localStorage                   | Survives reloads           |
| People, finished games, movements, stats | IndexedDB (Dexie)              | Permanent until deleted    |
| Backup                                   | JSON file exported by the user | Wherever the user keeps it |

Nothing leaves the device. History access goes through a repository interface, so a cloud backend can be added later without touching the game.

---

## 5. Code map

| Folder         | Responsibility                          | Depends on         |
| -------------- | --------------------------------------- | ------------------ |
| `src/domain/`  | Game rules                              | nothing            |
| `src/scanner/` | Bar-code decoder                        | nothing            |
| `src/camera/`  | Camera stream, frames, torch, wake lock | browser            |
| `src/history/` | People, games, stats, backup            | domain + IndexedDB |
| `src/ui/`      | Svelte screens                          | everything above   |

`domain/` and `scanner/` are pure TypeScript and fully unit-tested; the scanner tests use real photos of the cards in `tests/fixtures/cards/`.
