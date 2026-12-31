# Photo Match

Memory matching and sliding puzzles made from your own photos, NASA's pictures, or calming nature photos. Plain HTML, CSS and JavaScript, with no build step.

## Sliding Puzzle

Choose **Sliding Puzzle** on the start screen, then **Mine**, **NASA** or **Zen**. Tap a thumbnail to choose the picture and **About the selected photo** (or a second tap on the same thumbnail) for its details. Your own photos need just one picture for this mode; Photo Match still needs six.

- **Easy:** 3 × 3; **Medium:** 4 × 4; **Hard:** 5 × 5, with one empty space. Tap a tile beside the gap to slide it, or use the arrow keys with the board focused. Numbers show the goal order; the gap belongs at bottom right. Every scramble is solvable.
- **Show picture / Hide picture** keeps the finished square photo visible while you play, without changing your board or score. **Numbers** toggles the tile numbers. **Undo** restores your last position and counts as another move. **About photo**, or a tap on the finished picture, shows the photo's credits and details during the puzzle and after it's solved. The timer pauses while you read.
- Reshuffle and Play again use the same chosen photo. Go back to choose another. Completion uses the photo finale, results, credits and solitaire prize. Sliding best scores are separate from matching, by source and difficulty.
- Photos use the existing square crop and device-only storage. Saved photos and best scores remain across visits; the round itself ends on reload or when you leave it.

Released on 31 December 2026 with Scott's approval. Design decisions, browser verification and remaining device checks are in `DESIGN.md`.

**Play it:** https://bearhenson.github.io/photo-match/ (add it to your Home Screen for a full-screen app: see below).

- **Three kinds of photos** (the Photos choice on the start screen):
  - **🖼️ Mine**: pick 1–12 photos for Sliding Puzzle, or 6–12 for Photo Match. They're shrunk (a square for the tiles, and the whole photo for the finale below) and saved **only in this browser on this device** (IndexedDB), with the date and place each was taken (below). Nothing is uploaded.
  - **🚀 NASA**: space and Earth pictures, **half from NASA's own sites** (the Astronomy Picture of the Day, the NASA Image Library and the EPIC camera's whole-Earth photos) **and half from NASA's account on Unsplash**, as in Pale Blue (Easy and Medium games keep the half-and-half too). NASA's files are loaded at a smaller size so they arrive quickly. If NASA's sites are slow, the game waits for them, with the usual cheerful messages; if they're down, Unsplash fills in so you can still play.
  - **🌿 Zen**: the calming photos from Pale Blue's Zen mode: calm lakes, misty forests, ocean shores, waterfalls, green meadows and mountain valleys. Very dark or loud red photos are left out, as in Zen mode.
