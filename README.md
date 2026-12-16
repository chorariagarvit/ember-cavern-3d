# Ember Cavern 3D

An original 3D platformer for the browser: grab the trophy in each cave and reach the exit.
**50 levels**, a **level editor**, and progress saved in the browser (localStorage). There is no backend and no build step: it is plain static files.

## Run it locally
ES modules are not used, but the service worker and font loading need a web server (not `file://`):

    cd ember-cavern-3d
    python3 -m http.server 8080      # then open http://localhost:8080

(`file://` still plays the game; it just skips the offline cache.)

## Controls
| Action | Keys |
|---|---|
| Move | ← → / A D |
| Jump (hold with jetpack to fly) | ↑ / W / Space |
| Shoot (after picking up the gun) | X / Z / Ctrl |
| Mute | M |
| Level editor / play saved custom level | E / C (title screen) |

Touch devices get on-screen buttons automatically.

## What is saved (localStorage, this browser only)
| Key | Contents |
|---|---|
| `emberCavern3D.v1` | high score, levels unlocked, sound on/off |
| `emberCavern3D.customLevel` | the level you built in the editor |

"RESET PROGRESS" on the title screen clears the first key. Use the editor's EXPORT / IMPORT to move a custom level between browsers.

## Levels
Levels 1-3 are hand-built. Levels 4-50 are generated from a fixed seed in `js/game.js` (`genLevel`), so each level is identical every time, and get longer and harder (more pits, flying UFOs, gap jumps, taller towers, extra spiders). Clearing a level unlocks the next one.

## Deploy (any static host)
Upload the folder as-is; the entry point is `index.html`.

* **GitHub Pages / Netlify / Cloudflare Pages / Vercel**: point at this folder, no build command, publish directory `.`
* **AWS S3 + CloudFront**: `aws s3 sync . s3://YOUR-BUCKET --exclude "README.md"` then invalidate the CloudFront distribution. Make sure `.webmanifest` is served as `application/manifest+json` (optional) and `.ttf` as `font/ttf`.

After you change any file, bump `CACHE` in `sw.js` (e.g. `embercavern-v2`) so returning players get the update.

## Files
    index.html            page + HUD/menu/editor markup
    css/style.css         styles (and the pixel font)
    js/game.js            game, level generator, editor, save logic
    js/vendor/three.min.js  three.js r128 (MIT), self-hosted
    fonts/PressStart2P.ttf  Press Start 2P (SIL OFL), self-hosted
    sw.js, manifest.webmanifest, icon.svg   offline + installable app

All art, code and sounds are original to this project.
