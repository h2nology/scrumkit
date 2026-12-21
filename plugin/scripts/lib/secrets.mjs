// Secret scan: checks whether the content about to be committed contains secrets.
const PATTERNS = [
  ['AWS Access Key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['Private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ['GitHub Token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/],
  ['Slack Token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ['Google API Key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Stripe Secret Key', /\b[sr]k_live_[0-9A-Za-z]{16,}\b/],
  ['API Key (sk-)', /\bsk-(?:ant-)?[A-Za-z0-9_-]{32,}\b/],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['Connection string with a password', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"]+:[^\s:/@'"${}<>]{4,}@[^\s'"]+/i],
];

// Assignments such as password = "xxxx"
const ASSIGNMENT = /(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[:=]\s*["']([^"'\s]{8,})["']/i;
const PLACEHOLDER = /\$\{|\{\{|<[^>]+>|^x+$|\*{3,}|example|sample|dummy|changeme|change[_-]?me|placeholder|your[_-]|test|fake|process\.env|os\.environ|localhost/i;

const SENSITIVE_FILES = [
  /(^|\/)\.env(\.(?!example$|sample$|template$)[^/]+)?$/,
  /\.(pem|p12|pfx|key|keystore|jks)$/,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)$/,
  /(^|\/)(credentials|service-account[^/]*)\.json$/,
  /(^|\/)\.aws\/credentials$/,
  /\.tfstate(\.backup)?$/,
  /(^|\/)terraform\.tfvars$/,
];

// A line carrying either mark is skipped. `gitleaks:allow` is the mark to recommend: gitleaks, the usual
// secret scanner in CI, honours it too, so one comment satisfies both scans.
export const ALLOW_MARK = 'gitleaks:allow';
export const ALLOW_MARKS = [ALLOW_MARK, 'scrum:allow-secret'];

/** Check one line. Returns the kind of secret found, or null. */
export function scanLine(line) {
  if (ALLOW_MARKS.some((m) => line.includes(m))) return null;
  for (const [name, re] of PATTERNS) if (re.test(line)) return name;
  const m = ASSIGNMENT.exec(line);
  if (m && !PLACEHOLDER.test(m[1])) return 'Hard-coded password or secret';
  return null;
}

export function isSensitiveFile(file) {
  return SENSITIVE_FILES.some((re) => re.test(file));
}

/** Scan the added lines of a unified diff. Returns [{file, line, kind}]. */
export function scanDiff(diff) {
  const findings = [];
  let file = null;
  let lineNo = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ ')) {
      file = raw.slice(4).replace(/^b\//, '');
      continue;
    }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(raw);
    if (h) {
      lineNo = Number(h[1]);
      continue;
    }
    if (raw.startsWith('+')) {
      const kind = scanLine(raw.slice(1));
      if (kind) findings.push({ file, line: lineNo, kind });
      lineNo++;
    } else if (!raw.startsWith('-')) lineNo++;
  }
  return findings;
}
