// User approvals. The dashboard and the chat both write the same file.
import fs from 'node:fs';
import {
  SCHEMA_VERSION,
  ScrumError,
  appendEvent,
  files,
  now,
  readJson,
  readState,
  relPath,
  writeJson,
} from './store.mjs';

export function listApprovals(root, { status } = {}) {
  const dir = files.approvalsDir(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^APR-\d+\.json$/.test(f))
    .sort()
    .map((f) => readJson(`${dir}/${f}`))
    .filter((a) => !status || a.status === status);
}

export function getApproval(root, id) {
  const file = files.approval(root, id);
  if (!fs.existsSync(file)) throw new ScrumError(`Approval not found: ${id}`);
  return readJson(file);
}

function nextId(root) {
  const max = listApprovals(root).reduce((m, a) => Math.max(m, Number(a.id.slice(4))), 0);
  return `APR-${String(max + 1).padStart(4, '0')}`;
}

export function requestApproval(root, { type, title, summary = '', artifacts = [], options = [], payload, story, sprint }) {
  if (!type || !title) throw new ScrumError('approval request requires --type and --title');
  for (const a of artifacts) {
    if (!fs.existsSync(`${root}/${relPath(root, a)}`)) throw new ScrumError(`Artifact not found: ${a}`);
  }
  let state = {};
  try {
    state = readState(root);
  } catch {
    // ignore
  }
  const approval = {
    schemaVersion: SCHEMA_VERSION,
    id: nextId(root),
    type,
    title,
    summary,
    artifacts: artifacts.map((a) => relPath(root, a)),
    options,
    status: 'pending',
    choice: null,
    comment: '',
    context: { sprint: sprint ?? state.sprint ?? null, story: story ?? state.story ?? null },
    payload: payload ?? {},
    requestedAt: now(),
    decidedAt: null,
    decidedVia: null,
    consumedAt: null,
    acknowledgedAt: null,
  };
  writeJson(files.approval(root, approval.id), approval, 'approval');
  appendEvent(root, { type: 'approval.requested', approval: approval.id, message: `Waiting for approval: ${title}` });
  return approval;
}

export function decideApproval(root, id, status, { comment = '', choice = null, via = 'chat' } = {}) {
  if (!['approved', 'rejected'].includes(status)) throw new ScrumError('The decision must be approved or rejected');
  const approval = getApproval(root, id);
  if (approval.status !== 'pending') throw new ScrumError(`${id} is already ${approval.status}; it cannot be decided again`);
  if (status === 'approved' && approval.options?.length) {
    if (!choice) throw new ScrumError(`${id} requires choosing one of the options (--choice)`);
    if (!approval.options.some((o) => o.id === choice)) throw new ScrumError(`Option not found: ${choice}`);
  }
  if (status === 'rejected' && !comment) throw new ScrumError('A reason is required when rejecting (--comment)');
  const decidedAt = now();
  // A decision recorded from the chat is already known to the agent; one from the dashboard is not, until it reads it.
  Object.assign(approval, { status, comment, choice, decidedAt, decidedVia: via, acknowledgedAt: via === 'chat' ? decidedAt : null });
  writeJson(files.approval(root, id), approval, 'approval');
  appendEvent(root, {
    type: `approval.${status}`,
    approval: id,
    message: `${status === 'approved' ? 'Approved' : 'Rejected'}: ${approval.title}${comment ? ` (${comment})` : ''}`,
  });
  return approval;
}

/**
 * Block until the approval is decided, then mark the decision as acknowledged by the agent.
 * With no timeout it waits for as long as it takes; on timeout it returns the still-pending record.
 */
export async function waitApproval(root, id, timeoutSec = null) {
  const deadline = timeoutSec == null ? Infinity : Date.now() + timeoutSec * 1000;
  for (;;) {
    const approval = getApproval(root, id);
    if (approval.status !== 'pending') return acknowledgeApproval(root, approval);
    if (Date.now() >= deadline) return approval;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

function acknowledgeApproval(root, approval) {
  if (approval.acknowledgedAt !== null) return approval;
  approval.acknowledgedAt = now();
  writeJson(files.approval(root, approval.id), approval, 'approval');
  return approval;
}

/**
 * Decisions the agent has not read yet: made on the dashboard while no `approval wait` was running.
 * Records written before acknowledgedAt existed have no such field and are not reported.
 */
export function unacknowledgedDecisions(root) {
  return listApprovals(root).filter((a) => a.status !== 'pending' && a.acknowledgedAt === null);
}

/** Mark as consumed. A cloud-change approval can be used only once. */
export function consumeApproval(root, id) {
  const approval = getApproval(root, id);
  approval.consumedAt = now();
  writeJson(files.approval(root, id), approval, 'approval');
  return approval;
}
