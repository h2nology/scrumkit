// Summarizes the scrum/ directory into the one document the dashboard needs. A missing or corrupted file must never fail the whole snapshot.
import fs from 'node:fs';
import path from 'node:path';
import { buildStatus } from '../../../../plugin/scripts/lib/status.mjs';
import { files, isInitialized, readEvents, scrumDir } from '../../../../plugin/scripts/lib/store.mjs';

export interface Problem {
  file: string;
  /** What went wrong, as a stable code the page localizes. */
  code: 'invalid_json' | 'status_failed' | 'events_failed';
  /** The detail (a parser or library message), in English. */
  message: string;
}

export interface FileEntry {
  path: string;
  size: number;
  mtime: number;
}

const rel = (root: string, file: string) => path.relative(root, file).split(path.sep).join('/');

function safeJson<T>(root: string, file: string, problems: Problem[], fallback: T): T {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch (e) {
    problems.push({ file: rel(root, file), code: 'invalid_json', message: (e as Error).message });
    return fallback;
  }
}

/** Every file in scrum/ (without .local/ and temporary files). */
export function indexFiles(root: string): FileEntry[] {
  const base = scrumDir(root);
  const out: FileEntry[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 8 || out.length > 5000) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name === '.local' || e.name.endsWith('.tmp') || e.name === '.DS_Store') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.isFile()) {
        try {
          const st = fs.statSync(p);
          out.push({ path: rel(root, p), size: st.size, mtime: Math.round(st.mtimeMs) });
        } catch {
          // The file was deleted in the meantime.
        }
      }
    }
  };
  walk(base, 0);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function buildSnapshot(root: string) {
  const problems: Problem[] = [];
  const base = scrumDir(root);
  const initialized = isInitialized(root);

  let status: unknown = null;
  try {
    status = buildStatus(root);
  } catch (e) {
    problems.push({ file: 'scrum/', code: 'status_failed', message: (e as Error).message });
  }

  const approvals: unknown[] = [];
  const approvalsDir = files.approvalsDir(root);
  if (fs.existsSync(approvalsDir)) {
    for (const f of fs.readdirSync(approvalsDir).filter((n) => /^APR-\d+\.json$/.test(n)).sort()) {
      const a = safeJson<unknown>(root, path.join(approvalsDir, f), problems, null);
      if (a && typeof a === 'object') approvals.push(a);
    }
  }

  const sprints: unknown[] = [];
  const sprintsDir = path.join(base, 'sprints');
  if (fs.existsSync(sprintsDir)) {
    for (const d of fs.readdirSync(sprintsDir).filter((n) => /^sprint-\d+$/.test(n)).sort()) {
      const dir = path.join(sprintsDir, d);
      const sprint = safeJson<Record<string, unknown> | null>(root, path.join(dir, 'sprint.json'), problems, null);
      if (!sprint || typeof sprint !== 'object') continue;
      sprints.push({
        ...sprint,
        dir: rel(root, dir),
        report: safeJson(root, path.join(dir, 'report.json'), problems, null),
        acceptance: safeJson(root, path.join(dir, 'acceptance.json'), problems, null),
      });
    }
  }

  let events: unknown[] = [];
  try {
    // All of them: the Activity page shows the whole log, page by page.
    events = readEvents(root, Infinity);
  } catch (e) {
    problems.push({ file: 'scrum/events.jsonl', code: 'events_failed', message: (e as Error).message });
  }

  const backlog = safeJson<{ items?: unknown[] }>(root, files.backlog(root), problems, { items: [] });

  return {
    generatedAt: new Date().toISOString(),
    project: { root, name: path.basename(root) },
    initialized,
    status,
    config: safeJson(root, files.config(root), problems, null),
    state: safeJson(root, files.state(root), problems, null),
    backlog: Array.isArray(backlog?.items) ? backlog.items : [],
    storyMap: safeJson(root, files.storyMap(root), problems, null),
    sprints,
    approvals,
    constitution: safeJson(root, files.constitution(root), problems, null),
    environments: safeJson(root, files.environments(root), problems, null),
    events,
    files: indexFiles(root),
    problems,
  };
}
