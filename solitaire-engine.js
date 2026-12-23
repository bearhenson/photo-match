/* Klondike solitaire: the rules only. It knows nothing about photos, screens
   or Photo Match, so any page (or Node) can use it. solitaire.js draws the
   table and turns taps and drags into the calls below.

   Cards are numbers from 0 to 51: suit = floor(card / 13), in the order
   spades, hearts, clubs, diamonds; rank = card % 13 + 1 (ace 1, king 13).
   Piles are named "stock", "waste", "f0" to "f3" (the foundations, one per
   suit) and "t0" to "t6" (the columns). The last card of a pile is on top.

     const game = new Klondike({ draw: 3 });
     game.drawCards();            // turn cards, or turn the waste back over
     game.move("t2", 3, "t5");    // move the top 3 cards of a column
     game.undo();
*/
(() => {
  "use strict";

  const SUITS = ["spades", "hearts", "clubs", "diamonds"];
  const RANKS = ["ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "jack", "queen", "king"];
  const COLUMNS = 7;

  const suitOf = (card) => Math.floor(card / 13);
  const rankOf = (card) => (card % 13) + 1;
  const isRed = (card) => suitOf(card) % 2 === 1;
  const nameOf = (card) => `${RANKS[rankOf(card) - 1]} of ${SUITS[suitOf(card)]}`;
  const topOf = (pile) => pile[pile.length - 1];

  function shuffled(random) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  class Klondike {
    /**
     * draw: cards turned at a time, 1 or 3.
     * deck: all 52 cards in dealing order, for a chosen deal; shuffled if left out.
     * random: a stand-in for Math.random.
     */
    constructor({ draw = 1, deck = null, random = Math.random } = {}) {
      this.draw = draw === 3 ? 3 : 1;
      this.deal = deck ? [...deck] : shuffled(random);
      this.restart();
    }

    /** Lays out this same deal again from the beginning. */
    restart() {
      const cards = [...this.deal];
      this.piles = { stock: [], waste: [] };
      for (let s = 0; s < 4; s++) this.piles["f" + s] = [];
      this.down = Array(COLUMNS).fill(0); // face-down cards in each column
      for (let c = 0; c < COLUMNS; c++) {
        this.piles["t" + c] = cards.splice(0, c + 1);
        this.down[c] = c;
      }
      this.piles.stock = cards.reverse();
      this.moves = 0;
      this.score = 0;
      this.passes = 0; // times the waste has been turned back over
      this.history = [];
    }

    get won() {
      return [0, 1, 2, 3].every((s) => this.piles["f" + s].length === 13);
    }

    get canUndo() { return this.history.length > 0; }

    isFaceUp(pile, position) {
      if (pile === "stock") return false;
      return pile[0] !== "t" || position >= this.down[pile[1]];
    }

    // ---------- Playing ----------

    /** Turns the next card (or three), or turns the waste back over once the
     *  stock is empty. False when there's nothing to turn. */
    drawCards() {
      const { stock, waste } = this.piles;
      if (!stock.length && !waste.length) return false;
      this.remember();
      this.turnStock();
      this.moves++;
      return true;
    }

    turnStock() {
      const { stock, waste } = this.piles;
      if (stock.length) {
        for (let i = 0; i < this.draw && stock.length; i++) waste.push(stock.pop());
        return;
      }
      while (waste.length) stock.push(waste.pop());
      this.passes++;
      // Going round again costs points: every time when turning one card,
      // and from the fourth time when turning three.
      if (this.draw === 1) this.addScore(-100);
      else if (this.passes > 3) this.addScore(-20);
    }

    /** Can the top `count` cards of `from` go on `to`? */
    canMove(from, count, to) {
      const source = this.piles[from];
      const target = this.piles[to];
      if (!source || !target || from === to || from === "stock") return false;
      if (!Number.isInteger(count) || count < 1 || count > source.length) return false;
      const start = source.length - count;
      if (count > 1 && from[0] !== "t") return false;
      if (!this.isFaceUp(from, start)) return false;
      const card = source[start];
      const onto = topOf(target);
      if (to[0] === "f") {
        return count === 1 && suitOf(card) === Number(to[1]) && rankOf(card) === target.length + 1;
      }
      if (to[0] !== "t") return false;
      if (onto === undefined) return rankOf(card) === 13;
      return isRed(card) !== isRed(onto) && rankOf(card) === rankOf(onto) - 1;
    }

    /** Makes a move if the rules allow it, turning over the card beneath. */
    move(from, count, to) {
      if (!this.canMove(from, count, to)) return false;
      this.remember();
      this.piles[to].push(...this.piles[from].splice(-count));
      if (to[0] === "f") { if (from[0] !== "f") this.addScore(10); }
      else if (from === "waste") this.addScore(5);
      else if (from[0] === "f") this.addScore(-15);
      if (from[0] === "t") {
        const c = from[1];
        const left = this.piles[from].length;
        if (left && this.down[c] === left) {
          this.down[c]--;
          this.addScore(5);
        }
      }
      this.moves++;
      return true;
    }

    /** Takes back the last move or turn, with its points. */
    undo() {
      const last = this.history.pop();
      if (!last) return false;
      Object.assign(this, last);
      return true;
    }

    remember() { this.history.push(this.snapshot()); }

    snapshot() {
      const piles = {};
      for (const [name, cards] of Object.entries(this.piles)) piles[name] = [...cards];
      return { piles, down: [...this.down], moves: this.moves, score: this.score, passes: this.passes };
    }

    addScore(points) { this.score = Math.max(0, this.score + points); }

    // ---------- Help ----------

    /** Everywhere the top `count` cards of a pile can go, best first. */
    destinations(from, count) {
      const names = ["f0", "f1", "f2", "f3"];
      const columns = Array.from({ length: COLUMNS }, (_, c) => "t" + c);
      // Onto another card before into an empty column.
      columns.sort((a, b) => !this.piles[a].length - !this.piles[b].length);
      return [...names, ...columns].filter((to) => this.canMove(from, count, to));
    }

    /** A foundation move that can't be regretted: no card still in play
     *  could need this one to sit on. */
    isSafeToBuild(card) {
      const rank = rankOf(card);
      if (rank <= 2) return true;
      const others = isRed(card) ? ["f0", "f2"] : ["f1", "f3"];
      return others.every((f) => this.piles[f].length >= rank - 1);
    }

    /** Would this card be useful right now if it were on top of the waste? */
    wasteCardPlays(card) {
      if (this.piles["f" + suitOf(card)].length === rankOf(card) - 1) return true;
      for (let c = 0; c < COLUMNS; c++) {
        const onto = topOf(this.piles["t" + c]);
        if (onto === undefined ? rankOf(card) === 13
          : isRed(card) !== isRed(onto) && rankOf(card) === rankOf(onto) - 1) return true;
      }
      return false;
    }

    /** Does going through the stock turn up a card that can be played? */
    stockHasPlay() {
      const { stock, waste } = this.piles;
      const reachable = (left, turned) => {
        const tops = [];
        while (left.length) {
          for (let i = 0; i < this.draw && left.length; i++) turned.push(left.pop());
          tops.push(topOf(turned));
        }
        return tops;
      };
      // What's left of this time through, then once more from the start.
      const all = [...waste, ...[...stock].reverse()];
      const tops = [...reachable([...stock], [...waste]), ...reachable([...all].reverse(), [])];
      return tops.some((card) => this.wasteCardPlays(card));
    }

    /**
     * A move worth making: { from, count, to }, or { draw: true } to turn the
     * stock. Null when nothing here helps (moving cards back down from the
     * foundations, which now and then does, isn't looked at).
     */
    hint() {
      const { waste } = this.piles;
      const sources = [...(waste.length ? ["waste"] : []), ...Array.from({ length: COLUMNS }, (_, c) => "t" + c)
        .filter((t) => this.piles[t].length)];
      const toFoundation = sources
        .map((from) => ({ from, count: 1, to: "f" + suitOf(topOf(this.piles[from])) }))
        .filter((m) => this.canMove(m.from, m.count, m.to));

      const safe = toFoundation.find((m) => this.isSafeToBuild(topOf(this.piles[m.from])));
      if (safe) return safe;

      // Whole runs that turn over a card or empty a column, the deepest first.
      const runs = [];
      for (let c = 0; c < COLUMNS; c++) {
        const from = "t" + c;
        const count = this.piles[from].length - this.down[c];
        if (!count) continue;
        for (const to of this.destinations(from, count)) {
          if (to[0] === "f") continue; // below, with the others
          // Moving a king from one empty column to another gets nowhere.
          if (!this.piles[to].length && !this.down[c]) continue;
          runs.push({ from, count, to, depth: this.down[c] });
        }
      }
      // Emptying a column only helps if a king is waiting for it.
      const kingWaiting = waste.concat(this.piles.stock).some((k) => rankOf(k) === 13)
        || this.down.some((d, c) => d > 0 && this.piles["t" + c].some((k, i) => rankOf(k) === 13 && i > 0));
      runs.sort((a, b) => b.depth - a.depth);
      const run = runs.find((r) => r.depth > 0 || kingWaiting);
      if (run) return { from: run.from, count: run.count, to: run.to };

      if (toFoundation.length) return toFoundation[0];
      if (waste.length) {
        const to = this.destinations("waste", 1)[0];
        if (to) return { from: "waste", count: 1, to };
      }

      // Part of a run, when that frees a card for its foundation.
      for (let c = 0; c < COLUMNS; c++) {
        const from = "t" + c;
        const pile = this.piles[from];
        for (let i = this.down[c]; i < pile.length - 1; i++) {
          if (this.piles["f" + suitOf(pile[i])].length !== rankOf(pile[i]) - 1) continue;
          const count = pile.length - 1 - i;
          const to = this.destinations(from, count).find((t) => t[0] === "t");
          if (to) return { from, count, to };
        }
      }
      return this.stockHasPlay() ? { draw: true } : null;
    }

    /**
     * Once every column is face up the rest usually plays itself: the steps
     * ({ from, count, to } or { draw: true }) that win from here, or null.
     */
    finishPlan() {
      if (this.won || this.down.some((d) => d > 0)) return null;
      const game = Object.assign(Object.create(Klondike.prototype), this.snapshot(), { draw: this.draw, history: [] });
      const steps = [];
      let turnsSincePlay = 0;
      while (!game.won) {
        const from = ["waste", ...Array.from({ length: COLUMNS }, (_, c) => "t" + c)].find((name) => {
          const card = topOf(game.piles[name]);
          return card !== undefined && game.canMove(name, 1, "f" + suitOf(card));
        });
        if (from) {
          const to = "f" + suitOf(topOf(game.piles[from]));
          game.move(from, 1, to);
          steps.push({ from, count: 1, to });
          turnsSincePlay = 0;
        } else {
          // Twice round the stock with nothing to play: it doesn't finish itself.
          if (turnsSincePlay++ > 54 || !game.drawCards()) return null;
          steps.push({ draw: true });
        }
      }
      return steps;
    }
  }

  Object.assign(Klondike, { SUITS, RANKS, suitOf, rankOf, isRed, nameOf });
  if (typeof module !== "undefined" && module.exports) module.exports = Klondike;
  else globalThis.Klondike = Klondike;
})();
