// Splits a shell command into simple commands (quote-aware) so hooks can classify it.
// Not a full shell parser: it cannot see through npm scripts, Makefiles or variable expansion.
import path from 'node:path';

/** Split into segments; each segment is an array of tokens. */
export function splitCommand(command) {
  const segments = [];
  let tokens = [];
  let cur = '';
  let hasCur = false;
  let quote = null;
  const pushToken = () => {
    if (hasCur) tokens.push(cur);
    cur = '';
    hasCur = false;
  };
  const pushSegment = () => {
    pushToken();
    if (tokens.length) segments.push(tokens);
    tokens = [];
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote === "'") {
      if (c === "'") quote = null;
      else cur += c;
      continue;
    }
    if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === '\\' && i + 1 < command.length && '"\\$`'.includes(command[i + 1])) cur += command[++i];
      else cur += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      hasCur = true;
    } else if (c === '\\' && i + 1 < command.length) {
      if (command[i + 1] === '\n') i++;
      else {
        cur += command[++i];
        hasCur = true;
      }
    } else if (c === ' ' || c === '\t') pushToken();
    else if (c === '\n' || c === ';' || c === '|' || c === '&' || c === '(' || c === ')' || c === '`') pushSegment();
    else if (c === '$' && command[i + 1] === '(') {
      pushSegment();
      i++;
    } else {
      cur += c;
      hasCur = true;
    }
  }
  pushSegment();
  return segments;
}

const WRAPPERS = new Set(['sudo', 'npx', 'bunx', 'command', 'exec', 'time', 'env', 'nohup', 'yarn', 'pnpm', 'dlx']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash']);

/**
 * Expand into a list of "simple commands": strip env assignments and prefixes like sudo/npx,
 * and expand the command inside bash -c "..." / eval "...".
 * Each element: { tool, args, env }
 */
export function simpleCommands(command, depth = 0) {
  const result = [];
  for (const seg of splitCommand(command)) {
    const env = {};
    let i = 0;
    for (;;) {
      const t = seg[i];
      if (t === undefined) break;
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(t);
      if (m) {
        env[m[1]] = m[2];
        i++;
      } else if (WRAPPERS.has(t)) {
        i++;
        if (t === 'pnpm' && seg[i] === 'exec') i++;
      } else if (t === 'aws-vault' && seg[i + 1] === 'exec') {
        const dd = seg.indexOf('--', i);
        if (dd === -1) break;
        env.AWS_PROFILE = seg[i + 2];
        i = dd + 1;
      } else break;
    }
    if (i >= seg.length) continue;
    const tool = path.basename(seg[i]);
    const args = seg.slice(i + 1);
    if (depth < 3 && SHELLS.has(tool)) {
      const c = args.indexOf('-c');
      if (c !== -1 && args[c + 1]) {
        result.push(...simpleCommands(args[c + 1], depth + 1).map((s) => ({ ...s, env: { ...env, ...s.env } })));
        continue;
      }
    }
    if (depth < 3 && tool === 'eval' && args.length) {
      result.push(...simpleCommands(args.join(' '), depth + 1));
      continue;
    }
    result.push({ tool, args, env });
  }
  return result;
}
