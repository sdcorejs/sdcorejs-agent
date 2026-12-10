import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { generateAngularGoldenProject } from '../../_refs/angular/generator/generate-golden-project.mjs';

import { runAngularGoldenProject } from './support/angular-golden-project.mjs';

test(
  'generated Angular project typechecks, validates templates, builds, tests, lints, and routes to module owner',
  { timeout: 420_000 },
  async () => {
    const evidence = await runAngularGoldenProject();
    assert.equal(evidence.generation.fixture_kind, 'generated-real-angular');
    assert.equal(evidence.generation.angular_version, '20.3.27');
    assert.ok(evidence.generation.files.includes('src/app/app.spec.ts'));
    for (const result of evidence.commands) {
      assert.equal(
        result.exitCode,
        0,
        `${result.command}\n${result.stdout}\n${result.stderr}`,
      );
    }
    assert.equal(evidence.commands.length, 6, 'golden harness stopped before every required command');
    assert.equal(evidence.ownerRouting.status, 'resolved');
    assert.equal(
      evidence.ownerRouting.owner_repository_id,
      'github.com/sdcorejs/catalog',
    );
    assert.notEqual(
      evidence.ownerRouting.owner_repository_id,
      evidence.ownerRouting.execution_host_repository_id,
    );
  },
);

test('Angular golden renders the canonical list activation cell and pins its Core UI dependency', async (t) => {
  const outputRoot = await mkdtemp(path.join(tmpdir(), 'sdcorejs-angular-template-'));
  t.after(() => rm(outputRoot, { recursive: true, force: true }));
  const output = path.join(outputRoot, 'app');
  const generated = await generateAngularGoldenProject({ outputRoot, output });
  const pin = await readFile(new URL('../../_refs/angular/core-version.md', import.meta.url), 'utf8');
  const name = pin.match(/^- packageName: `([^`]+)`/mu)[1];
  const version = pin.match(/^- currentVersion: `([^`]+)`/mu)[1];
  const manifest = JSON.parse(await readFile(path.join(output, 'package.json'), 'utf8'));
  assert.equal(manifest.dependencies[name], version);
  const source = await readFile(new URL('../../_refs/angular/templates/screen-list-component.md', import.meta.url), 'utf8');
  const canonicalCell = source.match(/<ng-template sdTableCellDef="isActivated"[\s\S]*?<\/ng-template>/u)[0];
  const rendered = await readFile(path.join(output, 'src/app/app.html'), 'utf8');
  assert.ok(rendered.includes(canonicalCell));
  assert.equal(generated.cell_template, 'templates/screen-list-component.md');
});
