# Optional sign-in and progress sync on Cloudflare Pages + D1

The game works fully without this: progress is saved in the browser. This adds **optional** sign-in with
**Google or GitHub** so players can keep their progress permanently and use it in other browsers.

What is stored in D1: the provider name, a **salted hash** of the provider's account number, session-token
hashes, and progress (best score, levels unlocked, stars). **No email, name, username or picture.**
Google is asked only for `openid`; GitHub is asked for no extra permissions.

Files involved:

| File | What it is |
|---|---|
| `functions/api/[[route]].js` | All API routes (Cloudflare Pages Functions) |
| `migrations/0001_init.sql` | D1 tables: `users`, `sessions`, `progress` |
| `wrangler.toml` | Pages project + D1 binding (`DB`) |
| `privacy.html` | Plain-language privacy page linked from the title screen |

API (all under `/api/`):

| Method + path | Does |
|---|---|
| `GET auth/google/start`, `GET auth/github/start` | Sends the player to the provider (PKCE + state cookie) |
| `GET auth/google/callback`, `GET auth/github/callback` | Creates a session, returns to `/#signin=ok` (or `#signin=failed`) |
| `GET me` | `{signedIn, provider}` |
| `GET progress` / `PUT progress` | Read / merge-and-save progress (best score, most levels, every star are kept) |
| `POST logout` | Ends the session |
| `DELETE account` | Deletes the account, sessions and progress |

Safety built in: HttpOnly + Secure + SameSite=Lax cookies, session tokens stored only as hashes, same-origin
check on every write, 4 KB body limit, one save per player every 2 s, all values cleaned like the game's own loader.

---

## 1. Create the D1 database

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
   name, support contact and the privacy page URL (`https://YOUR-DOMAIN/privacy.html`). Add **no scopes** beyond the
   defaults (the game only requests `openid`). Publish the app when ready.
2. **Credentials** → **Create credentials** → **OAuth client ID** → **Web application**.
3. Authorized redirect URI: `https://YOUR-DOMAIN/api/auth/google/callback`
   (add `http://localhost:8788/api/auth/google/callback` for local testing).
4. Keep the **Client ID** and **Client secret**.

## 3. Create the GitHub sign-in app

1. GitHub → **Settings** → **Developer settings** → **OAuth Apps** → **New OAuth App**.
2. Homepage URL: `https://YOUR-DOMAIN/`. Authorization callback URL: `https://YOUR-DOMAIN/api/auth/github/callback`.
3. Keep the **Client ID**, then **Generate a new client secret** and keep it.

(For local testing create a second GitHub OAuth app with `http://localhost:8788/api/auth/github/callback`;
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

(or push to the connected Git branch). Open the site: the title screen now shows **SIGN IN WITH GOOGLE / GITHUB**.

## 6. Test locally (optional)

```bash
npx wrangler d1 migrations apply ember-cavern --local
npx wrangler pages dev .
```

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
to one save every 2 seconds.

## Free-tier budget

D1 free: 5 million rows read and 100,000 rows written per day, 5 GB storage (queries fail for the rest of the
day once a limit is hit; the game keeps working offline with the browser save). Each sync is about 3 reads and
1 write, so this comfortably covers thousands of daily players.
