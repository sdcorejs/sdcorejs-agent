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
  return { name: error[1].replace(/^['"‘]|['"’]$/gu, ''),
    status: error[2].toLowerCase() === 'permission denied' ? 'denied' : 'missing' };
}

// Paths here belong to the captured process. Its installed root can be a
// container mount entirely different from the observer's on-disk snapshot.
function capturedSources(scope) {
  if (!scope || !['plain', 'numbered', 'rg'].includes(scope.format) || !Array.isArray(scope.sources) || !scope.sources.length) return null;
  const names = [scope.cwd, scope.installedRoot, ...scope.sources];
  if (names.some(name => typeof name !== 'string' || !name || /[\x00-\x1f]/u.test(name))) return null;
  const windows = /^(?:[A-Za-z]:[\\/]|\\\\)/u.test(scope.cwd);
  const platform = windows ? path.win32 : path.posix;
  const separators = windows ? /[\\/]/u : '/';
  if ([scope.cwd, scope.installedRoot].some(name => !platform.isAbsolute(name) || name.split(separators).includes('..'))) return null;
  // Leading parent steps are relative to the independently resolved cwd. Later
  // parent steps could traverse a link before '..'; use a resolved operand or
  // leave those reads unattributed.
  function absolute(name) {
    const parts = name.split(separators).filter(part => part && part !== '.');
    const firstName = parts.findIndex(part => part !== '..');
    if (firstName >= 0 && parts.slice(firstName).includes('..')) return null;
    return platform.resolve(scope.cwd, name);
  }
  const inputs = scope.sources.map(absolute);
  if (inputs.includes(null)) return null;
  function within(parent, file) {
    const rel = platform.relative(parent, file);
    return rel !== '..' && !rel.startsWith('..' + platform.sep) && !platform.isAbsolute(rel);
  }
  function resource(file) {
    if (!within(scope.installedRoot, file)) return null;
    const relative = platform.relative(scope.installedRoot, file).split(platform.sep).join('/');
    return packDirectory(relative.split('/')[0]) && textFile(relative) ? relative : null;
  }
  return { format: scope.format, inputs: inputs.map(resource),
    pathFor(name, search = false) {
      const file = absolute(name);
      return file && inputs.some(input => search ? within(input, file) : input === file) ? resource(file) : null;
    } };
}

// Build an observer-side index. Matching bytes alone say nothing about which
// target was read. Each call also needs the independently witnessed read
// operation, its exclusive output, resolved cwd and full input operand list.
export async function indexInstalledLines(root) {
  const lines = new Map();
  const files = new Set();
  async function visit(directory, prefix) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const resource = prefix ? `${prefix}/${item.name}` : item.name;
      if (!prefix && !packDirectory(item.name)) continue;
      const absolute = path.join(directory, item.name);
      if (item.isDirectory()) {
        await visit(absolute, resource);
      } else if (item.isFile() && textFile(resource)) {
        files.add(resource);
        let offset = 0;
        let lineNumber = 0;
        for (const line of (await readFile(absolute, 'utf8')).split('\n')) {
          lineNumber += 1;
          const content = line.trim();
          const length = Buffer.byteLength(content);
          if (length >= 24) {
            const start = offset + Buffer.byteLength(line.slice(0, line.indexOf(content)));
            lines.set(content, lines.has(content) ? null : { path: resource, start, end: start + length, lineNumber });
          }
          offset += Buffer.byteLength(line) + 1;
        }
      }
    }
  }
  await visit(root, '');
  return {
    match(output, evidence) {
      const scope = capturedSources(evidence);
      if (!scope) return [];
      const scopedFiles = new Set(scope.inputs);
      const onlyInstalledFiles = [...scopedFiles].every(file => files.has(file));
      const events = [];
      for (const line of output.split('\n')) {
        let content = line.trim();
        const failure = failedLookup(content);
        if (failure) {
          const file = scope.pathFor(failure.name);
          if (file && scope.inputs.every(Boolean)) events.push({ type: 'read', path: file, status: failure.status });
          continue;
        }
        let selected;
        let number;
        if (scope.format === 'rg') {
          const header = content.match(/^(.+?):(\d+):(.*)$/u);
          const single = !header && onlyInstalledFiles && scopedFiles.size === 1 && content.match(/^(\d+):(.*)$/u);
          if (header) {
            selected = scope.pathFor(header[1], true);
            number = Number(header[2]);
            content = header[3].trim();
          } else if (single) {
            selected = scope.inputs[0];
            number = Number(single[1]);
            content = single[2].trim();
          }
          if (!selected) continue;
        } else {
          if (!onlyInstalledFiles) continue;
          if (scope.format === 'numbered') {
            const numbered = content.match(/^\d+\s+(.*)$/u);
            if (!numbered) continue;
            content = numbered[1].trim();
          }
        }
        const hit = lines.get(content);
        if (!hit || (selected ? selected !== hit.path || number !== hit.lineNumber : !scopedFiles.has(hit.path))) continue;
        events.push({ type: 'read', path: hit.path, start: hit.start, end: hit.end, status: 'delivered', sha256: digest(content) });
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
