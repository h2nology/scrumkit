import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeFixture } from '../scripts/make-fixture.mjs';
import { createDashboard, resolveScrumFile, type Dashboard } from '../src/server/app';

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaDir = path.resolve(here, '../../../plugin/schemas');

let root: string;
let pending: Record<string, string>;
let dashboard: Dashboard;
let base: string;
let outside: string;

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, ...headers }, body: JSON.stringify(body) });
const readApproval = (id: string) => JSON.parse(fs.readFileSync(path.join(root, 'scrum', 'approvals', `${id}.json`), 'utf8'));

/** fetch normalizes .. in a URL away, so the raw path is sent with http.request. */
function rawGet(rawPath: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  const { port } = new URL(base);
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET', headers }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

beforeAll(async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scrum-dash-test-')));
  ({ root, pending } = makeFixture(path.join(tmp, 'project')));
  outside = path.join(tmp, 'secret.txt');
  fs.writeFileSync(outside, 'TOP SECRET');
  fs.writeFileSync(path.join(root, 'outside-scrum.txt'), 'PROJECT FILE');
  fs.symlinkSync(outside, path.join(root, 'scrum', 'design', 'leak.txt'));
  fs.mkdirSync(path.join(root, 'scrum', '.local'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scrum', '.local', 'private.json'), '{}');
  dashboard = createDashboard({ root, schemaDir });
  const port = await dashboard.listen(0);
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await dashboard?.close();
});

describe('snapshot', () => {
  it('summarizes the state of the fixture project', async () => {
    const res = await fetch(base + '/api/snapshot');
    expect(res.status).toBe(200);
    const s = await res.json();
    expect(s.initialized).toBe(true);
    expect(s.status.projectName).toBe('Online Exam System');
    expect(s.status.phase).toBe('sprint');
    expect(s.status.sprint.number).toBe(2);
    expect(s.status.next.waiting.length).toBe(7);
    expect(s.backlog).toHaveLength(8);
    expect(s.sprints).toHaveLength(2);
    expect(s.sprints[0].report.tests.coverage).toEqual({ line: 88.4, branch: 85.6, function: 92.5, statement: 87.9 });
    expect(s.sprints[0].acceptance.stories).toHaveLength(3);
    expect(s.approvals).toHaveLength(9);
    expect(s.approvals.filter((a: { status: string }) => a.status === 'pending')).toHaveLength(7);
    expect(s.storyMap.activities).toHaveLength(3);
    expect(s.constitution.rules).toHaveLength(2);
    expect(s.environments.environments).toHaveLength(2);
    expect(s.config.coverageThreshold).toBe(85);
    // The page picks its language from this when the user has not chosen one.
    expect(s.config.language).toBe('en');
    // Non-ASCII content survives the round trip (a Japanese Story title, a Chinese note).
    expect(s.backlog[7].title).toBe('\u6210\u7e3e\u3092 Excel \u306b\u30a8\u30af\u30b9\u30dd\u30fc\u30c8');
    expect(s.events.some((e: { type: string; message: string }) => e.type === 'note' && e.message.startsWith('US-004 \u7684 mockup'))).toBe(true);
    // Events carry the structured fields the page localizes them from.
    expect(s.events.find((e: { type: string }) => e.type === 'sprint0.step')).toMatchObject({ step: 'product-goal', status: 'done' });
    expect(s.events.find((e: { type: string }) => e.type === 'story.step')).toMatchObject({ story: 'US-001', step: 'tdd' });
    expect(s.status.next).toMatchObject({ skill: null });
    expect(s.events.length).toBeGreaterThan(10);
    // The whole log, not only its end: the page shows it page by page.
    expect(s.events).toHaveLength(fs.readFileSync(path.join(root, 'scrum', 'events.jsonl'), 'utf8').split('\n').filter(Boolean).length);
    const paths = s.files.map((f: { path: string }) => f.path);
    expect(paths).toContain('scrum/tech/api/openapi.yaml');
    expect(paths).toContain('scrum/design/themes/calm.html');
    expect(paths.some((p: string) => p.includes('.local'))).toBe(false);
    expect(s.problems).toEqual([]);
  });

  it('reports a problem instead of failing when a file is corrupted', async () => {
    const bad = path.join(root, 'scrum', 'sprints', 'sprint-01', 'report.json');
    const original = fs.readFileSync(bad, 'utf8');
    const apr = path.join(root, 'scrum', 'approvals', 'APR-9999.json');
    fs.writeFileSync(bad, '{ not json');
    fs.writeFileSync(apr, '{{');
    try {
      const s = await (await fetch(base + '/api/snapshot')).json();
      expect(s.sprints[0].report).toBeNull();
      expect(s.backlog).toHaveLength(8);
      expect(s.approvals).toHaveLength(9);
      const files = s.problems.map((p: { file: string }) => p.file);
      expect(files).toContain('scrum/sprints/sprint-01/report.json');
      expect(files).toContain('scrum/approvals/APR-9999.json');
      // Problems carry a stable code; the page localizes it.
      const codes = Object.fromEntries(s.problems.map((p: { file: string; code: string }) => [p.file, p.code]));
      expect(codes['scrum/sprints/sprint-01/report.json']).toBe('invalid_json');
      expect(codes['scrum/approvals/APR-9999.json']).toBe('invalid_json');
    } finally {
      fs.writeFileSync(bad, original);
      fs.rmSync(apr);
    }
  });

  it('answers for a directory that is not initialized', async () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'scrum-dash-empty-'));
    fs.mkdirSync(path.join(empty, 'scrum'));
    const d = createDashboard({ root: empty, schemaDir });
    const port = await d.listen(0);
    try {
      const s = await (await fetch(`http://127.0.0.1:${port}/api/snapshot`)).json();
      expect(s.initialized).toBe(false);
      expect(s.backlog).toEqual([]);
      expect(s.approvals).toEqual([]);
    } finally {
      await d.close();
    }
  });
});

