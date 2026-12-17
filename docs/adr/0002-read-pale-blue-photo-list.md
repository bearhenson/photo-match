# 0002. NASA and Zen pictures come from Pale Blue · Web's photo list

Date: 2026-12-16 · Status: Accepted

## Context
We wanted ready-made sets of space and calming nature pictures. Calling the Unsplash or NASA APIs from the page would put a key in public code and use up the shared hourly limit with every game.

## Decision
Photo Match reads the photo list that Pale Blue · Web's GitHub Action builds every 3 hours (`data/catalogue.json`), using its `nasa`, `nasa-unsplash` and `zen-*` categories, and loads the image files directly. It makes no API calls and holds no keys.

## Consequences
- No keys, no cost and no rate limit to watch, and the sets refresh themselves.
- Photo Match depends on Pale Blue · Web: renaming its categories or photo fields breaks NASA and Zen games, so both repos change together (Pale Blue · Web's CLAUDE.md says so too).
- NASA and Zen games need an internet connection.
