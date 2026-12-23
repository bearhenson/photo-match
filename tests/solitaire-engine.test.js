// The solitaire rules. Run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const Klondike = require("../solitaire-engine.js");

const { suitOf, rankOf, isRed } = Klondike;
const SUIT = { S: 0, H: 1, C: 2, D: 3 };
const RANK = { A: 1, J: 11, Q: 12, K: 13 };
/** card("QH") is the queen of hearts. */
const card = (s) => SUIT[s.at(-1)] * 13 + (RANK[s.slice(0, -1)] || Number(s.slice(0, -1))) - 1;
const cards = (s) => (s ? s.split(" ").map(card) : []);

/** Repeatable random numbers. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A game with only these cards in it; `down` counts face-down cards per column. */
function position(piles, { draw = 1, down = [] } = {}) {
  const g = new Klondike({ draw });
  for (const name of Object.keys(g.piles)) g.piles[name] = cards(piles[name]);
  g.down = Array.from({ length: 7 }, (_, c) => down[c] || 0);
  return g;
}

function checkWhole(g) {
  const all = Object.values(g.piles).flat().sort((a, b) => a - b);
  assert.deepEqual(all, Array.from({ length: 52 }, (_, i) => i), "all 52 cards, once each");
  g.down.forEach((d, c) => {
    const pile = g.piles["t" + c];
    assert.ok(pile.length ? d < pile.length : d === 0, "the top of a column is face up");
    for (let i = d + 1; i < pile.length; i++) {
      assert.ok(isRed(pile[i]) !== isRed(pile[i - 1]) && rankOf(pile[i]) === rankOf(pile[i - 1]) - 1, "runs go down in alternating colours");
    }
  });
  for (let s = 0; s < 4; s++) g.piles["f" + s].forEach((k, i) => { assert.equal(suitOf(k), s); assert.equal(rankOf(k), i + 1); });
}

test("the deal: columns of 1 to 7 with only the top card face up, and 24 in the stock", () => {
  const g = new Klondike({ random: seeded(1) });
  for (let c = 0; c < 7; c++) {
    assert.equal(g.piles["t" + c].length, c + 1);
    assert.equal(g.isFaceUp("t" + c, c), true);
    if (c) assert.equal(g.isFaceUp("t" + c, c - 1), false);
  }
  assert.equal(g.piles.stock.length, 24);
  checkWhole(g);
});

test("columns build down in alternating colours", () => {
  const g = position({ t0: "8S", t1: "7H", t2: "7C", t3: "6H" });
  assert.equal(g.canMove("t1", 1, "t0"), true);
  assert.equal(g.canMove("t2", 1, "t0"), false, "same colour");
  assert.equal(g.canMove("t3", 1, "t0"), false, "not the next rank");
});

test("only a king, or a run from a king, goes in an empty column", () => {
  const g = position({ t0: "KS QH", t1: "QD" }, {});
  assert.equal(g.canMove("t1", 1, "t2"), false);
  assert.equal(g.canMove("t0", 2, "t2"), true);
});

test("runs move together, but never with face-down cards", () => {
  const g = position({ t0: "2C 9H 8S 7D", t1: "10S" }, { down: [1] });
  assert.equal(g.canMove("t0", 4, "t1"), false);
  assert.equal(g.move("t0", 3, "t1"), true);
  assert.deepEqual(g.piles.t1, cards("10S 9H 8S 7D"));
  assert.equal(g.down[0], 0, "the card beneath turns over");
  assert.equal(g.score, 5);
});

test("foundations build up by suit from the ace, one card at a time", () => {
  const g = position({ waste: "2H", t0: "AH", t1: "AS" });
  assert.equal(g.canMove("waste", 1, "f1"), false);
  assert.equal(g.canMove("t1", 1, "f1"), false, "wrong suit");
  assert.equal(g.move("t0", 1, "f1"), true);
  assert.equal(g.move("waste", 1, "f1"), true);
  assert.equal(g.score, 20);
});

test("a card can come back down from its foundation, for 15 points", () => {
  const g = position({ f1: "AH 2H", t0: "3S" });
  g.score = 40;
  assert.equal(g.move("f1", 1, "t0"), true);
  assert.equal(g.score, 25);
});

