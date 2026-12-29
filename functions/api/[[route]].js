/* Ember Cavern 3D - optional sign-in and progress sync (Cloudflare Pages Functions + D1).

   Routes (all under /api/):
     GET    auth/google/start | auth/github/start        send the player to the provider
     GET    auth/google/callback | auth/github/callback  create a session, back to the game
     GET    me          {signedIn, provider, ...}
     GET    progress    the saved progress
     PUT    progress    merge the browser's progress with the saved one, return the result
     DELETE progress    clear the player's saved progress on the server
     GET    leaderboard top players who picked a nickname (no emails or real names)
     GET    levels      list published community levels (?sort=new|popular&q=&mine=1&limit=&offset=)
     GET    levels/:id  fetch one published level (rows + metadata)
     POST   levels      publish a level (Google sign-in ONLY)
     POST   levels/:id/play increment play count for a published level
     DELETE levels/:id  delete your own published level
     GET    unsubscribe one-click email opt-out via token (?token=...)
     POST   unsubscribe one-click email opt-out via token
     POST   logout      end this session
     DELETE account     delete the player's account, sessions and progress

     PUT    profile     {nickname, updatesOptIn} - the player's chosen nickname and email-updates choice (rate limited)

   What is stored: the provider name, a salted hash of the provider's account number, session-token hashes,
   the progress (best score, levels unlocked, stars), the nickname the player picks, and:
     Google: display name and verified email address (scopes openid email profile)
     GitHub: public username (no extra permissions; no email)
   The email is used for game updates only when the player ticks the (unticked by default) updates box. */

const SESSION_DAYS = 90, MAX_BODY = 4096, MAX_LEVEL_BODY = 8192, LEVELS = 999, MAX_STARS = 200, WRITE_GAP = 2;   /* seconds between saves per player */
const PUBLISH_GAP = 10, MAX_PUBLISHED_PER_USER = 20, ED_ROWS = 12, ED_MINW = 16, ED_MAXW = 120, ED_THEMES = 12, VALID_TILES = '.#^~wSDTGROJPEUABKFLHVM+CXQIYZ=';
const MAX_UNLOCK_JUMP = 6, MAX_SCORE_PER_LEVEL = 150000, MAX_SCORE_JUMP = 250000;
const enc = new TextEncoder();

const PROVIDERS = {
  google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid email profile' },
  github: { auth: 'https://github.com/login/oauth/authorize', token: 'https://github.com/login/oauth/access_token', scope: '' }
};

const now = () => Math.floor(Date.now() / 1000);
/* Where players see the game. Set PUBLIC_URL (e.g. https://gravitysolutions.in/ember-cavern) when the game is served
   from a sub-folder of another domain through a proxy; otherwise the request's own origin and "/" are used. */
