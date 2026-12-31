# Changelog

Changes players can see, newest first. Photo Match goes live from `main` with no version numbers, so entries are grouped by the day they shipped, in the [Keep a Changelog](https://keepachangelog.com) style. When you ship a change players will notice, add a line under today's date (start the section if it isn't there).

## 2026-12-31

### Added

- Sliding Puzzle with the existing Mine, NASA and Zen photos: choose a picture, play Easy (3 × 3), Medium (4 × 4) or Hard (5 × 5), show or hide the reference picture while playing, toggle numbers and undo moves. Scrambles are always solvable, with separate best scores and the photo finale.

### Changed

- Wider start screens use two columns; sliding controls and reference sit beside the board on phones held sideways. Added keyboard photo picking, selection announcements and modal focus handling. Updated public app descriptions, the project overview and The EarthFun Collection to cover both puzzle types.

### Fixed

- In Sliding Puzzle, you can get to a photo's information wherever you see it: tap the chosen thumbnail again, or use the new About photo button (or tap the finished picture) during the puzzle and after it's solved. The timer pauses while you read.

## 2026-12-24

### Fixed
- In solitaire, playing a card made the card underneath flash in front of it. The card you play now stays on top as it moves.

## 2026-12-23

### Added
- The finale: your last match opens into one full-screen photo with its story, and your score comes after. NASA pictures say what they show, Zen photos their place or a quiet line, and your own photos when and where they were taken.
- Your prize for finishing a round: solitaire, with a deck made from that round's photos. Choose the card backs, put photos on the picture cards or on all 52, and turn over 1 card or 3. It has undo, hints, a score and a timer.

### Changed
- Your own photos are also kept whole, not only as squares, so they fill the screen in the finale. They still stay on your device. Photos picked before today need picking again for this.

## 2026-12-17

### Added
- A check on pull requests that flags code changes without a CHANGELOG line (add the `no changelog` label for changes nobody will notice).

### Changed
- NASA and Zen pictures now come from Pale Blue · Web's photo list, after the rename from Nature Frames · Web.

## 2026-12-16

### Added
- NASA and Zen photos, with cheerful progress messages while they load.
- After the game, flip the tiles to see who took each photo, with credits and links. The back shows the photo faintly, mirrored, and links to it on Unsplash.
- Tap a start-screen thumbnail to see who took it before playing.
- When and where your own photos were taken, with the place's name and address, and your other photos from the same day.
- Calming sounds with any kind of photos, playing even with the iPhone's silent switch on.
- NASA games are half from NASA's own sites.

### Changed
- Layouts fit phones, tablets and computers, upright or on their side.
- The calming sounds are easier to hear, and the game says when they can't play.
- Your own photos always flip over, and explain any missing date or place.

### Fixed
- Every tile can be looked at after the game, not just the first.
- Start-screen thumbnails respond to taps on iPhone and iPad.

## 2026-12-15

### Added
- First release: a memory match game with 6 to 12 of your own photos, saved only on your device, with Easy, Medium and Hard, a move counter, timer and best scores.
