// The dashboard's HTTP server. It only reads and writes <project>/scrum/ and never talks to Claude Code directly.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import { decideApproval } from '../../../../plugin/scripts/lib/approvals.mjs';
import { reorderBacklog } from '../../../../plugin/scripts/lib/backlog.mjs';
import { setSchemaDir } from '../../../../plugin/scripts/lib/schema.mjs';
import { ScrumError, scrumDir } from '../../../../plugin/scripts/lib/store.mjs';
import { buildSnapshot } from './snapshot';

export interface DashboardOptions {
  /** The project root (the directory that contains scrum/). */
  root: string;
  /** The directory that holds the plugin's schema files. */
  schemaDir: string;
  /** The directory that holds the built SPA. When omitted only the API is served (in development Vite serves the pages). */
  webDir?: string;
  /** Extra origins allowed in development (the Vite dev server). */
  extraOrigins?: string[];
}

export interface Dashboard {
  server: http.Server;
  /** Listens on a 127.0.0.1 port. When the port is taken, the following ports are tried in turn. */
  listen(port: number, attempts?: number): Promise<number>;
  close(): Promise<void>;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.feature': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

/**
 * An error the dashboard server itself reports. `code` is stable, so the page can show a localized text
 * for the common ones; `message` is English and is what API clients and logs see.
 */
export type ErrorCode =
  | 'invalid_request'
  | 'forbidden_host'
  | 'forbidden_origin'
  | 'forbidden_path'
  | 'not_found'
  | 'method_not_allowed'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'internal_error';

class HttpError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const outsideScrum = () => new HttpError(403, 'forbidden_path', 'Only files inside scrum/ can be read');
const localIsPrivate = () => new HttpError(403, 'forbidden_path', 'scrum/.local/ cannot be read');

/**
 * Resolves the path in a request to a real file inside scrum/.
 * Rejected: absolute paths, .., .local/, and symlinks that point outside scrum/.
 */
export function resolveScrumFile(root: string, requested: string): string {
  if (typeof requested !== 'string' || !requested || requested.includes('\0')) throw new HttpError(400, 'invalid_request', 'The path parameter is missing');
  const normalized = requested.replace(/\\/g, '/');
  if (path.isAbsolute(normalized) || /^[a-zA-Z]:/.test(normalized)) throw outsideScrum();
  const base = scrumDir(root);
  const abs = path.resolve(root, normalized);
  if (abs !== base && !abs.startsWith(base + path.sep)) throw outsideScrum();
  const inside = path.relative(base, abs).split(path.sep);
  if (inside[0] === '.local') throw localIsPrivate();
  let real: string;
  let realBase: string;
  try {
    real = fs.realpathSync(abs);
    realBase = fs.realpathSync(base);
  } catch {
    throw new HttpError(404, 'not_found', `File not found: ${normalized}`);
  }
  if (!real.startsWith(realBase + path.sep)) throw outsideScrum();
  if (path.relative(realBase, real).split(path.sep)[0] === '.local') throw localIsPrivate();
  if (!fs.statSync(real).isFile()) throw new HttpError(404, 'not_found', `File not found: ${normalized}`);
  return real;
}

export function createDashboard(options: DashboardOptions): Dashboard {
  const root = path.resolve(options.root);
  setSchemaDir(options.schemaDir);

  let port = 0;
  const clients = new Set<http.ServerResponse>();
  let watcher: FSWatcher | null = null;
  let heartbeat: NodeJS.Timeout | null = null;
  let debounce: NodeJS.Timeout | null = null;
  const changed = new Set<string>();

  const ownHosts = () => [`127.0.0.1:${port}`, `localhost:${port}`];
  const ownOrigins = () => [...ownHosts().map((h) => `http://${h}`), ...(options.extraOrigins ?? [])];

  function sendJson(res: http.ServerResponse, status: number, body: unknown) {
    const text = JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(text);
  }

  /** Requests that change data must come from the dashboard's own page. Requests started by any other site are rejected. */
  const crossSite = () => new HttpError(403, 'forbidden_origin', 'Cross-site request rejected');
  function assertSameOrigin(req: http.IncomingMessage) {
    const origin = req.headers.origin;
    if (!origin || !ownOrigins().includes(origin)) throw crossSite();
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin' && !(options.extraOrigins ?? []).includes(origin)) throw crossSite();
    if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
      throw new HttpError(415, 'unsupported_media_type', 'Content-Type must be application/json');
    }
  }

