# Optional sign-in and progress sync on Cloudflare Pages + D1

The game works fully without this: progress is saved in the browser. This adds **optional** sign-in with
**Google or GitHub** so players can keep their progress permanently and use it in other browsers.

What is stored in D1:
- The provider name and a **salted hash** of the provider's account number, plus session-token hashes.
- Game progress (best score, levels unlocked, stars).
- The player's chosen unique **nickname** (shown in-game and on the public leaderboard).
- **Google:** display name and verified email address (scopes `openid email profile`). Update emails are sent only when `updates_opt_in = 1` (unticked by default); opting in stores a random `unsubscribe_token` for one-click opt-out.
- **GitHub:** public username only (no extra permissions; no email).
- Rate-limit timestamp `profile_updated_at` to prevent rapid nickname probing.

No profile pictures or other account data are stored.

Files involved:

| File | What it is |
|---|---|
| `functions/api/[[route]].js` | All API routes (Cloudflare Pages Functions) |
| `migrations/0001_init.sql` | D1 tables: `users`, `sessions`, `progress` |
| `migrations/0002_profile.sql` | Profile columns: `nickname`, `provider_name`, `email`, `updates_opt_in`, `opt_in_at` |
| `migrations/0003_profile_rate_and_unsub.sql` | Profile rate limit (`profile_updated_at`) and `unsubscribe_token` |
| `migrations/0004_community_levels.sql` | `published_levels` table for Google-published community levels |
| `community.html`, `js/community.js` | Public page listing published levels (play, edit copy, delete own) |
| `wrangler.toml` | Pages project + D1 binding (`DB`) |
| `privacy.html`, `terms.html` | Privacy page and Terms of Service, linked from the title screen |
| `proxy/worker.js`, `proxy/wrangler.toml` | Small Worker that serves the Pages project at `https://gravitysolutions.in/ember-cavern/` |

API (all under `/api/`):

| Method + path | Does |
|---|---|
| `GET auth/google/start`, `GET auth/github/start` | Sends the player to the provider (PKCE + state cookie) |
| `GET auth/google/callback`, `GET auth/github/callback` | Creates a session, returns to `/#signin=ok` (or `#signin=failed`) |
| `GET me` | `{signedIn, provider, providers, nickname, suggestedNickname, email, updatesOptIn}` |
| `GET progress` / `PUT progress` / `DELETE progress` | Read / merge-and-save / clear saved progress |
| `PUT profile` | Update chosen nickname and `updatesOptIn` (rate-limited to 1 write per 2 s) |
| `GET leaderboard` | Top 25 players who chose a nickname (nickname, best score, unlocked level, stars only) |
| `GET levels` / `GET levels/:id` | List or fetch community-published levels (nickname shown as creator; no emails) |
| `POST levels` | Publish a custom level (**Google sign-in only**, max 20 levels per user, 10 s gap) |
| `POST levels/:id/play` | Increment play count for a published level |
| `DELETE levels/:id` | Delete your own published level (owner only) |
| `GET unsubscribe?token=...` / `POST unsubscribe` | One-click email opt-out (clears `updates_opt_in` and token) |
| `POST logout` | Ends the session |
| `DELETE account` | Deletes the account, sessions, progress and published levels |

Safety built in: HttpOnly + Secure + SameSite=Lax cookies, session tokens stored only as hashes, same-origin
check on every state-changing write (except token-authenticated `/api/unsubscribe`), 4 KB body limit on progress
(512 B on profile), one write per player every 2 s on both `/api/progress` and `/api/profile`, and all values cleaned
like the game's own loader.

### Where it is served

The game is published at **`https://gravitysolutions.in/ember-cavern/`**: a sub-folder of an existing domain. The Pages
project itself lives at `https://ember-cavern-3d.pages.dev/`; the **proxy Worker** (step 5b) forwards
`gravitysolutions.in/ember-cavern/*` to it. `wrangler.toml` sets `PUBLIC_URL = "https://gravitysolutions.in/ember-cavern"`
so the API builds the right sign-in callback addresses, cookie paths and return page. (To serve the game at the root of
its own domain instead, delete `PUBLIC_URL` and the proxy is not needed.)

Registered with Google (already done) and to register with GitHub:

| Provider | Callback URL |
|---|---|
| Google | `https://gravitysolutions.in/ember-cavern/api/auth/google/callback` (+ `http://localhost:8788/ember-cavern/api/auth/google/callback`) |
| GitHub | `https://gravitysolutions.in/ember-cavern/api/auth/github/callback` |

---

## Deploying: GitHub Actions (not Cloudflare's Git integration)

This repository uses **SHA-256 commit ids**. Cloudflare Pages' own "Connect to Git" build fails on it
(`fatal: couldn't find remote ref <64-character id>`), so deploys run from **GitHub Actions** instead
(`.github/workflows/deploy.yml`): on every push to `main` it downloads the code as a tarball, applies D1 migrations,
uploads the game + API with `wrangler pages deploy` (Direct Upload) and deploys the proxy Worker.

One-time setup:

1. **Pages project must be a Direct Upload project.** A project created with "Connect to Git" cannot receive uploads:
   delete it (Workers & Pages -> `ember-cavern-3d` -> Settings -> Delete project). The workflow recreates it as a
   Direct Upload project on its first run (same name, same `ember-cavern-3d.pages.dev` address).
2. **Cloudflare API token** (My Profile -> API Tokens -> Create Token -> Custom token) with:
   Account - Cloudflare Pages: Edit · Account - D1: Edit · Account - Workers Scripts: Edit ·
   Zone - Workers Routes: Edit (zone `gravitysolutions.in`).
