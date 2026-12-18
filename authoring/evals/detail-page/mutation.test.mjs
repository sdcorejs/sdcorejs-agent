import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
test('the browser rejects two well-typed but incorrect update requests', async () => {
  const target = await mkdtemp(join(tmpdir(), 'detail-page-mutations-'));
  try {
    const changes = {
      catalog: ['this.#api.rename(this.card()!.sku, { name })',
        'this.#api.rename(this.card()!.sku, this.form.getRawValue())'],
      ledger: ['revision: entry.revision', 'revision: 0'],
    };
    for (const [project, [before, after]] of Object.entries(changes)) {
      const source = await readFile(join(root, project, 'item-page.ts'), 'utf8');
      assert.equal(source.split(before).length, 2, project);
      await mkdir(join(target, project));
      await writeFile(join(target, project, 'item-page.ts'), source.replace(before, after));
    }
    const run = spawnSync(process.execPath, [join(root, 'verify.mjs'), target], { encoding: 'utf8' });
    assert.equal(run.status, 1, run.stdout + run.stderr);
    for (const project of Object.keys(changes)) {
      assert.ok(run.stdout.includes(project + ' strict Angular build passed'), run.stdout + run.stderr);
      const result = run.stdout.split('\n').find(line => line.startsWith(project + ' {'));
      assert.ok(result, run.stdout + run.stderr);
      const cases = JSON.parse(result.slice(project.length + 1));
      assert.deepEqual(Object.keys(cases).filter(name => !cases[name]), ['optional lookup outage and exact update DTO']);
    }
  } finally {
    await rm(target, { recursive: true, force: true });
  }
});