  function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size > 64 * 1024) {
          reject(new HttpError(413, 'payload_too_large', 'The request body is too large'));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => {
        try {
          const v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
          resolve(v);
        } catch {
          reject(new HttpError(400, 'invalid_request', 'The request body is not valid JSON'));
        }
      });
      req.on('error', reject);
    });
  }

  function serveScrumFile(res: http.ServerResponse, requested: string) {
    const file = resolveScrumFile(root, requested);
    const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      // Mockups and the like are HTML generated by the agent: even when opened directly in a new tab they run in
      // an isolated origin, so scripts in the page cannot call the dashboard's API.
      'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-popups allow-modals',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    fs.createReadStream(file).pipe(res);
  }

  function serveStatic(res: http.ServerResponse, pathname: string) {
    const webDir = options.webDir;
    if (!webDir || !fs.existsSync(path.join(webDir, 'index.html'))) {
      throw new HttpError(404, 'not_found', 'The pages are not built yet. Run pnpm build first (in development, open the Vite address instead)');
    }
    let file = path.resolve(webDir, '.' + path.posix.normalize('/' + decodeURIComponent(pathname)));
    if (!file.startsWith(webDir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      // A missing static asset (a path with an extension) is a 404; everything else goes to the client-side router.
      if (path.extname(pathname) && pathname !== '/index.html') throw new HttpError(404, 'not_found', 'Not found');
      file = path.join(webDir, 'index.html');
    }
    const isIndex = path.basename(file) === 'index.html';
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': isIndex ? 'no-store' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      ...(isIndex ? { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' } : {}),
    });
    fs.createReadStream(file).pipe(res);
  }

  function openStream(req: http.IncomingMessage, res: http.ServerResponse) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    res.write(`event: hello\ndata: ${JSON.stringify({ root })}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
  }

  function broadcast(event: string, data: unknown) {
    const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const c of clients) c.write(msg);
  }

  function onFsEvent(file: string) {
    changed.add(path.relative(root, file).split(path.sep).join('/'));
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => {
      const paths = [...changed].slice(0, 200);
      changed.clear();
      broadcast('change', { paths, at: Date.now() });
    }, 120);
  }

  async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
    // DNS rebinding protection: only accept requests addressed to this machine.
    const host = req.headers.host ?? '';
    const allowedHosts = [...ownHosts(), ...(options.extraOrigins ?? []).map((o) => o.replace(/^https?:\/\//, ''))];
    if (!allowedHosts.includes(host)) throw new HttpError(403, 'forbidden_host', 'Host not allowed');

    const url = new URL(req.url ?? '/', `http://${host}`);
    const p = url.pathname;
    const method = req.method ?? 'GET';

    if (p.startsWith('/api/')) {
      if (method === 'GET' && p === '/api/health') return sendJson(res, 200, { ok: true, root, pid: process.pid });
      if (method === 'GET' && p === '/api/snapshot') return sendJson(res, 200, buildSnapshot(root));
      if (method === 'GET' && p === '/api/stream') return openStream(req, res);
      if (method === 'GET' && p === '/api/file') return serveScrumFile(res, url.searchParams.get('path') ?? '');

      const decide = /^\/api\/approvals\/(APR-\d{4,})\/decide$/.exec(p);
      if (method === 'POST' && decide) {
        assertSameOrigin(req);
        const body = await readBody(req);
        const status = body.status;
        if (status !== 'approved' && status !== 'rejected') throw new HttpError(400, 'invalid_request', 'status must be approved or rejected');
        const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 4000) : '';
        const choice = typeof body.choice === 'string' && body.choice ? body.choice : null;
        // The library is untyped JS, so the type of choice is inferred as null.
        const decision = { comment, choice, via: 'dashboard' } as unknown as Parameters<typeof decideApproval>[3];
        const approval = decideApproval(root, decide[1], status, decision);
        return sendJson(res, 200, { approval });
      }
      if (method === 'POST' && p === '/api/backlog/reorder') {
        assertSameOrigin(req);
        const body = await readBody(req);
        const ids = body.ids;
        if (!Array.isArray(ids) || !ids.length || ids.some((i) => typeof i !== 'string' || !/^US-\d+$/.test(i))) {
          throw new HttpError(400, 'invalid_request', 'ids must be an array of Story IDs');
        }
        const items = reorderBacklog(root, ids as string[]);
        return sendJson(res, 200, { order: items.map((i: { id: string }) => i.id) });
      }
      const known = p === '/api/snapshot' || p === '/api/file' || decide || p === '/api/backlog/reorder';
      throw known ? new HttpError(405, 'method_not_allowed', 'Method not allowed') : new HttpError(404, 'not_found', 'No such endpoint');
    }

    if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'method_not_allowed', 'Method not allowed');
    return serveStatic(res, p);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e: unknown) => {
      if (res.headersSent) return res.end();
      if (e instanceof HttpError) return sendJson(res, e.status, { error: e.message, code: e.code });
      // Messages from the plugin library are English and specific to the situation; the page shows them as written.
      if (e instanceof ScrumError) return sendJson(res, 422, { error: e.message, code: 'scrum_error' });
      console.error(e);
      return sendJson(res, 500, { error: 'Internal server error', code: 'internal_error' });
    });
  });

  function tryListen(p: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const onError = (e: Error) => {
        server.off('listening', onListening);
        reject(e);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, '127.0.0.1');
    });
  }

  return {
    server,
    async listen(start: number, attempts = 50) {
      let lastError: unknown;
      for (let i = 0; i < attempts; i++) {
        try {
          await tryListen(start === 0 ? 0 : start + i);
          const addr = server.address();
          port = typeof addr === 'object' && addr ? addr.port : start + i;
          lastError = null;
          break;
        } catch (e) {
          lastError = e;
          if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') break;
        }
      }
      if (lastError) throw lastError;

      const base = scrumDir(root);
      const local = path.join(base, '.local');
      watcher = chokidar.watch(base, {
        ignoreInitial: true,
        ignored: (f: string) => f === local || f.startsWith(local + path.sep) || f.endsWith('.tmp'),
      });
      watcher.on('all', (_event, file) => onFsEvent(file));
      await new Promise<void>((resolve) => watcher!.once('ready', () => resolve()));
      heartbeat = setInterval(() => {
        for (const c of clients) c.write(': ping\n\n');
      }, 20000);
      heartbeat.unref();
      return port;
    },
    async close() {
      if (heartbeat) clearInterval(heartbeat);
      if (debounce) clearTimeout(debounce);
      await watcher?.close();
      for (const c of clients) c.end();
      clients.clear();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
    },
  };
}