describe('files', () => {
  it('serves files in scrum/ with the right content-type', async () => {
    const md = await fetch(base + '/api/file?path=scrum/product/goal.md');
    expect(md.status).toBe(200);
    expect(md.headers.get('content-type')).toContain('text/markdown');
    expect(await md.text()).toContain('# Product Goal');
    const html = await fetch(base + '/api/file?path=scrum/design/themes/calm.html');
    expect(html.headers.get('content-type')).toContain('text/html');
    // HTML generated by the agent must run in an isolated origin.
    expect(html.headers.get('content-security-policy')).toContain('sandbox');
    expect(html.headers.get('content-security-policy')).not.toContain('allow-same-origin');
    const yaml = await fetch(base + '/api/file?path=scrum/tech/api/openapi.yaml');
    expect(yaml.headers.get('content-type')).toContain('yaml');
  });

  it.each([
    ['../outside-scrum.txt'],
    ['scrum/../outside-scrum.txt'],
    ['scrum/../../secret.txt'],
    ['outside-scrum.txt'],
    ['scrum/%2e%2e/outside-scrum.txt'],
    ['scrum/..%2Foutside-scrum.txt'],
    ['/etc/passwd'],
    ['scrum/.local/private.json'],
    ['scrum/design/leak.txt'],
    ['scrum'],
  ])('rejects %s', async (p) => {
    const res = await rawGet('/api/file?path=' + p);
    expect([400, 403, 404]).toContain(res.status);
    expect(res.body).not.toContain('SECRET');
    expect(res.body).not.toContain('PROJECT FILE');
    expect(res.body).not.toContain('root:');
  });

  it('answers 403 for a symlink that points outside scrum/', async () => {
    expect(() => resolveScrumFile(root, 'scrum/design/leak.txt')).toThrow(/Only files inside scrum\//);
    const leak = await rawGet('/api/file?path=scrum/design/leak.txt');
    expect(leak.status).toBe(403);
    expect(JSON.parse(leak.body)).toEqual({ error: 'Only files inside scrum/ can be read', code: 'forbidden_path' });
    expect((await rawGet('/api/file?path=' + encodeURIComponent(outside))).status).toBe(403);
  });

  it('answers 404 for a file that does not exist', async () => {
    const res = await fetch(base + '/api/file?path=scrum/nope.md');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'File not found: scrum/nope.md', code: 'not_found' });
    const missing = await fetch(base + '/api/file');
    expect(missing.status).toBe(400);
    expect((await missing.json()).code).toBe('invalid_request');
    const unknown = await fetch(base + '/api/nope');
    expect(unknown.status).toBe(404);
    expect((await unknown.json()).code).toBe('not_found');
  });

  it('rejects requests whose Host is not this machine (DNS rebinding)', async () => {
    const res = await rawGet('/api/snapshot', { Host: 'evil.example.com' });
    expect(res.status).toBe(403);
    expect(JSON.parse(res.body).code).toBe('forbidden_host');
  });
});

