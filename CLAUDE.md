# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Crossy Road clone built with Three.js — a browser-based 3D game where a chicken hops across roads (with cars/trucks), rivers (with logs), and grass (with trees). Entirely client-side, no build tools or package manager.

## Tech Stack

- Vanilla HTML/CSS/JS (no framework, no bundler)
- Three.js v0.160.0 loaded via CDN (`<script>` tag in index.html)
- Web Audio API for synthesized sound effects (no audio files)
- No tests, no linter

## Running the Game

Open `index.html` in a browser. For local development, use any static file server:

```bash
python3 -m http.server 8000
# or
npx serve .
```

Cache-busting is built into index.html via `Date.now()` query params on CSS and JS includes.

## Architecture

All game logic lives in a single file: **`game.js`** (~1300 lines).

### Key Sections in game.js

- **Constants & Colors** (top): `TILE_SIZE`, `GRID_COLS`, `HOP_DURATION`, color palettes for cars/trucks
- **State Variables**: Global state (`scene`, `camera`, `player`, `score`, `gameState`, `rows` Map, `inputQueue`, hop animation state, particles)
- **Sound System**: Web Audio API synthesis — 6 sound functions (`playHopSound`, `playSplatSound`, `playSplashSound`, `playScoreSound`, `playGameOverSound`, `playNearMissSound`)
- **3D Model Builders**: `createPlayer()`, `createTree()`, `createCar()`, `createTruck()`, `createLog()` — all use BoxGeometry/CylinderGeometry primitives
- **Row Generation**: `generateRow(rowIndex)` creates grass/road/river rows with weighted random selection (35%/37%/28%). `generateWorldAround()` manages spawning/culling rows relative to player position
- **Game Loop**: `gameLoop()` handles delta-time updates, vehicle/log movement, collision detection, camera follow, particle updates
- **Collision**: Distance-based hitbox for vehicles, log-riding check for rivers, near-miss detection triggers screen flash
- **Input**: Keyboard (arrows/WASD) + touch (tap=forward, swipe=direction), queued with max 2 inputs

### Row Data Structure

Rows are stored in a `Map<rowIndex, rowData>` where rowData contains:
- `type`: 'grass' | 'road' | 'river'
- `group`: Three.js Group added to scene
- `vehicles`/`logs`: arrays of moving objects with `speed`, `direction`, `userData`
- `trees`: array of tree positions (used for collision)

### Game States

`gameState` is one of: `'title'` | `'playing'` | `'gameover'`

### Coordinate System

- Player moves on XZ plane (X = left/right, Z = forward/backward with negative Z = forward)
- Y axis is up (player hops with Y arc)
- Grid is 17 columns wide, centered at X=0
- `playerGridX` and `playerGridZ` track discrete grid position
