# Photo Match design

Status: released from main on 31 December 2026 with Scott's explicit approval to merge and publish. This describes Photo Match and its Sliding Puzzle mode. The checks below distinguish browser evidence from remaining physical-device and accessibility verification.

## Users, platforms and personality

For Scott and people who want relaxed, playful games with their own photos, space pictures or nature. Target iPhone, iPad and desktop browsers, plus the installed web app. Keep the peach and pink background, rounded tiles, lavender selection, cheerful loading notes and photo finale. The photos remain the focus.

Shared standard: Project Docs, Project = All projects, Path = DESIGN-STANDARD.md, data source collection://438f3e50-5ea3-81b5-bf59-000bbbfe8aa9. The Mac mirror is ~/Projects/DESIGN-STANDARD.md.

## Primary flows

- Choose Photo Match or Sliding Puzzle, then Mine, NASA or Zen. Existing matching retains 6, 8 and 12 pairs. Sliding uses Easy 3 × 3, Medium 4 × 4 and Hard 5 × 5.
- Sliding: choose a thumbnail, optionally tap it again or read About the selected photo, choose difficulty, then play. One local photo is enough; matching still needs six. Import uses the existing device-only storage and replaces the previous set, as before.
- Slide only a tile sharing an edge with the gap. The goal is tile-number order with the gap at bottom right. Every scramble comes from legal moves from the solution. Tap or use Enter/Space on a tile; arrow keys slide a neighboring piece in the indicated direction while the board has focus.
- Show picture keeps the finished square photo visible alongside play until Hide picture is tapped. This changes neither the board nor the score. Numbers can be hidden. Undo restores the previous position and counts as another move, preserving meaningful best scores. About photo, or a tap on the reference picture, opens the photo's details during play and after completion. The timer pauses while the details are open.
- Reshuffle and Play again scramble the same chosen photo. Home returns to photo and difficulty selection. Completion restores the missing piece, opens the existing photo finale, then results, photo details and the solitaire prize. Best scores remain separate from matching and per source and difficulty.
- NASA and Zen share existing loading, retry messages, credits and source links. No new external service or dependency. Puzzle progress is held in memory, like matching: reload or leaving the game ends the round; saved photos and best scores remain.

## Layout and accessibility

Start controls use two columns on wide screens and phone landscape; narrow screens scroll. The sliding board keeps its grid shape when resized. In phone landscape the reference and controls sit beside the board. Tiles have a 44 CSS px minimum; short windows can scroll to keep controls reachable.

Selection has a border and pressed state. Tiles expose their number, current row and column, and whether they can slide. Moves and gap position are announced in a status region. Visible numbers have white text on solid plum, independent of photo contrast; essential feedback survives muted sound. Focus outlines, keyboard photo importing, focus trapping, modal background isolation and focus restoration support the main flow. Tile movement stops under reduced motion; reduced transparency uses solid control surfaces. This is not a claim of WCAG conformance.

Consulted Apple layout and accessibility guidance: https://developer.apple.com/design/human-interface-guidelines/layout and https://developer.apple.com/design/human-interface-guidelines/accessibility.

## Acceptance checks and evidence — 31 December 2026

- Passed node --test: 17 tests, including existing solitaire tests and new adjacency, no row wrapping, invalid input, undo, permutations and solvable parity checks across 150 scrambles at all three sizes.
- Browser preview at localhost:8000: selected and played live Zen and NASA images; imported one local image, played Hard with it, and confirmed matching stays disabled with fewer than six photos. The import fixture was the app icon, not a private photo.
- Completed a 3 × 3 puzzle with ordinary tile clicks, verified restored picture, finale, results and separate best score. Verified move/undo, reference show/hide, numbers, keyboard arrow movement, reshuffle and return to setup. Completed the existing six-pair matching flow and returned to photo review.
- Inspected rendered screenshots at 375 × 812 phone portrait, 812 × 375 phone landscape, 744 × 1133 tablet portrait, 1133 × 744 tablet landscape and 1280 × 720 desktop. In revised phone landscape, Hard plus its reference fit without vertical scrolling and tiles measured 56 CSS px. Portrait phone tiles measured 114 CSS px in Easy. Tablet Hard tiles measured 140 CSS px. These are browser viewport checks, not physical device results.
- Inspected accessible tile names, pressed state, initial board focus and completion focus. Browser console showed no application errors in checked flows.
- Remaining checks after Scott's release approval: physical iPhone/iPad touch and VoiceOver, 200% browser zoom/larger system text, actual reduced-motion/reduced-transparency settings, full contrast audit, installed Home Screen/offline upgrade and denied-storage/network-failure cases. No full accessibility conformance claim. Scott authorized release with these verification gaps disclosed.

## Live release verification — 31 December 2026

PR #10 merged to main as `0a0466e562949d76ad146ada0256a7aa13e66c93`. GitHub Pages deployment 53023117554 completed successfully. On the public Photo Match site, verified the updated start description, Sliding Puzzle difficulty choices, live Zen photo selection, starting a round, Show picture / Hide picture, legal tile movement and Undo; no application console errors were reported in this check. All 17 Node tests and the required changelog check passed before merge.

Verified the published EarthFun Collection at https://scotthenson.notion.site/earthfun: the overview and Photo Match section describe both puzzle types, all three grid sizes and the picture reference, numbers and Undo. README, CLAUDE.md, architecture, changelog, credits and decision records are synced with their Notion masters. The sync helper still falsely reports the present, unchanged `.claude/rules/ponytail.md` as deleted because its local file scan excludes `.claude`; no file or Notion page was deleted.

Physical-device, VoiceOver, zoom, full contrast and installed/offline checks listed above remain unverified.