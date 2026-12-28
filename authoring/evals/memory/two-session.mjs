// Offline control: two processes share only a synthetic target directory.
// A seeded note isolates discovery from the agent's decision to capture or apply it.
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(import.meta.url);
const helper = fileURLToPath(new URL('../../../_refs/shared/project-context.mjs', import.meta.url));
const note = '.sdcorejs/memories/parcel-ui/fixtures/timezone.md';
const content = `---
artifact_kind: memory
artifact_id: memory-parcel
owner: sdcorejs-explore
change_ref: FIX-10
commit_policy: conditional
name: Parcel timezone
description: Verify parcel labels with the fixture clock.
applies_to: [parcel, labels]
---
# Parcel check
Use the UTC fixture clock because local defaults move the cutoff.
`;
export async function measureDiscovery() {
  const results = [];
  for (const seeded of [false, true]) {
    const root = await mkdtemp(join(tmpdir(), 'memory-pair-'));
    try {
      execFileSync(process.execPath, [here, 'seed', root, String(seeded)]);
      const { project_context: context } = JSON.parse(execFileSync(process.execPath, [
        helper, '--root', root, '--request', 'parcel labels', '--change-ref', 'FIX-29',
      ]));
      const paths = context.related_artifacts.memories;
      results.push({ seeded, found: paths.includes(note), extra: paths.filter(p => p !== note).length,
        path_projection_bytes: Buffer.byteLength(JSON.stringify(paths)) - 2,
        body_bytes_if_read: paths.includes(note) ? Buffer.byteLength(content) : 0 });
    } finally { await rm(root, { recursive: true, force: true }); }
  }
  return results;
}
if (import.meta.main) {
  if (process.argv[2] === 'seed') {
    const root = process.argv[3];
    await mkdir(join(root, '.sdcorejs/memories/parcel-ui/fixtures'), { recursive: true });
    if (process.argv[4] === 'true') await writeFile(join(root, note), content, { flag: 'wx' });
  } else console.log(JSON.stringify(await measureDiscovery()));
}
