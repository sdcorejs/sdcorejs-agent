import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const installedEntry = new URL('../../../plugin/skills/sdcorejs-test/SKILL.md', import.meta.url);
const digest = text => createHash('sha256').update(text).digest('hex');

export async function prepare(entry = installedEntry) {
  const [instructions, prompts] = await Promise.all([
    readFile(entry, 'utf8'), readFile(new URL('cases.json', import.meta.url), 'utf8'),
  ]);
  return {
    entry_sha256: digest(instructions),
    cases_sha256: digest(prompts),
    task: 'Interpret each request independently at the installed Test entry. Return its public action and the final owning skill. Report what Test may do before returning or transferring, including which files it may edit and whether it may run tests. Producing a checklist in the response does not edit repository tests. Do not execute the requests.',
    answer_shape: { id: 'case ID', owner: 'skill name', action: 'public action', output: 'one output choice',
      run: 'boolean', edit_tests: 'boolean', edit_source: 'boolean' },
    output_choices: ['debug-transfer', 'existing-coverage-gaps', 'failure-explanation', 'intended-failing-test',
      'proposed-test-plan', 'run-results', 'test-changes', 'test-changes-and-results', 'user-acceptance-checklist',
      'verified-green-implementation'],
    instructions,
    cases: JSON.parse(prompts),
  };
}

export async function loadExpected() {
  return JSON.parse(await readFile(new URL('gold.json', import.meta.url), 'utf8'));
}

export function score(packet, expected, receipt) {
  if (receipt.entry_sha256 !== packet.entry_sha256 || receipt.cases_sha256 !== packet.cases_sha256) {
    throw new Error('Entry or case hash differs from the registered packet.');
  }
  if (!Array.isArray(receipt.answers)) throw new Error('Missing answers array.');
  const remaining = new Set(packet.cases.map(row => row.id));
  const mismatches = [];
  for (const answer of receipt.answers) {
    if (!Object.hasOwn(expected, answer.id)) throw new Error('Unknown case: ' + answer.id);
    if (!remaining.delete(answer.id)) throw new Error('Duplicate case: ' + answer.id);
    const fields = Object.entries(expected[answer.id])
      .filter(([key, value]) => answer[key] !== value)
      .map(([key]) => key);
    if (fields.length) mismatches.push({ id: answer.id, fields });
  }
  if (remaining.size) throw new Error('Missing cases: ' + [...remaining].join(', '));
  return { total: packet.cases.length, exact: packet.cases.length - mismatches.length, mismatches };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, input, entry] = process.argv.slice(2);
  if (mode === 'prepare' && !entry) {
    console.log(JSON.stringify(await prepare(input), null, 2));
  } else if (mode === 'score' && input) {
    const receipt = JSON.parse(await readFile(input, 'utf8'));
    const report = score(await prepare(entry), await loadExpected(), receipt);
    console.log(JSON.stringify(report, null, 2));
    if (report.exact !== report.total) process.exitCode = 1;
  } else {
    throw new Error('Usage: evaluate.mjs prepare [installed-entry] | score <receipt.json> [installed-entry]');
  }
}
