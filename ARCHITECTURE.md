# Photo Match architecture

How the game is put together, as of 31 December 2026. The README describes every feature and lists the files; this page is how the parts fit. Big choices and why we made them are in `docs/adr/`.

## The big picture

Photo Match is a static web app: plain HTML, CSS and JavaScript with no build step or framework, served by GitHub Pages from `main` at https://bearhenson.github.io/photo-match/. It has no server of its own. Your own photos stay in your browser; NASA and Zen pictures come from the photo list that Pale Blue · Web publishes.

## The parts

| Part | What it does |
| --- | --- |
| `index.html`, `styles.css` | The start screen, board, full-screen finale, win card and the lifted photo card, with the flip animations and the portrait and landscape layouts |
| `app.js` | Everything else: the game (dealing pairs, moves, timer, best scores), the finale (the last match's photo, its slow drift and its words), your photos (picking, cropping, Exif dates and places, IndexedDB), place names, loading NASA and Zen sets, credits cards, the sound controls, and opening solitaire with the round's pictures |
| `solitaire-engine.js` | The rules of Klondike solitaire: the deal, legal moves, score, undo, hints and finishing. No page or pictures, so it's tested on its own (`tests/`, run with `node --test`) |
| `solitaire.js`, `solitaire.css` | The deck designer and the table: layout, taps and drags, the clock and the win. `app.js` calls `Solitaire.open()` with the pictures and their credits; nothing in these files knows about Photo Match |
| `zen-sound.js` | The calming sounds, made in the browser as they play. An unchanged copy of Pale Blue · Web's `site/zen-sound.js` |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and the home-screen app. Bump the version in `sw.js` with every change |
## Sliding puzzles

The game choice and photo selection reuse the start screen. `sliding-engine.js` contains adjacency, undo and shuffling rules with a Node export for tests and a browser global, following the solitaire engine pattern. `app.js` draws the selected photo as a 3 × 3, 4 × 4 or 5 × 5 board and shares the timer, credits, sound, finale and results. Legal moves from the solved board guarantee solvable scrambles. Show picture keeps an optional reference visible while play continues. Replay keeps the selected image.

One own photo is enough for sliding; matching still requires six. The IndexedDB schema is unchanged. `pm-mode` remembers the game choice and `pm-slide-best-*` keeps sliding scores separate from matching; round progress is not persisted. The service worker caches the engine. See `DESIGN.md` for acceptance checks and pending device verification.

## Where the pictures come from

| Choice | Source | Stored where |
| --- | --- | --- |
| 🖼️ Mine | Photos picked on the device, shrunk to a square for the tiles and a whole copy (up to 1600 pixels) for the finale, with their Exif date and place | IndexedDB database `photo-match`, on this device only |
| 🚀 NASA | The `nasa` and `nasa-unsplash` categories of Pale Blue · Web's `data/catalogue.json`, half from each | Loaded each game; not stored |
| 🌿 Zen | The `zen-*` categories of the same list | Loaded each game; not stored |

The list is fetched from https://bearhenson.github.io/pale-blue-web/data/catalogue.json, which a GitHub Action refreshes every 3 hours. Photo Match only reads it, so it needs no keys and makes no Unsplash API requests. A game's pictures are loaded before it starts, and any that fail are swapped for others. In matching, the finale's larger copy loads when only the last pair is left; in sliding it loads when the puzzle is solved. If it is late, the small copy shows first.

## What it keeps on the device

- IndexedDB `photo-match`: your photos and their details.
- `localStorage`, keys starting `pm-`: photo choice, pairs, best scores per level and source, sound, volume and mute, and place names already looked up (`pm-places`).
- `localStorage`, keys starting `solitaire-`: photos on the picture cards or every card, and turning 1 card or 3. The deck's pictures and the game itself aren't saved.

## Outside services

| Service | Used for | Key needed |
| --- | --- | --- |
| Pale Blue · Web's photo list | NASA and Zen sets | No |
| Unsplash and NASA image files | The pictures themselves, hotlinked | No |
| OpenStreetMap Nominatim | The place name for one of your photos, only when you open its card or tap "Where was this?" in the finale; only the map position is sent | No |
| Apple Maps or Google Maps | Links on a card, opened only when tapped | No |

## Dependencies on other projects

- **Pale Blue · Web** owns the photo list. Renaming its categories (`nasa`, `nasa-unsplash`, `zen-*`) or photo fields breaks NASA and Zen games here, so the two change together.
- `zen-sound.js` is copied from Pale Blue · Web. Copy it again when that one changes.

## Hosting

Tier 0: GitHub Pages from `main`.
