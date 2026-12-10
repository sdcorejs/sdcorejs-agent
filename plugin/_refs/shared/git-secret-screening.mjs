import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { scanSensitiveArtifactContent, scanSensitiveArtifactPath } from './artifact-lifecycle.mjs';

const OBJECT_ID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;

// With no range, inspect the current index. A PR compares immutable commit trees.
export function screenStagedChanges(root, base, head) {
  const git = args => execFileSync('git', args, {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
  });
  try {
    let comparison = ['--cached'];
    if (base !== undefined || head !== undefined) {
      if (!OBJECT_ID.test(base ?? '') || (head !== undefined && !OBJECT_ID.test(head))) {
        throw new Error('PR endpoints must be full Git commit IDs');
      }
      const target = head ?? git(['rev-parse', '--verify', 'HEAD^{commit}']).toString('ascii').trim();
      comparison = [base, target];
      for (const id of comparison) {
        if (git(['cat-file', '-t', id]).toString('ascii').trim() !== 'commit') {
          throw new Error('PR endpoint is not a commit');
        }
      }
    }
    const raw = git(['diff', '--raw', '--no-abbrev', '--no-renames', '-z', ...comparison, '--']);
    const fields = new TextDecoder('utf-8', { fatal: true }).decode(raw).split('\0');
    const findings = [];
    for (let i = 0; i < fields.length - 1; i += 2) {
      const [, mode, , oid, status] = fields[i].split(' ');
      const path = fields[i + 1];
      if (!path || !['A', 'D', 'M', 'T'].includes(status)) throw Error();
      if (status === 'D') continue;
      const categories = mode === '160000'
        ? scanSensitiveArtifactPath(path)
        : scanSensitiveArtifactContent(path, git(['cat-file', 'blob', oid]).toString('utf8'));
      if (categories.length) findings.push({ path, categories });
    }
    return { status: findings.length ? 'blocked' : 'clear', snapshot: createHash('sha256').update(comparison.join('\0') + '\0').update(raw).digest('hex'), findings };
  } catch {
    return { status: 'blocked', snapshot: null, findings: [{ categories: ['index-scan-incomplete'] }] };
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result = screenStagedChanges(process.cwd(), process.argv[2], process.argv[3]);
  process.stdout.write(JSON.stringify(result) + '\n');
  process.exitCode = result.status === 'clear' ? 0 : 1;
}
