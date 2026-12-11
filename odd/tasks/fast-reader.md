# Fast reader

Objective: make the phone camera reader feel instant and fill the screen, and make every on-screen button click audibly.

Problem: on phones the preview was letterboxed in ~30% of the height (about 334x188 px), frames were sampled every 90 ms regardless of new video frames, and a frame without a card cost 50+ ms (desktop) in the decoder. Buttons were silent.

Constraints: a wrong read is worse than no read; the decoder still requires the full code strip with paper margins. No accuracy changes to the decoder.

Route: direct inline (user asked for no sub-agents). TDD: off (no project setting); runner `pnpm test` (vitest).

## Tasks

- [x] T1 Decoder speed without behavior change: histogram-based threshold levels, inline blob labeling, specks not listed. Bench (desktop): card 16 -> 10 ms, stripes without card 53 -> 26 ms. Scanner tests 305/305.
- [x] T2 Camera: one tick per new video frame (requestVideoFrameCallback, 40 ms fallback), continuous focus when offered, reading area = visible preview (cover crop) less a 4% guide inset.
- [x] T3 Layout: reader flex 1.5 vs screen 1, preview covers the slot (object-fit: cover), ribbed overlay removed. Measured at 390x844: reader 354x360 (was ~250 tall), no overflow.
- [x] T4 Button click sound ('press' cue) on pointerdown of any enabled button, respecting the sound setting.
- [ ] T5 Field test on the phone with the 7 real cards (user).

## Checks

pnpm test 601/601, pnpm check 0 errors, pnpm lint clean, pnpm build ok.
