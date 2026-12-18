/* Ember Cavern 3D - optional sign-in and progress sync (Cloudflare Pages Functions + D1).

   Routes (all under /api/):
     GET    auth/google/start | auth/github/start        send the player to the provider
     GET    auth/google/callback | auth/github/callback  create a session, back to the game
     GET    me          {signedIn, provider}
     GET    progress    the saved progress
     PUT    progress    merge the browser's progress with the saved one, return the result
     POST   logout      end this session
     DELETE account     delete the player's account, sessions and progress

   What is stored: the provider name, a salted hash of the provider's account number, session-token hashes
   and the progress (best score, levels unlocked, stars). No email address, no name, no profile picture.
   Google is asked only for "openid" (an account number); GitHub is asked for no extra permissions. */

const SESSION_DAYS = 90, MAX_BODY = 4096, LEVELS = 50, WRITE_GAP = 2;   /* seconds between saves per player */
const enc = new TextEncoder();

const PROVIDERS = {
  google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid' },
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
    stars: Array.isArray(d.stars) ? d.stars.slice(0, LEVELS).map(v => (Number.isFinite(+v) ? (+v | 0) & 7 : 0)) : []
  };
}
function merge(a, b) {   /* never lose anything: best score, most levels, every star */
  const stars = []; for (let i = 0; i < Math.max(a.stars.length, b.stars.length); i++) stars.push((a.stars[i] | 0) | (b.stars[i] | 0));
  return { best: Math.max(a.best, b.best), unlocked: Math.max(a.unlocked, b.unlocked), stars };
}

/* ---------- sessions ---------- */
async function currentUser(req, env) {
  const t = getCookie(req, 'ec_sess'); if (!t || t.length > 100) return null;
  return await env.DB.prepare('SELECT s.user_id AS id, u.provider AS provider FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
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
    return claims.sub ? String(claims.sub) : null;
  }
  if (!tok.access_token) return null;
  const ur = await fetch('https://api.github.com/user', { headers: { authorization: 'Bearer ' + tok.access_token, accept: 'application/vnd.github+json', 'user-agent': 'ember-cavern-3d' } });
  if (!ur.ok) return null;
  const u = await ur.json();
  return u && u.id ? String(u.id) : null;   /* only the account number is used; nothing else is kept */
}

async function authCallback(provider, req, env) {
  const url = new URL(req.url), pub = publicBase(req, env), home = pub.origin + pub.path, clearState = cookie('ec_oauth', '', 0, pub.path + 'api/auth/');
  const [state, verifier] = (getCookie(req, 'ec_oauth') || '').split('.');
  const code = url.searchParams.get('code');
  if (!PROVIDERS[provider] || !state || !verifier || !code || url.searchParams.get('state') !== state) return redirect(home + '#signin=failed', [clearState]);
  let subject = null;
  try { subject = await providerSubject(provider, code, verifier, `${home}api/auth/${provider}/callback`, env); } catch (e) { subject = null; }
  if (!subject) return redirect(home + '#signin=failed', [clearState]);
  const t = now(), key = await sha256hex(provider + ':' + subject + ':' + (env.ID_PEPPER || ''));
  await env.DB.prepare('INSERT OR IGNORE INTO users (provider, subject_hash, created_at) VALUES (?, ?, ?)').bind(provider, key, t).run();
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
    return json(u ? { signedIn: true, provider: u.provider, providers } : { signedIn: false, providers });
  }
  if (path === 'progress' && (m === 'GET' || m === 'PUT')) {
    const u = await currentUser(req, env); if (!u) return json({ error: 'Not signed in.' }, 401);
    const row = await env.DB.prepare('SELECT data, updated_at FROM progress WHERE user_id = ?').bind(u.id).first();
    const saved = clean(row ? JSON.parse(row.data) : {});
    if (m === 'GET') return json(saved);
    if (!sameOrigin(req, env)) return json({ error: 'Bad origin.' }, 403);
    if (row && now() - row.updated_at < WRITE_GAP) return json({ error: 'Too many saves, try again in a moment.' }, 429, [['retry-after', String(WRITE_GAP)]]);
    const text = await req.text(); if (text.length > MAX_BODY) return json({ error: 'Too large.' }, 413);
    let incoming; try { incoming = clean(JSON.parse(text)); } catch (e) { return json({ error: 'Bad data.' }, 400); }
    const merged = merge(saved, incoming);
    await env.DB.prepare('INSERT INTO progress (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
      .bind(u.id, JSON.stringify(merged), now()).run();
    return json(merged);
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