function publicBase(req, env) {
  if (env.PUBLIC_URL) { const u = new URL(env.PUBLIC_URL); return { origin: u.origin, path: u.pathname.replace(/\/?$/, '/') }; }
  return { origin: new URL(req.url).origin, path: '/' };
}
const json = (data, status = 200, extra = []) => new Response(JSON.stringify(data), {
  status, headers: [['content-type', 'application/json; charset=utf-8'], ['cache-control', 'no-store'], ...extra]
});
function b64url(bytes) { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function randomToken(n = 32) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }
async function sha256hex(s) { const d = await crypto.subtle.digest('SHA-256', enc.encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
function getCookie(req, name) {
  for (const part of (req.headers.get('cookie') || '').split(/;\s*/)) {
    const i = part.indexOf('='); if (i > 0 && part.slice(0, i) === name) { try { return decodeURIComponent(part.slice(i + 1)); } catch (e) { return null; } }
  }
  return null;
}
const cookie = (name, value, maxAge, path) => `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
const redirect = (location, cookies = []) => new Response(null, { status: 302, headers: [['location', location], ['cache-control', 'no-store'], ...cookies.map(c => ['set-cookie', c])] });

/* ---------- progress: same rules as the game's own save loader ---------- */
function clean(d) {
  d = d && typeof d === 'object' ? d : {};
  const b = Math.floor(+d.best), u = Math.floor(+d.unlocked);
  return {
    best: Number.isFinite(b) && b > 0 ? Math.min(b, 1e9) : 0,
    unlocked: Number.isFinite(u) ? Math.max(1, Math.min(LEVELS, u)) : 1,
    stars: Array.isArray(d.stars) ? d.stars.slice(0, MAX_STARS).map(v => (Number.isFinite(+v) ? (+v | 0) & 7 : 0)) : []
  };
}
function merge(a, b) {   /* never lose anything: best score, most levels, every star */
  const stars = []; for (let i = 0; i < Math.max(a.stars.length, b.stars.length); i++) stars.push((a.stars[i] | 0) | (b.stars[i] | 0));
  return { best: Math.max(a.best, b.best), unlocked: Math.max(a.unlocked, b.unlocked), stars };
}
function checkPlausibleProgress(incoming, saved, hasRow) {
  /* 1. Trim stars beyond unlocked - 1 (can't have stars for locked levels) */
  if (incoming.stars.length > incoming.unlocked) incoming.stars = incoming.stars.slice(0, incoming.unlocked);
  /* 2. Cleared-star consistency (allow generous margin for secret warp zones skipping 2 levels) */
  const clearedCount = incoming.stars.reduce((t, v) => t + ((v & 1) ? 1 : 0), 0);
  if (incoming.unlocked > 3 && clearedCount < Math.floor((incoming.unlocked - 1) / 3)) {
    return 'Progress update rejected (inconsistent level data).';
  }
  /* 3. Reasonable score ceiling relative to unlocked levels */
  const maxByLevel = Math.max(MAX_SCORE_JUMP, incoming.unlocked * MAX_SCORE_PER_LEVEL);
  if (incoming.best > maxByLevel) {
    return 'Progress update rejected (implausible score).';
  }
  /* 4. Bound single-sync jumps when an existing server save already exists */
  if (hasRow) {
    if (incoming.unlocked > saved.unlocked + MAX_UNLOCK_JUMP) {
      return 'Progress update rejected (implausible level jump).';
    }
    if (incoming.best > saved.best + MAX_SCORE_JUMP && incoming.best > incoming.unlocked * MAX_SCORE_PER_LEVEL) {
      return 'Progress update rejected (implausible score jump).';
    }
  }
  return '';
}

/* ---------- nicknames ---------- */
const NICK_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{1,14}[A-Za-z0-9]$/;   /* 3-16 chars, letters/digits, inner space _ . - */
const RESERVED = ['admin', 'administrator', 'moderator', 'mod', 'support', 'staff', 'system', 'official', 'gravity solutions', 'ember cavern', 'null', 'undefined'];
function nickError(n) {
  if (typeof n !== 'string') return 'Pick a nickname.';
  n = n.trim().replace(/\s+/g, ' ');
  if (!NICK_RE.test(n)) return 'Nicknames are 3-16 letters or numbers (spaces, _ . - allowed inside).';
  if (RESERVED.includes(n.toLowerCase())) return 'That nickname is reserved - try another.';
  return '';
}
function suggestNick(name) {   /* a starting point from the Google name or GitHub username; the player can change it */
  if (!name) return null;
  let n = String(name).normalize('NFKD').replace(/[^A-Za-z0-9 _.-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 16).trim();
  n = n.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
  return nickError(n) ? null : n;
}

/* ---------- community levels ---------- */
function cleanLevelPayload(b) {
  b = b && typeof b === 'object' ? b : {};
  const title = typeof b.title === 'string' ? b.title.trim().replace(/\s+/g, ' ') : '';
  if (title.length < 3 || title.length > 40) return { err: 'Level title must be 3-40 characters.' };
  if (/[\x00-\x1f\x7f]/.test(title)) return { err: 'Level title contains invalid characters.' };
  const description = typeof b.description === 'string' ? b.description.trim().replace(/\s+/g, ' ').slice(0, 140) : '';
  if (/[\x00-\x1f\x7f]/.test(description)) return { err: 'Description contains invalid characters.' };
  const theme = Math.max(0, Math.min(ED_THEMES - 1, Math.floor(+b.theme) || 0));
  const ufoFire = b.ufoFire !== false ? 1 : 0;
  const spdNum = parseFloat(b.speed);
  const speed = Number.isFinite(spdNum) ? Math.max(0.5, Math.min(2, +spdNum.toFixed(2))) : 1;
  if (!Array.isArray(b.rows) || b.rows.length !== ED_ROWS) return { err: 'Level must have exactly ' + ED_ROWS + ' rows.' };
  const rows = b.rows.map(r => (typeof r === 'string' ? r : ''));
  const width = rows[0].length;
  if (width < ED_MINW || width > ED_MAXW) return { err: 'Level width must be between ' + ED_MINW + ' and ' + ED_MAXW + '.' };
  let sCount = 0, dCount = 0, tCount = 0;
  for (const r of rows) {
    if (r.length !== width) return { err: 'All rows must be the same width.' };
    for (const ch of r) {
      if (VALID_TILES.indexOf(ch) < 0) return { err: 'Unknown tile "' + ch + '" in level.' };
      if (ch === 'S') sCount++; else if (ch === 'D') dCount++; else if (ch === 'T') tCount++;
    }
  }
  if (sCount !== 1 || dCount !== 1 || tCount !== 1) return { err: 'Level must have exactly one Start (S), Door (D), and Trophy (T).' };
  const rawPack = '1|' + theme + '|' + rows.map(r => r.replace(/(.)\1{2,}/g, (m, c) => c + m.length)).join('/');
  const code = btoa(rawPack).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 6000);
  return { title, description, theme, ufoFire, speed, width, rows, code };
}
function fmtLevelRow(r, viewerId, includeRows) {
  const out = {
    id: r.id,
    title: r.title,
    description: r.description || '',
    author: r.author || 'Explorer',
    theme: r.theme | 0,
    ufoFire: r.ufo_fire === 1,
    speed: +r.speed || 1,
    width: r.width | 0,
    plays: r.plays | 0,
    createdAt: r.created_at | 0,
    isOwner: !!(viewerId && r.user_id === viewerId)
  };
  if (includeRows) {
    try { out.rows = JSON.parse(r.rows); } catch (_) { out.rows = []; }
    out.code = r.code || '';
  }
  return out;
}

/* ---------- sessions ---------- */
async function currentUser(req, env) {
  const t = getCookie(req, 'ec_sess'); if (!t || t.length > 100) return null;
  return await env.DB.prepare('SELECT s.user_id AS id, u.provider AS provider, u.nickname AS nickname, u.provider_name AS providerName, u.email AS email, u.updates_opt_in AS optIn, u.profile_updated_at AS profileUpdatedAt, u.unsubscribe_token AS unsubToken FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256hex(t), now()).first();
}
const sameOrigin = (req, env) => { const o = req.headers.get('origin'); return !o || o === new URL(req.url).origin || o === publicBase(req, env).origin; };

/* ---------- sign-in ---------- */
async function authStart(provider, req, env) {
  const p = PROVIDERS[provider], id = env[provider.toUpperCase() + '_CLIENT_ID'];
  if (!p || !id) return json({ error: 'Sign-in is not set up on this server.' }, 503);
  const pub = publicBase(req, env), state = randomToken(16), verifier = randomToken(32);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(verifier))));
  const q = new URLSearchParams({ client_id: id, redirect_uri: `${pub.origin}${pub.path}api/auth/${provider}/callback`, response_type: 'code', state, code_challenge: challenge, code_challenge_method: 'S256' });
  if (p.scope) q.set('scope', p.scope);
  if (provider === 'google') q.set('prompt', 'select_account');
  return redirect(p.auth + '?' + q, [cookie('ec_oauth', state + '.' + verifier, 600, pub.path + 'api/auth/')]);
}

async function providerSubject(provider, code, verifier, redirectUri, env) {
  const p = PROVIDERS[provider], id = env[provider.toUpperCase() + '_CLIENT_ID'], secret = env[provider.toUpperCase() + '_CLIENT_SECRET'];
  if (!id || !secret) return null;
  const body = new URLSearchParams({ client_id: id, client_secret: secret, code, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier });
  const tr = await fetch(p.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body });
  if (!tr.ok) return null;
  const tok = await tr.json();
  if (provider === 'google') {
    /* the ID token comes straight from Google's token endpoint over TLS, so its claims can be read directly */
    if (!tok.id_token) return null;
    let part = tok.id_token.split('.')[1] || ''; part = part.replace(/-/g, '+').replace(/_/g, '/'); while (part.length % 4) part += '=';
    const claims = JSON.parse(atob(part));
    if (claims.aud !== id || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || !(claims.exp > now())) return null;
    if (!claims.sub) return null;
    const email = claims.email && claims.email_verified === true ? String(claims.email).slice(0, 254).toLowerCase() : null;
    return { subject: String(claims.sub), name: claims.name ? String(claims.name).slice(0, 80) : null, email };
  }
  if (!tok.access_token) return null;
  const ur = await fetch('https://api.github.com/user', { headers: { authorization: 'Bearer ' + tok.access_token, accept: 'application/vnd.github+json', 'user-agent': 'ember-cavern-3d' } });
  if (!ur.ok) return null;
  const u = await ur.json();
  return u && u.id ? { subject: String(u.id), name: u.login ? String(u.login).slice(0, 39) : null, email: null } : null;   /* GitHub: public username only */
}

async function authCallback(provider, req, env) {
  const url = new URL(req.url), pub = publicBase(req, env), home = pub.origin + pub.path, clearState = cookie('ec_oauth', '', 0, pub.path + 'api/auth/');
  const [state, verifier] = (getCookie(req, 'ec_oauth') || '').split('.');
  const code = url.searchParams.get('code');
  if (!PROVIDERS[provider] || !state || !verifier || !code || url.searchParams.get('state') !== state) return redirect(home + '#signin=failed', [clearState]);
  let who = null;
  try { who = await providerSubject(provider, code, verifier, `${home}api/auth/${provider}/callback`, env); } catch (e) { who = null; }
  if (!who || !who.subject) return redirect(home + '#signin=failed', [clearState]);
  const t = now(), key = await sha256hex(provider + ':' + who.subject + ':' + (env.ID_PEPPER || ''));
  await env.DB.prepare('INSERT OR IGNORE INTO users (provider, subject_hash, created_at) VALUES (?, ?, ?)').bind(provider, key, t).run();
  /* refresh name/email on every sign-in, so a changed Google email or name stays current */
  await env.DB.prepare('UPDATE users SET provider_name = ?, email = COALESCE(?, email) WHERE provider = ? AND subject_hash = ?')
    .bind(who.name, who.email, provider, key).run();
  const user = await env.DB.prepare('SELECT id FROM users WHERE provider = ? AND subject_hash = ?').bind(provider, key).first();
  const token = randomToken(32);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256hex(token), user.id, t + SESSION_DAYS * 86400)
  ]);
  return redirect(home + '#signin=ok', [clearState, cookie('ec_sess', token, SESSION_DAYS * 86400, pub.path)]);
}

/* ---------- router ---------- */
async function route({ request: req, env, params }) {
  const path = (Array.isArray(params.route) ? params.route : [params.route || '']).join('/'), m = req.method;
  const auth = /^auth\/(google|github)\/(start|callback)$/.exec(path);
  if (auth && m === 'GET') return auth[2] === 'start' ? authStart(auth[1], req, env) : authCallback(auth[1], req, env);
  if (!env.DB) return json({ error: 'Database is not set up on this server.' }, 503);

  if (path === 'me' && m === 'GET') {
    const u = await currentUser(req, env);
    const providers = Object.keys(PROVIDERS).filter(p => env[p.toUpperCase() + '_CLIENT_ID']);
    return json(u ? { signedIn: true, provider: u.provider, providers, nickname: u.nickname || null, suggestedNickname: suggestNick(u.providerName),
      email: u.email || null, updatesOptIn: u.optIn === 1 } : { signedIn: false, providers });
  }
  if (path === 'progress' && (m === 'GET' || m === 'PUT' || m === 'DELETE')) {
    const u = await currentUser(req, env); if (!u) return json({ error: 'Not signed in.' }, 401);
    if (m === 'DELETE') {
      if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
      await env.DB.prepare('DELETE FROM progress WHERE user_id = ?').bind(u.id).run();
      return json(clean({}));
    }
    const row = await env.DB.prepare('SELECT data, updated_at FROM progress WHERE user_id = ?').bind(u.id).first();
    const saved = clean(row ? JSON.parse(row.data) : {});
    if (m === 'GET') return json(saved);
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    if (row && now() - row.updated_at < WRITE_GAP) return json({ error: 'Too many saves, try again in a moment.' }, 429, [['retry-after', String(WRITE_GAP)]]);
    const text = await req.text(); if (text.length > MAX_BODY) return json({ error: 'Too large.' }, 413);
    let incoming; try { incoming = clean(JSON.parse(text)); } catch (e) { return json({ error: 'Bad data.' }, 400); }
    const bad = checkPlausibleProgress(incoming, saved, !!row);
    if (bad) return json({ error: bad }, 400);
    const merged = merge(saved, incoming);
    await env.DB.prepare('INSERT INTO progress (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
      .bind(u.id, JSON.stringify(merged), now()).run();
    return json(merged);
  }
  if (path === 'levels' && m === 'GET') {
    const url = new URL(req.url);
    const sort = url.searchParams.get('sort') === 'popular' ? 'popular' : 'new';
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 40);
    const mine = url.searchParams.get('mine') === '1';
    const lim = Math.max(1, Math.min(50, parseInt(url.searchParams.get('limit') || '30', 10) || 30));
    const off = Math.max(0, Math.min(500, parseInt(url.searchParams.get('offset') || '0', 10) || 0));
    const u = await currentUser(req, env);
    if (mine && !u) return json({ error: 'Not signed in.' }, 401);
    const conds = [], binds = [];
    if (mine) { conds.push('l.user_id = ?'); binds.push(u.id); }
    if (q) { conds.push('(lower(l.title) LIKE ? OR lower(COALESCE(u.nickname, "")) LIKE ?)'); const like = '%' + q.replace(/[%_]/g, '') + '%'; binds.push(like, like); }
    const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
    const order = sort === 'popular' ? 'l.plays DESC, l.created_at DESC' : 'l.created_at DESC';
    const sql = `SELECT l.id, l.user_id, l.title, l.description, l.theme, l.ufo_fire, l.speed, l.width, l.plays, l.created_at, u.nickname AS author
                 FROM published_levels l
                 JOIN users u ON u.id = l.user_id
                 ${where}
                 ORDER BY ${order}
                 LIMIT ? OFFSET ?`;
    const res = await env.DB.prepare(sql).bind(...binds, lim, off).all();
    const list = (res && Array.isArray(res.results) ? res.results : []).map(r => fmtLevelRow(r, u ? u.id : null, false));
    return json({ levels: list }, 200, [['cache-control', 'no-store']]);
  }
  if (path === 'levels' && m === 'POST') {
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    const u = await currentUser(req, env);
    if (!u) return json({ error: 'Sign in with Google to publish levels.' }, 401);
    if (u.provider !== 'google') return json({ error: 'Publishing levels requires Google sign-in.' }, 403);
    const t = now();
    const recent = await env.DB.prepare('SELECT COUNT(*) AS cnt, MAX(updated_at) AS lastAt FROM published_levels WHERE user_id = ?').bind(u.id).first();
    if (recent && recent.lastAt && t - recent.lastAt < PUBLISH_GAP) {
      return json({ error: 'Please wait ' + PUBLISH_GAP + ' seconds before publishing again.' }, 429, [['retry-after', String(PUBLISH_GAP)]]);
    }
    if (recent && (recent.cnt | 0) >= MAX_PUBLISHED_PER_USER) {
      return json({ error: 'You can publish up to ' + MAX_PUBLISHED_PER_USER + ' levels. Delete an older one first.' }, 400);
    }
    const text = await req.text(); if (text.length > MAX_LEVEL_BODY) return json({ error: 'Level data is too large.' }, 413);
    let body; try { body = JSON.parse(text); } catch (e) { return json({ error: 'Bad data.' }, 400); }
    const cleaned = cleanLevelPayload(body);
    if (cleaned.err) return json({ error: cleaned.err }, 400);
    const ins = await env.DB.prepare(
      'INSERT INTO published_levels (user_id, title, description, theme, ufo_fire, speed, width, rows, code, plays, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
    ).bind(u.id, cleaned.title, cleaned.description, cleaned.theme, cleaned.ufoFire, cleaned.speed, cleaned.width, JSON.stringify(cleaned.rows), cleaned.code, t, t).run();
    const id = ins && ins.meta && ins.meta.last_row_id ? ins.meta.last_row_id : null;
    return json({ id, title: cleaned.title, description: cleaned.description, theme: cleaned.theme, ufoFire: cleaned.ufoFire === 1, speed: cleaned.speed, width: cleaned.width, createdAt: t }, 201);
  }
  const lvlPlayM = /^levels\/([1-9]\d{0,9})\/play$/.exec(path);
  if (lvlPlayM && m === 'POST') {
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    const id = parseInt(lvlPlayM[1], 10);
    await env.DB.prepare('UPDATE published_levels SET plays = plays + 1 WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }
  const lvlM = /^levels\/([1-9]\d{0,9})$/.exec(path);
  if (lvlM && m === 'GET') {
    const id = parseInt(lvlM[1], 10);
    const u = await currentUser(req, env);
    const r = await env.DB.prepare(
      `SELECT l.id, l.user_id, l.title, l.description, l.theme, l.ufo_fire, l.speed, l.width, l.rows, l.code, l.plays, l.created_at, u.nickname AS author
       FROM published_levels l
       JOIN users u ON u.id = l.user_id
       WHERE l.id = ?`
    ).bind(id).first();
    if (!r) return json({ error: 'Level not found.' }, 404);
    return json(fmtLevelRow(r, u ? u.id : null, true), 200, [['cache-control', 'no-store']]);
  }
  if (lvlM && m === 'DELETE') {
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    const u = await currentUser(req, env); if (!u) return json({ error: 'Not signed in.' }, 401);
    const id = parseInt(lvlM[1], 10);
    const del = await env.DB.prepare('DELETE FROM published_levels WHERE id = ? AND user_id = ?').bind(id, u.id).run();
    if (!del || !del.meta || del.meta.changes === 0) return json({ error: 'Level not found or not yours.' }, 404);
    return json({ ok: true });
  }
  if (path === 'leaderboard' && m === 'GET') {
    const res = await env.DB.prepare(
      `SELECT u.nickname AS nickname, p.data AS data
       FROM progress p
       JOIN users u ON u.id = p.user_id
       WHERE u.nickname IS NOT NULL
       ORDER BY COALESCE(CAST(json_extract(p.data, '$.best') AS INTEGER), 0) DESC,
                COALESCE(CAST(json_extract(p.data, '$.unlocked') AS INTEGER), 1) DESC
       LIMIT 25`
    ).all();
    const rows = (res && Array.isArray(res.results) ? res.results : []).map((r, i) => {
      let d = {}; try { d = clean(JSON.parse(r.data)); } catch (_) { d = clean({}); }
      const stars = d.stars.reduce((t, v) => t + (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1), 0);
      return { rank: i + 1, nickname: r.nickname, best: d.best, unlocked: d.unlocked, stars };
    });
    return json({ entries: rows }, 200, [['cache-control', 'public, max-age=30']]);
  }
  if (path === 'profile' && m === 'PUT') {
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    const u = await currentUser(req, env); if (!u) return json({ error: 'Not signed in.' }, 401);
    const t = now();
    if (u.profileUpdatedAt && t - u.profileUpdatedAt < WRITE_GAP) {
      return json({ error: 'Please wait a moment before trying again.' }, 429, [['retry-after', String(WRITE_GAP)]]);
    }
    const text = await req.text(); if (text.length > 512) return json({ error: 'Too large.' }, 413);
    let body; try { body = JSON.parse(text); } catch (e) { return json({ error: 'Bad data.' }, 400); }
    let nickname = u.nickname, optIn = u.optIn === 1, optChanged = false;
    if (body.nickname !== undefined) {
      const err = nickError(body.nickname); if (err) return json({ error: err }, 400);
      nickname = String(body.nickname).trim().replace(/\s+/g, ' ');
      const taken = await env.DB.prepare('SELECT id FROM users WHERE lower(nickname) = lower(?) AND id <> ?').bind(nickname, u.id).first();
      if (taken) {
        await env.DB.prepare('UPDATE users SET profile_updated_at = ? WHERE id = ?').bind(t, u.id).run();
        return json({ error: 'That nickname is taken - try another.' }, 409);
      }
    }
    if (body.updatesOptIn !== undefined) { const v = body.updatesOptIn === true; if (v !== optIn) { optIn = v; optChanged = true; } }
    if (optIn && !u.email) optIn = false;   /* nothing to send to (e.g. GitHub sign-in) */
    const unsubToken = optIn ? (u.unsubToken || randomToken(24)) : null;
    try {
      await env.DB.prepare('UPDATE users SET nickname = ?, updates_opt_in = ?, opt_in_at = CASE WHEN ? THEN ? ELSE opt_in_at END, profile_updated_at = ?, unsubscribe_token = ? WHERE id = ?')
        .bind(nickname, optIn ? 1 : 0, optChanged ? 1 : 0, t, t, unsubToken, u.id).run();
    } catch (e) { return json({ error: 'That nickname is taken - try another.' }, 409); }
    return json({ nickname, updatesOptIn: optIn });
  }
  if (path === 'unsubscribe' && (m === 'GET' || m === 'POST')) {
    const url = new URL(req.url);
    let token = url.searchParams.get('token') || '';
    if (!token && m === 'POST') {
      try { const b = JSON.parse(await req.text()); token = typeof b.token === 'string' ? b.token : ''; } catch (_) {}
    }
    token = token.trim();
    const wantsJson = m === 'POST' || /application\/json/i.test(req.headers.get('accept') || '');
    if (!token || token.length > 100 || !/^[A-Za-z0-9_-]+$/.test(token)) {
      if (wantsJson) return json({ error: 'Invalid unsubscribe link.' }, 400);
      return new Response('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe - Ember Cavern 3D</title><body style="background:#0b0b16;color:#cfd6ff;font:16px/1.6 system-ui,sans-serif;padding:40px 20px;max-width:520px;margin:auto"><h1 style="color:#ff4b3a">Invalid link</h1><p>This unsubscribe link is not valid or has already been used.</p><p><a href="../" style="color:#6ef0ff">Back to Ember Cavern 3D</a></p></body></html>', { status: 400, headers: [['content-type', 'text/html; charset=utf-8'], ['cache-control', 'no-store']] });
    }
    const r = await env.DB.prepare('UPDATE users SET updates_opt_in = 0, opt_in_at = ?, unsubscribe_token = NULL WHERE unsubscribe_token = ?').bind(now(), token).run();
    const changed = r && r.meta && r.meta.changes > 0;
    if (wantsJson) return json({ ok: true, unsubscribed: !!changed });
    return new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribed - Ember Cavern 3D</title><body style="background:#0b0b16;color:#cfd6ff;font:16px/1.6 system-ui,sans-serif;padding:40px 20px;max-width:520px;margin:auto"><h1 style="color:#6dff8a">${changed ? 'Unsubscribed' : 'Already unsubscribed'}</h1><p>${changed ? 'You will no longer receive Ember Cavern 3D game update emails.' : 'This link has already been used or is no longer active.'}</p><p>You can change this preference any time from <b>CHANGE NAME</b> on the title screen.</p><p><a href="../" style="color:#6ef0ff">Back to Ember Cavern 3D</a></p></body></html>`, { status: 200, headers: [['content-type', 'text/html; charset=utf-8'], ['cache-control', 'no-store']] });
  }
  if (path === 'logout' && m === 'POST') {
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    const t = getCookie(req, 'ec_sess'); if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256hex(t)).run();
    return json({ ok: true }, 200, [['set-cookie', cookie('ec_sess', '', 0, publicBase(req, env).path)]]);
  }
  if (path === 'account' && m === 'DELETE') {
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    const u = await currentUser(req, env); if (!u) return json({ error: 'Not signed in.' }, 401);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM published_levels WHERE user_id = ?').bind(u.id),
      env.DB.prepare('DELETE FROM progress WHERE user_id = ?').bind(u.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id)
    ]);
    return json({ ok: true }, 200, [['set-cookie', cookie('ec_sess', '', 0, publicBase(req, env).path)]]);
  }
  return json({ error: 'Not found.' }, 404);
}

export async function onRequest(context) {
  try { return await route(context); } catch (e) { return json({ error: 'Server error.' }, 500); }
}