- NASA and Zen pictures come from the photo list that [Pale Blue · Web](https://github.com/bearhenson/pale-blue-web) publishes and refreshes every 3 hours. Photo Match only reads that list and loads the pictures: no keys and no Unsplash API requests. **Every Photo Match round deals a new set**, and pictures from recent games come up last. A game's pictures load before it starts, so cards flip instantly; any that won't load are swapped for others. These need an internet connection. Sliding Puzzle uses the picture you select; reshuffling and replaying keep that same picture.
- **You can see it working while pictures load.** Cheerful notes take turns every few seconds, saying where the pictures come from ("🚀 Calling NASA and Unsplash for space pictures…", "🌊 Waiting for the perfect wave…") with a count such as "5 of 12 ready". Each thumbnail pops in as its picture arrives, in place of a shimmering square. If loading takes a while, a "hang tight" note joins in, and there's a little cheer when the set is ready ("🎉 Liftoff!"). If the next game's pictures are still on their way when you press ↻ or **Play again**, a progress bar shows the same messages.
- **Credit for every picture**, as Unsplash and NASA ask. While you play, each matched pair's title and photographer (with links) show under the board.
- **Before Photo Match, tap a thumbnail to learn more.** The pictures for the next game show as thumbnails on the start screen ("👆 Tap a picture to see who took it"). Tap one and it grows and flips over, just like the tiles after a game (below), with its credits and links (with your own photos: "👆 Tap a photo to see when and where it was taken"). Pictures still loading can be tapped as soon as they arrive. In Sliding Puzzle, tap a thumbnail to choose it, then tap it again or use About the selected photo for its credits and details.
- **When and where your own photos were taken.** Tap one of your photos (before or after a game) and its card flips to show:
  - the date and time it was taken, and how long ago ("3 years ago", or "🎂 5 years ago today!" on its anniversary)
  - 📍 **where it was taken, by name and address** ("Golden Gate Bridge · San Francisco, California, United States"), linked to Apple Maps on iPhone, iPad and Mac and Google Maps elsewhere. The name comes from OpenStreetMap's free place-name service (Nominatim): when you open a photo's card, or tap **Where was this?** in the finale, only that spot's map position is sent to it, never the photo. Names are remembered on your device, so each spot is looked up once. Without a connection, the card shows the map link and the coordinates instead.
  - **Taken the same day**: your other photos in the game from that day, as little pictures; tap one to switch to it.

  This comes from the details your camera stores in the photo (Exif), read on your device when you pick the photos and saved with them. If the photo has no date, the file's own date is used, and the card says so. The start screen says how many have dates and places. Your photos always flip over: when a photo has no details, its back explains why and how to get them. Photos picked before this feature need picking again.

  **On iPhone and iPad**, photos chosen from the Photo Library often arrive without their date and place (iOS removes them for privacy). To keep them, save the photos to the Files app first (in Photos: Share → Save to Files), then pick them with **Choose File** / **Browse**.
- **The finale: your last match or completed sliding puzzle opens into one full-screen photo.** The photo opens out from its tile and drifts slowly, then its words fade in: what a NASA picture shows, where a Zen photo was taken (or a quiet line, such as "Still water. Take one slow breath with it."), or how long ago your own photo was taken, with the date and place. **Just the photo** (or a tap on the photo) hides the words, and a tap brings them back. **See how you did** (or Esc) goes on to your moves, time and best score. If a place hasn't been looked up before, **📍 Where was this?** finds it when you tap. With Reduce Motion on, the photo fades in and stays still. Your own photos saved before this feature show as squares; pick them again to see them whole.
- **After the game, flip the tiles to see who took them.** On the win screen, tap **🔍 See who took them**, then tap any photo: it lifts off the board, grows, and flips over to show its credits, in the style of Pale Blue's own:
  - what it is (🚀 NASA, 🚀 NASA on Unsplash, or 🌿 Zen · Calm lake and so on), the title, and "Photo by *Name* on *Unsplash*" (or NASA's "Image: … · *source*"), with links
  - for NASA pictures, a sentence on what it shows
  - 📍 where it was taken, linked to Google Maps, when the photographer said
  - link buttons: **This photo & related images**, **More by** the photographer and **More calm lake photos** (or **This image at NASA**, **More from** that NASA source and **Learn more on Wikipedia**)

  The back still shows the photo faintly through it, mirrored, like the back of a print held up to the light, and the "Unsplash" link in the byline opens the photo's own page on Unsplash, with related photos. Tap the card to flip between the photo and its credits; tap ✕, outside the card, or press Esc to put it back. Links open in a new tab, and Unsplash links carry Pale Blue's referral tags. With your own photos, the button reads **🔍 When and where?**.
- **Your prize: solitaire, on a deck made from the round's photos.** On the win screen, tap **🃏 Play solitaire** (or **🃏 Solitaire** under the board while you're looking at who took the photos).
  - **Make your deck:** pick a photo for the card backs (it starts with the one from the finale), and put photos on the jacks, queens and kings or on all 52 cards. Tap a card to change its picture, or **🔀 Mix** to deal the pictures out again. **Who took these pictures** lists the credits for NASA and Zen photos.
  - **The game** is Klondike, the classic solitaire, turning over 1 card or 3, with as many times through the cards as you like. Drag cards, or tap one to send it to the best place it can go. A card can be dragged back down from its foundation.
  - **↩︎ Undo** goes all the way back to the deal, **💡 Hint** shows a helpful move or says when it can't find one, and **✨ Finish** appears once the rest plays itself. On a keyboard: D turns the cards, U (or Cmd+Z) undoes, H hints and Esc pauses.
  - **Score:** 10 for a card to its foundation, 5 for a card from the waste to a column, 5 for turning over a face-down card, and 15 off for bringing a card back down. Going through the cards again costs 100 when turning one, or 20 from the fourth time when turning three. The score never goes below 0.
  - **✕** pauses: keep playing, deal again, start the same deal again, change the deck or go back to Photo Match. The game isn't saved, so going back ends it. As with real cards, not every deal can be won.
- **Calming sounds, with any kind of photos** (Sound, on the start screen): **🌊 Ocean waves**, **🌧️ Gentle rain**, **🐦 Birdsong**, **🎐 Soft tones** or **🎧 Lo-fi beats**, the same sounds as Pale Blue's Zen mode, with a volume slider. They're made in the browser as they play, so nothing is downloaded. Browsers only allow this on a secure page: the https:// address, or http://localhost on the computer running the game (not a local IP address such as http://192.168.…, where the start screen says so). The 🔊 button in the game bar, and at the solitaire table, mutes and unmutes. The sound pauses while the app is in the background and is remembered for next time; after opening the app, it starts with your first tap. On iPhone and iPad it plays even with the ring/silent switch on silent (like music does); use the 🔊 button or the volume buttons to quiet it.
- NASA games have 🚀 card backs and Zen games 🌿 ones, in calmer colours.
- Photo Match: Easy (6 pairs), Medium (8), Hard (12). Sliding Puzzle: Easy (3 × 3), Medium (4 × 4), Hard (5 × 5). In Photo Match, if you saved more photos than a level needs, each round uses a random set. Sliding Puzzle keeps the photo you chose.
- Shows a move counter, a timer and your best score for each level (kept separately for your photos, NASA and Zen).
- **Fits iPhone, iPad and computers, upright or on their side.** On a phone held sideways, the start screen sits in two columns (photos on the left; difficulty, sound and Play on the right), the win card puts the buttons beside the results, and a lifted card turns wide with its links in a second column. The lifted card shows the whole photo, not just the square on the tile.
- Opens full screen once it's added to the Home Screen, and works offline with your own photos (NASA and Zen need an internet connection, and so does a place name the first time it's looked up).

