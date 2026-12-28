// Pure screening shared by Product, Explore and the Git gates.
export const REDACTED = '[REDACTED]';

// Order matters: multi-line and wrapping patterns run before the tokens they contain.
const SECRET_PATTERNS = Object.freeze([
  { kind: 'private-key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gu },
  { kind: 'bearer-token', pattern: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/giu },
  { kind: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/gu },
  { kind: 'url-credentials', pattern: /(\b[a-z][a-z0-9+.-]*:\/\/)[^\s:/@]+:[^\s@/]+(?=@)/giu, keep: 1 },
  { kind: 'cloud-access-key', pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/gu },
  { kind: 'provider-token', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|(?:sk|pk)-(?:live|test)-[A-Za-z0-9]{12,})\b/gu },
  {
    kind: 'credential-assignment',
    pattern: /(\b(?:api[_-]?key|secret|token|password|passwd|client[_-]?secret|access[_-]?key)\b\s*[:=]\s*["']?)([^\s"']{8,})/giu,
    keep: 1,
  },
]);

// Published reports must also reject modern standalone provider credentials.
const publicCredentialLabels = ['mật khẩu', 'mat khau', 'mã truy cập', 'khóa api', 'khoá api']
  .flatMap(label => [label, label.normalize('NFD')]).join('|');
const localizedAssignment = new RegExp(
  String.raw`(?<![\p{L}\p{N}])((?:` + publicCredentialLabels + String.raw`)["']?[ \t]*[:=][ \t]*["']?)([^\s"']+)`, 'giu',
);

const PUBLIC_OUTPUT_PATTERNS = Object.freeze([
  ...SECRET_PATTERNS,
  { kind: 'credential-assignment', pattern: localizedAssignment, keep: 1 },
  { kind: 'provider-token', pattern: /(?:sk-(?:proj|ant)-[A-Za-z0-9_-]{12,}|github_pat_[A-Za-z0-9_]{16,})/gu },
]);

function lineOf(text, index) {
  let line = 1;
  for (let position = 0; position < index; position += 1) if (text[position] === '\n') line += 1;
  return line;
}

/**
 * Report secret-shaped values by location and kind and return redacted text.
 * Findings never contain the matched value.
 */
export function scanSecrets(text, { source = 'unknown', field, publicOutput = false } = {}) {
  let redacted = String(text ?? '');
  const findings = [];
  for (const { kind, pattern, keep } of publicOutput ? PUBLIC_OUTPUT_PATTERNS : SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    redacted = redacted.replace(pattern, (...args) => {
      if (kind === 'credential-assignment' && args[2] === REDACTED) return args[0];
      const offset = args.at(-2);
      findings.push({ source, ...(field === undefined ? {} : { field }), kind, line: lineOf(redacted, offset) });
      return keep ? `${args[keep]}${REDACTED}` : REDACTED;
    });
  }
  return { findings, redacted };
}

/** Return categories only. Keep the legacy Git label and ignore documentation placeholders. */
export function sensitiveKinds(value, { artifact = true, memory = true, customerNames = [] } = {}) {
  const text = String(value ?? '').normalize('NFC');
  const result = new Set();
  const normalized = text.replace(/(\b[\w-]+)["']?(\s*[:=]\s*)["']?(?:\[REDACTED\]|<[\w -]+>)(?=[\s"'\x60,;.]|$)/giu, '$1$2');
  for (const {kind} of scanSecrets(normalized, { publicOutput:true }).findings) {
    if (kind !== 'credential-assignment') result.add(kind);
    // In source files an unquoted assignment is often an expression. The
    // existing line-based Git rule still applies to those files.
    else if (artifact) result.add('secret-like-assignment');
  }
  if (artifact && /["'](?:password|passwd|token|secret|api[_-]?key|client[_-]?secret)["']\s*:\s*["'][^"'\r\n]+["']/iu.test(normalized)) result.add('secret-like-assignment');
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/u.test(text)) result.add('private-key');
  if (memory) {
    // Credentials embedded in a sentence may be short, quoted or environment-prefixed.
    // Rendered Markdown, YAML and JSON can quote either side of a label.
    const inline = normalized.replace(/\\?["'\x60]/gu, '');
    const assignment = /\b(?:[a-z0-9]+[_-])*(?:authorization|password|passwd|pwd|passphrase|api[ _-]?key|secret|token|access[ _-]?key|private[ _-]?key)[ \t]*[:=][ \t]*[^\s,;]+/iu;
    // A Basic value is encoded. Ordinary phrases like "basic checks" carry no credential.
    const basic = [...inline.matchAll(/\bbasic[ \t]+([a-z0-9+/]+={0,2})/giu)].some(([, value]) =>
      /[=+/0-9]/u.test(value) || Buffer.from(value,'base64').includes(0x3a));
    if (assignment.test(inline) || basic || /\bbearer[ \t]+[a-z0-9._~+/-]+=*/iu.test(inline)) {
      result.add('secret-like-assignment');
    }
    if (/\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b/iu.test(text)) result.add('email');
    if (/(?:^|[^\p{L}\d])(?:\+?\d[ ().-]*){9,15}(?=$|[^\p{L}\d])/u.test(text)) result.add('phone');
    if (/\b(?:customer|client|tenant)(?:[ _-]?name)?\s*[:=]\s*\S/iu.test(inline) ||
        customerNames.some(name => typeof name === 'string' && name.trim() && text.toLowerCase().includes(name.trim().toLowerCase()))) {
      result.add('customer-name');
    }
    if (/(?:password|passwd|pwd|passphrase|token|secret|api key|mật khẩu|mat khau)\s+(?:is|was|là|la)\s+\S|--(?:password|passwd|pwd|passphrase|token|api[_-]?key|secret|authorization|client[_-]?secret)\b/iu.test(text)) {
      result.add('credential-in-prose');
    }
  }
  return [...result].sort();
}
