# 0001. Your own photos stay on the device

Date: 2026-12-15 · Status: Accepted

## Context
The game is most fun with family photos, which are private. A static site on GitHub Pages has nowhere private to keep them, and we don't want accounts or uploads.

## Decision
Picked photos are shrunk (a square for the tiles, and since 2026-12-23 the whole photo for the finale) and saved in the browser's IndexedDB on that device, with the date and place read from their Exif on the device. Nothing is uploaded. The one exception is the place name: when you open a photo's card, or tap "Where was this?" in the finale, only its map position is sent to OpenStreetMap's Nominatim, and the answer is remembered so each spot is looked up once.

## Consequences
- No server, no accounts and nothing private leaves the device, apart from a map position when asked.
- Photos don't follow you to another device or browser, and clearing the browser's data removes them.
- iPhone's photo picker often strips the date and place, so the README explains picking from the Files app instead.
