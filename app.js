/* Photo Match — a memory game made from your own photos.
   Photos are resized on the device and kept in this browser's IndexedDB.
   Nothing is ever uploaded. */
(() => {
  "use strict";

  const MIN_PHOTOS = 6;
  const MAX_PHOTOS = 12;
  const PHOTO_SIZE = 640;      // square px stored per photo
  const MISS_DELAY = 1000;     // ms before unmatched cards flip back

  const $ = (id) => document.getElementById(id);
  const startScreen = $("start");
  const gameScreen = $("game");
  const filePicker = $("filePicker");
  const thumbs = $("thumbs");
  const photoStatus = $("photoStatus");
  const pickText = $("pickText");
  const diffButtons = [...document.querySelectorAll("#difficulty button")];
  const playBtn = $("playBtn");
  const board = $("board");
  const boardWrap = $("boardWrap");
  const movesEl = $("moves");
  const timeEl = $("time");
  const win = $("win");
  const loading = $("loading");

  let photoURLs = [];          // object URLs for stored photos
  let pairs = Number(safeGet("pm-pairs")) || 6;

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

  // ---------- Photo handling ----------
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
    thumbs.innerHTML = "";
    photoURLs.forEach((u, i) => {
      const img = document.createElement("img");
      img.src = u;
      img.alt = "";
      img.style.animationDelay = i * 30 + "ms";
      thumbs.appendChild(img);
    });
    refreshStart();
  }

  function refreshStart(message, warn = false) {
    const n = photoURLs.length;
    pickText.textContent = n ? "Pick different photos" : "Pick photos";
    if (message) {
      photoStatus.textContent = message;
    } else if (n === 0) {
      photoStatus.textContent = "Pick 6 to 12 photos to get started.";
    } else {
      photoStatus.textContent = `${n} photo${n === 1 ? "" : "s"} ready.`;
    }
    photoStatus.classList.toggle("warn", warn);

    // A level needs as many photos as it has pairs.
    diffButtons.forEach((b) => { b.disabled = n >= MIN_PHOTOS && Number(b.dataset.pairs) > n; });
    if (n >= MIN_PHOTOS && pairs > n) {
      pairs = [...diffButtons].map((b) => Number(b.dataset.pairs)).filter((p) => p <= n).pop();
    }
    diffButtons.forEach((b) => b.classList.toggle("selected", Number(b.dataset.pairs) === pairs));
    playBtn.disabled = n < MIN_PHOTOS;
  }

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

    loading.hidden = false;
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
      loading.hidden = true;
    }
  });

  diffButtons.forEach((b) =>
    b.addEventListener("click", () => {
      pairs = Number(b.dataset.pairs);
      safeSet("pm-pairs", String(pairs));
      refreshStart();
    })
  );

  // ---------- Game ----------
  let deck = [];
  let first = null;
  let second = null;
  let lock = false;
  let moves = 0;
  let matched = 0;
  let startTime = 0;
  let timerId = null;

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

  function newGame() {
    stopTimer();
    win.hidden = true;
    first = second = null;
    lock = false;
    moves = matched = 0;
    startTime = 0;
    movesEl.textContent = "0";
    timeEl.textContent = "0:00";

    // Choose a fresh random set of photos each game when there are spares.
    const chosen = shuffle([...photoURLs.keys()]).slice(0, pairs);
    deck = shuffle(chosen.flatMap((id) => [id, id]));

    board.innerHTML = "";
    deck.forEach((id, i) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "card";
      card.dataset.id = id;
      card.setAttribute("aria-label", "Hidden card");
      card.style.animationDelay = i * 25 + "ms";
      card.innerHTML =
        '<div class="card-inner"><div class="face back"></div>' +
        `<div class="face front"><img src="${photoURLs[id]}" alt=""></div></div>`;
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

    const key = "pm-best-" + pairs;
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
  const goHome = () => { stopTimer(); win.hidden = true; show(startScreen); };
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
