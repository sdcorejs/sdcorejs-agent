import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { editorSelfReview } from './fixtures/ui-self-review-inputs.mjs';

// Override with the public installer's project skills directory to exercise a packed consumer.
const root = process.env.SDCOREJS_UI_SKILL_ROOT ?? fileURLToPath(new URL('../../codex/skills', import.meta.url));
const owners = { angular: 'sdcorejs-angular', next: 'sdcorejs-nextjs', generic: 'sdcorejs-execute-plan' };
const runtime = await import(pathToFileURL(resolve(root, '_refs/shared/validation-map.mjs')));
for (const [track, executor] of Object.entries(owners)) {
  for (const approved of [false, true]) {
    test('installed ' + track + (approved ? ' approved plan' : ' direct execution') + ' exposes and enforces the review contract', async () => {
      const chain = approved ? ['sdcorejs-plan', 'sdcorejs-execute-plan', executor] : [executor];
      for (const name of new Set([...chain, 'sdcorejs-test', 'sdcorejs-review', 'sdcorejs-ship'])) {
        const skill = await readFile(resolve(root, name, 'SKILL.md'), 'utf8');
        const pointer = skill.match(/\.\.\/(?:\.\.\/)?_refs\/shared\/ui-self-review\.md/u);
        assert.ok(pointer, name + ' should route to the canonical review rule');
        const rule = await readFile(resolve(root, name, pointer[0]), 'utf8');
        assert.match(rule, /reopen the same route, device, state, fixture and content width/iu);
      }
      const { current, target, review } = editorSelfReview({ associated_HEAD_or_diff: 'diff:consumer' });
      current.changed_paths = [track === 'angular' ? 'src/app/editor.component.ts' :
        track === 'next' ? 'app/editor/page.tsx' : 'src/app/editor.component.ts'];
      if (track === 'generic') current.stack_profile = 'plain-angular';
      const records = [];
      if (track === 'angular') {
        current.stack_profile = 'core-ui-angular';
        records.push({ ...current.ui_captures[0], kind: 'source-review', check_id: 'core-reuse', outcome: 'pass',
          source_ref: 'editor.component.ts#actions', evidence_ref: 'fixture://core/source', redactions_applied: true,
          critique: 'Both editor actions delegate to the installed sd-button.' });
      }
      const evaluate = () => runtime.evaluateChangeUiSelfReview({
        current, validation_map: approved ? [{ ui_self_review: [target] }] : [], test_evidence: { ui_self_review: records },
      });
      assert.equal(evaluate().status, 'UNVERIFIED');
      records.push(review);
      assert.equal(evaluate().status, 'PASS');
      const wrong = [{ id: 'labels', observed: false }];
      current.ui_captures[0] = { ...current.ui_captures[0], observations: wrong };
      records[records.length - 1] = { ...review, observations: wrong };
      assert.equal(evaluate().status, 'FAIL');
    });
  }
}
