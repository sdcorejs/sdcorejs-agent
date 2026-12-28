import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog as legacyCatalog, loadCatalogV2, loadContentPacks } from '../../_refs/design/visual-library/library.mjs';

// TASK-016 (AC-020): the coverage matrix names a before and an after for every need in the
// original request, and every catalog id it links exists in the current library.
const DOC = new URL('../../.sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md', import.meta.url);
const markdown = readFileSync(DOC, 'utf8');
const v2 = loadCatalogV2();
const packs = loadContentPacks({ catalog: v2 });

function tableRows(heading) {
  const section = markdown.split(/^## /m).find((part) => part.startsWith(heading));
  assert.ok(section, `section ${heading}`);
  return section.split('\n').filter((line) => /^\|/.test(line)).slice(2)
    .map((line) => line.slice(1, -1).split('|').map((cell) => cell.trim()));
}

const rows = tableRows('Matrix');
const known = new Map([
  ...v2.templates.map((t) => [t.id, 'template']),
  ...v2.blocks.map((b) => [b.id, 'block']),
  ...packs.map((p) => [p.id, 'pack']),
  ...v2.themes.map((t) => [t.id, 'theme']),
]);
const linked = new Set(rows.flatMap((row) => [...row[5].matchAll(/`([^`]+)`/g)].map((m) => m[1])));

test('every matrix row has an id, area, need, before, after, links and evidence', () => {
  assert.ok(rows.length >= 30);
  const ids = rows.map((row) => row[0]);
  assert.equal(new Set(ids).size, ids.length, 'row ids are unique');
  for (const row of rows) {
    assert.equal(row.length, 7, `${row[0]} has seven columns`);
    assert.match(row[0], /^COV-\d{2}$/);
    assert.ok(['ops', 'dashboard', 'web', 'theme', 'review', 'benchmark'].includes(row[1]), `${row[0]} area ${row[1]}`);
    for (const [index, name] of [[2, 'need'], [3, 'before'], [4, 'after'], [6, 'evidence']]) {
      assert.ok(row[index].length > 2, `${row[0]} has a ${name}`);
    }
    assert.notEqual(row[3], row[4], `${row[0]} before and after differ`);
    assert.match(row[5], /`[^`]+`/, `${row[0]} links at least one catalog id`);
  }
  for (const area of ['ops', 'dashboard', 'web', 'theme', 'review', 'benchmark']) {
    assert.ok(rows.some((row) => row[1] === area), `area ${area} is covered`);
  }
});

test('every linked id exists in the current catalog or content packs', () => {
  for (const id of linked) assert.ok(known.has(id), `unknown catalog id ${id}`);
});

test('every new template, block, pack and theme is linked from the matrix', () => {
  const expected = [
    ...v2.templates.filter((t) => !t.legacy_pattern).map((t) => t.id),
    ...v2.blocks.map((b) => b.id), ...packs.map((p) => p.id), ...v2.themes.map((t) => t.id),
  ];
  const missing = expected.filter((id) => !linked.has(id));
  assert.deepEqual(missing, [], 'matrix links every new catalog entry');
});

test('the totals match the library before and after', () => {
  const totals = Object.fromEntries(tableRows('Totals').map((row) => [row[0], [Number(row[1]), Number(row[2])]]));
  const legacy = v2.templates.filter((t) => t.legacy_pattern);
  const variants = (list) => list.reduce((sum, t) => sum + t.variants.length, 0);
  assert.deepEqual(totals, {
    Templates: [legacy.length, v2.templates.length],
    'Layout variants': [variants(legacy), variants(v2.templates)],
    Blocks: [0, v2.blocks.length],
    'Content packs': [0, packs.length],
    Themes: [legacyCatalog.themes.length, v2.themes.length],
  });
});

test('the visual library guide reports the catalog additions relative to legacy', () => {
  const guide = readFileSync(new URL('../../_refs/design/visual-library/README.md', import.meta.url), 'utf8');
  const added = v2.templates.filter(template => !template.legacy_pattern);
  const counts = guide.match(/The v2 catalog adds (\d+) templates, (\d+) variants/u);
  assert.ok(counts, 'Report both catalog additions in the guide');
  assert.deepEqual(counts.slice(1).map(Number), [added.length, added.flatMap(template => template.variants).length]);
});