test("nothing can be put on the stock or the waste", () => {
  const g = position({ waste: "3S", t0: "2H", stock: "4C" });
  assert.equal(g.canMove("t0", 1, "waste"), false);
  assert.equal(g.canMove("t0", 1, "stock"), false);
  assert.equal(g.canMove("stock", 1, "t0"), false);
});

test("turning one: the waste goes back over in the same order, as often as you like", () => {
  const g = new Klondike({ random: seeded(2) });
  const order = [...g.piles.stock];
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < 24; i++) g.drawCards();
    assert.equal(g.piles.stock.length, 0);
    assert.equal(g.piles.waste.at(-1), order[0]);
    g.drawCards();
    assert.deepEqual(g.piles.stock, order);
  }
  assert.equal(g.score, 0, "the score never goes below 0");
});

test("turning three: only the top of the three can be played", () => {
  const g = position({ stock: "9C 8C 7C 6C", t0: "8H" }, { draw: 3 });
  g.drawCards();
  assert.deepEqual(g.piles.waste, cards("6C 7C 8C"));
  g.drawCards();
  assert.deepEqual(g.piles.waste, cards("6C 7C 8C 9C"), "fewer than three left turns what's there");
});

test("turning nothing does nothing", () => {
  const g = position({ t0: "KS" });
  assert.equal(g.drawCards(), false);
  assert.equal(g.canUndo, false);
});

test("undo goes all the way back to the deal", () => {
  const g = new Klondike({ random: seeded(3) });
  const start = JSON.stringify(g.snapshot());
  for (let i = 0; i < 60; i++) {
    const h = g.hint();
    if (!h) break;
    if (h.draw) g.drawCards(); else g.move(h.from, h.count, h.to);
  }
  assert.ok(g.moves > 10);
  while (g.undo());
  assert.equal(JSON.stringify(g.snapshot()), start);
});

test("the hint says when nothing helps", () => {
  assert.equal(position({ t0: "KS", t1: "KH", stock: "9C" }).hint(), null);
  assert.deepEqual(position({ t0: "10H", stock: "9C" }).hint(), { draw: true });
});

test("the hint sees which cards turning three can reach", () => {
  // 9C is buried under 2S each time round, so it can't be reached.
  assert.equal(position({ t0: "10H", stock: "2S 9C 4C" }, { draw: 3 }).hint(), null);
  assert.deepEqual(position({ t0: "10H", stock: "9C 2S 4C" }, { draw: 3 }).hint(), { draw: true });
});

test("finishing: the plan wins once everything is face up", () => {
  const suit = (s, from) => Array.from({ length: 13 - from + 1 }, (_, i) => SUIT[s] * 13 + from - 1 + i);
  const g = new Klondike({ draw: 1 });
  for (const name of Object.keys(g.piles)) g.piles[name] = [];
  g.down.fill(0);
  g.piles.f0 = Array.from({ length: 13 }, (_, i) => i);
  g.piles.t0 = suit("H", 1).reverse();
  g.piles.stock = [...suit("C", 1), ...suit("D", 1)].reverse();
  g.draw = 3;
  assert.equal(g.finishPlan(), null, "turning three never reaches the ace of clubs here");
  g.draw = 1;
  const plan = g.finishPlan();
  assert.ok(plan);
  for (const s of plan) assert.ok(s.draw ? g.drawCards() : g.move(s.from, s.count, s.to));
  assert.equal(g.won, true);
});

test("thousands of moves by the hint keep every rule, and some games are won", () => {
  for (const draw of [1, 3]) {
    let wins = 0;
    for (let seed = 0; seed < 300; seed++) {
      const g = new Klondike({ draw, random: seeded(seed) });
      for (let i = 0; i < 600 && !g.won; i++) {
        const h = g.hint();
        if (!h) break;
        assert.ok(h.draw ? g.drawCards() : g.move(h.from, h.count, h.to), "a hint is always a legal move");
      }
      checkWhole(g);
      if (g.won) wins++;
    }
    assert.ok(wins > 10, `draw ${draw}: ${wins} wins of 300`);
    console.log(`draw ${draw}: the hints alone won ${wins} of 300`);
  }
});
