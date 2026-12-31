# Decision records

Short notes on the big choices in Photo Match: what we decided, why, and what it costs us. One file per decision, numbered in order. When a decision changes, write a new record that replaces the old one, and mark the old one "Replaced by" the new number rather than deleting it.

| No. | Decision | Status |
| --- | --- | --- |
| 0001 | `0001-own-photos-stay-on-device.md`: your own photos stay on the device | Accepted |
| 0002 | `0002-read-pale-blue-photo-list.md`: NASA and Zen pictures come from Pale Blue · Web's photo list | Accepted |
| 0003 | `0003-solitaire-stands-alone.md`: solitaire stands apart from Photo Match, so other projects can use it | Accepted |
| 0004 | `0004-ponytail-rules.md`: Claude works here in Ponytail mode, from a rules file in the repository | Accepted |
| 0005 | `0005-sliding-puzzles.md`: sliding puzzles share Photo Match's photos and presentation | Accepted for local implementation |

## Writing a new one

Name it `docs/adr/NNNN-short-title.md` with the next number, create its Project Docs page in Notion first, and add a row above. Each record has:
- a title with its number, and a line with the date and status (Proposed, Accepted, or Replaced by NNNN)
- **Context:** the problem and what pushed us to decide
- **Decision:** what we chose, in a sentence or two
- **Consequences:** what gets easier, what gets harder, and what we gave up
