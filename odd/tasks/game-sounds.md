# Game sounds and money animations

Objective: every game moment has its own sound and the screen shows money moving, so the terminal feels like the original device.

Decisions (user, 2026-12-11): real recordings (free licences, credited) for vehicles, cash, chains, gate, arrival and flyby; synthesized cues for UI (click, check-in, error). Every sample slot falls back to a synthesized cue when its file is missing; the user may replace any file in public/sounds/ by name.

Route: direct inline (user: no sub-agents). TDD off; runner `pnpm test`.

## Moments

| Moment                            | Cues                                                    | Screen                                   |
| --------------------------------- | ------------------------------------------------------- | ---------------------------------------- |
| Player joins                      | their vehicle (car horn, helicopter, yacht horn, plane) | -                                        |
| Game start                        | cash-in per player, staggered                           | each balance counts up from 0, staggered |
| Purchase / rent / any payment     | payer's vehicle, then money out                         | balance counts down after the vehicle    |
| Go / Jail / Location key          | arrival / chains / flyby                                | -                                        |
| Bank card at Go / Jail / Location | vehicle, then arrival / gate / flyby, then money        | balance rolls with the money cue         |
| Sent to jail                      | chains                                                  | -                                        |
| Card read                         | check-in beep                                           | -                                        |

## Tasks

- [x] T1 Cue engine: recordings with synthesized fallback (noise + glides), sequenced cues with offsets (sound.ts, store #cues).
- [x] T2 Outcome -> cue sequence and roll timing (present.ts cuePlan), corner keys play go/jail/location.
- [x] T3 Roll.svelte: balances count to the new value at rollAt (+stagger per row on game start); delta pops. Checked in Chrome: rows roll 0 -> 1.500, second row later.
- [x] T4 public/sounds/*.mp3 (132 KB, ~1 s each, loudness-normalized), CREDITS.md. Go stays synthesized.
- [ ] T5 Phone test (user).

## Checks

pnpm test 608/608, check 0 errors, lint clean, build ok; every recording loads and decodes in Chrome.
