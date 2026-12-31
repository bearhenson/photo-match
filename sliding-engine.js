/* Sliding puzzle rules. Tiles are their solved positions; the last is blank. */
(() => {
  "use strict";
  class SlidingPuzzle {
    constructor(size) {
      if (![3, 4, 5].includes(size)) throw new RangeError("Choose a 3, 4 or 5 tile grid");
      this.size = size;
      this.tiles = Array.from({ length: size * size }, (_, i) => i);
      this.history = [];
    }
    get blank() { return this.tiles.indexOf(this.tiles.length - 1); }
    get solved() { return this.tiles.every((tile, i) => tile === i); }
    canMove(index) {
      const b = this.blank, n = this.size;
      return Number.isInteger(index) && index >= 0 && index < this.tiles.length &&
        Math.abs(Math.floor(index / n) - Math.floor(b / n)) + Math.abs(index % n - b % n) === 1;
    }
    move(index) {
      if (!this.canMove(index)) return false;
      const b = this.blank;
      this.history.push(b);
      [this.tiles[b], this.tiles[index]] = [this.tiles[index], this.tiles[b]];
      return true;
    }
    undo() {
      if (!this.history.length) return false;
      const index = this.history.pop(), b = this.blank;
      [this.tiles[b], this.tiles[index]] = [this.tiles[index], this.tiles[b]];
      return true;
    }
    scramble() {
      // Legal moves from the solution guarantee a solvable puzzle.
      let previous = -1;
      for (let i = 0; i < this.size * this.size * 20 || this.solved; i++) {
        const choices = this.tiles.map((_, j) => j).filter((j) => j !== previous && this.canMove(j));
        previous = this.blank;
        this.move(choices[Math.floor(Math.random() * choices.length)]);
      }
      this.history = [];
      return this;
    }
  }
  if (typeof module !== "undefined" && module.exports) module.exports = SlidingPuzzle;
  else globalThis.SlidingPuzzle = SlidingPuzzle;
})();
