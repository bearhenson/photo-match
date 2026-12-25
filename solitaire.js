/* A solitaire table that plays with a deck made from your own pictures.
   The rules live in solitaire-engine.js; this file is the deck designer, the
   table and its taps and drags. It knows nothing about Photo Match: hand it
   some pictures and it does the rest, so other pages can use it too (load
   solitaire.css, solitaire-engine.js and this file).

     Solitaire.open({
       photos: [{ src, title, credit }],  // credit: text or a node, optional
       theme: "nasa",       // a table colour in solitaire.css, optional
       tools: [button],     // extra buttons for the top bar, optional
       closeLabel: "Back to Photo Match",
       onClose() {},
     });
*/
(() => {
  "use strict";

  const { suitOf, rankOf, isRed, nameOf } = Klondike;
  const LETTERS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const COLUMNS = 7;
  const DRAG_FROM = 6;       // px a finger moves before a tap becomes a drag
  const HINT_TIME = 1800;    // ms a hint stays lit
  const FINISH_STEP = 110;   // ms between cards when the game finishes itself
  const SHAPE = 1.4;         // a card's height for its width

  const SUIT_PATHS = [
    "M50 4C62 26 94 42 94 66a22 22 0 0 1-37 16c1 6 4 11 9 14H34c5-3 8-8 9-14A22 22 0 0 1 6 66C6 42 38 26 50 4Z",
    "M50 94C22 70 5 54 5 32A24 24 0 0 1 50 21 24 24 0 0 1 95 32C95 54 78 70 50 94Z",
    "M50 4a22 22 0 0 1 19 33 22 22 0 1 1-12 38c1 9 4 16 9 21H34c5-5 8-12 9-21A22 22 0 1 1 31 37 22 22 0 0 1 50 4Z",
    "M50 3C60 22 72 36 87 50 72 64 60 78 50 97 40 78 28 64 13 50 28 36 40 22 50 3Z",
  ];

  // Where the suit marks go on the number cards: [across, down] in percent.
  const L = 27, M = 50, R = 73;
  const PIPS = {
    1: [[M, 50]],
    2: [[M, 16], [M, 84]],
    3: [[M, 16], [M, 50], [M, 84]],
    4: [[L, 16], [R, 16], [L, 84], [R, 84]],
    5: [[L, 16], [R, 16], [M, 50], [L, 84], [R, 84]],
    6: [[L, 16], [R, 16], [L, 50], [R, 50], [L, 84], [R, 84]],
    7: [[L, 16], [R, 16], [M, 33], [L, 50], [R, 50], [L, 84], [R, 84]],
    8: [[L, 16], [R, 16], [M, 33], [L, 50], [R, 50], [M, 67], [L, 84], [R, 84]],
    9: [[L, 14], [R, 14], [L, 38], [R, 38], [M, 50], [L, 62], [R, 62], [L, 86], [R, 86]],
    10: [[L, 14], [R, 14], [M, 26], [L, 38], [R, 38], [L, 62], [R, 62], [M, 74], [L, 86], [R, 86]],
  };

  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function load(key) { try { return localStorage.getItem("solitaire-" + key); } catch { return null; } }
  function save(key, value) { try { localStorage.setItem("solitaire-" + key, value); } catch { /* private mode etc. */ } }

  function make(tag, cls, ...content) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.append(...content);
    return el;
  }
  function button(cls, label, onClick) {
    const b = make("button", cls, label);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }
  function suitMark(suit, cls = "") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", `sol-suit ${cls}`);
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", SUIT_PATHS[suit]);
    svg.append(path);
    return svg;
  }
  function picture(src) {
    const img = make("img");
    img.referrerPolicy = "no-referrer";
    img.draggable = false;
    img.alt = "";
    img.src = src;
    return img;
  }
  function fmt(ms) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // ---------- The deck: which picture goes on which card ----------
  class Deck {
    constructor(photos) {
      this.photos = photos;
      this.style = load("style") === "every" ? "every" : "court"; // court: jacks, queens and kings only
      this.back = 0; // the picture on the backs
      this.mix();
    }

    /** Spreads the pictures evenly, the court cards first so they get them all. */
    mix() {
      const court = [], rest = [];
      for (let card = 0; card < 52; card++) (rankOf(card) > 10 ? court : rest).push(card);
      const order = shuffle(this.photos.map((_, i) => i));
      this.on = [];
      [...court, ...rest].forEach((card, i) => { this.on[card] = order[i % order.length]; });
    }

    hasPhoto(card) { return this.style === "every" || rankOf(card) > 10; }

    /** Puts the next picture on a card. */
    change(card) { this.on[card] = (this.on[card] + 1) % this.photos.length; }

    /** The front of a card. The corner strip along the top stays in sight
     *  when other cards are laid over it. */
    face(card) {
      const rank = rankOf(card);
      const suit = suitOf(card);
      const face = make("div", `sol-face ${isRed(card) ? "red" : "black"}`);
      face.append(make("div", "sol-corner", make("b", "", LETTERS[rank - 1]), suitMark(suit)));
      if (this.hasPhoto(card)) {
        face.append(make("div", "sol-photo", picture(this.photos[this.on[card]].src)));
      } else {
        const field = make("div", `sol-pips${rank === 1 ? " ace" : ""}`);
        for (const [x, y] of PIPS[rank]) {
          const mark = suitMark(suit, y > 50 ? "turned" : "");
          mark.style.left = x + "%";
          mark.style.top = y + "%";
          field.append(mark);
        }
        // Small cards show one big mark instead (solitaire.css picks).
        face.append(field, make("div", "sol-one", suitMark(suit)));
      }
      return face;
    }

    backFace() { return make("div", "sol-back", picture(this.photos[this.back].src)); }

    label(card) {
      const title = this.hasPhoto(card) && this.photos[this.on[card]].title;
      return nameOf(card) + (title ? `, ${title}` : "");
    }
  }

  // ---------- One visit to the table ----------
  class Visit {
    constructor({ photos, theme = "", tools = [], closeLabel = "Close", onClose = () => {} }) {
      this.deck = new Deck(photos);
      this.closeLabel = closeLabel;
      this.onClose = onClose;
      this.draw = load("draw") === "3" ? 3 : 1;
      this.game = null;
      this.elapsed = 0;     // ms played, not counting time away
      this.since = 0;       // when the clock last started, 0 while stopped
      this.run = 0;         // goes up to call off anything playing by itself

      this.root = make("div", "solitaire");
      this.root.dataset.theme = theme;
      this.root.setAttribute("role", "dialog");
      this.root.setAttribute("aria-modal", "true");
      this.root.setAttribute("aria-label", "Solitaire");
      this.buildTable(tools);
      this.designer = make("div", "sol-designer");
      this.sheet = make("div", "sol-sheet");
      this.sheet.hidden = true;
      this.root.append(this.table, this.designer, this.sheet);
      document.body.append(this.root);

      this.listeners = new AbortController();
      const on = (target, type, fn) => target.addEventListener(type, fn, { signal: this.listeners.signal });
      on(window, "resize", () => this.relayout());
      on(document, "keydown", (e) => this.key(e));
      on(document, "visibilitychange", () => this.keepTime());
      this.ticker = setInterval(() => this.showTime(), 500);
      this.showDesigner();
    }

    close() {
      this.run++;
      this.listeners.abort();
      clearInterval(this.ticker);
      this.root.remove();
      this.onClose();
    }

    // ---------- The deck designer ----------
    showDesigner() {
      const d = this.designer;
      const deck = this.deck;
      this.table.hidden = true;
      this.sheet.hidden = true;
      d.hidden = false;
      d.replaceChildren();
      const playing = this.game && !this.game.won;
      this.keepTime();

      const choice = (legend, options, current, pick) => {
        const row = make("div", "sol-choice");
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", legend);
        for (const [value, title, small] of options) {
          const b = button("", title, () => {
            row.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
            pick(value);
          });
          b.append(make("small", "", small));
          b.setAttribute("aria-pressed", String(value === current));
          row.append(b);
        }
        return make("section", "", make("h3", "", legend), row);
      };

      // The backs: any picture from the round.
      const backs = make("div", "sol-backs");
      deck.photos.forEach((photo, i) => {
        const b = button("sol-back-pick", "", () => {
          deck.back = i;
          backs.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        });
        b.append(make("div", "sol-back", picture(photo.src)));
        b.setAttribute("aria-label", `Card back: ${photo.title || `picture ${i + 1}`}`);
        b.setAttribute("aria-pressed", String(i === deck.back));
        backs.append(b);
      });

      // The cards with pictures on. Tap one to change its picture.
      const cards = make("div", "sol-cards");
      const showCards = () => {
        cards.replaceChildren();
        cards.classList.toggle("every", deck.style === "every");
        for (let card = 0; card < 52; card++) {
          if (!deck.hasPhoto(card)) continue;
          const b = button("sol-card-pick", "", () => {
            deck.change(card);
            b.replaceChildren(deck.face(card));
            b.setAttribute("aria-label", `${deck.label(card)}. Change its picture`);
          });
          b.append(deck.face(card));
          b.setAttribute("aria-label", `${deck.label(card)}. Change its picture`);
          cards.append(b);
        }
      };
      showCards();

      const credits = deck.photos.filter((p) => p.credit);
      const go = make("div", "sol-go");
      if (playing) {
        // The deck can be changed without losing the game in progress.
        go.append(button("sol-btn main", "Back to my game", () => { this.dressCards(); this.showTable(); }));
      } else {
        go.append(button("sol-btn main", "Deal the cards", () => this.newGame()));
      }
      go.append(button("sol-btn quiet", this.closeLabel, () => this.close()));

      const title = make("h2", "", "Make your deck");
      title.tabIndex = -1;
      d.append(make("div", "sol-designer-card",
        make("div", "sol-options",
          make("header", "", title, make("p", "", "Your round's pictures, on a real deck of cards.")),
          make("section", "", make("h3", "", "Card backs"), backs),
          choice("Pictures on", [["court", "Picture cards", "jacks, queens, kings"], ["every", "Every card", "all 52"]], deck.style, (v) => {
            deck.style = v;
            save("style", v);
            showCards();
          }),
          ...(playing ? [] : [choice("Turn over", [[1, "1 card", "easier"], [3, "3 cards", "harder"]], this.draw, (v) => {
            this.draw = v;
            save("draw", String(v));
          })]),
          go),
        make("div", "sol-preview",
          make("div", "sol-preview-head", make("p", "", "Tap a card to change its picture"),
            button("sol-btn small", "🔀 Mix", () => { deck.mix(); showCards(); })),
          cards,
          ...(credits.length ? [make("details", "sol-credits", make("summary", "", "Who took these pictures"),
            make("ul", "", ...credits.map((p) => make("li", "", p.credit))))] : [])),
      ));
      d.scrollTop = 0;
      title.focus({ preventScroll: true });
    }

    // ---------- The table ----------
    buildTable(tools) {
      const stat = (label) => {
        const value = make("b", "", "0");
        return [make("div", "sol-stat", make("span", "", label), value), value];
      };
      const [scoreBox, score] = stat("Score");
      const [movesBox, moves] = stat("Moves");
      const [timeBox, time] = stat("Time");
      this.stats = { score, moves, time };
      this.undoBtn = button("sol-btn small", "↩︎ Undo", () => this.undo());
      this.hintBtn = button("sol-btn small", "💡 Hint", () => this.hint());
      this.finishBtn = button("sol-btn small main", "✨ Finish", () => this.finish());
      const menu = button("sol-round", "✕", () => this.showMenu());
      menu.setAttribute("aria-label", "Pause: new deal, change the deck or leave");

      this.felt = make("div", "sol-felt");
      this.slots = {};
      for (const name of ["stock", "f0", "f1", "f2", "f3", ...Array.from({ length: COLUMNS }, (_, c) => "t" + c)]) {
        const slot = make(name === "stock" ? "button" : "div", `sol-slot ${name[0] === "f" ? "foundation" : name}`);
        if (name[0] === "f") slot.append(suitMark(Number(name[1])));
        if (name === "stock") {
          slot.type = "button";
          slot.append("↻");
          slot.addEventListener("click", () => this.turn());
        }
        this.slots[name] = slot;
        this.felt.append(slot);
      }
      this.cards = Array.from({ length: 52 }, (_, card) => {
        const el = make("div", "sol-card", make("div", "sol-inner"));
        el.dataset.card = card;
        el.setAttribute("role", "button");
        this.felt.append(el);
        return el;
      });
      this.felt.addEventListener("pointerdown", (e) => this.press(e));
      this.felt.addEventListener("click", (e) => {
        const el = e.target.closest(".sol-card");
        if (el && !this.dragged) this.tap(Number(el.dataset.card));
      });

      this.toast = make("p", "sol-toast");
      this.toast.setAttribute("role", "status");
      this.table = make("div", "sol-table",
        make("header", "sol-bar", menu, scoreBox, movesBox, timeBox, ...tools),
        this.felt, this.toast,
        make("footer", "sol-bar sol-foot", this.undoBtn, this.finishBtn, this.hintBtn));
      this.table.hidden = true;
    }

    /** Puts the deck's pictures on the table's cards. */
    dressCards() {
      this.cards.forEach((el, card) => el.firstChild.replaceChildren(this.deck.face(card), this.deck.backFace()));
    }

    newGame() {
      this.run++;
      this.game = new Klondike({ draw: this.draw });
      this.dressCards();
      this.startDeal();
    }

    restart() {
      this.run++;
      this.game.restart();
      this.startDeal();
    }

    /** Shows a fresh deal: the cards fly out from the stock to their columns. */
    startDeal() {
      this.elapsed = 0;
      this.since = 0;
      this.finishing = false;
      this.clearHint();
      this.cards.forEach((el) => { el.classList.remove("held"); el.style.visibility = ""; }); // back from the last win
      this.showTable();
      if (calm()) return;
      const { x, y } = this.places.stock;
      let n = 0;
      for (let row = 0; row < COLUMNS; row++) {
        for (let c = row; c < COLUMNS; c++) {
          const el = this.cards[this.game.piles["t" + c][row]];
          el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: el.style.transform }],
            { duration: 320, delay: n++ * 28, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" });
        }
      }
    }

    showTable() {
      this.designer.hidden = true;
      this.sheet.hidden = true;
      this.table.hidden = false;
      this.relayout();
      this.keepTime();
      this.hintBtn.focus({ preventScroll: true });
    }

    // ---------- Where everything goes ----------
    /** Sizes the cards to the screen. A phone on its side has the stock down
     *  the left and the foundations down the right; everything else has them
     *  across the top. */
    measure() {
      const W = this.felt.clientWidth, H = this.felt.clientHeight;
      const gap = Math.max(4, Math.min(14, W * 0.012));
      const side = H < 480 && W > H * 1.3;
      const cols = side ? COLUMNS + 2 : COLUMNS;
      const w = Math.floor(Math.min(
        (W - gap * (cols - 1)) / cols,
        (side ? (H - gap * 3) / 4 : H / 4.4) / SHAPE,
        130,
      ));
      const h = Math.round(w * SHAPE);
      const places = {};
      if (side) {
        const spread = Math.min(gap * 2.2, (W - w * cols) / (cols - 1));
        const left = (W - w * cols - spread * (cols - 1)) / 2;
        const at = (i) => left + i * (w + spread);
        places.stock = { x: at(0), y: 0 };
        places.waste = { x: at(0), y: h + gap };
        for (let c = 0; c < COLUMNS; c++) places["t" + c] = { x: at(c + 1), y: 0 };
        for (let s = 0; s < 4; s++) places["f" + s] = { x: at(COLUMNS + 1), y: s * (h + gap) };
      } else {
        const spread = Math.min(w * 0.22, (W - w * cols) / (cols - 1));
        const left = (W - w * cols - spread * (cols - 1)) / 2;
        const at = (i) => left + i * (w + spread);
        places.stock = { x: at(0), y: 0 };
        places.waste = { x: at(1), y: 0 };
        for (let s = 0; s < 4; s++) places["f" + s] = { x: at(3 + s), y: 0 };
        for (let c = 0; c < COLUMNS; c++) places["t" + c] = { x: at(c), y: h + Math.max(gap * 1.5, h * 0.16) };
      }
      // Tall screens have room to spread the columns out, which is easier to tap.
      const fan = Math.min(0.38, Math.max(0.27, (H / h) * 0.04));
      Object.assign(this, { w, h, side, places, H, fan });
      this.root.style.setProperty("--w", w + "px");
      this.felt.classList.toggle("small", w < 78);
    }

    /** Where the cards of a pile sit, from the bottom up. */
    spots(name) {
      const { x, y } = this.places[name];
      const pile = this.game.piles[name];
      if (name === "waste") {
        // The last three turned lie side by side.
        const shown = Math.min(3, pile.length);
        return pile.map((_, i) => {
          const step = Math.max(0, i - (pile.length - shown));
          return this.side ? { x, y: y + step * this.h * 0.27 } : { x: x + step * this.w * 0.5, y };
        });
      }
      if (name[0] !== "t") return pile.map(() => ({ x, y }));
      // Columns fan down, closing up when they'd run off the bottom.
      const down = this.game.down[name[1]];
      const full = pile.slice(1).reduce((sum, _, i) => sum + (i < down ? 0.13 : this.fan) * this.h, 0);
      const squeeze = Math.min(1, (this.H - y - this.h - 2) / (full || 1));
      let top = y;
      return pile.map((_, i) => {
        const spot = { x, y: top };
        top += (i < down ? 0.13 : this.fan) * this.h * squeeze;
        return spot;
      });
    }

    relayout() {
      if (!this.game || this.table.hidden) return;
      this.felt.classList.add("still"); // no gliding while the screen changes
      this.measure();
      for (const [name, slot] of Object.entries(this.slots)) {
        slot.style.transform = `translate(${this.places[name].x}px, ${this.places[name].y}px)`;
      }
      this.render();
      void this.felt.offsetWidth;
      this.felt.classList.remove("still");
    }

    render() {
      const g = this.game;
      clearTimeout(this.settle);
      for (const [name, pile] of Object.entries(g.piles)) {
        const spots = this.spots(name);
        pile.forEach((card, i) => {
          const el = this.cards[card];
          const up = g.isFaceUp(name, i);
          const to = `translate(${spots[i].x}px, ${spots[i].y}px)`;
          // Cards on the move pass over the ones that aren't, until the table
          // settles. Not compared with `to`: the browser rounds what it's given.
          const from = el.style.transform, flying = Number(el.style.zIndex) > Number(el.dataset.z);
          el.style.transform = to;
          el.dataset.z = i + 1;
          el.style.zIndex = i + 1 + (flying || el.style.transform !== from ? 100 : 0);
          el.classList.toggle("up", up);
          el.classList.toggle("deep", name[0] !== "t" && i < pile.length - 3);
          const playable = up && (name[0] === "t" || i === pile.length - 1);
          el.tabIndex = playable || (name === "stock" && i === pile.length - 1) ? 0 : -1;
          el.setAttribute("aria-hidden", String(el.tabIndex < 0));
          el.setAttribute("aria-label", up ? this.deck.label(card) : `Turn over ${g.draw === 1 ? "a card" : "three cards"}`);
        });
      }
      this.settle = setTimeout(() => this.cards.forEach((el) => { el.style.zIndex = el.dataset.z; }), 320);

      const again = !g.piles.stock.length && g.piles.waste.length > 0;
      this.slots.stock.classList.toggle("again", again);
      this.slots.stock.disabled = !again;
      this.slots.stock.setAttribute("aria-label", again ? "Go through the cards again" : "No cards left to turn");
      this.stats.score.textContent = g.score;
      this.stats.moves.textContent = g.moves;
      this.undoBtn.disabled = !g.canUndo || this.finishing || g.won;
      this.hintBtn.disabled = this.finishing || g.won;
      this.finishBtn.hidden = this.finishing || !g.finishPlan();
      this.showTime();
    }

    // ---------- Playing ----------
    get busy() { return this.finishing || !this.game || this.game.won; }

    /** After any move: draw it, keep the clock, and see if that's the game. */
    played() {
      this.clearHint();
      if (this.game.won) { this.render(); this.keepTime(); this.celebrate(); return; }
      this.startClock();
      this.render();
    }

    turn() {
      if (!this.busy && this.game.drawCards()) this.played();
    }

    undo() {
      if (!this.busy && this.game.undo()) { this.clearHint(); this.render(); }
    }

    /** The pile a card is in, and how many cards would move with it. */
    find(card) {
      for (const [name, pile] of Object.entries(this.game.piles)) {
        const i = pile.indexOf(card);
        if (i >= 0) return { name, i, count: pile.length - i };
      }
    }

    /** A tap sends a card to the best place it can go. */
    tap(card) {
      if (this.busy) return;
      const { name, i, count } = this.find(card);
      if (name === "stock") { this.turn(); return; }
      if (!this.game.isFaceUp(name, i) || name[0] === "f") return;
      if (name === "waste" && count > 1) return;
      // A king already at the head of its column has nowhere better to be.
      const to = this.game.destinations(name, count)
        .find((t) => !(i === 0 && name[0] === "t" && t[0] === "t" && !this.game.piles[t].length));
      if (to) {
        this.game.move(name, count, to);
        this.played();
      } else if (!calm()) {
        const shake = [0, -5, 5, -3, 0].map((x) => ({ translate: `${x}px 0` }));
        this.game.piles[name].slice(i).forEach((c) => this.cards[c].animate(shake, { duration: 260 }));
      }
    }

    /** A press might be a tap or the start of a drag. */
    press(e) {
      this.dragged = false;
      const el = e.target.closest(".sol-card");
      if (!el || this.busy || this.held || e.button !== 0 || !e.isPrimary) return;
      const { name, i, count } = this.find(Number(el.dataset.card));
      if (name === "stock" || !this.game.isFaceUp(name, i) || (name[0] !== "t" && count > 1)) return;
      const cards = this.game.piles[name].slice(i).map((c) => this.cards[c]);
      const spots = this.spots(name).slice(i);
      this.held = true;
      const following = new AbortController();
      const on = (type, fn) => window.addEventListener(type, fn, { signal: following.signal });

      const drop = (ev, cancelled) => {
        following.abort();
        this.held = false;
        if (!this.dragged) return;
        cards.forEach((c) => c.classList.remove("held"));
        const to = !cancelled && !this.busy
          && this.dropPile(name, count, spots[0].x + ev.clientX - e.clientX, spots[0].y + ev.clientY - e.clientY);
        if (to && this.game.move(name, count, to)) this.played();
        else if (!this.table.hidden) this.render(); // back where it came from
      };
      on("pointermove", (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
        if (!this.dragged) {
          if (Math.hypot(dx, dy) < DRAG_FROM) return;
          this.dragged = true;
          clearTimeout(this.settle);
          this.clearHint();
          cards.forEach((c) => c.classList.add("held"));
        }
        cards.forEach((c, k) => {
          c.style.zIndex = 300 + k;
          c.style.transform = `translate(${spots[k].x + dx}px, ${spots[k].y + dy}px)`;
        });
      });
      on("pointerup", (ev) => { if (ev.pointerId === e.pointerId) drop(ev, false); });
      on("pointercancel", (ev) => { if (ev.pointerId === e.pointerId) drop(ev, true); });
    }

    /** The pile a dragged card covers most, out of those it may go on. */
    dropPile(from, count, x, y) {
      let best = null, most = 0;
      for (const to of this.game.destinations(from, count)) {
        const spots = this.spots(to);
        const last = spots[spots.length - 1] || this.places[to];
        // Anywhere down a column counts, not only its last card.
        const top = this.places[to].y, bottom = last.y + this.h * 1.4;
        const across = Math.min(x, last.x) + this.w - Math.max(x, last.x);
        const down = Math.min(y + this.h, bottom) - Math.max(y, top);
        const area = across > 0 && down > 0 ? across * down : 0;
        if (area > most) { most = area; best = to; }
      }
      return best;
    }

    // ---------- Help ----------
    clearHint() {
      clearTimeout(this.hintTimer);
      this.felt.querySelectorAll(".lit").forEach((el) => el.classList.remove("lit"));
      this.toast.classList.remove("shown");
    }

    say(text) {
      this.toast.textContent = text;
      this.toast.classList.add("shown");
    }

    hint() {
      if (this.busy) return;
      this.clearHint();
      const h = this.game.hint();
      const { piles } = this.game;
      const top = (name) => (piles[name].length ? this.cards[piles[name].at(-1)] : this.slots[name]);
      if (!h) {
        this.say("I can't find a helpful move. Try undoing a few, or tap ✕ for a new deal.");
      } else if (h.draw) {
        top("stock").classList.add("lit");
        this.say(piles.stock.length ? "Turn over the next cards" : "Go through the cards again");
      } else {
        const moving = piles[h.from].slice(-h.count);
        moving.forEach((c) => this.cards[c].classList.add("lit"));
        top(h.to).classList.add("lit");
        const onto = piles[h.to].at(-1);
        this.say(`Move the ${nameOf(moving[0])} ${h.to[0] === "f" ? "up to its pile" : onto === undefined ? "to the empty column" : `onto the ${nameOf(onto)}`}`);
      }
      this.hintTimer = setTimeout(() => this.clearHint(), h ? HINT_TIME : 4500);
    }

    /** Plays out a game that's as good as won. */
    async finish() {
      const steps = !this.busy && this.game.finishPlan();
      if (!steps) return;
      const run = ++this.run;
      this.clearHint();
      this.finishing = true;
      for (const step of steps) {
        if (step.draw) this.game.drawCards();
        else this.game.move(step.from, step.count, step.to);
        this.render();
        await wait(step.draw ? FINISH_STEP / 2 : FINISH_STEP);
        if (run !== this.run) return;
      }
      this.finishing = false;
      this.played();
    }

    // ---------- Winning ----------
    /** The cards leap off their piles and bounce away, then the score. */
    async celebrate() {
      const run = ++this.run;
      if (!calm()) {
        await wait(350);
        if (run !== this.run) return;
        this.bounceAway(run);
        await wait(2600);
        if (run !== this.run) return;
      }
      const g = this.game;
      this.showSheet("You won! 🎉", [
        make("div", "sol-results", ...[["Score", g.score], ["Moves", g.moves], ["Time", fmt(this.elapsed)]]
          .map(([label, value]) => make("div", "", make("span", "", label), make("b", "", String(value))))),
      ], [
        ["main", "Deal again", () => this.newGame()],
        ["", "Change the deck", () => this.showDesigner()],
        ["quiet", this.closeLabel, () => this.close()],
      ]);
    }

    bounceAway(run) {
      clearTimeout(this.settle);
      const floor = this.felt.clientHeight - this.h;
      const wide = this.felt.clientWidth;
      const flying = [];
      const waiting = [];
      for (let i = 12; i >= 0; i--) for (let s = 0; s < 4; s++) waiting.push([this.game.piles["f" + s][i], this.places["f" + s]]);
      const scale = this.h / 130;
      let last = performance.now(), next = last, z = 200;
      const frame = (now) => {
        if (run !== this.run) return;
        const dt = Math.min(40, now - last) / 16.7;
        last = now;
        if (waiting.length && now >= next) {
          next = now + 85;
          const [card, { x, y }] = waiting.shift();
          const el = this.cards[card];
          el.classList.add("held");
          el.style.zIndex = z++;
          const way = Math.random() < (this.side ? 0.85 : 0.7) ? -1 : 1;
          flying.push({ el, x, y, vx: way * (2 + Math.random() * 5) * scale, vy: -Math.random() * 6 * scale });
        }
        for (const c of [...flying]) {
          c.vy += 0.75 * scale * dt;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          if (c.y > floor) { c.y = floor; c.vy *= -0.8; }
          c.el.style.transform = `translate(${c.x}px, ${c.y}px)`;
          if (c.x < -this.w * 2 || c.x > wide + this.w) {
            c.el.style.visibility = "hidden";
            flying.splice(flying.indexOf(c), 1);
          }
        }
        if (waiting.length || flying.length) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }

    // ---------- The pause and win cards ----------
    showSheet(title, content, actions) {
      const heading = make("h2", "", title);
      const buttons = actions.map(([cls, label, act]) => button(`sol-btn ${cls}`, label, act));
      this.sheet.replaceChildren(make("div", "sol-sheet-card", make("div", "", heading, ...content), make("div", "sol-sheet-actions", ...buttons)));
      this.sheet.hidden = false;
      this.keepTime();
      buttons[0].focus({ preventScroll: true });
    }

    showMenu() {
      if (this.game.won) { this.close(); return; }
      this.clearHint();
      if (this.finishing) { this.finishing = false; this.run++; this.render(); }
      this.showSheet("Paused", [], [
        ["main", "Keep playing", () => this.resume()],
        ["", "New deal", () => this.newGame()],
        ["", "Start this deal again", () => this.restart()],
        ["", "Change the deck", () => this.showDesigner()],
        ["quiet", this.closeLabel, () => this.close()],
      ]);
    }

    resume() {
      this.sheet.hidden = true;
      this.keepTime();
      this.hintBtn.focus({ preventScroll: true });
    }

    key(e) {
      if (this.table.hidden || e.altKey) return;
      if (e.key === "Escape") {
        if (this.sheet.hidden) this.showMenu();
        else if (!this.game.won) this.resume();
        return;
      }
      if (!this.sheet.hidden) return;
      const key = e.key.toLowerCase();
      if (key === "z" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); this.undo(); return; }
      if (e.metaKey || e.ctrlKey) return;
      const card = e.target.closest?.(".sol-card");
      if (card && (key === "enter" || key === " ")) { e.preventDefault(); this.tap(Number(card.dataset.card)); }
      else if (key === "d") this.turn();
      else if (key === "u") this.undo();
      else if (key === "h") this.hint();
    }

    // ---------- The clock: starts with the first move, stops when you're away ----------
    startClock() {
      if (!this.since) this.since = Date.now();
    }

    keepTime() {
      const running = this.game && this.game.moves > 0 && !this.game.won
        && !this.table.hidden && this.sheet.hidden && document.visibilityState === "visible";
      if (this.since) { this.elapsed += Date.now() - this.since; this.since = 0; }
      if (running) this.since = Date.now();
      this.showTime();
    }

    showTime() {
      this.stats.time.textContent = fmt(this.elapsed + (this.since ? Date.now() - this.since : 0));
    }
  }

  let visit = null;
  globalThis.Solitaire = {
    open(options) {
      if (visit) return;
      const { onClose = () => {} } = options;
      visit = new Visit({ ...options, onClose: () => { visit = null; onClose(); } });
    },
    /** For automated testing only. */
    get visit() { return visit; },
  };
})();
