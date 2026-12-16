/* Photo Match — a memory game made from your own photos, NASA's pictures,
   or Zen's calming nature photos.
   Your own photos are resized on the device and kept in this browser's
   IndexedDB; nothing is ever uploaded. NASA and Zen pictures come from the
   photo list that Nature Frames · Web publishes (no API keys, no API calls:
   only the image files are loaded, with credit to each photographer). */
(() => {
  "use strict";

  const MIN_PHOTOS = 6;
  const MAX_PHOTOS = 12;
  const PHOTO_SIZE = 640;      // square px stored per photo
  const MISS_DELAY = 1000;     // ms before unmatched cards flip back
  const IMAGE_TIMEOUT = 15000; // ms to wait for one online picture

  // Nature Frames · Web's photo list, rebuilt every 3 hours.
  const CATALOGUE_URL = "https://bearhenson.github.io/nature-frames-web/data/catalogue.json";
  const UTM = "utm_source=nature_frames&utm_medium=referral";

  // Where the pictures come from. "mine" is the photos picked on this device.
  const SOURCES = {
    mine: { name: "your photos" },
    nasa: {
      name: "NASA pictures",
      emoji: "🚀",
      // NASA's own sites, and NASA's account on Unsplash.
      pick: (slug) => slug === "nasa" || slug === "nasa-unsplash",
      intro: "Space and Earth from NASA. Every game deals a new set.",
    },
    zen: {
      name: "Zen photos",
      emoji: "🌿",
      // Nature Frames' Zen mode: calm lakes, misty forests, ocean shores,
      // waterfalls, green meadows and mountain valleys.
      pick: (slug) => slug.startsWith("zen-"),
      keep: (p) => zenSuits(p.color),
      intro: "Calm water, greenery and wide views. Every game deals a new set.",
    },
  };

  // Cheerful notes while pictures load, so it's clear the game is busy
  // fetching them from NASA and Unsplash. The first names where they come from;
  // the rest take turns every few seconds.
  const MESSAGES = {
    nasa: {
      first: "🚀 Calling NASA and Unsplash for space pictures…",
      list: [
        "🛰️ Waving at the space station…",
        "🔭 Pointing NASA's telescopes your way…",
        "🌌 Gathering a galaxy or two…",
        "🪐 Picking up pictures from around Saturn…",
        "🌍 Snapping Earth from a million miles away…",
        "👩‍🚀 Asking the astronauts to say cheese…",
        "📷 Borrowing NASA's best shots from Unsplash…",
        "✨ Polishing the stars…",
      ],
      done: "🎉 Liftoff! 12 space pictures are ready.",
    },
    zen: {
      first: "🌿 Asking Unsplash for calming nature photos…",
      list: [
        "🏞️ Finding the calmest lake…",
        "🌲 Wandering through a misty forest…",
        "🌊 Waiting for the perfect wave…",
        "💧 Following the waterfall downstream…",
        "🌼 Strolling through a green meadow…",
        "⛰️ Hiking up for the valley view…",
        "📷 Thanking the photographers on Unsplash…",
        "😌 Breathing in… and breathing out…",
      ],
      done: "🎉 Ahh, 12 calming photos are ready.",
    },
  };
  const SLOW_MESSAGE = "🐢 The internet's taking its time. Hang tight, still working on it!";
  const MESSAGE_EVERY = 2600; // ms between messages
  const SLOW_AFTER = 12000;   // ms before the "hang tight" note joins in

  const $ = (id) => document.getElementById(id);
  const startScreen = $("start");
  const gameScreen = $("game");
  const filePicker = $("filePicker");
  const pickLabel = $("pickLabel");
  const thumbs = $("thumbs");
  const photoStatus = $("photoStatus");
  const pickText = $("pickText");
  const sourceButtons = [...document.querySelectorAll("#source button")];
  const diffButtons = [...document.querySelectorAll("#difficulty button")];
  const playBtn = $("playBtn");
  const privacy = $("privacy");
  const board = $("board");
  const boardWrap = $("boardWrap");
  const movesEl = $("moves");
  const timeEl = $("time");
  const creditEl = $("credit");
  const win = $("win");
  const loading = $("loading");

  let photoURLs = [];          // object URLs for stored photos
  let pairs = Number(safeGet("pm-pairs")) || 6;
  let source = SOURCES[safeGet("pm-source")] ? safeGet("pm-source") : "mine";

  // ---------- Storage (IndexedDB, on this device only) ----------
  const DB_NAME = "photo-match";
  const STORE = "photos";

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function savePhotos(blobs) {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      store.clear();
      blobs.forEach((blob, i) => store.put({ id: i, blob }));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }

  async function loadPhotos() {
    const db = await openDB();
    const rows = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.sort((a, b) => a.id - b.id).map((r) => r.blob);
  }

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, value); } catch { /* private mode etc. */ }
  }

  // ---------- Your own photos ----------
  function fileToImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read " + file.name)); };
      img.src = url;
    });
  }

  // Center-crop to a square and shrink, so storage stays small and cards look tidy.
  async function makeSquare(file) {
    const img = await fileToImage(file);
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const out = Math.min(PHOTO_SIZE, side);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = out;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  }

  function setPhotos(blobs) {
    photoURLs.forEach((u) => URL.revokeObjectURL(u));
    photoURLs = blobs.map((b) => URL.createObjectURL(b));
    refreshStart();
  }

  /** Thumbnails of the photos, then `waiting` shimmering squares for
   *  pictures still on their way. New ones pop in without redrawing the rest. */
  function showThumbs(urls, waiting = 0) {
    const key = urls.join(" ") + "+" + waiting;
    if (thumbs.dataset.key === key) return; // already showing these
    const growing = thumbs.dataset.urls && urls.join(" ").startsWith(thumbs.dataset.urls);
    thumbs.dataset.key = key;
    thumbs.dataset.urls = urls.join(" ");
    const have = growing ? thumbs.querySelectorAll("img").length : 0;
    if (!growing) thumbs.innerHTML = "";
    thumbs.querySelectorAll(".wait").forEach((w) => w.remove());
    urls.slice(have).forEach((u, i) => {
      const img = document.createElement("img");
      img.src = u;
      img.alt = "";
      img.style.animationDelay = (growing ? 0 : i * 30) + "ms";
      thumbs.appendChild(img);
    });
    for (let i = 0; i < waiting; i++) {
      const w = document.createElement("span");
      w.className = "wait";
      w.style.animationDelay = i * 90 + "ms";
      thumbs.appendChild(w);
    }
  }

  // ---------- NASA and Zen pictures (from Nature Frames · Web) ----------
  let cataloguePromise = null;
  const pools = {};            // source -> checked list of pictures
  const prepared = {};         // source -> { promise, done, failed } for the next game
  const recent = new Set();    // ids shown lately, used last

  function isHTTPS(s, host) {
    try {
      const u = new URL(s);
      return u.protocol === "https:" && host.test(u.hostname);
    } catch { return false; }
  }
  const isUnsplash = (s) => isHTTPS(s, /(^|\.)unsplash\.com$/);
  const isNASA = (s) => isHTTPS(s, /(^|\.)nasa\.gov$/);

  /** Unsplash links get the referral tags Unsplash asks for; NASA's don't. */
  function withUTM(url) {
    if (!isUnsplash(url)) return url;
    return url + (url.includes("?") ? "&" : "?") + UTM;
  }

  /** False for a photo that isn't calming: very dark, or a loud red or
   *  magenta (the same rule as Nature Frames' Zen mode). */
  function zenSuits(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    if (!m) return true;
    const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const s = max ? d / max : 0;
    if (max < 0.12) return false;
    let hue = 0;
    if (d) hue = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hue *= 60;
    return !(s > 0.5 && max > 0.3 && (hue < 25 || hue > 290));
  }

  /** The image files to try for a card, smallest suitable first. */
  function cardImages(p) {
    if (p.source === "nasa") {
      const list = [];
      if (p.kind === "apod" && p.fallback) list.push(p.fallback);       // APOD's standard size
      if (p.kind === "library") list.push(p.raw.replace(/~(large|orig)\.jpg$/, "~medium.jpg"));
      list.push(p.raw);
      return [...new Set(list)].filter(isNASA);
    }
    // Unsplash crops a square for us at about card size.
    const sep = p.raw.includes("?") ? "&" : "?";
    return [`${p.raw}${sep}w=480&h=480&fit=crop&crop=entropy&q=75&auto=format`];
  }

  /** Only pictures whose files and links are where they should be. */
  function checkPhoto(p) {
    const str = (s) => (typeof s === "string" ? s.trim() : "");
    if (!p || !str(p.id) || !str(p.raw)) return null;
    const nasa = p.source === "nasa";
    const ok = nasa
      ? [p.raw, p.page, p.profile].every(isNASA)
      : isHTTPS(p.raw, /^images\.unsplash\.com$/) && [p.page, p.profile].every(isUnsplash);
    if (!ok) return null;
    return {
      id: p.id, source: nasa ? "nasa" : "unsplash", kind: str(p.kind),
      raw: p.raw, fallback: str(p.fallback), color: p.color,
      title: str(p.title) || "Untitled", name: str(p.name) || (nasa ? "NASA" : "Unsplash"),
      page: p.page, profile: p.profile, via: str(p.via) || "NASA",
    };
  }

  function getCatalogue() {
    if (!cataloguePromise) {
      cataloguePromise = fetch(CATALOGUE_URL, { cache: "no-cache" })
        .then((r) => { if (!r.ok) throw new Error("photo list " + r.status); return r.json(); })
        .catch((e) => { cataloguePromise = null; throw e; });
    }
    return cataloguePromise;
  }

  async function getPool(name) {
    if (pools[name]) return pools[name];
    const cat = await getCatalogue();
    const def = SOURCES[name];
    const seen = new Set();
    const list = [];
    for (const [slug, photos] of Object.entries(cat.photos || {})) {
      if (!def.pick(slug) || !Array.isArray(photos)) continue;
      for (const raw of photos) {
        const p = checkPhoto(raw);
        if (p && !seen.has(p.id) && (!def.keep || def.keep(p))) { seen.add(p.id); list.push(p); }
      }
    }
    if (list.length < MAX_PHOTOS) throw new Error("too few pictures");
    pools[name] = list;
    return list;
  }

  /** Resolves with the first file that loads, or rejects. Tiny images are skipped. */
  function loadImage(urls) {
    return urls.reduce((tried, url) => tried.catch(() => new Promise((resolve, reject) => {
      const img = new Image();
      const timer = setTimeout(() => { img.src = ""; reject(new Error("slow")); }, IMAGE_TIMEOUT);
      img.onload = () => {
        clearTimeout(timer);
        if (Math.min(img.naturalWidth, img.naturalHeight) < 200) reject(new Error("too small"));
        else resolve(url);
      };
      img.onerror = () => { clearTimeout(timer); reject(new Error("failed")); };
      img.referrerPolicy = "no-referrer";
      img.src = url;
    })), Promise.reject(new Error("start")));
  }

  /** Twelve pictures for one game, already loaded, so cards flip instantly. */
  async function loadSet(name, onPicture = () => {}) {
    const pool = await getPool(name);
    // A random order, with pictures from recent games at the back.
    const order = shuffle([...pool]).sort((a, b) => recent.has(a.id) - recent.has(b.id));
    const chosen = [];
    let next = 0;
    while (chosen.length < MAX_PHOTOS && next < order.length && next < 60) {
      const batch = order.slice(next, next + MAX_PHOTOS - chosen.length + 2);
      next += batch.length;
      // Each picture joins the set as soon as it arrives, and the set is done
      // as soon as it has twelve (spares still on their way are ignored).
      await new Promise((resolve) => {
        let left = batch.length;
        batch.forEach((p) => loadImage(cardImages(p))
          .then((src) => {
            if (chosen.length < MAX_PHOTOS) { chosen.push({ src, photo: p }); onPicture(chosen); }
          }, () => {})
          .then(() => { left--; if (!left || chosen.length >= MAX_PHOTOS) resolve(); }));
      });
    }
    if (chosen.length < MAX_PHOTOS) throw new Error("pictures didn't load");
    chosen.forEach((c) => recent.add(c.photo.id));
    // Forget the oldest once most of the pictures have been seen.
    const keep = Math.max(MAX_PHOTOS, pool.length - MAX_PHOTOS * 2);
    while (recent.size > keep) recent.delete(recent.values().next().value);
    return chosen;
  }

  /** Starts getting the next game's pictures for this source, if not already. */
  function prepare(name) {
    if (!prepared[name]) {
      const entry = { name, done: false, failed: false, loaded: [], started: Date.now(), justDone: false };
      prepared[name] = entry;
      entry.promise = loadSet(name, (chosen) => { entry.loaded = chosen.map((c) => c.src); showProgress(); });
      entry.promise.then(() => { entry.done = entry.justDone = true; }, () => { entry.failed = true; });
      entry.promise.catch(() => {}).then(() => {
        if (prepared[name] === entry && source === name && startScreen.classList.contains("active")) refreshStart();
        showProgress();
      });
      showProgress();
    }
    return prepared[name];
  }

  /** The pictures for a new game. A failed attempt stays, to show the error,
   *  until the source is tapped again. */
  async function takeSet(name) {
    const entry = prepare(name);
    const set = await entry.promise;
    if (prepared[name] === entry) delete prepared[name];
    return set;
  }

  // ---------- Credits (Unsplash and NASA ask for these) ----------
  function link(text, href) {
    const a = document.createElement("a");
    a.textContent = text;
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }

  /** "Title · Photo by Name on Unsplash", or "Title · Image: Name · NASA …". */
  function creditLine(p) {
    const frag = document.createDocumentFragment();
    frag.append(link(p.title, withUTM(p.page)), " · ");
    if (p.source === "nasa") {
      frag.append(`Image: ${p.name} · `, link(p.via, p.profile));
    } else {
      frag.append("Photo by ", link(p.name, withUTM(p.profile)), " on ", link("Unsplash", withUTM("https://unsplash.com/")));
    }
    return frag;
  }

  function showCredit(p) {
    creditEl.textContent = "";
    if (p) creditEl.append(creditLine(p));
  }

  // ---------- Start screen ----------
  function refreshStart(message, warn = false) {
    const mine = source === "mine";
    sourceButtons.forEach((b) => b.classList.toggle("selected", b.dataset.source === source));
    pickLabel.hidden = !mine;
    document.body.dataset.source = source;
    privacy.textContent = mine
      ? "🔒 Your photos stay on this device. Nothing is uploaded."
      : "🌐 Pictures load from Unsplash and NASA, with credit to each photographer. Your own photos stay on this device.";

    let n, status;
    if (mine) {
      n = photoURLs.length;
      showThumbs(photoURLs);
      pickText.textContent = n ? "Pick different photos" : "Pick photos";
      status = n === 0 ? "Pick 6 to 12 photos to get started." : `${n} photo${n === 1 ? "" : "s"} ready.`;
    } else {
      const entry = prepare(source);
      const def = SOURCES[source];
      if (entry.done) {
        n = MAX_PHOTOS;
        entry.promise.then((set) => { if (prepared[source] === entry) showThumbs(set.map((c) => c.src)); });
        // A little cheer the first time a set is shown, then the usual line.
        status = entry.justDone ? `${MESSAGES[source].done} ${def.intro}` : def.intro;
        entry.justDone = false;
      } else if (entry.failed) {
        n = 0;
        showThumbs([]);
        warn = true;
        status = `Couldn't get the ${def.name}. Check the internet connection, then tap ${def.emoji} again.`;
      } else {
        n = 0;
        showThumbs(entry.loaded, MAX_PHOTOS - entry.loaded.length);
        status = loadingLine(entry);
      }
    }
    photoStatus.textContent = message || status;
    photoStatus.classList.toggle("warn", warn);

    // A level needs as many photos as it has pairs.
    diffButtons.forEach((b) => { b.disabled = n >= MIN_PHOTOS && Number(b.dataset.pairs) > n; });
    if (n >= MIN_PHOTOS && pairs > n) {
      pairs = [...diffButtons].map((b) => Number(b.dataset.pairs)).filter((p) => p <= n).pop();
    }
    diffButtons.forEach((b) => b.classList.toggle("selected", Number(b.dataset.pairs) === pairs));
    playBtn.disabled = n < MIN_PHOTOS;
  }

  sourceButtons.forEach((b) =>
    b.addEventListener("click", () => {
      source = b.dataset.source;
      safeSet("pm-source", source);
      if (prepared[source]?.failed) delete prepared[source]; // try again
      refreshStart();
    })
  );

  filePicker.addEventListener("change", async () => {
    let files = [...filePicker.files].filter((f) => f.type.startsWith("image/") || f.type === "");
    filePicker.value = "";
    if (!files.length) return;

    if (files.length < MIN_PHOTOS) {
      refreshStart(`You picked ${files.length}. Please pick at least ${MIN_PHOTOS} photos.`, true);
      return;
    }
    let note = "";
    if (files.length > MAX_PHOTOS) {
      note = `Using the first ${MAX_PHOTOS} of the ${files.length} photos you picked.`;
      files = files.slice(0, MAX_PHOTOS);
    }

    setLoading("Getting your photos ready…");
    try {
      const results = await Promise.allSettled(files.map(makeSquare));
      const blobs = results.filter((r) => r.status === "fulfilled" && r.value).map((r) => r.value);
      if (blobs.length < MIN_PHOTOS) {
        refreshStart(`Only ${blobs.length} of those photos could be opened. Please try others.`, true);
        return;
      }
      await savePhotos(blobs).catch(() => {
        note = "Couldn't save photos on this device, but you can still play now.";
      });
      setPhotos(blobs);
      if (note) refreshStart(note, true);
    } finally {
      setLoading(null);
    }
  });

  diffButtons.forEach((b) =>
    b.addEventListener("click", () => {
      pairs = Number(b.dataset.pairs);
      safeSet("pm-pairs", String(pairs));
      refreshStart();
    })
  );

  let overlayFor = null;        // the source the loading overlay is waiting on

  function setLoading(text, name = null) {
    loading.hidden = !text;
    overlayFor = text ? name : null;
    $("loadingProgress").hidden = !name;
    if (text) $("loadingText").textContent = text;
    showProgress();
  }

  /** Today's cheerful line for a set that's on its way. */
  function loadingMessage(entry) {
    const m = MESSAGES[entry.name];
    const t = Date.now() - entry.started;
    if (t < MESSAGE_EVERY) return m.first;
    const turn = Math.floor(t / MESSAGE_EVERY) - 1;
    if (t > SLOW_AFTER && turn % 2 === 0) return SLOW_MESSAGE; // every other turn once slow
    return m.list[turn % m.list.length];
  }
  function loadingLine(entry) {
    const n = entry.loaded.length;
    return n ? `${loadingMessage(entry)} ${n} of ${MAX_PHOTOS} ready.` : loadingMessage(entry);
  }

  // Updates the start screen and the loading overlay while pictures load, and
  // moves the messages along every few seconds.
  let ticker = null;
  function showProgress() {
    const busy = Object.values(prepared).filter((e) => !e.done && !e.failed);
    const onStart = startScreen.classList.contains("active");
    const startEntry = source !== "mine" && prepared[source];
    if (onStart && startEntry && !startEntry.done && !startEntry.failed) {
      photoStatus.textContent = loadingLine(startEntry);
      showThumbs(startEntry.loaded, MAX_PHOTOS - startEntry.loaded.length);
    }
    const overlayEntry = overlayFor && prepared[overlayFor];
    if (overlayEntry && !loading.hidden) {
      const n = overlayEntry.done ? MAX_PHOTOS : overlayEntry.loaded.length;
      $("loadingText").textContent = overlayEntry.done ? MESSAGES[overlayFor].done : loadingMessage(overlayEntry);
      $("loadingCount").textContent = `${n} of ${MAX_PHOTOS} pictures ready`;
      $("loadingBar").style.width = (n / MAX_PHOTOS) * 100 + "%";
    }
    const wanted = busy.length > 0;
    if (wanted && !ticker) ticker = setInterval(showProgress, 500);
    if (!wanted && ticker) { clearInterval(ticker); ticker = null; }
  }

  // ---------- Game ----------
  let cards = [];              // this game's pictures: { src, photo? }
  let deck = [];
  let first = null;
  let second = null;
  let lock = false;
  let moves = 0;
  let matched = 0;
  let startTime = 0;
  let timerId = null;
  let gameSource = "mine";
  let dealing = false;

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function fmt(ms) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function startTimer() {
    startTime = Date.now();
    timerId = setInterval(() => { timeEl.textContent = fmt(Date.now() - startTime); }, 250);
  }
  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
  }

  /** Gets this game's pictures, then deals. NASA and Zen get a new set each game. */
  async function newGame() {
    if (dealing) return;
    stopTimer();
    win.hidden = true;
    if (source === "mine") {
      gameSource = "mine";
      // Choose a fresh random set of photos each game when there are spares.
      cards = shuffle(photoURLs.map((src) => ({ src }))).slice(0, pairs);
      deal();
      return;
    }
    dealing = true;
    const name = source;
    if (!prepared[name]?.done) setLoading(MESSAGES[name].first, name);
    try {
      const set = await takeSet(name);
      gameSource = name;
      cards = set.slice(0, pairs);
      deal();
      prepare(name); // the next game's set, in the background
    } catch {
      show(startScreen);
      refreshStart();
    } finally {
      dealing = false;
      setLoading(null);
    }
  }

  function deal() {
    first = second = null;
    lock = false;
    moves = matched = 0;
    startTime = 0;
    movesEl.textContent = "0";
    timeEl.textContent = "0:00";
    showCredit(null);
    board.dataset.source = gameSource;

    deck = shuffle(cards.flatMap((_, id) => [id, id]));

    board.innerHTML = "";
    deck.forEach((id, i) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "card";
      card.dataset.id = id;
      card.setAttribute("aria-label", "Hidden card");
      card.style.animationDelay = i * 25 + "ms";
      const inner = document.createElement("div");
      inner.className = "card-inner";
      const back = document.createElement("div");
      back.className = "face back";
      const front = document.createElement("div");
      front.className = "face front";
      const img = document.createElement("img");
      img.src = cards[id].src;
      img.alt = cards[id].photo ? cards[id].photo.title : "";
      img.referrerPolicy = "no-referrer";
      front.appendChild(img);
      inner.append(back, front);
      card.appendChild(inner);
      card.addEventListener("click", () => flip(card));
      board.appendChild(card);
    });
    layoutBoard();
  }

  function flip(card) {
    if (lock || card === first || card.classList.contains("matched")) return;
    if (!timerId && matched < pairs) startTimer();

    card.classList.add("flipped");
    card.setAttribute("aria-label", "Photo card");
    if (!first) { first = card; return; }

    second = card;
    moves++;
    movesEl.textContent = moves;

    if (first.dataset.id === second.dataset.id) {
      first.classList.add("matched");
      second.classList.add("matched");
      showCredit(cards[Number(first.dataset.id)].photo);
      first = second = null;
      matched++;
      if (navigator.vibrate) navigator.vibrate(30);
      if (matched === pairs) finish();
    } else {
      lock = true;
      const a = first, b = second;
      a.classList.add("miss");
      b.classList.add("miss");
      setTimeout(() => {
        a.classList.remove("flipped", "miss");
        b.classList.remove("flipped", "miss");
        a.setAttribute("aria-label", "Hidden card");
        b.setAttribute("aria-label", "Hidden card");
        first = second = null;
        lock = false;
      }, MISS_DELAY);
    }
  }

  function finish() {
    const elapsed = Date.now() - startTime;
    stopTimer();
    timeEl.textContent = fmt(elapsed);
    $("winMoves").textContent = moves;
    $("winTime").textContent = fmt(elapsed);

    // Best scores are kept for each level, and separately for NASA and Zen.
    const key = "pm-best-" + (gameSource === "mine" ? "" : gameSource + "-") + pairs;
    let best = null;
    try { best = JSON.parse(safeGet(key)); } catch { best = null; }
    let bestText;
    if (!best || moves < best.moves || (moves === best.moves && elapsed < best.ms)) {
      bestText = best ? "⭐ New best score!" : "⭐ First win at this level!";
      safeSet(key, JSON.stringify({ moves, ms: elapsed }));
    } else {
      bestText = `Best: ${best.moves} moves in ${fmt(best.ms)}`;
    }
    $("winBest").textContent = bestText;

    // Credits for every picture in this game.
    const list = $("winCreditList");
    list.innerHTML = "";
    cards.filter((c) => c.photo).forEach((c) => {
      const li = document.createElement("li");
      li.append(creditLine(c.photo));
      list.appendChild(li);
    });
    $("winCredits").hidden = !list.children.length;
    $("winCredits").open = false;

    setTimeout(() => {
      win.hidden = false;
      launchConfetti();
    }, 700);
  }

  function launchConfetti() {
    const box = $("confetti");
    box.innerHTML = "";
    const colors = ["#FF7A85", "#AA96F5", "#7FD6C2", "#FFD166", "#FF9F68", "#7CC6FE"];
    for (let i = 0; i < 70; i++) {
      const p = document.createElement("i");
      p.style.left = Math.random() * 100 + "%";
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = 2.2 + Math.random() * 2 + "s";
      p.style.animationDelay = Math.random() * 0.8 + "s";
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(p);
    }
  }

  // Pick the column count that gives the biggest square cards for this screen.
  function layoutBoard() {
    const n = deck.length;
    if (!n) return;
    const W = boardWrap.clientWidth - 24;
    const H = boardWrap.clientHeight - 22;
    const gap = Math.max(6, Math.min(14, Math.round(Math.min(W, H) / 60)));
    let best = { size: 0, cols: 4 };
    for (let cols = 2; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      if (rows * cols - n >= cols) continue;
      const size = Math.min((W - gap * (cols - 1)) / cols, (H - gap * (rows - 1)) / rows);
      // Prefer layouts with no empty slots when sizes are close.
      const score = size * (rows * cols !== n ? 0.85 : 1);
      if (score > best.size) best = { size: score, cols, real: size };
    }
    const size = Math.floor(Math.min(best.real, 220));
    board.style.setProperty("--card", size + "px");
    board.style.setProperty("--gap", gap + "px");
    board.style.gridTemplateColumns = `repeat(${best.cols}, ${size}px)`;
  }

  // ---------- Screen switching ----------
  function show(screen) {
    [startScreen, gameScreen].forEach((s) => s.classList.toggle("active", s === screen));
  }

  playBtn.addEventListener("click", () => {
    show(gameScreen);
    newGame();
  });
  $("restartBtn").addEventListener("click", newGame);
  $("againBtn").addEventListener("click", newGame);
  const goHome = () => { stopTimer(); win.hidden = true; show(startScreen); refreshStart(); };
  $("homeBtn").addEventListener("click", goHome);
  $("winHomeBtn").addEventListener("click", goHome);

  let resizeTimer;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layoutBoard, 80); };
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);

  // ---------- Startup ----------
  refreshStart();
  loadPhotos()
    .then((blobs) => { if (blobs.length) setPhotos(blobs); })
    .catch(() => {});

  // Ask the browser not to clear our photos when space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // Offline support once added to the Home Screen.
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  // Expose a tiny hook for automated testing only.
  window.__photoMatch = { setPhotos, get deck() { return deck; } };
})();
