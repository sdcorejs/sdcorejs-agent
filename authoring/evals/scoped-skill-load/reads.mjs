import { createHash } from 'node:crypto';
import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const packDirectory = name => /^(?:_refs|sdcorejs-[a-z0-9-]+)$/u.test(name);
const textFile = name => /\.(?:md|mjs|js|json|txt)$/iu.test(name);

// The read tool accepts installed, root-relative paths. Keep failed requests as
// events, including bad paths. Never open a link that resolves outside the pack.
export async function installedFile(root, resource) {
  const parts = typeof resource === 'string' ? resource.split('/') : [];
  if (!packDirectory(parts[0]) || parts.length < 2 || !textFile(resource) ||
      parts.some(part => !part || part === '.' || part === '..' || /[\\:\x00-\x1f]/u.test(part))) {
    return { status: 'denied' };
  }
  const base = await realpath(root);
  try {
    const file = await realpath(path.join(base, ...parts));
    const relative = path.relative(base, file);
    if (path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep) ||
        !(await stat(file)).isFile()) return { status: 'denied' };
    return { status: 'delivered', bytes: await readFile(file) };
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return { status: 'missing' };
    if (['EACCES', 'EPERM', 'ELOOP'].includes(error.code)) return { status: 'denied' };
    throw error;
  }
}

export function byteSlice(bytes, start, end) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || end > bytes.length) {
    throw new Error('Invalid installed read range.');
  }
  return bytes.subarray(start, end);
}

// Append event only when this text (or its lookup error) is returned to the actor.
export async function readInstalled(root, resource, range = {}) {
  const file = await installedFile(root, resource);
  const event = { type: 'read', path: resource, status: file.status };
  if (file.status !== 'delivered') return { event, text: `Resource ${file.status}.` };
  const start = range.start ?? 0;
  const end = range.end ?? file.bytes.length;
  const shown = byteSlice(file.bytes, start, end);
  // Do not round-trip a partial UTF-8 character as replacement bytes.
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(shown);
  return { event: { ...event, start, end, sha256: digest(shown) }, text };
}

function failedLookup(line) {
  const error = line.match(/^(?:cat:|sed: (?:can't read|cannot read)|rg:|head: cannot open|tail: cannot open)\s*(.+?):\s*(No such file or directory|Not a directory|Permission denied)(?: \(os error \d+\))?$/iu);
  if (!error) return null;
  const name = error[1].replace(/['"‘’]/gu, '').replaceAll('\\', '/');
  const installed = name.match(/(?:^|\/(?:\.agents|\.claude|\.opencode|codex)\/skills\/)((?:sdcorejs-[a-z0-9-]+|_refs)\/.+\.(?:md|mjs|js|json|txt))$/iu);
  if (!installed) return null;
  const status = error[2].toLowerCase() === 'permission denied' ? 'denied' : 'missing';
  return { type: 'read', path: installed[1], status };
}

// Build an observer-side index. Only matching host tool *output* is exposed to
// the actor. Index construction, command arguments, final prose and wrappers do
// not count as reads. Ambiguous lines (including two offsets in one file) drop.
export async function indexInstalledLines(root) {
  const lines = new Map();
  async function visit(directory, prefix) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const resource = prefix ? `${prefix}/${item.name}` : item.name;
      if (!prefix && !packDirectory(item.name)) continue;
      const absolute = path.join(directory, item.name);
      if (item.isDirectory()) {
        await visit(absolute, resource);
      } else if (item.isFile() && textFile(resource)) {
        let offset = 0;
        for (const line of (await readFile(absolute, 'utf8')).split('\n')) {
          const content = line.trim();
          const length = Buffer.byteLength(content);
          if (length >= 24) {
            const start = offset + Buffer.byteLength(line.slice(0, line.indexOf(content)));
            lines.set(content, lines.has(content) ? null : { path: resource, start, end: start + length });
          }
          offset += Buffer.byteLength(line) + 1;
        }
      }
    }
  }
  await visit(root, '');
  return {
    match(output) {
      const events = [];
      for (const line of output.split('\n')) {
        const trimmed = line.trim();
        const failure = failedLookup(trimmed);
        if (failure) { events.push(failure); continue; }
        const content = lines.has(trimmed) ? trimmed : trimmed.replace(/^(?:[\w./\\-]+:)?\s*\d+[:\s]+/u, '').trim();
        const hit = lines.get(content);
        if (hit) events.push({ type: 'read', ...hit, status: 'delivered', sha256: digest(content) });
      }
      return events;
    },
  };
}

// Totals are the union of byte intervals per installed path. Different paths
// stay distinct; repeated or overlapping delivery of one source counts once.
export function unionRanges(ranges) {
  const merged = [];
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
