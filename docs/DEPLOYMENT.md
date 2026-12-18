# Deploying Ember Cavern 3D

Ember Cavern 3D is a **static site**: HTML, CSS, JavaScript, one font and one image. There is no server code, no database and no build step. Anything that can serve files over HTTPS can host it.

Pick a host:

| Host | Best for | Effort | Cost (typical) |
|---|---|---|---|
| [GitHub Pages](#1-github-pages) | You already use GitHub; simplest | 2 minutes | Free |
| [Netlify](#2-netlify) | Drag-and-drop or Git deploys, easy custom headers | 3 minutes | Free tier |
| [Cloudflare Pages](#3-cloudflare-pages) | Fast global CDN, unlimited bandwidth on the free tier | 5 minutes | Free tier |
| [Vercel](#4-vercel) | You already use Vercel | 3 minutes | Free tier |
| [AWS S3 + CloudFront](#5-aws-s3--cloudfront) | You want it on your own AWS account | 20-30 minutes | A few cents a month at low traffic |

Free-tier limits and prices change, so check each provider's pricing page before relying on them.

---

## 0. Before you deploy (all hosts)

**What gets uploaded.** The site is these paths, all relative to the repo root:

```
index.html
css/style.css
js/game.js
js/vendor/three.min.js
fonts/PressStart2P.ttf
manifest.webmanifest
icon.svg
icon-180.png
icon-192.png
icon-512.png
icon-maskable-512.png
sw.js
```

`README.md`, `docs/` and `.gitignore` are harmless if uploaded, but are not needed.

**Everything uses relative paths**, so the site works at a domain root (`https://example.com/`) **and** under a sub-path (`https://user.github.io/ember-cavern-3d/`) without any change.

**HTTPS is required for the offline cache.** The service worker (`sw.js`) only registers on `https://` pages (and on `localhost`). All hosts below serve HTTPS by default. Without the service worker the game still plays; it just doesn't work offline.

**Test locally first:**

```bash
cd ember-cavern-3d
python3 -m http.server 8080      # or: npx serve .
# open http://localhost:8080
```

Open the browser DevTools console: there should be no red errors. Press Enter on the title screen and move with the arrow keys.

**Shipping an update later.** Returning players have the old files cached by the service worker. Every time you change any site file:

1. Open `sw.js` and increase the number in the cache name, e.g. `const CACHE = 'embercavern-v20';` becomes `'embercavern-v21'`.
2. Deploy as usual.

Players get the new version the next time they open the game (the old cache is deleted when the new service worker activates; a second reload may be needed to see it).

**Serve the code with `no-cache`.** The new service worker fetches files through the browser's normal HTTP cache. If `js/` and `css/` were served with a long `max-age`, a returning player could get the new cache name filled with the *old* `game.js` and `style.css` for up to that long after a deploy (a CloudFront invalidation does not clear browser caches). The examples below therefore use `Cache-Control: no-cache` for the code and HTML; the service worker already provides the offline copy, so nothing is lost. Only the font, which never changes, gets a long cache.

**Player saves are safe across updates.** High score, unlocked levels, sound setting and the editor level live in the player's browser `localStorage` (keys `emberCavern3D.v1` and `emberCavern3D.customLevel`). They are per browser and per domain: moving the site to a new domain starts everyone with a fresh save.

---

## 1. GitHub Pages

Free hosting straight from the repository. URL looks like `https://<your-username>.github.io/ember-cavern-3d/`.

### Option A: deploy from a branch (simplest)

1. Push the repo to GitHub (the files above must be at the **root** of the branch).
2. In the repo go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Under **Branch**, choose `main` and the folder `/ (root)`, then click **Save**.
5. Wait about a minute. The Pages settings page shows the live URL once the first deployment finishes. You can follow progress in the **Actions** tab (a "pages build and deployment" run).

Every push to `main` redeploys automatically.

### Option B: deploy with GitHub Actions

Use this if you want the deploy to be an explicit, visible workflow.

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. Create `.github/workflows/pages.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: .
      - id: deployment
        uses: actions/deploy-pages@v4
```

3. Commit and push. The workflow runs on every push to `main`. If an action version has since been superseded, GitHub's Actions tab will point you to the current one.

### Custom domain on GitHub Pages

1. **Settings → Pages → Custom domain**: enter e.g. `play.example.com` and save.
2. At your DNS provider add a **CNAME** record: `play` → `<your-username>.github.io`. (For an apex domain such as `example.com`, use the A/AAAA records GitHub lists in its docs instead.)
3. Wait for DNS, then tick **Enforce HTTPS**.

### Troubleshooting

- **404 on the Pages URL:** the branch/folder in step 4 is wrong, or the first deployment hasn't finished. Check the Actions tab.
- **Page loads but is blank/unstyled:** a file path is wrong, usually because files were committed inside a subfolder instead of the repo root.

---

## 2. Netlify

### Option A: drag and drop (no account setup beyond sign-up)

1. Sign in at [app.netlify.com](https://app.netlify.com).
2. Open [app.netlify.com/drop](https://app.netlify.com/drop).
3. Drag the project **folder** onto the page. You get a random `*.netlify.app` URL immediately.
4. Rename it under **Site configuration → Change site name**.

To update: open the site's **Deploys** tab and drag the folder again.

### Option B: connect the GitHub repo (auto-deploy on push)

1. **Add new project → Import an existing project → GitHub**, authorize, pick `ember-cavern-3d`.
2. Settings:
   - **Branch to deploy:** `main`
   - **Build command:** leave empty
   - **Publish directory:** `.` (or leave blank, which means the repo root)
3. Click **Deploy**. Every push to `main` redeploys.

### Option C: CLI

```bash
npm install -g netlify-cli
netlify login
netlify deploy --dir=.            # draft deploy, prints a preview URL
netlify deploy --dir=. --prod     # production deploy
```

### Recommended: cache headers

Create a file named `_headers` in the repo root (Netlify reads it automatically):

```
/
  Cache-Control: no-cache

/sw.js
  Cache-Control: no-cache

/index.html
  Cache-Control: no-cache

/js/*
  Cache-Control: no-cache

/css/*
  Cache-Control: no-cache

/fonts/*
  Cache-Control: public, max-age=31536000, immutable
```

`sw.js` must never be cached for long, or players will not receive updates.

### Custom domain

**Domain management → Add a domain**. Either let Netlify manage DNS or add the CNAME it shows you at your registrar. HTTPS certificates are issued automatically.

---

## 3. Cloudflare Pages

> Cloudflare Pages is the only host here that also runs the **optional Google/GitHub sign-in** (Pages Functions + D1).
> Deploy the static game as below first, then follow [CLOUDFLARE-LOGIN.md](CLOUDFLARE-LOGIN.md). On every other host the
> sign-in area is hidden automatically and the game saves in the browser only.

### Option A: connect the GitHub repo

1. In the Cloudflare dashboard open **Workers & Pages → Create → Pages → Connect to Git**.
2. Authorize GitHub and select `ember-cavern-3d`.
3. Build settings:
   - **Framework preset:** None
   - **Build command:** leave empty
   - **Build output directory:** `/` (the repo root)
4. **Save and Deploy.** You get `https://<project>.pages.dev`. Every push to `main` redeploys; other branches get preview URLs.

### Option B: direct upload from the command line

```bash
npx wrangler login
npx wrangler pages deploy . --project-name ember-cavern-3d
```

The first run creates the project. Re-run the same command to update. (Run it from the project folder; it uploads the current directory.)

### Recommended: cache headers

Add a `_headers` file in the repo root, same syntax as Netlify:

```
/
  Cache-Control: no-cache

/sw.js
  Cache-Control: no-cache

/index.html
  Cache-Control: no-cache

/js/*
  Cache-Control: no-cache

/css/*
  Cache-Control: no-cache
```

### Custom domain

Project → **Custom domains → Set up a custom domain**. If the domain's DNS is on Cloudflare it configures the record for you; otherwise add the CNAME it displays.

---

## 4. Vercel

### Option A: import from GitHub

1. Sign in at [vercel.com](https://vercel.com) and choose **Add New → Project**.
2. Import `ember-cavern-3d`.
3. Configure:
   - **Framework Preset:** Other
   - **Build Command:** leave empty
   - **Output Directory:** leave empty (the repo root is served)
   - **Install Command:** leave empty
4. **Deploy.** You get `https://ember-cavern-3d.vercel.app` (or similar). Pushes to `main` redeploy; other branches get preview URLs.

### Option B: CLI

```bash
npm install -g vercel
vercel login
vercel            # preview deploy
vercel --prod     # production deploy
```

Answer the prompts: link to a new project, directory `./`, no build settings.

### Recommended: cache headers

Create `vercel.json` in the repo root:

```json
{
  "headers": [
    { "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
    { "source": "/", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
    { "source": "/index.html", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
    { "source": "/js/(.*)", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
    { "source": "/css/(.*)", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] }
  ]
}
```

### Custom domain

Project → **Settings → Domains → Add**, then create the DNS record Vercel shows (CNAME for a subdomain, A record for an apex domain).

---

## 5. AWS S3 + CloudFront

This is the production-grade way to host a static site on AWS: a **private** S3 bucket holds the files and **CloudFront** serves them over HTTPS. Do not use S3's built-in "static website hosting" endpoint for this: it is HTTP only, so the service worker would not register.

Prerequisites: an AWS account, the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) configured (`aws configure` or SSO), and permission to create S3 buckets and CloudFront distributions. Examples use the region `us-east-1`; replace `BUCKET` with a globally unique name such as `ember-cavern-3d-<your-name>`.

### Step 1: create a private bucket

```bash
export BUCKET=ember-cavern-3d-yourname
export REGION=us-east-1

aws s3api create-bucket --bucket "$BUCKET" --region "$REGION"
# (for any region other than us-east-1 add:
#  --create-bucket-configuration LocationConstraint=$REGION)

aws s3api put-public-access-block --bucket "$BUCKET" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

Keep **all public access blocked**. CloudFront will read the bucket through a signed origin identity instead.

### Step 2: upload the site

Run from the project folder:

```bash
# 1) everything, revalidated on each visit (see "Serve the code with no-cache" above)
aws s3 sync . "s3://$BUCKET" --delete \
  --exclude ".git/*" --exclude ".github/*" --exclude "docs/*" \
  --exclude "README.md" --exclude ".gitignore" --exclude "*.DS_Store" \
  --exclude "_headers" --exclude "vercel.json" --exclude "node_modules/*" \
  --cache-control "no-cache"

# 2) files that must always be revalidated (so updates reach players)
aws s3 cp index.html "s3://$BUCKET/index.html" \
  --cache-control "no-cache" --content-type "text/html; charset=utf-8"
aws s3 cp sw.js "s3://$BUCKET/sw.js" \
  --cache-control "no-cache" --content-type "application/javascript"

# 3) correct MIME types for the less common files
aws s3 cp manifest.webmanifest "s3://$BUCKET/manifest.webmanifest" \
  --cache-control "public, max-age=3600" --content-type "application/manifest+json"
aws s3 cp fonts/PressStart2P.ttf "s3://$BUCKET/fonts/PressStart2P.ttf" \
  --cache-control "public, max-age=31536000, immutable" --content-type "font/ttf"
aws s3 cp icon.svg "s3://$BUCKET/icon.svg" \
  --cache-control "public, max-age=3600" --content-type "image/svg+xml"
for f in icon-180.png icon-192.png icon-512.png icon-maskable-512.png; do
  aws s3 cp "$f" "s3://$BUCKET/$f" --cache-control "public, max-age=3600" --content-type "image/png"
done
```

Check: `aws s3 ls "s3://$BUCKET" --recursive` should list the 8 site files.

### Step 3: create the CloudFront distribution

In the AWS console (CloudFront is a global service):

1. **CloudFront → Create distribution.**
2. **Origin domain:** pick your S3 bucket from the dropdown (the `BUCKET.s3.<region>.amazonaws.com` entry, **not** the "website endpoint").
3. **Origin access:** choose **Origin access control settings (recommended)** → **Create new OAC** (defaults are fine: *Sign requests*).
4. **Viewer protocol policy:** *Redirect HTTP to HTTPS*.
5. **Allowed HTTP methods:** GET, HEAD.
6. **Cache policy:** *CachingOptimized*. Leave **Compress objects automatically** on.
7. **Default root object:** `index.html`.
8. **Web Application Firewall:** optional. For a hobby game you can choose *Do not enable*.
9. **Create distribution.** The console then shows a banner: **"The S3 bucket policy needs to be updated"** with a **Copy policy** button. Copy it.

### Step 4: allow CloudFront to read the bucket

Console: **S3 → your bucket → Permissions → Bucket policy → Edit**, paste the copied policy, save. It has this shape (yours is pre-filled with your account and distribution IDs):

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "AllowCloudFrontServicePrincipalReadOnly",
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::BUCKET/*",
    "Condition": {
      "StringEquals": {
        "AWS:SourceArn": "arn:aws:cloudfront::ACCOUNT_ID:distribution/DISTRIBUTION_ID"
      }
    }
  }]
}
```

Wait for the distribution status to change from *Deploying* to *Enabled* (a few minutes), then open `https://<distribution-id>.cloudfront.net`. The game should load.

### Step 5 (optional): custom domain with HTTPS

1. **Certificate:** in **AWS Certificate Manager**, switch the region to **US East (N. Virginia) us-east-1** (CloudFront only accepts certificates from there). **Request a public certificate** for `play.example.com`, choose DNS validation, and add the CNAME it gives you to your DNS. Wait for status *Issued*.
2. **CloudFront → your distribution → Settings → Edit:** add `play.example.com` under **Alternate domain name (CNAME)** and select the certificate. Save.
3. **DNS:** create a record pointing `play.example.com` to the distribution domain (`dxxxx.cloudfront.net`).
   - Route 53: an **A (Alias)** record, plus **AAAA (Alias)** if IPv6 is enabled, targeting the CloudFront distribution.
   - Other DNS providers: a **CNAME** record.

### Updating the site

```bash
# after changing files (remember to bump CACHE in sw.js)
aws s3 sync . "s3://$BUCKET" --delete \
  --exclude ".git/*" --exclude ".github/*" --exclude "docs/*" \
  --exclude "README.md" --exclude ".gitignore" --exclude "*.DS_Store" \
  --exclude "_headers" --exclude "vercel.json" --exclude "node_modules/*" \
  --cache-control "no-cache"
aws s3 cp index.html "s3://$BUCKET/index.html" --cache-control "no-cache" --content-type "text/html; charset=utf-8"
aws s3 cp sw.js "s3://$BUCKET/sw.js" --cache-control "no-cache" --content-type "application/javascript"
# if you changed manifest.webmanifest, the icons or the font, also re-run the step 3) `aws s3 cp ... --content-type` commands from Step 2

aws cloudfront create-invalidation --distribution-id DISTRIBUTION_ID \
  --paths "/index.html" "/sw.js" "/js/*" "/css/*" "/manifest.webmanifest"
```

The first 1,000 invalidation paths per month are free at the time of writing; check current pricing.

### Troubleshooting (AWS)

- **`AccessDenied` XML page:** the bucket policy from step 4 is missing or points at the wrong distribution, or you picked the website endpoint as the origin.
- **Blank page and 403 for `/`:** the **Default root object** is not set to `index.html`.
- **Font or manifest not applied:** wrong `Content-Type` on the object. Re-run the `aws s3 cp ... --content-type` commands in step 2.
- **Old version still showing after an update:** the invalidation hasn't finished, or you forgot to bump `CACHE` in `sw.js`.
- **Clean-up when you're done:** disable and delete the distribution, then empty and delete the bucket (`aws s3 rb "s3://$BUCKET" --force`), to avoid ongoing charges.

---

## 6. Optional hardening: security headers

If your host lets you set response headers, these are safe for this site. Test in the browser console after enabling; a blocked resource shows up as a "Refused to load..." message.

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```

`'unsafe-inline'` for styles is needed because `index.html` and the game's HUD and editor use inline `style` attributes. Remove `frame-ancestors 'none'` if you want other sites to be able to embed the game in an iframe.

On Netlify and Cloudflare Pages add these lines under a `/*` block in `_headers`; on Vercel use `vercel.json`; on CloudFront attach a **response headers policy** to the distribution. GitHub Pages does not allow custom headers.

---

## 7. Verify a deployment

Open the live URL and check:

1. **Title screen** shows "EMBER CAVERN 3D" in the pixel font (font file loaded).
2. **Enter** starts level 1; arrow keys and Space move and jump; no red errors in the DevTools console.
3. **Saves work:** clear level 1 (or collect some gems, then choose MAIN MENU from the pause menu), reload, and the title screen still shows your high score and unlocked levels.
4. **Offline cache:** DevTools → **Application → Service Workers** shows `sw.js` as activated. Tick **Offline** and reload: the game should still load.
5. **Installable:** in Chrome the address bar shows an install icon (the manifest and icon are valid).

### Common problems

| Symptom | Likely cause | Fix |
|---|---|---|
| Players still see the old version | Service worker cache | Bump `CACHE` in `sw.js`, redeploy; ask players to reload twice |
| Black screen, console says WebGL error | Browser has hardware acceleration disabled | Enable it in browser settings; not a hosting issue |
| `three.min.js` or `game.js` 404 | Files uploaded to the wrong folder level | `js/` must sit next to `index.html` |
| Pixel font missing | `.ttf` served with a wrong type or blocked by CSP | Serve as `font/ttf`; make sure CSP `font-src` allows `'self'` |
| "Service worker registration" never happens | Site served over plain HTTP | Use HTTPS |
| Progress lost after moving domains | `localStorage` is per domain | Expected; players can re-unlock levels, or export their editor level text first |