3. **GitHub repository secrets** (Settings -> Secrets and variables -> Actions): `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID` (the id in your dashboard URL).
4. Create the D1 database (step 1 below) and put its id in `wrangler.toml`.
5. Push to `main` (or run the workflow from the Actions tab). Then add the sign-in secrets to the Pages project
   (step 4 below) and re-run the workflow once.



You need Node.js and a Cloudflare account. From the project folder:

```bash
npx wrangler login
npx wrangler d1 create ember-cavern
```

Copy the `database_id` it prints into `wrangler.toml` (replace `REPLACE_WITH_YOUR_D1_DATABASE_ID`), then create the tables:

```bash
npx wrangler d1 migrations apply ember-cavern --remote
```

## 2. Create the Google sign-in client

1. Open Google Cloud Console → **APIs & Services** → **OAuth consent screen**. Choose **External**, fill in the app
   name, support contact and the privacy page URL (`https://gravitysolutions.in/ember-cavern/privacy.html`). Include
   the `openid`, `email`, and `profile` scopes (used to suggest a nickname and offer optional update emails). Publish
   the app when ready.
2. **Credentials** → **Create credentials** → **OAuth client ID** → **Web application**.
3. Authorized redirect URI: `https://gravitysolutions.in/ember-cavern/api/auth/google/callback`
   (and `http://localhost:8788/ember-cavern/api/auth/google/callback` for local testing).
4. Keep the **Client ID** and **Client secret**.

## 3. Create the GitHub sign-in app

1. GitHub → **Settings** → **Developer settings** → **OAuth Apps** → **New OAuth App**.
2. Homepage URL: `https://gravitysolutions.in/ember-cavern/`. Authorization callback URL: `https://gravitysolutions.in/ember-cavern/api/auth/github/callback`.
3. Keep the **Client ID**, then **Generate a new client secret** and keep it.

(For local testing create a second GitHub OAuth app with `http://localhost:8788/ember-cavern/api/auth/github/callback`;
GitHub allows one callback URL per app.)

## 4. Create the Pages project and set secrets

Create the project (Git integration, or direct upload):

```bash
npx wrangler pages project create ember-cavern-3d
```

In the Cloudflare dashboard → **Workers & Pages** → your project → **Settings**:

- **Bindings** → add a **D1 database** binding named `DB` → `ember-cavern` (wrangler.toml also declares it).
- **Variables and Secrets** (Production, and Preview if you use it) → add as **secrets**:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from step 2 |
| `GOOGLE_CLIENT_SECRET` | from step 2 |
| `GITHUB_CLIENT_ID` | from step 3 |
| `GITHUB_CLIENT_SECRET` | from step 3 |
| `ID_PEPPER` | a long random string, e.g. `openssl rand -hex 32` - **never change it later** (it is part of every account hash) |

Or from the command line: `npx wrangler pages secret put GOOGLE_CLIENT_ID --project-name ember-cavern-3d` (repeat for each).

A provider whose client ID is missing is simply not offered on the title screen.

## 5. Deploy

```bash
npx wrangler pages deploy .
```

(or push to the connected Git branch).

## 5b. Put it at gravitysolutions.in/ember-cavern (proxy Worker)

Requirements: `gravitysolutions.in` uses Cloudflare DNS with the website record **proxied** (orange cloud).

1. In `proxy/wrangler.toml`, check `PAGES_ORIGIN` is your Pages address (e.g. `https://ember-cavern-3d.pages.dev`).
2. Deploy it:

```bash
cd proxy
npx wrangler deploy
```

This adds the route `gravitysolutions.in/ember-cavern*` to the zone. The rest of gravitysolutions.in is not affected.
3. Open `https://gravitysolutions.in/ember-cavern/`: the title screen now shows **SIGN IN WITH GOOGLE / GITHUB**.

If gravitysolutions.in is **not** on Cloudflare, add the same forwarding on your current server instead, e.g. nginx:

```nginx
location = /ember-cavern { return 301 /ember-cavern/; }
location /ember-cavern/ {
  proxy_pass https://ember-cavern-3d.pages.dev/;
  proxy_set_header Host ember-cavern-3d.pages.dev;
  proxy_ssl_server_name on;
  proxy_redirect / /ember-cavern/;
}
```

## 6. Test locally (optional)

The registered local callback includes `/ember-cavern/`, so run the Pages project and the proxy together:

```bash
npx wrangler d1 migrations apply ember-cavern --local
npx wrangler pages dev . --port 8789                     # terminal 1
cd proxy && npx wrangler dev --port 8788 --var PAGES_ORIGIN:http://localhost:8789   # terminal 2
```

Then open `http://localhost:8788/ember-cavern/` and set `PUBLIC_URL=http://localhost:8788/ember-cavern` in `.dev.vars`.

Put local secrets in a `.dev.vars` file (never commit it):

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
ID_PEPPER=...
```

Note: `python3 -m http.server` serves only the static game - the sign-in area stays hidden there because `/api/me` does not exist.

## 7. Recommended extra protection

In the Cloudflare dashboard → **Security** → **WAF** → **Rate limiting rules**, add a rule such as
"requests to `/api/*` from one IP: max 60 per minute → block for 1 minute". The API already limits each player
to one write every 2 seconds on both `/api/progress` and `/api/profile`.

## Free-tier budget

D1 free: 5 million rows read and 100,000 rows written per day, 5 GB storage (queries fail for the rest of the
day once a limit is hit; the game keeps working offline with the browser save). Each sync is about 3 reads and
1 write, so this comfortably covers thousands of daily players.