## Files

| File | What it does |
|---|---|
| `index.html` | The page |
| `styles.css` | Look, layout and flip animations |
| `app.js` | Game logic, the finale, on-device photo storage, your photos' dates and places (read from their Exif) and place names (from OpenStreetMap), and the NASA and Zen pictures (from Pale Blue · Web's `data/catalogue.json`) |
| `solitaire-engine.js` | The rules of solitaire, and nothing else |
| `solitaire.js`, `solitaire.css` | The deck designer and the solitaire table. They know nothing about Photo Match, so other projects can use them (below) |
| `sliding-engine.js` | Sliding puzzle moves, undo and solvable shuffling, independent of the page |
| `tests/` | Tests of the solitaire and sliding puzzle rules. Run them with `node --test` |
| `zen-sound.js` | The calming sounds, made as they play. A copy of Pale Blue · Web's `site/zen-sound.js`: copy it again when that one changes |
| `manifest.webmanifest` | Home Screen app settings (name, icons, full screen) |
| `sw.js` | Offline support |
| `icons/` | App icons, including `apple-touch-icon.png` for iPhone and iPad |
| `.nojekyll` | Tells GitHub Pages to serve the files exactly as they are |

## Try it locally

On your Mac, in this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 on the Mac.

**On your iPhone or iPad (same Wi-Fi as the Mac):**

