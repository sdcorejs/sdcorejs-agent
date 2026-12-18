import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const load = async name => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const fixture = await load('fixture.json');
const observed = await load('write-tests.json');
const reference = fixture['src/route-code.mjs'];
const variants = {
  reference,
  noTrim: reference.replace('.trim()', ''),
  leadingOnly: reference.replace('.trim()', '.trimStart()'),
  trailingOnly: reference.replace('.trim()', '.trimEnd()'),
};
const original = fixture['test/route-code.test.mjs'];
const directory = await mkdtemp(join(tmpdir(), 'sdcorejs-route-replay-'));

try {
  await mkdir(join(directory, 'src'));
  await mkdir(join(directory, 'test'));
  const rows = [];
  for (const [suite, contents] of Object.entries({ original, ...observed })) {
    await writeFile(join(directory, 'test/route-code.test.mjs'), contents);
    for (const [variant, source] of Object.entries(variants)) {
      await writeFile(join(directory, 'src/route-code.mjs'), source);
      const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'test/route-code.test.mjs'], {
        cwd: directory, encoding: 'utf8', timeout: 15_000,
      });
      if (run.error) throw run.error;
      const passed = run.stdout.match(/^# pass (\d+)$/m);
      const failed = run.stdout.match(/^# fail (\d+)$/m);
      if (!passed || !failed) throw new Error('Missing TAP result for ' + suite + '/' + variant);
      rows.push({ suite, variant, passed: Number(passed[1]), failed: Number(failed[1]), exit: run.status });
    }
  }
  console.log(JSON.stringify(rows, null, 2));
} finally {
  await rm(directory, { recursive: true, force: true });
}
