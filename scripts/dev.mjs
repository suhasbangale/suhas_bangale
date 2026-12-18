// Local preview: `npm run dev`, then open http://localhost:4173
// It serves the site and imitates the few GitHub API calls the admin page uses,
// writing to this folder instead of GitHub, so the admin page can be tried without a token.
import http from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.env.PORT || 4173;
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' };
const store = new Map();
const keep = (v) => { const id = randomBytes(32).toString('hex'); store.set(id, v); return id; };
let head = keep({ tree: 'start' });

const inside = (p) => {
  const full = path.resolve(ROOT, p), rel = path.relative(ROOT, full);
  return rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep).includes('.git') ? null : full;
};

async function api(method, route, body) {
  const is = (m, re) => method === m && route.match(re);
  let m;
  if (is('GET', /^$/)) return { full_name: 'this folder', permissions: { push: true } };
  if (is('GET', /^\/git\/ref\/heads\/main$/)) return { object: { sha: head } };
  if ((m = is('GET', /^\/git\/commits\/(\w+)$/))) return { tree: { sha: store.get(m[1]).tree } };
  if (is('GET', /^\/contents\/content\/site\.json$/)) return readFile(inside('content/site.json'));
  if (is('POST', /^\/git\/blobs$/)) return { sha: keep(Buffer.from(body.content, body.encoding)) };
  if (is('POST', /^\/git\/trees$/)) return { sha: keep(body.tree) };
  if (is('POST', /^\/git\/commits$/)) return { sha: keep({ tree: body.tree }) };
  if (is('PATCH', /^\/git\/refs\/heads\/main$/)) {
    for (const f of store.get(store.get(body.sha).tree)) {
      const full = /^(media|content)\//.test(f.path) && inside(f.path);
      if (!full) throw new Error(`refused: ${f.path}`);
      if (f.sha === null) { await rm(full, { force: true }); continue; }
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, f.content ?? store.get(f.sha));
    }
    head = body.sha;
    return { object: { sha: head } };
  }
  return null;
}

http.createServer(async (req, res) => {
  const send = (code, type, data) => res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }).end(data);
  try {
    // Only answer this machine's own pages, so other websites cannot write files here.
    const mine = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    if (!mine.includes(req.headers.host)) return send(403, 'text/plain', 'Forbidden');
    if (req.headers.origin && !mine.some((o) => req.headers.origin === `http://${o}`)) return send(403, 'text/plain', 'Forbidden');

    const { pathname } = new URL(req.url, `http://localhost:${PORT}`);
    const call = pathname.match(/^\/api\/repos\/[^/]+\/[^/]+(.*)$/);
    if (call) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const out = await api(req.method, call[1], chunks.length ? JSON.parse(Buffer.concat(chunks)) : null);
      return out ? send(200, TYPES.json, Buffer.isBuffer(out) ? out : JSON.stringify(out)) : send(404, TYPES.json, '{"message":"Not Found"}');
    }
    if (pathname.endsWith('/admin')) return res.writeHead(301, { location: '/admin/' }).end();
    const file = inside(`.${decodeURIComponent(pathname)}${pathname.endsWith('/') ? 'index.html' : ''}`);
    if (!file) return send(404, 'text/plain', 'Not found');
    send(200, TYPES[path.extname(file).slice(1)] || 'application/octet-stream', await readFile(file));
  } catch (err) {
    if (['ENOENT', 'EISDIR'].includes(err.code)) return send(404, 'text/plain', 'Not found');
    console.error(err);
    send(500, TYPES.json, JSON.stringify({ message: err.message }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Site   http://localhost:${PORT}\nAdmin  http://localhost:${PORT}/admin/`));
