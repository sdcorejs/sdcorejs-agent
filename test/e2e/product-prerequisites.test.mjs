import assert from 'node:assert/strict';
import test from 'node:test';
import { assessTestPrerequisites, formatTestPrerequisites } from '../../_refs/product/test-prerequisites.mjs';

const types = ['permission', 'config', 'data', 'job', 'version', 'migration', 'other'];
const row = (changes = {}) => ({
  type: 'permission', content: 'Assign the preview role', env: 'Sandbox', owner: 'Fixture administrator',
  status: 'pending', blocks_test: true, ac_refs: ['AC-2'], ...changes,
});

test('prerequisite fields follow the same public credential filter as a QC comment', () => {
  const sample = ['github', 'pat', 'SYNTHETICEXAMPLE17'].join('_');
  const rows = [row({owner: sample})];
  assert.ok(assessTestPrerequisites(rows).errors.some(issue => issue.code === 'PREREQ_SECRET'));
  assert.throws(() => formatTestPrerequisites(rows), /PREREQ_SECRET/);
});

test('old, checked-empty and populated preparations stay distinct in both languages', () => {
  assert.equal(formatTestPrerequisites(undefined), null);
  for (const [language, title, labels] of [
    ['en', 'Test prerequisites', ['Permission','Config','Data','Job','Version','Migration','Other']],
    ['vi', 'Chuẩn bị trước khi test', ['Quyền','Cấu hình','Dữ liệu','Job','Phiên bản','Migration','Khác']],
  ]) {
    const empty = formatTestPrerequisites([], language);
    assert.equal(empty.markdown, '');
    assert.ok(empty.checked_none.length);
    const full = formatTestPrerequisites(types.map(type => row({ type })), language);
    assert.equal(full.title, title);
    assert.equal(full.checked_none, '');
    for (const label of [...labels, 'Assign the preview role', 'Sandbox', 'Fixture administrator', 'AC-2']) {
      assert.ok(full.markdown.includes(label), label);
    }
  }
});

test('only unresolved blocking rows hold their own accepted criteria', () => {
  const rows = [ row(), row({ status: 'ready', ac_refs: ['AC-1'] }), row({ blocks_test:false, ac_refs: ['AC-3'] }), row({ owner: undefined, status: undefined }) ];
  const report = assessTestPrerequisites(rows, {criterionIds:['AC-1','AC-2','AC-3']});
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.blocked_criteria, ['AC-2']);
  assert.deepEqual(new Set(report.warnings.map(item => item.code)), new Set(['PREREQ_UNOWNED']));
  for (const changes of [{ac_refs:[]}, {ac_refs:['AC-4']}, {ac_refs:['AC-1','AC-1']}, {status:'approved'}, {type:'environment'}, {blocks_test:'false'}, {exempt:true}]) {
    assert.ok(assessTestPrerequisites([row(changes)], {criterionIds:['AC-1','AC-2']}).errors.length);
  }
});

test('missing permissions warn only when the source identifies the permission impact', () => {
  for (const rows of [undefined, [], [row({type:'job'})]]) {
    assert.equal(assessTestPrerequisites(rows).warnings.length, 0);
    assert.ok(assessTestPrerequisites(rows, {permissionRequired:true}).warnings.some(item => item.code === 'PREREQ_MISSING'));
    assert.deepEqual(assessTestPrerequisites(rows, {permissionRequired:true,permissionExemption:'The inspected route reuses the existing read grant.'}).warnings, []);
  }
  for (const placeholder of ['TBD', '[cần xác nhận]', 'Not applicable', 'unknown', '—']) {
    const result = assessTestPrerequisites([], {permissionRequired:true, permissionExemption:placeholder});
    assert.ok(result.warnings.some(item => item.code === 'PREREQ_MISSING'));
  }
  assert.deepEqual(assessTestPrerequisites([row()], {permissionRequired:true}).warnings, []);
});

test('malformed, private or multiline preparation data never reaches the display', () => {
  const privateValue = 'fixture' + '-credential' + '-0001';
  for (const change of [{content:'password=' + privateValue}, {owner:'Bearer ' + privateValue}, {env:'https://person:' + privateValue + '@example.invalid'}]) {
    const rows = [row(change)];
    const {errors} = assessTestPrerequisites(rows);
    assert.ok(errors.some(item => item.code === 'PREREQ_SECRET'));
    assert.equal(JSON.stringify(errors).includes(privateValue), false);
    assert.throws(() => formatTestPrerequisites(rows), /PREREQ_SECRET/);
  }
  for (const rows of [null, 'ready', [null], [row({content:'Header\n| fake |'})]]) {
    assert.throws(() => formatTestPrerequisites(rows), /PREREQ_INVALID/);
  }
  const {markdown} = formatTestPrerequisites([row({content:'<details> [override](https://example.invalid) | text'})]);
  assert.ok(!markdown.includes('<details>') && !markdown.includes('[override]') && !markdown.includes(' | text'));
});

test('rich clients receive the original inert cells, including literal Markdown characters', () => {
  const result = formatTestPrerequisites([row({content:'Use DEMO_READER | sandbox'})]);
  assert.equal(result.cells[1][1], 'Use DEMO_READER | sandbox');
  assert.doesNotMatch(result.markdown, /DEMO_READER \| sandbox/u);
});

test('Markdown prerequisites keep owner mentions and issue references inert', () => {
  const result = formatTestPrerequisites([row({ content: 'Confirm #42 with @quality', owner: '@release' })]);
  assert.ok(result.markdown.includes('Confirm &#35;42 with &#64;quality'));
  assert.ok(result.markdown.includes('&#64;release'));
  assert.equal(result.cells[1][1], 'Confirm #42 with @quality');
  assert.equal(result.cells[1][3], '@release');
});

test('unassigned English and Vietnamese owners keep a ready blocker open without matching real team names', () => {
  const check = owner => assessTestPrerequisites([row({ owner, status: 'ready' })], { criterionIds: ['AC-2'] });
  for (const owner of ['[cần xác nhận]', 'Unassigned', ' Needs confirmation ', 'CHƯA PHÂN CÔNG',
    'chưa xác định'.normalize('NFD'), 'TBD', '—']) {
    const result = check(owner);
    assert.deepEqual(result.errors, [], owner);
    assert.ok(result.warnings.some(issue => issue.code === 'PREREQ_UNOWNED'), owner);
    assert.deepEqual(result.blocked_criteria, ['AC-2'], owner);
    assert.match(formatTestPrerequisites([row({ owner, status: 'ready' })]).markdown, /Unconfirmed/u);
  }
  for (const owner of ['Identity team', 'Nhóm IAM (QC)', 'Unassigned Queue Support']) {
    assert.deepEqual(check(owner), { errors: [], warnings: [], blocked_criteria: [] }, owner);
  }
});
