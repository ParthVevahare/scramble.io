# Scramble.io changelog

Each entry is one change, in the order it was made.

1. **Backend engine (`scramble.js`)**: 25 levels of scramble patterns, Random mode, seeded patterns so replays are learnable, scoring (100 + 20/level - 5/mistake - 15/hint - 1/second).
2. **Full game UI** (`index.html`): retro pixel font drawn from a 5x7 bitmap table (no font file), home screen (Play / Settings / Quit), Levels and Random, level select, editor-style level screen with target word, output tiles and clock. Lives removed, scoring kept. Android on-screen keypad. Engine inlined.
3. **Readability + cleanup**: fixed letter tiles that were smaller than their letters, added white tile borders, removed filler text. Replays now give a new word of the exact same length with the same scramble pattern.
4. **Settings**: Music and Effects volume meters, CRT toggle, reset. Audio hook slots for your own files.
5. **Scanlines restored** after an unrequested change to the look; built-in beeps removed so only your audio plays.
6. **Tutorial** moved to its own home menu option, with blinking arrows pointing at the target word and output tiles. Last tutorial button is PLAY.
7. **Audio added**: key press, button select, new high score, looping music. Music and high-score sound compressed to stay under 1 MB.
8. **Audio rebalance**: music lowered 20 dB, effects raised, so effects sit above music at any slider setting.
9. **Level 26 (hardcore) and sentence levels**: 240-letter paragraph on level 26 with a skull icon, sentences on levels 10/20 (ghost icon) and 5/15/25 (star icon). Word gaps shown visually, time penalty scaled by text length.
10. **Built-in chiptune SFX** for wrong/right letter, finished word, level clear, level start, menu hover, locked level, quit. A file in `SFX` overrides any of them.
11. **Animated win screen**: confetti, trophy and stars, star rating, staged results box, score count-up, ghost on a dotted line.
12. **Random-mode scoring**: 26 / 1.1 = 23 free mistakes per round before penalties and star loss.
