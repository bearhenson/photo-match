const { test } = require('node:test');
const assert = require('node:assert/strict');
const SlidingPuzzle = require('../sliding-engine.js');

test('only adjacent tiles move, without wrapping rows; undo restores solution', () => {
  const p = new SlidingPuzzle(3);
  assert.equal(p.move(0), false);
  assert.equal(p.move(7), true);
  assert.equal(p.move(8), true);
  assert.equal(p.solved, true);
  p.move(5);
  assert.equal(p.canMove(6), false);
  assert.equal(p.move(-1), false);
  assert.equal(p.move(1.5), false);
  assert.equal(p.undo(), true);
  assert.equal(p.solved, true);
  assert.throws(() => new SlidingPuzzle(6), RangeError);
});

test('all difficulties scramble to unsolved permutations with solvable parity', () => {
  for (const size of [3, 4, 5]) for (let run = 0; run < 50; run++) {
    const p = new SlidingPuzzle(size).scramble();
    assert.equal(p.solved, false);
    assert.equal(p.history.length, 0);
    assert.equal(p.undo(), false);
    assert.deepEqual([...p.tiles].sort((a, b) => a - b), Array.from({ length: size * size }, (_, i) => i));
    const tiles = p.tiles.filter(t => t !== size * size - 1);
    const inversions = tiles.reduce((sum, t, i) => sum + tiles.slice(i + 1).filter(v => v < t).length, 0);
    assert.equal(size % 2 ? inversions % 2 : (inversions + size - Math.floor(p.blank / size)) % 2, size % 2 ? 0 : 1);
    const before = [...p.tiles];
    const adjacent = p.tiles.findIndex((_, i) => p.canMove(i));
    p.move(adjacent);
    p.undo();
    assert.deepEqual(p.tiles, before);
  }
});
