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
| Jump / Climb up | ↑ / W / Space |
| Climb down / Jetpack descend | ↓ / S |
| Shoot (revolver: 6 bullets; ammo boxes add 6, max 12) | X / Z / J / Ctrl |
| Toggle jetpack (when carrying one) | Shift / Q |
| Mute / Sound | M (or the HUD / Pause sound button) |
| Pause / back to main menu | Esc or P (or the MENU button) |
| Level editor / play saved custom level | E / C (title, game-over or win screen) |

Touch devices get on-screen buttons automatically (Fire, Jetpack, and Down appear contextually). Gamepads are supported automatically (left stick / D-pad, A jump, X/B shoot, Y jetpack, Start pause). Keys can be rebound under **CONTROLS**.

## What is saved
In the browser (localStorage), always:

| Key | Contents |
|---|---|
| `emberCavern3D.v1` | high score, levels unlocked, stars per level, sound, volume, ambience, effects and custom key bindings |
| `emberCavern3D.customLevel` (`.2`, `.3`) | up to 3 saved levels built in the editor (including theme, UFO laser and speed options) |

**Optional sign-in (Google or GitHub)** keeps progress permanently, lets you pick a unique nickname (shown in-game and
on the optional leaderboard), and syncs progress between browsers when the game is hosted on Cloudflare Pages with its
D1 database (see [docs/CLOUDFLARE-LOGIN.md](docs/CLOUDFLARE-LOGIN.md)). Stored data:
- A salted hash of the provider account number and session-token hashes.
- Your chosen nickname and game progress (best score, levels unlocked, stars).
- **Google:** display name and verified email address (`openid email profile`). Game update emails are sent only if you tick the (unticked by default) opt-in box, and every email includes a one-click unsubscribe link (`/api/unsubscribe`).
- **GitHub:** public username only (no email, no extra permissions).

On any other host the sign-in area and leaderboard backend are simply unavailable and everything else works. See [privacy.html](privacy.html).

Custom levels can also be shared with the editor's **SHARE LINK** button (the whole level travels inside the link, no server needed), or **published with Google sign-in** so anyone can browse and play them on [community.html](community.html).

"RESET PROGRESS" on the title screen (click it twice to confirm) resets the high score, unlocked levels and stars (on the server too when signed in; labelled `(LOCAL)` when signed out). Sound, effects, key bindings and your custom levels are kept. Use the editor's EXPORT / IMPORT to move custom levels between browsers.

## Levels
Levels 1-3 are hand-built. Levels 4-50 are generated from a fixed seed in `js/game.js` (`genLevel`) rotating across **5 distinct gameplay archetypes**—Classic Cavern Runs, Stacked 2-Floor Caves (`2F`), 3-Tier Catacombs (`3F`), Quicksand Canyon Gauntlets, and Sky Bridges—plus Boss Arenas every 5th level from 15 onward. The title screen shows **10 levels at a time** (unlocking the next 10 batch automatically after clearing Level 10, 20, etc.). After Level 50, **Endless Mode (`51 ∞`, `52 ∞`, ...)** automatically generates fresh random solvable levels with escalating challenge. Each level has at most one jetpack. Clearing a level unlocks the next one, and a short bonus tunnel walk plays between levels.

Monsters:

| Letter | Monster | From level | Points | What it does |
|---|---|---|---|---|
| `E` | Spider | 1 | 100 | Patrols its own stretch of floor |
| `U` | UFO | 3 | 200 | Hovers; from level 6 it locks onto where you are and fires a laser every 5-10 s (step out of the red aiming line) |
| `B` | Cinder Bat | 8 | 300 | Waits in the air, then dives at the spot where you were |
| `F` | Frost Wisp | 10 | 400 | Fires frost bolts that slow you down for 3 s |
| `K` | Kiln Totem | 12 | 500 | Spits fireballs along the floor; takes 2 shots |
| `X` | Cavern Warden (Boss) | 15 (every 5 levels) | 1500 | Armored guardian that patrols, hops and spits twin fireballs |

Other tiles available in Levels 4–50 and the Level Editor: `L` (climbable ladder/vine), `=` (spring bounce pad), `I` (mid-level checkpoint), `Y` (lever switch), `Z` (locked gate opened by `Y`), `Q` (quicksand — slows you and swallows you after 2.5 s), `H` (passable framed secret wall),
`V` (secret warp zone), `M` (moving platform), `C` (crumbling platform) and `+` (1-UP extra life; bonus lives are also
awarded every 20,000 points). Generated campaign and endless levels also include tall **4-floor (`4F`)** and **5-floor (`5F`) towers** with smooth vertical camera scrolling, an off-screen **Trophy / Exit arrow**, **spider head-stomps**, a **speedrun timer** with saved best times, a **Daily Cave** challenge, and **touch jump tap-pressure sensitivity**.

## Deploy (any static host)
Upload the folder as-is; the entry point is `index.html`. There is no build step.

**Full step-by-step guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** covering:

| Host | Quick version |
|---|---|
| [GitHub Pages](docs/DEPLOYMENT.md#1-github-pages) | Settings, Pages, deploy from branch `main` / root |
| [Netlify](docs/DEPLOYMENT.md#2-netlify) | Drag the folder onto app.netlify.com/drop, or import the repo (no build command) |
| [Cloudflare Pages](docs/DEPLOYMENT.md#3-cloudflare-pages) | Connect the repo, no build command, output directory `/` |
| [Vercel](docs/DEPLOYMENT.md#4-vercel) | Import the repo, preset "Other", no build command |
| [AWS S3 + CloudFront](docs/DEPLOYMENT.md#5-aws-s3--cloudfront) | Private bucket + CloudFront with origin access control, HTTPS, optional custom domain |

After you change any site file, bump `CACHE` in `sw.js` (e.g. `embercavern-v33` → `embercavern-v34`) so returning players get the update.

## Files
    index.html            page + HUD/menu/editor markup
    community.html        public list of player-published levels
    css/style.css         styles (and the pixel font)
    js/game.js            game, level generator, editor, save logic
    js/community.js       community levels browser & management client
    js/vendor/three.min.js  three.js r128 (MIT), self-hosted
    fonts/PressStart2P.ttf  Press Start 2P (SIL OFL), self-hosted
    sw.js, manifest.webmanifest, icon.svg, icon-*.png   offline + installable app
    docs/DEPLOYMENT.md    detailed deployment guide
    functions/api/[[route]].js, migrations/, wrangler.toml   optional sign-in + progress sync (Cloudflare Pages + D1)
    docs/CLOUDFLARE-LOGIN.md  setting up Google/GitHub sign-in and D1
    privacy.html, terms.html   plain-language privacy page and Terms of Service
    proxy/                serves the Pages project at gravitysolutions.in/ember-cavern/

All art, code and sounds are original to this project.
