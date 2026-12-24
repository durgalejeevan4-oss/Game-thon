# 🎄 North Pole Dash — Sponsored by Red Bull

A Christmas-edition 2D rooftop gift-delivery arcade game built with **pure HTML, CSS, and JavaScript** (`index.html`, `styles.css`, and `game.js`). Fly Santa’s sleigh across the Northern Lights village using **real-time decibel voice control**, keyboard, or mouse, and drop gifts down glowing chimneys.

## ✨ Features
- **Decibel Voice Flight:** Speak louder (higher dB) to climb up faster; speak softly or stay silent to glide down smoothly. Adjust the lift threshold slider (`-56 dB` to `-20 dB`) or clap/pop to drop gifts hands-free.
- **Optional Spoken Commands Mode:** Say `Start`, `Up`, `Down`, `High`, `Low`, `Drop`, `Steady`, `Pause`, or `Resume`.
- **Backup Controls:** Arrow keys / `WASD` or Mouse / Touch drag to fly; `Space` / Click to drop; `P` to pause; `M` to mute.
- **Red Bull Sponsor Integration:** Borderless waving `136 × 54` 36-segment Red Bull flag with trailing wind wisps behind Santa, glowing Red Bull energy can collectibles (`+100 × mult` pts), sleigh crest, and sponsor branding.
- **Storybook Northern Lights World:** Multi-curtain aurora borealis, twinkling stars, shooting stars, parallax mountains, glowing village cottages, golden chimneys (+250 pts & heals 1 heart), 3-reindeer team with Rudolph’s headlight cone, and falling snow.
- **Festive Web Audio Synth:** Synthesized pentatonic sleigh-bell chimes with zero external MP3 files.
- **Offline Persistence (`localStorage`):** Saves high scores per difficulty, mute setting, and voice threshold.

## 📁 Standalone Game Files
Only three files are needed to run the game:
- `index.html` — Canvas, HUD, live dB meter, menus & modals
- `styles.css` — Frosted glass UI, responsive layout & animations
- `game.js` — Audio synth, decibel voice engine, physics & Canvas 2D renderer

## 🎯 Difficulty Modes
| Mode | Speed Range | Chimney Width | Hearts | Score Multiplier |
| :--- | :---: | :---: | :---: | :---: |
| **Cozy** | 185 → 330 px/s | 68–88 px | 4 | 1.00× |
| **Festive** | 235 → 420 px/s | 58–78 px | 3 | 1.25× |
| **Blizzard** | 290 → 500 px/s | 50–68 px | 3 | 1.60× |

## 🚀 Run Locally
Serve the folder over `localhost` (required by browsers for microphone access):
```bash
npx serve .
