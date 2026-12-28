// Test process only. Exercise the real batch and cleanup engine with a local
// fixture unlink adapter when the host cannot admit the native protocol.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.argv[2];
assert.match(path.basename(path.dirname(root)), /^cleanup-workspace-/u);
assert.equal(path.basename(root), 'collection');
export let calls = 0;
export const acquireSafeCleanupWriter = async () => ({ lock_verified: true, errors: [] });
export const releaseSafeCleanupWriter = async () => ({ released: true, errors: [] });
export async function performSafeFileOperation(operation) {
  calls++;
  assert.equal(operation.root, root);
  assert.equal(operation.source, '2026-10-28-b/cache/log.txt');
  const file = path.join(root, operation.source);
  const data = await readFile(file);
  assert.equal(operation.fingerprint, 'sha256:' + createHash('sha256').update(data).digest('hex'));
  assert.equal(operation.state.size, data.length);
  assert.equal((await lstat(file)).nlink, 1);
  if (process.argv[4] === 'preserve-both') {
    assert.ok(operation.destination);
    const destination = path.resolve(root, operation.destination);
    assert.ok(destination.startsWith(root + path.sep));
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, data, { flag: 'wx' });
    return { source_removed: false, copy_created: true, copy_verified: true, destination_state: { size: data.length },
      fingerprint: operation.fingerprint, errors: [{ code: 'FIXTURE_ORIGINAL_RETAINED' }] };
  }
  assert.equal(operation.destination, null);
  await unlink(file);
  return { source_removed: true, allocated_bytes: data.length, errors: [] };
}
