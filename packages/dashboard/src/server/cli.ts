// Entry point of scrum-dashboard: start / stop / status (serve is the internal command that start launches in the background).
// The CLI is English only; the UI languages apply to the web page.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDashboard } from './app';

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PORT = 4310;

const HELP = `scrum-dashboard - the dashboard for the Scrumkit plugin

  scrum-dashboard start  [--project <dir>] [--port <port>] [--no-open] [--foreground]
  scrum-dashboard stop   [--project <dir>]
  scrum-dashboard status [--project <dir>]

  --project     Project directory. When omitted, the nearest directory that contains
                scrum/config.json is used, searching upward from the current directory
  --port        First port to try (default ${DEFAULT_PORT}; the following ports are used when it is taken)
  --no-open     Do not open the browser
  --foreground  Run in the foreground (by default it runs in the background and the command returns at once)
`;

class CliError extends Error {}

interface Info {
  pid: number;
  port: number;
  url: string;
  startedAt: string;
}

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('--')) flags[a.slice(2)] = true;
        else flags[a.slice(2)] = argv[++i];
      }
    } else positional.push(a);
  }
  return { positional, flags };
}

function findProject(flag: string | boolean | undefined): string {
  if (typeof flag === 'string') {
    const root = path.resolve(flag);
    if (!fs.existsSync(path.join(root, 'scrum', 'config.json'))) {
      throw new CliError(`${root} has no scrum/config.json. This project is not initialized yet: run /scrumkit:init in Claude Code first`);
    }
    return root;
  }
  if (process.env.SCRUM_PROJECT_DIR && fs.existsSync(path.join(process.env.SCRUM_PROJECT_DIR, 'scrum', 'config.json'))) {
    return path.resolve(process.env.SCRUM_PROJECT_DIR);
  }
  let dir = process.cwd();
  for (;;) {
    if (fs.existsSync(path.join(dir, 'scrum', 'config.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new CliError(
    `No scrum/config.json found in ${process.cwd()} or any parent directory. This project is not initialized yet: run /scrumkit:init in Claude Code first (or pass the project directory with --project)`,
  );
}

const infoFile = (root: string) => path.join(root, 'scrum', '.local', 'dashboard.json');

function readInfo(root: string): Info | null {
  try {
    const v = JSON.parse(fs.readFileSync(infoFile(root), 'utf8'));
    return typeof v?.pid === 'number' && typeof v?.port === 'number' ? v : null;
  } catch {
    return null;
  }
}

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Whether the process recorded in dashboard.json really is this project's dashboard. */
async function running(root: string): Promise<Info | null> {
  const info = readInfo(root);
  if (!info || !alive(info.pid)) return null;
  try {
    const res = await fetch(`http://127.0.0.1:${info.port}/api/health`, { signal: AbortSignal.timeout(1500) });
    const body = (await res.json()) as { root?: string };
    const same = body.root && fs.realpathSync(body.root) === fs.realpathSync(root);
    return same ? info : null;
  } catch {
    return null;
  }
}

function openBrowser(url: string) {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try {
    const child = spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch {
    // Failing to open the browser does not get in the way: the URL is printed.
  }
}

async function serve(root: string, startPort: number) {
  const webDir = path.join(here, 'web');
  const schemaDir = process.env.SCRUM_SCHEMA_DIR || path.join(here, 'schemas');
  const devOrigin = process.env.SCRUM_DASHBOARD_DEV_ORIGIN;
  const dashboard = createDashboard({ root, schemaDir, webDir, extraOrigins: devOrigin ? devOrigin.split(',') : [] });
  const port = await dashboard.listen(startPort);
  const info: Info = { pid: process.pid, port, url: `http://127.0.0.1:${port}`, startedAt: new Date().toISOString() };
  fs.mkdirSync(path.dirname(infoFile(root)), { recursive: true });
  fs.writeFileSync(infoFile(root), JSON.stringify(info, null, 2) + '\n');

  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    try {
      if (readInfo(root)?.pid === process.pid) fs.rmSync(infoFile(root), { force: true });
    } catch {
      // Best effort: a stale dashboard.json is detected and replaced on the next start.
    }
    dashboard.close().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return info;
}

async function start(root: string, flags: Record<string, string | boolean>) {
  const existing = await running(root);
  if (existing) {
    console.log(`Dashboard is already running: ${existing.url}`);
    if (!flags['no-open'] && flags.open !== false) openBrowser(existing.url);
    return;
  }
  const port = flags.port === undefined ? DEFAULT_PORT : Number(flags.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new CliError(`--port is not a valid port: ${flags.port}`);
  const open = !flags['no-open'];

  if (flags.foreground) {
    const info = await serve(root, port);
    console.log(`Dashboard started: ${info.url}\nProject: ${root}\nPress Ctrl+C to stop`);
    if (open) openBrowser(info.url);
    return;
  }

  fs.rmSync(infoFile(root), { force: true });
  const localDir = path.dirname(infoFile(root));
  fs.mkdirSync(localDir, { recursive: true });
  const logFile = path.join(localDir, 'dashboard.log');
  const log = fs.openSync(logFile, 'a');
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve', '--project', root, '--port', String(port)], {
    detached: true,
    stdio: ['ignore', log, log],
    env: process.env,
  });
  child.unref();
  fs.closeSync(log);

  let exited: number | null = null;
  child.on('exit', (code) => (exited = code ?? 1));
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && exited === null) {
    const info = readInfo(root);
    if (info && info.pid === child.pid) {
      console.log(`Dashboard started: ${info.url}\nProject: ${root}\nStop it with: scrum-dashboard stop`);
      if (open) openBrowser(info.url);
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new CliError(`The dashboard failed to start. Log: ${logFile}`);
}

async function stop(root: string) {
  const info = await running(root);
  if (!info) {
    fs.rmSync(infoFile(root), { force: true });
    console.log('Dashboard is not running');
    return;
  }
  process.kill(info.pid, 'SIGTERM');
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline && alive(info.pid)) await new Promise((r) => setTimeout(r, 100));
  if (alive(info.pid)) process.kill(info.pid, 'SIGKILL');
  fs.rmSync(infoFile(root), { force: true });
  console.log(`Dashboard stopped (${info.url})`);
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const cmd = positional[0];
  if (!cmd || cmd === 'help' || flags.help) return console.log(HELP);
  if (!['start', 'stop', 'status', 'serve'].includes(cmd)) throw new CliError(`Unknown command: ${cmd}\n\n${HELP}`);
  const root = findProject(flags.project);
  if (cmd === 'serve') {
    await serve(root, flags.port === undefined ? DEFAULT_PORT : Number(flags.port));
    return;
  }
  if (cmd === 'start') return start(root, flags);
  if (cmd === 'stop') return stop(root);
  const info = await running(root);
  if (info) console.log(`Dashboard is running: ${info.url} (pid ${info.pid}, started at ${info.startedAt})`);
  else {
    console.log('Dashboard is not running. Start it with: scrum-dashboard start');
    process.exitCode = 1;
  }
}

main().catch((e) => {
  if (e instanceof CliError) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
  console.error(e);
  process.exit(2);
});
