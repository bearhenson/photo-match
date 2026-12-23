# 0003. Solitaire stands apart from Photo Match

Date: 2026-12-23 · Status: Accepted

## Context
Finishing a round now earns a game of solitaire, played with a deck made from the round's photos. We expect to want the same solitaire in other projects, and Photo Match has no build step or packages to share code with.

## Decision
We wrote our own solitaire, with no outside library, in files that know nothing about Photo Match. `solitaire-engine.js` holds only the rules, and `solitaire.js` with `solitaire.css` is the deck designer and the table. Photo Match hands `Solitaire.open()` a list of pictures and gets told when the player leaves.

## Consequences
- Another project can copy the three files and hand them its own pictures.
- The rules are tested on their own, without a browser (`node --test`).
- A copy in another project won't pick up fixes made here, so copy the files again when they change.
- Anything Photo Match needs from the table has to go through the options of `Solitaire.open()`, never straight into its files.