1. Find the Mac's local IP address: System Settings → Wi-Fi → Details next to your network, or run `ipconfig getifaddr en0` in Terminal.
2. In Safari on the device, go to `http://<that-ip>:8000` (for example `http://192.168.1.23:8000`).
3. If the Mac asks whether to allow incoming connections for Python, click Allow.

Over a plain `http://` IP address the game works, but the calming sounds and offline mode are off (browsers allow them only on secure pages). For the full Home Screen app, use the GitHub Pages address below.

## Publish on GitHub Pages

**Using the GitHub website (no Terminal needed):**

1. Sign in at github.com and click **New repository**. Name it `photo-match`, set it to **Public**, and create it.
2. Click **uploading an existing file**, then drag in everything from this folder (including the `icons` folder). Click **Commit changes**.
   - `.nojekyll` is hidden on a Mac. In Finder, press Cmd+Shift+. to show it. The site works without it.
3. Go to **Settings → Pages**. Under "Build and deployment", set Source to **Deploy from a branch**, Branch to **main** and folder **/ (root)**, then **Save**.
4. After a minute or two the page shows your address: `https://<your-username>.github.io/photo-match/`.

**Or with git in Terminal:**

```bash
cd photo-match
git init -b main
git add .
git commit -m "Photo Match game"
gh repo create photo-match --public --source=. --push   # or add a remote and git push
```

Then turn on Pages as in step 3.

## Add it to the Home Screen

1. Open your GitHub Pages address in **Safari** on the iPhone or iPad.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open it from the Home Screen. It runs full screen like an app.

Good to know:
- The Home Screen app keeps its **own** storage, separate from Safari. Pick your photos inside the Home Screen app.
- Photos stay on each device separately. A phone and an iPad each have their own set.
- Deleting the Home Screen app or clearing Safari website data removes the saved photos (and the place names it remembered).
- To keep your photos' dates and places, pick them from the Files app (see **When and where your own photos were taken** above).

## Updating the game later

Edit the files and upload or push them again. If you change any file, also bump the version in `sw.js` (for example `photo-match-v2` → `photo-match-v3`). The Home Screen app picks up the new version the next time it's opened (usually straight away; at most it takes one more launch).

**If the site doesn't update after a change reaches `main`:** GitHub sometimes skips publishing, for example when a change was pushed by an app rather than by you. Check the **Actions** tab: each publish shows as a "pages build and deployment" run. If none started for the latest change, go to **Settings → Pages**, set Branch to **None** and **Save**, then set it back to **main** and **/ (root)** and **Save**. GitHub publishes the current `main` within a minute or two.

**Solitaire** is kept apart from Photo Match so it can be used elsewhere. To use it in another page, copy `solitaire-engine.js`, `solitaire.js` and `solitaire.css`, load them in that order, and call `Solitaire.open({ photos: [{ src, title, credit }] })`; the top of `solitaire.js` lists the other options. Keep anything about Photo Match out of those files, and run `node --test` after changing the rules.

**NASA and Zen pictures** come from Pale Blue · Web's photo list (`https://bearhenson.github.io/pale-blue-web/data/catalogue.json`): its `nasa`, `nasa-unsplash` and `zen-*` categories, each photo's `id`, `title`, `color`, `raw`, `fallback`, `kind`, `source`, `page`, `name`, `profile`, `via`, `about`, `wiki` and `location`, and each category's `title`, `query` and `user` (for the credits cards' heading and "More … photos" link). If that list's format or category names change there, update `app.js` here to match.

**Place names** for your photos come from OpenStreetMap's Nominatim (`nominatim.openstreetmap.org/reverse`), which is free and needs no key. Its rules: at most one request a second, and credit to OpenStreetMap wherever a name is shown. `app.js` keeps to both (requests wait their turn; the card says "Place names © OpenStreetMap") and remembers each answer on the device (`localStorage` key `pm-places`), so a spot is only looked up once. Keep it that way: don't look up places for every photo when they're picked.
