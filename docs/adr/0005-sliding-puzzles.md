# 0005: Sliding puzzles share Photo Match's photos and presentation

Date: 31 December 2026. Status: Accepted; Scott approved merging and publishing on 31 December 2026.

## Context

Scott wants to turn any of the existing photos into a sliding puzzle, with Easy, Medium and Hard, in Photo Match's style. Players also need to see the finished picture while playing.

## Decision

Add a game choice on the existing start screen. Reuse photo loading and storage, credits, sound controls, timer, finale and results. Keep the small sliding rules in sliding-engine.js, following the existing separately tested solitaire engine pattern. Use 3 × 3, 4 × 4 and 5 × 5 grids, one empty space, adjacent legal moves and reversible shuffles from the solution. Show picture is an optional persistent in-round reference. Replay keeps the selected photo; sliding scores use separate localStorage keys.

## Consequences

No dependency, server, new photo source or storage migration. One local photo can support all sliding levels; memory matching still needs at least six. The existing square image is the puzzle crop. Legal shuffling guarantees solvability but does not promise an optimal solution length. Round progress is not persisted, consistent with the existing matching game. Physical-device and accessibility release checks are recorded in DESIGN.md.
