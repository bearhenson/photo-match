/* Photo Match — a memory game made from your own photos, NASA's pictures,
   or Zen's calming nature photos.
   Your own photos are resized on the device and kept in this browser's
   IndexedDB; nothing is ever uploaded. NASA and Zen pictures come from the
   photo list that Pale Blue · Web publishes (no API keys, no API calls:
   only the image files are loaded, with credit to each photographer). */
(() => {
  "use strict";

  const MIN_PHOTOS = 6;
  const MAX_PHOTOS = 12;
  const PHOTO_SIZE = 640;      // square px stored per photo
  const LARGE_SIZE = 1600;     // longest side of the whole photo kept for the finale
  const MISS_DELAY = 1000;     // ms before unmatched cards flip back
  const IMAGE_TIMEOUT = 15000; // ms to wait for one online picture

  // Pale Blue · Web's photo list, rebuilt every 3 hours.
  const CATALOGUE_URL = "https://bearhenson.github.io/pale-blue-web/data/catalogue.json";
  const UTM = "utm_source=nature_frames&utm_medium=referral";

  // Where the pictures come from. "mine" is the photos picked on this device.
  const SOURCES = {
    mine: { name: "your photos" },
    nasa: {
      name: "NASA pictures",
      emoji: "🚀",
      // NASA's own sites, and NASA's account on Unsplash.
      pick: (slug) => slug === "nasa" || slug === "nasa-unsplash",
      // Half of each game from NASA's own sites (Astronomy Picture of the Day,
      // the Image Library, EPIC's whole Earth), half from NASA on Unsplash.
      // NASA's files are bigger and slower, so without this the quicker
      // Unsplash ones would nearly always fill the set first.
      groups: [(p) => p.source === "nasa", (p) => p.source !== "nasa"],
      intro: "Space and Earth from NASA's own sites and NASA on Unsplash. Choose from a fresh set of pictures.",
    },
    zen: {
      name: "Zen photos",
      emoji: "🌿",
      // Pale Blue's Zen mode: calm lakes, misty forests, ocean shores,
      // waterfalls, green meadows and mountain valleys.
      pick: (slug) => slug.startsWith("zen-"),
      keep: (p) => zenSuits(p.color),
      intro: "Calm water, greenery and wide views. Choose from a fresh set of pictures.",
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

  // Your own photos: { src (object URL), large, info }. `large` is the whole
  // photo for the finale (missing for photos saved before it existed). `info` is when and where the
  // photo was taken, read from it when picked ({ taken?, lat?, lng? }), null
  // when the photo didn't say, or undefined for photos saved before this
  // existed.
  let myPhotos = [];
  let pairs = [6, 8, 12].includes(Number(safeGet("pm-pairs"))) ? Number(safeGet("pm-pairs")) : 6;
  let mode = safeGet("pm-mode") === "slide" ? "slide" : "match";
  let selectedPhoto = null;
  let sliding = null;
  let slideComplete = false;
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

  async function savePhotos(items) {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      store.clear();
      items.forEach(({ blob, large, info }, i) => store.put({ id: i, blob, large, info: info || null }));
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
    return rows.sort((a, b) => a.id - b.id).map((r) => ({ blob: r.blob, large: r.large, info: r.info }));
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

  function drawJPEG(img, sx, sy, sw, sh, w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  }

  // Two shrunken copies, so storage stays small: a center-cropped square for
  // the cards, and the whole photo for the finale.
  async function makeCopies(file) {
    const img = await fileToImage(file);
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const out = Math.min(PHOTO_SIZE, side);
    const blob = await drawJPEG(img, sx, sy, side, side, out, out);
    const { naturalWidth: w, naturalHeight: h } = img;
    const k = Math.min(1, LARGE_SIZE / Math.max(w, h));
    const large = await drawJPEG(img, 0, 0, w, h, Math.round(w * k), Math.round(h * k));
    return { blob, large };
  }

  function setPhotos(items) {
    myPhotos.forEach((p) => {
      URL.revokeObjectURL(p.src);
      if (p.large) URL.revokeObjectURL(p.large);
    });
    myPhotos = items.map((it) => (it instanceof Blob ? { blob: it } : it))
      .map(({ blob, large, info }) => ({
        src: URL.createObjectURL(blob), large: large && URL.createObjectURL(large), info,
      }));
    refreshStart();
  }

  // ---------- When and where your photos were taken ----------
  // Phones and cameras write these into the photo file (Exif). They're read
  // here, on the device, before the photo is shrunk (which drops them). Phones
  // often leave out the place when sharing a photo, so it may not be there.

  /** { taken: "2023-06-14T15:42:10", lat, lng }, either part missing when the
   *  photo doesn't say; null when it says neither. */
  async function readPhotoInfo(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // "Exif\0\0" comes just before the details, in JPEG and HEIC photos alike.
    for (let i = bytes.indexOf(0x45); i >= 0 && i < bytes.length - 14; i = bytes.indexOf(0x45, i + 1)) {
      if (bytes[i + 1] === 0x78 && bytes[i + 2] === 0x69 && bytes[i + 3] === 0x66 && bytes[i + 4] === 0 && bytes[i + 5] === 0) {
        const info = parseExif(new DataView(bytes.buffer, bytes.byteOffset + i + 6));
        if (info) return info;
      }
    }
    return null;
  }

  /**
   * If the photo itself doesn't say when it was taken, the file's own date can
   * (photos from the Files app keep it). A date from the last hour is just when
   * the photo was handed over, so it's left out.
   */
  function withFileDate(info, file) {
    if (info?.taken || !file.lastModified || file.lastModified > Date.now() - 3600e3) return info;
    const d = new Date(file.lastModified);
    const p = (x) => String(x).padStart(2, "0");
    return { ...info, fileDate: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` };
  }

  function parseExif(dv) {
    try {
      const le = dv.getUint16(0) === 0x4949; // "II": little-endian; "MM": big-endian
      if ((!le && dv.getUint16(0) !== 0x4d4d) || dv.getUint16(2, le) !== 42) return null;
      const u16 = (o) => dv.getUint16(o, le);
      const u32 = (o) => dv.getUint32(o, le);
      const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
      const readDir = (off) => {
        const tags = {};
        for (let k = 0, n = u16(off); k < n; k++) {
          const e = off + 2 + k * 12;
          tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 };
        }
        return tags;
      };
      const where = (t) => ((SIZE[t.type] || 1) * t.count > 4 ? u32(t.at) : t.at);
      const text = (t) => {
        if (!t) return "";
        let s = "";
        for (let k = 0, o = where(t); k < t.count; k++) {
          const c = dv.getUint8(o + k);
          if (!c) break;
          s += String.fromCharCode(c);
        }
        return s.trim();
      };
      const numbers = (t) => Array.from({ length: t.count }, (_, k) => {
        const o = where(t) + k * 8;
        return u32(o + 4) ? u32(o) / u32(o + 4) : 0;
      });

      const main = readDir(u32(4));
      const exif = main[0x8769] ? readDir(u32(main[0x8769].at)) : {};
      const gps = main[0x8825] ? readDir(u32(main[0x8825].at)) : {};
      const info = {};

      // Taken (DateTimeOriginal), else digitised, else the file's own date.
      const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/
        .exec(text(exif[0x9003]) || text(exif[0x9004]) || text(main[0x0132]));
      if (m && +m[1] >= 1900 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) {
        info.taken = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || "00"}`;
      }
      // Place: degrees, minutes and seconds, north/south and east/west.
      if (gps[2] && gps[4]) {
        const deg = (t) => { const [d = 0, mi = 0, s = 0] = numbers(t); return d + mi / 60 + s / 3600; };
        let lat = deg(gps[2]), lng = deg(gps[4]);
        if (text(gps[1]).toUpperCase() === "S") lat = -lat;
        if (text(gps[3]).toUpperCase() === "W") lng = -lng;
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) {
          info.lat = Math.round(lat * 1e6) / 1e6;
          info.lng = Math.round(lng * 1e6) / 1e6;
        }
      }
      return info.taken || info.lat != null ? info : null;
    } catch {
      return null; // not readable: the photo simply has no details
    }
  }

  /** The moment a photo was taken, in its own local time. */
  function takenDate(taken) {
    const [y, mo, d, h, mi] = taken.split(/[-T:]/).map(Number);
    return new Date(y, mo - 1, d, h, mi);
  }

  /** "today", "3 days ago", "2 years ago", or a cheer on the anniversary. */
  function howLongAgo(when) {
    const now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const days = Math.round((day(now) - day(when)) / 864e5);
    if (days < 0) return "";
    if (days === 0) return "today";
    if (days === 1) return "yesterday";
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.floor(days / 7)} week${days < 14 ? "" : "s"} ago`;
    const years = now.getFullYear() - when.getFullYear();
    if (years >= 1 && now.getMonth() === when.getMonth() && now.getDate() === when.getDate()) {
      return `🎂 ${years} year${years === 1 ? "" : "s"} ago today!`;
    }
    const months = years * 12 + now.getMonth() - when.getMonth() - (now.getDate() < when.getDate() ? 1 : 0);
    if (months < 12) return `${Math.max(1, months)} month${months > 1 ? "s" : ""} ago`;
    const whole = Math.floor(months / 12);
    return `${whole} year${whole === 1 ? "" : "s"} ago`;
  }

  /** Apple Maps on iPhone, iPad and Mac; Google Maps elsewhere. */
  function placeURL(lat, lng, label = "Where this photo was taken") {
    return /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)
      ? `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(label)}`
      : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }

  // ---------- Place names for your photos ----------
  // A photo's position is turned into a place name and address by OpenStreetMap's
  // free Nominatim service, only when you open that photo's card. Answers are kept
  // on this device so each spot is asked about once. Nominatim asks for at most
  // one request a second, so requests wait their turn.
  const PLACES_KEY = "pm-places";
  let placeCache = null;
  let placeQueue = Promise.resolve();
  let lastPlaceAsk = 0;

  function placeKey(lat, lng) { return `${lat.toFixed(4)},${lng.toFixed(4)}`; }

  function cachedPlaces() {
    if (!placeCache) {
      try { placeCache = JSON.parse(safeGet(PLACES_KEY)) || {}; } catch { placeCache = {}; }
    }
    return placeCache;
  }

  /** { name, address } for a spot, or null if it can't be found. */
  function placeName(lat, lng) {
    const key = placeKey(lat, lng);
    const cache = cachedPlaces();
    if (key in cache) return Promise.resolve(cache[key]);
    const job = placeQueue.then(async () => {
      if (key in cache) return cache[key];
      const wait = lastPlaceAsk + 1100 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastPlaceAsk = Date.now();
      const lang = encodeURIComponent(navigator.language || "en");
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=${lang}`);
      if (!res.ok) throw new Error(`place lookup ${res.status}`);
      const place = describePlace(await res.json());
      const keys = Object.keys(cache);
      if (keys.length >= 300) delete cache[keys[0]]; // keep the list small
      cache[key] = place;
      safeSet(PLACES_KEY, JSON.stringify(cache));
      return place;
    });
    placeQueue = job.catch(() => {});
    return job;
  }

  /** A short name ("Golden Gate Bridge", "12 Ocean Road") and the area around it. */
  function describePlace(data) {
    const a = data?.address;
    if (!a) return null;
    const street = [a.house_number, a.road || a.pedestrian || a.footway || a.path].filter(Boolean).join(" ");
    const town = a.city || a.town || a.village || a.hamlet || a.municipality || a.county;
    const area = [a.suburb || a.neighbourhood, town, a.state || a.region, a.country]
      .filter((x, i, all) => x && all.indexOf(x) === i);
    const name = data.name && data.name !== street ? data.name : "";
    const first = name || street || area.shift() || "";
    const rest = area.filter((x) => x !== first);
    if (!first) return null;
    return { name: first, address: [name && street, ...rest].filter(Boolean).join(", ") };
  }

  const hasDetails = (info) => !!(info && (info.taken || info.fileDate || info.lat != null));
  /** The day a photo was taken (or, failing that, its file's date). */
  const photoDay = (info) => (info?.taken || info?.fileDate)?.slice(0, 10);

  let thumbItems = [];         // what each thumbnail shows: { src, photo? }

  /** Thumbnails of the pictures ({ src, photo? }), then `waiting` shimmering
   *  squares for pictures still on their way. New ones pop in without
   *  redrawing the rest. Each can be tapped for a closer look and its credits. */
  function showThumbs(items, waiting = 0) {
    thumbItems = items;
    const urls = items.map((c) => c.src);
    const hint = $("thumbHint");
    hint.hidden = !items.length;
    hint.textContent = items.some((c) => c.photo) ? "👆 Tap a picture to see who took it" : ownPhotoHint();
    if (mode === "slide" && !items.some((c) => c.src === selectedPhoto?.src)) selectedPhoto = items[0] || null;
    if (mode === "slide") {
      hint.textContent = "👆 Tap a picture to choose it. Tap it again to read about it";
      $("selectedInfo").hidden = !selectedPhoto;
    }
    const key = urls.join(" ") + "+" + waiting + mode;
    if (thumbs.dataset.key === key) return; // already showing these
    const growing = thumbs.dataset.mode === mode && thumbs.dataset.urls && urls.join(" ").startsWith(thumbs.dataset.urls);
    thumbs.dataset.mode = mode;
    thumbs.dataset.key = key;
    thumbs.dataset.urls = urls.join(" ");
    const have = growing ? thumbs.querySelectorAll(".thumb").length : 0;
    if (!growing) thumbs.innerHTML = "";
    thumbs.querySelectorAll(".wait").forEach((w) => w.remove());
    // Each is a real button: iPhone and iPad only pass on taps on things that
    // are meant to be tapped, so a plain picture wouldn't respond there.
    items.slice(have).forEach((c, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "thumb";
      button.dataset.i = have + i;
      button.setAttribute("aria-label", c.photo ? `${c.photo.title}: see who took it`
        : "See when and where this photo was taken");
      button.style.animationDelay = (growing ? 0 : i * 30) + "ms";
      const img = document.createElement("img");
      img.src = c.src;
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      button.appendChild(img);
      if (mode === "slide") {
        button.setAttribute("aria-label", `Choose ${c.photo?.title || "photo " + (have + i + 1)}`);
        button.setAttribute("aria-pressed", String(c.src === selectedPhoto?.src));
      }
      thumbs.appendChild(button);
    });
    for (let i = 0; i < waiting; i++) {
      const w = document.createElement("span");
      w.className = "wait";
      w.style.animationDelay = i * 90 + "ms";
      thumbs.appendChild(w);
    }
  }

  // ---------- NASA and Zen pictures (from Pale Blue · Web) ----------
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
   *  magenta (the same rule as Pale Blue's Zen mode). */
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
      // The Image Library keeps several sizes; the smaller ones load much
      // faster, and the original can be enormous, so it's never used.
      if (p.kind === "library") {
        list.push(p.raw.replace(/~(large|orig)\.jpg$/, "~medium.jpg"), p.raw.replace(/~(large|orig)\.jpg$/, "~small.jpg"));
        if (!/~orig\.jpg$/.test(p.raw)) list.push(p.raw);
        return [...new Set(list)].filter(isNASA);
      }
      list.push(p.raw);
      return [...new Set(list)].filter(isNASA);
    }
    // Unsplash crops a square for us at about card size.
    const sep = p.raw.includes("?") ? "&" : "?";
    return [`${p.raw}${sep}w=480&h=480&fit=crop&crop=entropy&q=75&auto=format`];
  }

  /** Only pictures whose files and links are where they should be. */
  function checkPhoto(p, cat) {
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
      about: nasa ? str(p.about) : "", wiki: nasa ? str(p.wiki) : "",
      location: checkLocation(p.location), cat,
    };
  }

  function checkLocation(l) {
    if (!l || typeof l.name !== "string" || !l.name.trim()) return null;
    const coords = typeof l.lat === "number" && typeof l.lng === "number";
    return coords ? { name: l.name.trim(), lat: l.lat, lng: l.lng } : { name: l.name.trim() };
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
    const categories = Array.isArray(cat.categories) ? cat.categories : [];
    for (const [slug, photos] of Object.entries(cat.photos || {})) {
      if (!def.pick(slug) || !Array.isArray(photos)) continue;
      const info = categories.find((c) => c && c.slug === slug) || { slug };
      for (const raw of photos) {
        const p = checkPhoto(raw, info);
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
    const tried = new Set();

    // Adds up to `want` pictures from `list` to the set. Each joins as soon
    // as it arrives; spares still on their way are ignored.
    async function fill(list, want) {
      let got = 0;
      let next = 0;
      list = list.filter((p) => !tried.has(p.id));
      while (got < want && chosen.length < MAX_PHOTOS && next < list.length && next < 60) {
        const batch = list.slice(next, next + want - got + 2);
        next += batch.length;
        batch.forEach((p) => tried.add(p.id));
        await new Promise((resolve) => {
          let left = batch.length;
          batch.forEach((p) => loadImage(cardImages(p))
            .then((src) => {
              if (got < want && chosen.length < MAX_PHOTOS) { got++; chosen.push({ src, photo: p }); onPicture(chosen); }
            }, () => {})
            .then(() => { left--; if (!left || got >= want) resolve(); }));
        });
      }
    }

    const groups = SOURCES[name].groups;
    if (groups) {
      // An equal share from each group, loaded side by side.
      const share = Math.floor(MAX_PHOTOS / groups.length);
      await Promise.all(groups.map((g) => fill(order.filter(g), share)));
    }
    // Then whatever's still missing (say, a group's site was down) from any.
    await fill(order, MAX_PHOTOS - chosen.length);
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
      entry.promise = loadSet(name, (chosen) => { entry.loaded = chosen.slice(); showProgress(); });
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
    document.body.dataset.mode = mode;
    document.querySelectorAll("#puzzleType button").forEach((b) => {
      b.classList.toggle("selected", b.dataset.mode === mode);
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    });
    $("selectedInfo").hidden = mode !== "slide" || !selectedPhoto;
    sourceButtons.forEach((b) => b.classList.toggle("selected", b.dataset.source === source));
    pickLabel.hidden = !mine;
    document.body.dataset.source = source;
    privacy.textContent = mine
      ? "🔒 Your photos stay on this device. Nothing is uploaded."
      : "🌐 Pictures load from Unsplash and NASA, with credit to each photographer. Your own photos stay on this device.";

    let n, status;
    if (mine) {
      n = myPhotos.length;
      showThumbs(myPhotos.map((p) => ({ src: p.src, large: p.large, mine: p.info || {} })));
      pickText.textContent = n ? "Pick different photos" : "Pick photos";
      status = n === 0 ? (mode === "slide" ? "Pick 1 to 12 photos, then choose one for your puzzle." : "Pick 6 to 12 photos to get started.") : `${n} photo${n === 1 ? "" : "s"} ready`;
      if (n) {
        // Say how many told us when and where, so it's clear what to expect.
        const dated = myPhotos.filter((p) => photoDay(p.info)).length;
        const placed = myPhotos.filter((p) => p.info?.lat != null).length;
        if (myPhotos.every((p) => p.info === undefined)) status += ". Pick them again to see when and where they were taken.";
        else if (!dated && !placed) status += ". They don't say when or where they were taken: tap one to see why.";
        else status += ` · ${dated ? `${dated} with dates` : "no dates"} · ${placed ? `${placed} with places` : "no places"}`;
      }
    } else {
      const entry = prepare(source);
      const def = SOURCES[source];
      if (entry.done) {
        n = MAX_PHOTOS;
        entry.promise.then((set) => {
          if (prepared[source] !== entry) return;
          showThumbs(set);
          if (mode === "slide") playBtn.disabled = !selectedPhoto;
        });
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
    diffButtons.forEach((b, i) => {
      b.disabled = mode === "match" && n >= MIN_PHOTOS && Number(b.dataset.pairs) > n;
      b.querySelector("small").textContent = mode === "slide" ? `${i + 3} × ${i + 3}` : `${b.dataset.pairs} pairs`;
    });
    if (mode === "match" && n >= MIN_PHOTOS && pairs > n) {
      pairs = [...diffButtons].map((b) => Number(b.dataset.pairs)).filter((p) => p <= n).pop();
    }
    diffButtons.forEach((b) => b.classList.toggle("selected", Number(b.dataset.pairs) === pairs));
    diffButtons.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.pairs) === pairs)));
    sourceButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.source === source)));
    playBtn.disabled = mode === "slide" ? !n || !selectedPhoto : n < MIN_PHOTOS;
    playBtn.textContent = mode === "slide" ? "Let’s slide!" : "Play!";
  }

  document.querySelectorAll("#puzzleType button").forEach((b) => b.addEventListener("click", () => {
    mode = b.dataset.mode;
    safeSet("pm-mode", mode);
    refreshStart();
  }));

  sourceButtons.forEach((b) =>
    b.addEventListener("click", () => {
      source = b.dataset.source;
      safeSet("pm-source", source);
      if (prepared[source]?.failed) delete prepared[source]; // try again
      refreshStart();
    })
  );

  pickLabel.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); filePicker.click(); }
  });

  filePicker.addEventListener("change", async () => {
    let files = [...filePicker.files].filter((f) => f.type.startsWith("image/") || f.type === "");
    filePicker.value = "";
    if (!files.length) return;

    if (files.length < (mode === "slide" ? 1 : MIN_PHOTOS)) {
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
      // Each photo's date and place are read before it's shrunk.
      const results = await Promise.allSettled(files.map(async (f) => {
        const [{ blob, large }, info] = await Promise.all([makeCopies(f), readPhotoInfo(f).catch(() => null).then((info) => withFileDate(info, f))]);
        return blob && { blob, large, info };
      }));
      const items = results.filter((r) => r.status === "fulfilled" && r.value).map((r) => r.value);
      if (items.length < (mode === "slide" ? 1 : MIN_PHOTOS)) {
        refreshStart(`Only ${items.length} of those photos could be opened. Please try others.`, true);
        return;
      }
      // Short of space? The finale can do without its larger copies.
      await savePhotos(items).catch(() => savePhotos(items.map(({ blob, info }) => ({ blob, info })))).catch(() => {
        note = "Couldn't save photos on this device, but you can still play now.";
      });
      setPhotos(items);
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

  function startTimer(elapsed = 0) {
    startTime = Date.now() - elapsed;
    timerId = setInterval(() => { timeEl.textContent = fmt(Date.now() - startTime); }, 250);
  }
  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
  }

  /** `n` pictures from the set, in a random mix. With groups (NASA: its own
   *  sites and Unsplash), each group gets an equal share where it can. */
  function pickCards(set, n, groups) {
    const mixed = shuffle([...set]);
    if (!groups) return mixed.slice(0, n);
    const share = Math.floor(n / groups.length);
    const picked = groups.flatMap((g) => mixed.filter((c) => g(c.photo)).slice(0, share));
    const rest = mixed.filter((c) => !picked.includes(c));
    return shuffle([...picked, ...rest.slice(0, n - picked.length)]);
  }

  /** Sliding reuses the selected photo; matching deals a fresh photo set. */
  async function newGame() {
    if (dealing) return;
    stopTimer();
    cancelFinale();
    win.hidden = true;
    gameScreen.inert = false;
    $("slideTools").hidden = mode !== "slide";
    board.classList.toggle("sliding-board", mode === "slide");
    $("slideReference").hidden = true;
    $("slidePreview").setAttribute("aria-pressed", "false");
    $("slidePreview").textContent = "Show picture";
    if (mode === "slide") {
      if (!selectedPhoto) { show(startScreen); refreshStart(); return; }
      gameSource = source;
      cards = [selectedPhoto];
      dealSliding();
      return;
    }
    if (source === "mine") {
      gameSource = "mine";
      // Choose a fresh random set of photos each game when there are spares.
      cards = shuffle(myPhotos.map((p) => ({ src: p.src, large: p.large, mine: p.info || {} }))).slice(0, pairs);
      deal();
      return;
    }
    dealing = true;
    const name = source;
    if (!prepared[name]?.done) setLoading(MESSAGES[name].first, name);
    try {
      const set = await takeSet(name);
      gameSource = name;
      cards = pickCards(set, pairs, SOURCES[name].groups);
      deal();
      prepare(name); // the next game's set, in the background
    } catch {
      endReview();
      show(startScreen);
      refreshStart();
    } finally {
      dealing = false;
      setLoading(null);
    }
  }

  function deal() {
    endReview();
    first = second = null;
    lock = false;
    moves = matched = 0;
    startTime = 0;
    movesEl.textContent = "0";
    timeEl.textContent = "0:00";
    showCredit(null);
    board.dataset.source = gameSource;

    boardWrap.style.removeProperty("--slide-min");
    board.style.width = board.style.height = "";
    board.removeAttribute("aria-label");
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

  // ---------- Sliding puzzle: same photos, clock and finale ----------
  function dealSliding() {
    sliding = new SlidingPuzzle([3, 4, 5][[6, 8, 12].indexOf(pairs)]).scramble();
    slideComplete = false;
    moves = 0;
    startTime = 0;
    movesEl.textContent = "0";
    timeEl.textContent = "0:00";
    $("slideStatus").textContent = "Puzzle scrambled. Tap a tile beside the gap.";
    $("slideReference").src = cards[0].src;
    showCredit(cards[0].photo);
    board.replaceChildren();
    board.setAttribute("aria-label", "Sliding puzzle");
    for (let tile = 0; tile < sliding.tiles.length; tile++) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "slide-tile";
      button.dataset.tile = tile;
      button.dataset.id = 0;
      button.style.backgroundImage = `url("${cards[0].src}")`;
      button.style.backgroundSize = `${sliding.size * 100}% ${sliding.size * 100}%`;
      button.style.backgroundPosition = `${tile % sliding.size * 100 / (sliding.size - 1)}% ${Math.floor(tile / sliding.size) * 100 / (sliding.size - 1)}%`;
      const number = document.createElement("span");
      number.textContent = tile + 1;
      button.append(number);
      button.addEventListener("click", () => moveSliding(sliding.tiles.indexOf(tile)));
      board.append(button);
    }
    renderSliding();
    layoutSliding();
    board.querySelector('[aria-disabled="false"]').focus({ preventScroll: true });
  }

  function layoutSliding() {
    const size = Math.floor(Math.max(44, Math.min(140, (boardWrap.clientWidth - 32) / sliding.size,
      (boardWrap.clientHeight - 24) / sliding.size)));
    boardWrap.style.setProperty("--slide-min", sliding.size * 44 + 24 + "px");
    board.style.width = board.style.height = size * sliding.size + "px";
    board.style.setProperty("--slide-cell", size + "px");
    board.style.gridTemplateColumns = "";
  }

  function renderSliding() {
    const n = sliding.size;
    [...board.children].forEach((button, tile) => {
      const index = sliding.tiles.indexOf(tile);
      const blank = tile === n * n - 1;
      button.style.transform = `translate(${index % n * 100}%, ${Math.floor(index / n) * 100}%)`;
      button.classList.toggle("blank", blank && !slideComplete);
      button.tabIndex = blank ? -1 : 0;
      button.setAttribute("aria-hidden", String(blank && !slideComplete));
      button.setAttribute("aria-disabled", String(slideComplete || !sliding.canMove(index)));
      button.setAttribute("aria-label", `Tile ${tile + 1}, row ${Math.floor(index / n) + 1}, column ${index % n + 1}${!slideComplete && sliding.canMove(index) ? ", slide into gap" : ""}`);
    });
    $("slideUndo").disabled = slideComplete || !sliding.history.length;
    movesEl.textContent = moves;
  }

  function moveSliding(index) {
    if (slideComplete || !sliding.move(index)) return;
    if (!timerId) startTimer();
    moves++;
    slideComplete = sliding.solved;
    renderSliding();
    const b = sliding.blank;
    $("slideStatus").textContent = slideComplete ? "Picture complete!" :
      `Move ${moves}. Gap at row ${Math.floor(b / sliding.size) + 1}, column ${b % sliding.size + 1}.`;
    if (slideComplete) finish(board.querySelector(`[data-tile="${sliding.tiles.length - 1}"]`));
  }

  $("slideUndo").addEventListener("click", () => {
    if (slideComplete || !sliding?.undo()) return;
    moves++;
    renderSliding();
    $("slideStatus").textContent = `Move undone. ${moves} moves used.`;
  });
  $("slidePreview").addEventListener("click", () => {
    const on = $("slideReference").hidden;
    $("slideReference").hidden = !on;
    $("slidePreview").setAttribute("aria-pressed", String(on));
    $("slidePreview").textContent = on ? "Hide picture" : "Show picture";
    layoutSliding();
  });
  $("slideNumbers").addEventListener("click", () => {
    const off = board.classList.toggle("hide-numbers");
    $("slideNumbers").setAttribute("aria-pressed", String(!off));
  });
  board.addEventListener("keydown", (e) => {
    if (mode !== "slide" || !sliding || slideComplete) return;
    const steps = { ArrowUp: sliding.size, ArrowDown: -sliding.size, ArrowLeft: 1, ArrowRight: -1 };
    if (!(e.key in steps)) return;
    e.preventDefault();
    // Arrow keys describe the direction the piece slides, toward the gap.
    const index = sliding.blank + steps[e.key];
    const tile = sliding.tiles[index];
    moveSliding(index);
    if (tile != null && !slideComplete) board.querySelector(`[data-tile="${tile}"]`).focus({ preventScroll: true });
  });

  function flip(card) {
    if (reviewing) { if (card.classList.contains("matched")) openSpot(card, cards[Number(card.dataset.id)]); return; }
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
      if (matched === pairs - 1) readyFinale(); // only one pair left: we know which it'll be
      if (matched === pairs) finish(card);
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

  function finish(lastTile) {
    const elapsed = Date.now() - startTime;
    stopTimer();
    timeEl.textContent = fmt(elapsed);
    $("winMoves").textContent = moves;
    $("winTime").textContent = fmt(elapsed);

    // Best scores are kept for each level, and separately for NASA and Zen.
    const key = (mode === "slide" ? "pm-slide-best-" : "pm-best-") + (gameSource === "mine" ? "" : gameSource + "-") + pairs;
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

    // After the game, the tiles can be flipped for their credits.
    $("reviewBtn").textContent = gameSource !== "mine" ? "🔍 See who took them"
      : "🔍 When and where?";

    if (mode === "slide") {
      finaleBig = { id: 0, promise: loadImage(finaleImages(cards[0])).catch(() => null) };
    }
    openFinale(lastTile);
  }

  function showWin() {
    win.hidden = false;
    gameScreen.inert = true;
    launchConfetti();
    $("againBtn").focus({ preventScroll: true });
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
    if (mode === "slide" && sliding) { layoutSliding(); return; }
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

  // ---------- The finale: the last match opens into one photo and its story ----------
  // The photo opens out from its tile to fill the screen and drifts slowly,
  // then its words fade in. The score waits until you're ready for it.
  const finale = $("finale");
  const finaleScene = $("finaleScene");
  const finaleWords = $("finaleWords");
  const finaleText = $("finaleText");
  const FINALE_PAUSE = 700;    // ms to enjoy the match before the photo opens
  const FINALE_PATIENCE = 1500; // ms more to wait for the large copy
  const FINALE_OPEN = 1500;    // ms for the photo to open out
  let finaleRun = 0;           // goes up to call off a finale on its way
  let finaleBig = null;        // { id, promise } for the last pair's large copy
  let finaleTimer = null;

  // A quiet line for Zen photos, which come without a story of their own.
  const ZEN_LINES = {
    "zen-calm-lake": "Still water. Take one slow breath with it.",
    "zen-misty-forest": "Somewhere in here, it's very quiet.",
    "zen-ocean-shore": "In with the wave. Out with the wave.",
    "zen-waterfall": "Let the water do all the rushing.",
    "zen-green-meadow": "Nowhere to be. Just grass and sky.",
    "zen-mountain-valley": "Take in the long view.",
  };

  /** The files to try for a full screen, best first. */
  function finaleImages(c) {
    if (!c.photo) return c.large ? [c.large] : [];
    const p = c.photo;
    if (p.source !== "nasa") {
      const need = Math.max(innerWidth, innerHeight) * (window.devicePixelRatio || 1);
      const size = Math.min(2400, Math.ceil(need / 400) * 400);
      const sep = p.raw.includes("?") ? "&" : "?";
      return [`${p.raw}${sep}w=${size}&h=${size}&fit=max&q=80&auto=format`];
    }
    // As on the cards, the enormous originals are never used.
    if (p.kind === "library") {
      return ["large", "medium"].map((s) => p.raw.replace(/~(large|orig)\.jpg$/, `~${s}.jpg`))
        .filter((u) => isNASA(u) && !/~orig\.jpg$/.test(u));
    }
    return (p.kind === "apod" && p.fallback ? [p.fallback] : [p.raw]).filter(isNASA);
  }

  /** Starts loading the last pair's large copy while it's still face down. */
  function readyFinale() {
    const tile = board.querySelector(".card:not(.matched)");
    const id = Number(tile.dataset.id);
    finaleBig = { id, promise: loadImage(finaleImages(cards[id])).catch(() => null) };
  }

  function cancelFinale() {
    finaleRun++;
    clearTimeout(finaleTimer);
    finale.hidden = true;
    finaleScene.replaceChildren();
    gameScreen.inert = false;
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function openFinale(tile) {
    const run = ++finaleRun;
    const c = cards[Number(tile.dataset.id)];
    const big = finaleBig.promise;
    await wait(FINALE_PAUSE);
    const url = await Promise.race([big, wait(FINALE_PATIENCE)]);
    if (run !== finaleRun) return;

    renderFinale(c);
    finaleWords.classList.remove("shown");
    finale.hidden = false;
    gameScreen.inert = true;
    const calm = reduceMotion();
    // Open out from the tile that was just matched.
    const t = tile.getBoundingClientRect();
    const inset = [t.top, innerWidth - t.right, innerHeight - t.bottom, t.left].map((n) => `${Math.max(0, n)}px`).join(" ");
    const open = calm
      ? finaleScene.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: "backwards" })
      : finaleScene.animate([
        { clipPath: `inset(${inset} round 18px)`, opacity: 0 },
        { clipPath: `inset(${inset} round 18px)`, opacity: 1, offset: 0.16 },
        { clipPath: "inset(0px 0px 0px 0px round 0px)", opacity: 1 },
      ], { duration: FINALE_OPEN, easing: "cubic-bezier(.6,0,.2,1)", fill: "backwards" });
    await addFinalePhoto(c, url || c.src, run);
    if (run !== finaleRun) return;
    // Still on its way? Fade the large copy in over the small one when it comes.
    if (!url) big.then((late) => { if (late && run === finaleRun) addFinalePhoto(c, late, run); });
    await open.finished.catch(() => {});
    finaleTimer = setTimeout(() => showFinaleWords(true), calm ? 0 : 500);
  }

  /** Puts the photo on the screen, over a blurred copy of itself. */
  async function addFinalePhoto(c, url, run) {
    const [back, img] = ["finale-back", "finale-photo"].map((cls) => {
      const el = document.createElement("img");
      el.className = cls;
      el.referrerPolicy = "no-referrer";
      el.alt = "";
      return el;
    });
    img.alt = c.photo ? c.photo.title : "Your photo";
    if (c.photo?.kind === "epic") img.dataset.whole = "1"; // never crop the whole Earth
    back.src = c.src;
    img.src = url;
    if (c.photo?.kind === "epic") back.style.visibility = "hidden"; // black space around it
    await img.decode().catch(() => {});
    if (run !== finaleRun) return;
    const before = [...finaleScene.children];
    finaleScene.append(back, img);
    driftFinale(img);
    if (before.length) {
      const fades = [back, img].map((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900 }));
      await fades[0].finished.catch(() => {});
      before.forEach((el) => el.remove());
    }
  }

  /** Sizes the photo to fill the screen and sets it drifting. A photo wider
   *  than the screen opens on its middle, pans to each side, then settles back. One
   *  that would lose too much, or look blurry, is shown whole instead. */
  function driftFinale(img) {
    const W = finaleScene.clientWidth, H = finaleScene.clientHeight;
    const w = img.naturalWidth || 1, h = img.naturalHeight || 1;
    const fill = Math.max(W / w, H / h);
    const tall = H / (h * fill);  // how much of the height would show
    const whole = tall < 0.65 || fill > 2 || !!img.dataset.whole;
    const k = whole ? Math.min(W / w, H / h) : fill;
    const iw = w * k, ih = h * k;
    Object.assign(img.style, {
      width: `${iw}px`, height: `${ih}px`, left: `${(W - iw) / 2}px`, top: `${(H - ih) * (whole && H > W ? 0.15 : 0.5)}px`, // whole photos sit above the words
    });
    img.classList.toggle("whole", whole);
    img.getAnimations().filter((a) => a.id === "drift").forEach((a) => a.cancel());
    if (reduceMotion()) return;
    const x = Math.max(0, iw - W) * 0.46, y = Math.max(0, ih - H) * 0.46;
    const pans = Math.max(x, y) > 40;
    const frames = pans
      ? [{ transform: "none" }, { transform: `translate(${x}px, ${y}px)`, offset: 0.28 }, { transform: `translate(${-x}px, ${-y}px)`, offset: 0.76 }, { transform: "none" }]
      : whole ? [{ transform: "scale(.95)" }, { transform: "none" }]
        : [{ transform: "none" }, { transform: "scale(1.09)" }];
    img.animate(frames, { id: "drift", duration: pans ? 40000 : 20000, easing: "ease-in-out", fill: "both" });
  }

  /** The words: what it is, a headline, its story, and who to thank. */
  function renderFinale(c) {
    finaleText.replaceChildren();
    const add = (tag, cls, ...content) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      el.append(...content);
      finaleText.appendChild(el);
      return el;
    };
    const headline = (text) => { add("h2", "", text).id = "finaleTitle"; };

    if (c.photo) {
      const p = c.photo;
      const nasa = p.source === "nasa";
      const zen = p.cat?.slug?.startsWith("zen-");
      add("div", "kicker", zen ? `🌿 ${p.cat.title || "Zen"}` : "🚀 NASA");
      const story = zen ? ZEN_LINES[p.cat.slug] : p.about;
      // Unsplash titles only describe the picture ("Green trees near water"),
      // so a Zen photo leads with its place or its quiet line instead.
      const head = (zen && (p.location?.name || story)) || p.title;
      headline(head);
      if (story && story !== head) add("p", "story", story);
      if (p.location && !zen) add("p", "", "📍 ", link(p.location.name, mapsURL(p.location)));
      if (nasa) add("p", "byline", `Image: ${p.name} · `, link(p.via, p.page));
      else add("p", "byline", "Photo by ", link(p.name, withUTM(p.profile)), " on ", link("Unsplash", withUTM(p.page)));
      return;
    }

    const info = c.mine;
    add("div", "kicker", "🖼️ Your photo");
    const stamp = info.taken || info.fileDate;
    if (stamp) {
      const when = takenDate(stamp);
      const date = when.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      const ago = howLongAgo(when);
      headline(ago ? ago[0].toUpperCase() + ago.slice(1) : date);
      if (ago) add("p", "story", info.taken ? date : `${date} (the file's date)`);
    } else {
      headline("Remember this one?");
    }
    if (info.lat == null) return;

    // A name found before shows straight away. Otherwise it's looked up only
    // when asked for, since that sends the spot's position to OpenStreetMap.
    const row = add("p", "place");
    const named = (place) => {
      row.replaceChildren("📍 ", link(place ? place.name : "See where it was taken", placeURL(info.lat, info.lng, place?.name)));
      if (place?.address) row.append(` · ${place.address}`);
      if (place) add("p", "byline", "Place name © ", link("OpenStreetMap", "https://www.openstreetmap.org/copyright"));
    };
    const known = cachedPlaces()[placeKey(info.lat, info.lng)];
    if (known) return named(known);
    const ask = document.createElement("button");
    ask.type = "button";
    ask.className = "finale-look";
    ask.textContent = "📍 Where was this?";
    ask.addEventListener("click", () => {
      const run = finaleRun;
      ask.disabled = true;
      ask.textContent = "📍 Finding the place…";
      const found = (place) => {
        if (run !== finaleRun) return;
        named(place);
        row.querySelector("a").focus({ preventScroll: true });
      };
      placeName(info.lat, info.lng).then(found, () => found(null));
    });
    row.appendChild(ask);
  }

  function showFinaleWords(on) {
    clearTimeout(finaleTimer);
    finaleWords.classList.toggle("shown", on);
    if (on) $("finaleNext").focus({ preventScroll: true });
  }

  /** Fades the photo away to the score. */
  function closeFinale() {
    if (finale.hidden) return;
    const run = ++finaleRun;
    clearTimeout(finaleTimer);
    showWin();
    finale.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduceMotion() ? 0 : 500, easing: "ease-in" })
      .finished.catch(() => {}).then(() => { if (run === finaleRun) cancelFinale(); });
  }

  $("finaleNext").addEventListener("click", closeFinale);
  $("finaleLook").addEventListener("click", () => showFinaleWords(false));
  finale.addEventListener("click", (e) => {
    // A tap on the photo hides the words, or brings them back.
    if (e.target.closest("a, button, .finale-text")) return;
    showFinaleWords(!finaleWords.classList.contains("shown"));
  });
  document.addEventListener("keydown", (e) => {
    if (finale.hidden) return;
    if (e.key === "Escape") closeFinale();
    else if (!finaleWords.classList.contains("shown")) { e.preventDefault(); showFinaleWords(true); }
  });

  // ---------- After the game: flip the tiles for their credits ----------
  // Inspired by Pale Blue's credit: what it is, who took it, where, and
  // links to the photo, the photographer and more like it.
  const spot = $("spot");
  const spotCard = $("spotCard");
  const spotInfo = $("spotInfo");
  const reviewBar = $("reviewBar");
  let reviewing = false;
  let spotTile = null;         // the board tile that's lifted out
  let pausedAt = null;         // ms played when the card opened mid-game: reading doesn't count
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function startReview() {
    win.hidden = true;
    gameScreen.inert = false;
    if (mode === "slide") { openSpot($("slideAbout"), cards[0]); return; }
    reviewing = true;
    document.body.classList.add("review");
    creditEl.hidden = true;
    reviewBar.hidden = false;
    $("reviewHint").textContent = gameSource === "mine" ? ownPhotoHint()
      : "👆 Tap a photo to flip it and see who took it";
    layoutBoard(); // the line under the board takes a little room
  }

  function endReview() {
    closeSpot(true);
    reviewing = false;
    document.body.classList.remove("review");
    creditEl.hidden = false;
    reviewBar.hidden = true;
    layoutBoard();
  }

  function mapsURL(l) {
    const q = l.lat != null ? `${l.lat.toFixed(6)},${l.lng.toFixed(6)}` : l.name;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }

  /** The back of a lifted tile: a credit like Pale Blue's own. */
  function renderInfo(p) {
    spotInfo.replaceChildren();
    const add = (tag, cls, ...content) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      el.append(...content);
      spotInfo.appendChild(el);
      return el;
    };
    const nasa = p.source === "nasa";
    const cat = p.cat || {};
    const kicker = nasa ? "🚀 NASA"
      : cat.user ? `🚀 ${cat.user.toUpperCase()} on Unsplash`
      : cat.slug?.startsWith("zen-") ? `🌿 Zen · ${cat.title || "Calm"}` : "📷 Unsplash";
    add("div", "kicker", kicker);
    add("h3", "", p.title);
    if (nasa) add("p", "byline", `Image: ${p.name} · `, link(p.via, p.profile));
    else add("p", "byline", "Photo by ", link(p.name, withUTM(p.profile)), " on ", link("Unsplash", withUTM(p.page)));
    if (p.about) add("p", "about", p.about);
    if (p.location) {
      const a = link(p.location.name, mapsURL(p.location));
      a.className = "place";
      a.title = "Open in Google Maps";
      a.prepend("📍 ");
      spotInfo.appendChild(a);
    }

    const pills = nasa ? [
      ["This image at NASA", p.page],
      [`More from ${p.via}`, p.profile],
      ...(p.wiki ? [["Learn more on Wikipedia", `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(p.wiki)}`]] : []),
      ...(p.profile !== "https://images.nasa.gov/" ? [["More NASA images", "https://images.nasa.gov/"]] : []),
    ] : [
      ["This photo & related images", withUTM(p.page)],
      [`More by ${p.name}`, withUTM(p.profile)],
      ...(cat.user ? [[`More from ${cat.user.toUpperCase()} on Unsplash`, withUTM(`https://unsplash.com/@${cat.user}`)]]
        : cat.query ? [[`More ${(cat.title || cat.query).toLowerCase()} photos`,
          withUTM(`https://unsplash.com/s/photos/${encodeURIComponent(cat.query.split(/\s+/).join("-"))}`)]] : []),
    ];
    const nav = add("nav", "pills");
    for (const [text, url] of pills) {
      const a = link(text, url);
      a.className = "pill-link";
      nav.appendChild(a);
    }
    add("button", "flip-hint", "↺ Tap to see the photo").type = "button";
  }

  /** A larger Unsplash copy for the lifted tile, the whole photo rather than
   *  the square crop on the cards (shown once it arrives). */
  function largerImage(p) {
    if (!p || p.source === "nasa") return null;
    const sep = p.raw.includes("?") ? "&" : "?";
    return `${p.raw}${sep}w=1200&h=1200&fit=max&q=80&auto=format`;
  }

  /** Where the card starts (and ends): centred on the tile, the tile's size. */
  function fromTile(from, to) {
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${Math.max(from.width / to.width, from.height / to.height)})`;
  }

  function ownPhotoHint() {
    return "👆 Tap a photo to see when and where it was taken";
  }

  /** The back of one of your own photos: when, where, and others from that day. */
  function renderMine(c) {
    spotInfo.replaceChildren();
    const add = (tag, cls, ...content) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      el.append(...content);
      spotInfo.appendChild(el);
      return el;
    };
    const info = c.mine;
    add("div", "kicker", "🖼️ Your photo");
    const saved = myPhotos.find((p) => p.src === c.src);
    if (!hasDetails(info)) {
      // Nothing to show: say why, and how to get the details.
      add("h3", "", "When and where?");
      if (saved && saved.info === undefined) {
        add("p", "about", "This photo was saved before Photo Match could read dates and places. Tap 🖼️ Pick different photos and choose your photos again to see them.");
      } else {
        add("p", "about", "This photo didn't come with a date or place, so there's nothing to show.");
        add("p", "about", "On iPhone and iPad, photos chosen from the Photo Library often arrive without them. To keep them: in Photos, share the photos and choose Save to Files, then here tap 🖼️ Pick different photos, Choose File (or Browse), and pick them from Files. Photos taken with Location Services off for the Camera won't have a place.");
      }
      add("button", "flip-hint", "↺ Tap to see the photo").type = "button";
      return;
    }
    const stamp = info.taken || info.fileDate;
    if (stamp) {
      const when = takenDate(stamp);
      add("h3", "", when.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }));
      add("p", "byline", [when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }), howLongAgo(when)].filter(Boolean).join(" · "));
      if (!info.taken) add("p", "about", "The file's date: the photo itself doesn't say when it was taken.");
    } else {
      add("h3", "", "Your photo");
      add("p", "about", "It doesn't say when it was taken.");
    }
    if (info.lat != null) {
      // A map link, then the place's name and address once they're found.
      const a = link("Finding the place…", placeURL(info.lat, info.lng));
      a.className = "place";
      a.title = "Open in Maps";
      a.prepend("📍 ");
      spotInfo.appendChild(a);
      const address = add("p", "about address", "");
      const showPlace = (place) => {
        if (spotShowing !== c) return; // the card has moved on
        if (place) {
          a.lastChild.textContent = place.name;
          a.href = placeURL(info.lat, info.lng, place.name);
          address.textContent = place.address;
          const credit = document.createElement("p");
          credit.className = "about osm";
          credit.append("Place names © ", link("OpenStreetMap", "https://www.openstreetmap.org/copyright"));
          address.after(credit);
        } else {
          // No name for it (or no connection): the map link and the coordinates.
          a.lastChild.textContent = "See where it was taken";
          const ns = `${Math.abs(info.lat).toFixed(3)}° ${info.lat >= 0 ? "N" : "S"}`;
          const ew = `${Math.abs(info.lng).toFixed(3)}° ${info.lng >= 0 ? "E" : "W"}`;
          address.textContent = `${ns}, ${ew}`;
        }
      };
      placeName(info.lat, info.lng).then(showPlace, () => showPlace(null));
    } else {
      add("p", "about", "It doesn't say where (phones often leave that out).");
    }

    // Taken the same day: your other photos from that day, to tap through.
    const day = photoDay(info);
    const same = day ? myPhotos.filter((p) => p.src !== c.src && photoDay(p.info) === day) : [];
    if (same.length) {
      add("h4", "same-day-title", `Taken the same day (${same.length} more)`);
      const row = add("div", "same-day");
      for (const p of same) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "same-day-photo";
        b.setAttribute("aria-label", "Show this photo from the same day");
        const im = document.createElement("img");
        im.src = p.src;
        im.alt = "";
        b.appendChild(im);
        b.addEventListener("click", () => {
          fillSpot({ src: p.src, mine: p.info || {} });
          spotCard.classList.remove("flipped"); // show the photo; tap it for its details
        });
        row.appendChild(b);
      }
    }
    add("button", "flip-hint", "↺ Tap to see the photo").type = "button";
  }

  let spotShowing = null;      // the picture on the lifted card

  /** Puts a picture, and its credits or details, on the lifted card. */
  function fillSpot(c) {
    spotShowing = c;
    const img = $("spotImg");
    const bg = $("spotBg");
    img.src = bg.src = c.src;
    img.alt = c.photo ? c.photo.title : "Your photo";
    const bigger = largerImage(c.photo);
    if (bigger) {
      const pre = new Image();
      pre.referrerPolicy = "no-referrer";
      pre.onload = () => { if (spotShowing === c) img.src = bg.src = bigger; };
      pre.src = bigger;
    }
    const details = !!(c.photo || c.mine);
    spotCard.classList.toggle("has-info", details);
    if (c.photo) renderInfo(c.photo);
    else if (details) renderMine(c);
    else spotInfo.replaceChildren();
    spotInfo.scrollTop = 0;
    return details;
  }

  /** Lifts a tile off the board, enlarges it, and flips it to its credits. */
  function openSpot(tile, c) {
    if (spotTile || !c) return;
    if (timerId) { pausedAt = Date.now() - startTime; stopTimer(); }
    spotCard.classList.remove("flipped");
    const details = fillSpot(c);

    spot.hidden = false;
    startScreen.inert = gameScreen.inert = true;
    spotTile = tile;
    const from = tile.getBoundingClientRect();
    const to = spotCard.getBoundingClientRect();
    tile.style.visibility = "hidden";
    const grow = spotCard.animate([
      { transform: fromTile(from, to) },
      { transform: "none" },
    ], { duration: reduceMotion() ? 0 : 420, easing: "cubic-bezier(.2,.9,.3,1.1)" });
    spot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduceMotion() ? 0 : 300 });
    // Then turn it over, as if flipping the tile.
    grow.finished.then(() => {
      if (spotTile === tile && details) setTimeout(() => { if (spotTile === tile) spotCard.classList.add("flipped"); }, 150);
    });
    $("spotClose").focus({ preventScroll: true });
  }

  // Before the game, the thumbnails work the same way.
  thumbs.addEventListener("click", (e) => {
    const thumb = e.target.closest(".thumb");
    if (!thumb) return;
    if (mode === "slide") {
      const photo = thumbItems[Number(thumb.dataset.i)];
      if (photo.src === selectedPhoto?.src) { openSpot(thumb, photo); return; }
      selectedPhoto = photo;
      thumbs.querySelectorAll(".thumb").forEach((b) => b.setAttribute("aria-pressed", String(b === thumb)));
      refreshStart();
    } else openSpot(thumb, thumbItems[Number(thumb.dataset.i)]);
  });

  $("selectedInfo").addEventListener("click", () => openSpot($("selectedInfo"), selectedPhoto));
  // During a sliding puzzle and once it's solved. The reference picture opens it too.
  ["slideAbout", "slideReference"].forEach((id) => $(id).addEventListener("click", () => openSpot($(id), cards[0])));

  /** Turns the card back to its photo and puts it back where it came from. */
  async function closeSpot(now = false) {
    const tile = spotTile;
    if (!tile) return;
    spotTile = null;
    let anims = [];
    const done = () => {
      spot.hidden = true;
      startScreen.inert = false;
      gameScreen.inert = !win.hidden || !finale.hidden;
      spotCard.classList.remove("flipped");
      tile.style.visibility = "";
      if (pausedAt != null) startTimer(pausedAt);
      pausedAt = null;
      // Clear the closing fade and shrink, or they'd keep the next card
      // invisible (they hold their last frame until cancelled).
      anims.forEach((a) => a.cancel());
      if (!now && tile.isConnected) tile.focus({ preventScroll: true });
    };
    if (now || reduceMotion() || !tile.isConnected) return done();
    const flipped = spotCard.classList.contains("flipped");
    spotCard.classList.remove("flipped");
    if (flipped) await new Promise((r) => setTimeout(r, 450));
    const from = tile.getBoundingClientRect();
    const to = spotCard.getBoundingClientRect();
    const shrink = spotCard.animate([
      { transform: "none" },
      { transform: fromTile(from, to) },
    ], { duration: 320, easing: "ease-in", fill: "forwards" });
    anims = [shrink, spot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: "forwards" })];
    await shrink.finished.catch(() => {});
    done();
  }

  spotCard.addEventListener("click", (e) => {
    if (e.target.closest("a, .same-day-photo")) return; // links open in a new tab; photos swap
    if (spotCard.classList.contains("has-info")) spotCard.classList.toggle("flipped");
  });
  spot.addEventListener("click", (e) => { if (e.target === spot) closeSpot(); });
  $("spotClose").addEventListener("click", () => closeSpot());
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && spotTile) closeSpot(); });
  $("reviewBtn").addEventListener("click", startReview);
  $("reviewAgain").addEventListener("click", newGame);

  // ---------- The prize: solitaire, on a deck made from this round's pictures ----------
  // The table itself is solitaire.js, which knows nothing about this game.
  function openSolitaire() {
    // The finale's photo leads, so it starts out on the card backs.
    const last = finaleBig?.id ?? 0;
    const photos = [cards[last], ...cards.filter((_, i) => i !== last)].map((c) => ({
      src: c.src,
      title: c.photo ? c.photo.title : "",
      credit: c.photo && creditLine(c.photo),
    }));
    const fromReview = win.hidden;
    win.hidden = true;
    gameScreen.inert = true;
    Solitaire.open({
      photos,
      theme: gameSource,
      tools: [tableMuteBtn],
      closeLabel: "Back to Photo Match",
      onClose() {
        gameScreen.inert = !fromReview;
        win.hidden = fromReview;
        $(fromReview ? "reviewSolitaire" : "solitaireBtn").focus({ preventScroll: true });
      },
    });
  }
  $("solitaireBtn").addEventListener("click", openSolitaire);
  $("reviewSolitaire").addEventListener("click", openSolitaire);

  // ---------- Sound, with any kind of photos ----------
  // The calming sounds from Pale Blue's Zen mode, made in the browser as
  // they play (zen-sound.js, a copy of Pale Blue · Web's), so nothing is
  // downloaded or streamed. Browsers only start sound after a tap or click.
  const soundPick = $("soundPick");
  const soundVolume = $("soundVolume");
  const muteBtn = $("muteBtn");
  const tableMuteBtn = document.createElement("button"); // the same button, for the solitaire table
  tableMuteBtn.type = "button";
  tableMuteBtn.className = "sol-round";
  let sound = ["ocean", "rain", "birds", "tones", "lofi"].includes(safeGet("pm-sound")) ? safeGet("pm-sound") : "off";
  // 0.8 to start: lower than that is hard to hear on laptop speakers.
  let volume = Number(safeGet("pm-volume") ?? 0.8);
  if (!(volume >= 0 && volume <= 1)) volume = 0.8;
  let muted = safeGet("pm-muted") === "1";
  let audio = null, audioReady = null, audioStop = null;

  const soundWanted = () => sound !== "off" && !muted && document.visibilityState === "visible";

  /** The sound engine, set up once (null where the browser can't). */
  function ensureAudio() {
    audioReady ??= (async () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !("audioWorklet" in AC.prototype)) return null;
      // On iPhone and iPad, web sound counts as "ambient" by default, so the
      // ring/silent switch mutes it. "playback" lets the chosen sound play
      // like music does. Only Safari has this; elsewhere it's skipped.
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
      const ctx = new AC();
      // Start it now, inside the tap or pick that asked for sound: Safari
      // won't let it start later, once the sound file has loaded.
      ctx.resume().catch(() => {});
      await ctx.audioWorklet.addModule("zen-sound.js");
      const node = new AudioWorkletNode(ctx, "zen-sound", { numberOfInputs: 0, outputChannelCount: [2] });
      node.connect(ctx.destination);
      audio = { ctx, node };
      return audio;
    })().catch(() => null); // no sound here; the game carries on
    return audioReady;
  }

  async function updateSound() {
    soundPick.value = sound;
    soundVolume.value = volume;
    soundVolume.closest(".sound-controls").classList.toggle("off", sound === "off");
    for (const b of [muteBtn, tableMuteBtn]) {
      b.hidden = sound === "off";
      b.textContent = muted ? "🔇" : "🔊";
      b.classList.toggle("muted", muted);
      b.setAttribute("aria-label", muted ? "Turn the sound on" : "Mute");
    }
    if (!soundWanted()) {
      // Fade out gently, then let the device rest.
      if (audio && !audioStop) {
        audio.node.port.postMessage({ volume: 0 });
        audioStop = setTimeout(() => { if (!soundWanted()) audio.ctx.suspend(); audioStop = null; }, 2000);
      }
      return;
    }
    clearTimeout(audioStop);
    audioStop = null;
    const a = await ensureAudio();
    showSoundNote(!a);
    if (!a || !soundWanted()) return;
    a.node.port.postMessage({ sound, volume });
    if (a.ctx.state !== "running") await a.ctx.resume().catch(() => {});
  }

  /** Says so when this browser can't play the sounds, instead of staying silent. */
  function showSoundNote(cant) {
    const note = $("soundNote");
    note.hidden = !cant;
    if (!cant) return;
    // Browsers only allow the sound engine on https:// pages and on this computer's own (localhost) address.
    note.textContent = window.isSecureContext
      ? "🔇 This browser can't play the sounds. Try Safari, Chrome or Edge."
      : "🔇 Sounds need a secure address. Open the game at its https:// address (or localhost on this computer).";
  }

  soundPick.addEventListener("change", () => {
    sound = soundPick.value;
    muted = false;
    safeSet("pm-sound", sound);
    safeSet("pm-muted", "0");
    updateSound();
  });
  soundVolume.addEventListener("input", () => {
    volume = Number(soundVolume.value);
    safeSet("pm-volume", String(volume));
    updateSound();
  });
  for (const b of [muteBtn, tableMuteBtn]) {
    b.addEventListener("click", () => {
      muted = !muted;
      safeSet("pm-muted", muted ? "1" : "0");
      updateSound();
    });
  }
  // Quiet while the app is in the background; back when it returns.
  document.addEventListener("visibilitychange", updateSound);
  // The first tap or key after opening lets a chosen sound start.
  for (const type of ["pointerdown", "keydown", "touchend"]) {
    addEventListener(type, () => {
      if (!soundWanted() || (audio && audio.ctx.state === "running")) return;
      // Safari only lets sound start from inside the tap itself, so wake the
      // engine right here, before anything waits.
      if (audio) audio.ctx.resume().catch(() => {});
      updateSound();
    }, true);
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
  const goHome = () => { gameScreen.inert = false; stopTimer(); cancelFinale(); win.hidden = true; endReview(); show(startScreen); refreshStart(); playBtn.focus(); };
  $("homeBtn").addEventListener("click", goHome);
  $("winHomeBtn").addEventListener("click", goHome);

  document.addEventListener("keydown", (e) => {
    const dialog = !spot.hidden ? spot : !finale.hidden ? finale : !win.hidden ? win : null;
    if (!dialog) return;
    if (e.key === "Escape" && dialog === win) {
      win.hidden = true;
      gameScreen.inert = false;
      $("restartBtn").focus();
    }
    if (e.key !== "Tab") return;
    const controls = [...dialog.querySelectorAll('button, a[href], select, [tabindex="0"]')]
      .filter((el) => !el.disabled && el.getClientRects().length);
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) return;
    if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      e.preventDefault(); first.focus();
    }
  });

  let resizeTimer;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => {
    layoutBoard();
    finaleScene.querySelectorAll(".finale-photo").forEach(driftFinale);
  }, 80); };
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);

  // ---------- Startup ----------
  refreshStart();
  updateSound();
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
  window.__photoMatch = { setPhotos, get deck() { return deck; }, get audioState() { return audio ? audio.ctx.state : "none"; } };
})();
