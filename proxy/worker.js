/* Serves the game at https://gravitysolutions.in/ember-cavern/ by forwarding to the Cloudflare Pages project.
   - /ember-cavern            -> 301 to /ember-cavern/ (so relative paths and the service worker scope work)
   - /ember-cavern/<path>     -> PAGES_ORIGIN/<path>, same method, headers and body (sign-in, saves)
   - Location headers from Pages that point at "/x" or at PAGES_ORIGIN are rewritten to stay under /ember-cavern/
     (Pages turns /privacy.html into /privacy, for example).
   Everything else on the domain is passed through untouched. */
export default {
  async fetch(request, env) {
    const PREFIX = (env.PREFIX || '/ember-cavern').replace(/\/$/, '');
    const url = new URL(request.url);
    if (url.pathname === PREFIX) return Response.redirect(url.origin + PREFIX + '/' + url.search, 301);
    if (!url.pathname.startsWith(PREFIX + '/')) return fetch(request);

    const pages = new URL(env.PAGES_ORIGIN);
    const target = new URL(url.pathname.slice(PREFIX.length) + url.search, pages.origin);
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-host', url.host);
    headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
    const init = { method: request.method, headers, redirect: 'manual' };
    if (request.method !== 'GET' && request.method !== 'HEAD') init.body = await request.arrayBuffer();
    const res = await fetch(target.toString(), init);

    const loc = res.headers.get('location');
    if (!loc) return res;
    let fixed = loc;
    if (loc.startsWith(pages.origin)) fixed = url.origin + PREFIX + (loc.slice(pages.origin.length) || '/');
    else if (loc.startsWith('/') && !loc.startsWith('//') && !loc.startsWith(PREFIX + '/')) fixed = PREFIX + loc;
    if (fixed === loc) return res;
    const out = new Response(res.body, res);
    out.headers.set('location', fixed);
    return out;
  }
};
