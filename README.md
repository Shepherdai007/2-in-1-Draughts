# ♛ KingsMarkers – 2-in-1 Professional Draughts

A professional 3D board game web app featuring **International Draughts (10×10)** and **American Checkers (8×8)**, playable in the browser with no installation required.

## Features

- **3D Board & Pieces** rendered with Three.js (r128)
- **Two Game Modes**
  - International Draughts (10×10, 20 pieces per side, flying kings, maximum capture rule)
  - American Checkers (8×8, 12 pieces per side, standard rules)
- **Smart AI** with three difficulty levels
  - Easy – random valid move
  - Medium – Minimax depth 3
  - Hard – Minimax with alpha-beta pruning, depth 5
- **Procedural Audio** via Web Audio API (no external sound files)
- **Persistent Scoreboard** stored in localStorage
- **PWA-ready** with a service worker for offline play
- **Responsive** – works on desktop and mobile

## How to Play

1. Open `index.html` in any modern browser (or serve the directory with a local web server)
2. Select difficulty (Easy / Medium / Hard)
3. Choose **International Draughts** or **American Checkers**
4. Click a red piece to select it; valid moves appear as green/red squares
5. Click a highlighted square to move
6. Captures are **mandatory**; in Draughts the move with the most captures must be chosen

## Game Rules Summary

### International Draughts (10×10)
- Dark squares only; pieces start on rows 0–3 (you) and 6–9 (AI)
- Regular pieces move forward diagonally; can capture in **all 4 diagonal directions**
- **Flying kings**: slide any number of squares; jump over any enemy on the diagonal
- **Maximum capture rule**: must choose the move sequence that captures the most pieces

### American Checkers (8×8)
- Dark squares only; pieces start on rows 0–2 (you) and 5–7 (AI)
- Regular pieces move and capture **forward only**
- Kings move **1 square** diagonally in any direction
- Any valid capture sequence is acceptable (no maximum rule)

## Project Structure

```
├── index.html              # Entry point
├── manifest.json           # PWA manifest
├── sw.js                   # Service worker (cache-first)
├── assets/
│   └── icons/icon.svg      # App icon
└── src/
    ├── styles/main.css     # Dark-theme CSS
    └── scripts/
        ├── game.js         # Game state & rules engine
        ├── ai.js           # Minimax AI
        ├── renderer.js     # Three.js 3D renderer
        ├── audio.js        # Web Audio sound effects
        └── app.js          # Application controller
```

## Running Locally

```bash
# Any static file server works, e.g.:
npx serve .
# or
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.
