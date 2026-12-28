import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolveStack } from '../../shared/greenfield.mjs';
import { packageText, registryReader, registryTarball, semver } from '../../shared/npm-metadata.mjs';

const core = '@sdcorejs/angular';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Only recognize the published, flat filter member. An unrelated "search"
// in another interface, a nested type or a comment cannot select a template.
export function tableSearchKey(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/gu, '');
  const filters = [...code.matchAll(/^\s*(?:export\s+)?(?:declare\s+)?interface\s+SdTableOptionFilter(?:<[^>{}]*>)?\s*\{([\s\S]*?)^\}/gmu)];
  if (filters.length !== 1) throw Error('Missing or ambiguous public table filter interface');
  let body = filters[0][1];
  while (/\{[^{}]*\}/u.test(body)) body = body.replace(/\{[^{}]*\}/gu, ' ');
  if (/[{}]/u.test(body)) throw Error('Unrecognized table filter declaration');
  const keys = body.split(/[;\n]/u).flatMap(line => {
    const member = line.trim().replace(/^readonly\s+/u, '').replace(/^(["'])(quickSearch|search)\1/u, '$2');
    return /^(quickSearch|search)\b/u.test(member) ? [member] : [];
  });
  const match = keys[0]?.match(/^(quickSearch|search)\?\s*:\s*SdTableOption(QuickSearch|Search)$/u);
  if (keys.length !== 1 || !match || match[1].toLowerCase() !== match[2].toLowerCase()) {
    throw Error('Unsupported or ambiguous table filter. Verify the selected Core declarations.');
  }
  return match[1];
}

async function manifestOf(bytes) {
  const manifest = JSON.parse(await packageText(bytes, 'package.json'));
  if (manifest.name !== core || !semver.valid(manifest.version)) throw Error('Wrong Core package identity');
  return manifest;
}

export async function selectPortalStack({ target, pins, sampleTable, coreArchive, coreSha256 }) {
  let archive, load;
  if (coreArchive !== undefined || coreSha256 !== undefined) {
    if (!sampleTable || !coreArchive || !/^[a-f0-9]{64}$/u.test(coreSha256 ?? '')) {
      throw Error('An explicit sample comparison requires a Core archive and its SHA-256');
    }
    archive = readFileSync(coreArchive);
    if (sha256(archive) !== coreSha256) throw Error('Core SHA-256 mismatch');
    const manifest = await manifestOf(archive);
    const registry = await registryReader(target);
    load = name => name === core ? [{ ...manifest, archive: 'file:core-review.tgz' }] : registry(name);
  }
  const selection = await resolveStack('angular', { target, pins, load });
  if (!sampleTable) return { selection };
  const bytes = archive ?? await registryTarball(target, core + '@' + selection.versions[core]);
  const manifest = await manifestOf(bytes);
  const types = manifest.exports?.['./components/table']?.types;
  if (manifest.version !== selection.versions[core] || !/^\.\/[-\w./]+\.d\.ts$/u.test(types ?? '') || types.includes('..')) {
    throw Error('Selected Core does not expose the expected public table types');
  }
  const declarations = await packageText(bytes, types.slice(2));
  selection.tableContract = { key: tableSearchKey(declarations), source: archive ? 'explicit-archive' : 'registry',
    sha256: sha256(bytes), types, typesSha256: sha256(declarations) };
  const integrity = { [core]: 'sha512-' + createHash('sha512').update(bytes).digest('base64') };
  return { selection, archive, integrity };
}