describe('approvals', () => {
  it('rejects cross-site POSTs', async () => {
    for (const headers of [
      { Origin: 'https://evil.example.com' },
      { Origin: 'null' },
      { Origin: base, 'Sec-Fetch-Site': 'cross-site' },
      { Origin: `http://127.0.0.1.evil.example.com` },
    ]) {
      const res = await post(`/api/approvals/${pending.cloud}/decide`, { status: 'approved' }, headers);
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe('forbidden_origin');
    }
    // A request without an Origin (not sent from the dashboard page) is rejected too.
    const noOrigin = await fetch(base + `/api/approvals/${pending.cloud}/decide`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'approved' }),
    });
    expect(noOrigin.status).toBe(403);
    // So is a form submission (a content-type that does not trigger a CORS preflight).
    const form = await post(`/api/approvals/${pending.cloud}/decide`, { status: 'approved' }, { 'Content-Type': 'text/plain' });
    expect(form.status).toBe(415);
    expect((await form.json()).code).toBe('unsupported_media_type');
    expect(readApproval(pending.cloud).status).toBe('pending');
  });

  it('writes the file on approval, with decidedVia set to dashboard', async () => {
    const res = await post(`/api/approvals/${pending.mockup}/decide`, { status: 'approved' });
    expect(res.status).toBe(200);
    const a = readApproval(pending.mockup);
    expect(a.status).toBe('approved');
    expect(a.decidedVia).toBe('dashboard');
    expect(a.decidedAt).toBeTruthy();
    const events = fs.readFileSync(path.join(root, 'scrum', 'events.jsonl'), 'utf8');
    expect(events).toContain(`"approval":"${pending.mockup}"`);
    expect(events).toContain('approval.approved');
  });

  it('fails a rejection without a reason and passes the library message through', async () => {
    for (const body of [{ status: 'rejected' }, { status: 'rejected', comment: '   ' }]) {
      const res = await post(`/api/approvals/${pending.adr}/decide`, body);
      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({ error: expect.stringContaining('A reason is required when rejecting'), code: 'scrum_error' });
    }
    expect(readApproval(pending.adr).status).toBe('pending');
  });

  it('records the reason of a rejection', async () => {
    // The reason is user content in any language: "Please compare the cost of Aurora" in Chinese.
    const comment = '\u8bf7\u6bd4\u8f83 Aurora \u7684\u8d39\u7528';
    const res = await post(`/api/approvals/${pending.adr}/decide`, { status: 'rejected', comment });
    expect(res.status).toBe(200);
    const a = readApproval(pending.adr);
    expect(a).toMatchObject({ status: 'rejected', comment, decidedVia: 'dashboard' });
  });

  it('requires choosing an existing option when there are options', async () => {
    const none = await post(`/api/approvals/${pending.theme}/decide`, { status: 'approved' });
    expect(none.status).toBe(422);
    const wrong = await post(`/api/approvals/${pending.theme}/decide`, { status: 'approved', choice: 'nope' });
    expect(wrong.status).toBe(422);
    const ok = await post(`/api/approvals/${pending.theme}/decide`, { status: 'approved', choice: 'warm' });
    expect(ok.status).toBe(200);
    expect(readApproval(pending.theme)).toMatchObject({ status: 'approved', choice: 'warm', decidedVia: 'dashboard' });
  });

  it('refuses to decide twice or to decide an approval that does not exist', async () => {
    const again = await post(`/api/approvals/${pending.mockup}/decide`, { status: 'rejected', comment: 'x' });
    expect(again.status).toBe(422);
    expect((await again.json()).error).toContain('cannot be decided again');
    expect((await post('/api/approvals/APR-4242/decide', { status: 'approved' })).status).toBe(422);
    expect((await post('/api/approvals/..%2Fx/decide', { status: 'approved' })).status).toBe(404);
    const maybe = await post(`/api/approvals/${pending.story}/decide`, { status: 'maybe' });
    expect(maybe.status).toBe(400);
    expect(await maybe.json()).toEqual({ error: 'status must be approved or rejected', code: 'invalid_request' });
  });
});

describe('Backlog order', () => {
  const order = () => JSON.parse(fs.readFileSync(path.join(root, 'scrum', 'backlog', 'backlog.json'), 'utf8')).items.map((i: { id: string }) => i.id);

  it('reorders', async () => {
    const res = await post('/api/backlog/reorder', { ids: ['US-008', 'US-006'] });
    expect(res.status).toBe(200);
    expect(order().slice(0, 3)).toEqual(['US-008', 'US-006', 'US-001']);
    expect(order()).toHaveLength(8);
  });

  it('rejects unknown Stories, invalid input and cross-site requests', async () => {
    const before = order();
    expect((await post('/api/backlog/reorder', { ids: ['US-999'] })).status).toBe(422);
    expect((await post('/api/backlog/reorder', { ids: 'US-001' })).status).toBe(400);
    expect((await post('/api/backlog/reorder', { ids: ['../x'] })).status).toBe(400);
    expect((await post('/api/backlog/reorder', { ids: ['US-001'] }, { Origin: 'https://evil.example.com' })).status).toBe(403);
    expect(order()).toEqual(before);
  });
});

describe('SSE', () => {
  it('pushes a change event when a file in scrum/ changes, but not for .local/', async () => {
    const ac = new AbortController();
    const res = await fetch(base + '/api/stream', { signal: ac.signal });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const waitFor = async (needle: string, ms: number) => {
      const deadline = Date.now() + ms;
      while (!buffer.includes(needle)) {
        const left = deadline - Date.now();
        if (left <= 0) return false;
        const r = await Promise.race([reader.read(), new Promise<null>((r) => setTimeout(() => r(null), left))]);
        if (!r) return false;
        if (r.done) return false;
        buffer += decoder.decode(r.value, { stream: true });
      }
      return true;
    };
    try {
      expect(await waitFor('event: hello', 3000)).toBe(true);
      fs.writeFileSync(path.join(root, 'scrum', '.local', 'noise.json'), '{}');
      fs.writeFileSync(path.join(root, 'scrum', 'product', 'goal.md'), '# Product Goal\n\nUpdated\n');
      expect(await waitFor('scrum/product/goal.md', 5000)).toBe(true);
      expect(buffer).toContain('event: change');
      expect(buffer).not.toContain('noise.json');
    } finally {
      ac.abort();
    }
  });
});
