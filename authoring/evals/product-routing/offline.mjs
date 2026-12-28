import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
if (!repo || !out) throw new Error('Usage: node offline.mjs <source-checkout> <registered-run>');
const runnerPath = path.resolve(repo, 'test/e2e/support/skill-pack-runner.mjs');
const { loadSkillPack, dispatchPrompt } = await import(pathToFileURL(runnerPath).href);
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const here = path.dirname(fileURLToPath(import.meta.url));
const registration = await readJson(path.join(out, 'registration.json'));
const cases = await readJson(path.join(here, 'cases.json'));
const actual = await loadSkillPack(repo);
const frozen = registration.packs.P2.public;
if (actual.sourceSkills.length !== Object.keys(frozen).length
    || actual.sourceSkills.some(skill => frozen[skill.name]?.description !== skill.description)) {
  throw new Error('Current canonical frontmatter differs from registered P2.');
}
const rows = [];
for (const [arm, pack] of Object.entries(registration.packs)) {
  const sourceSkills = await Promise.all(Object.entries(pack.public).map(async ([name, info]) => ({
    name, description: info.description,
    text: await readFile(path.join(out, 'objects', pack.files[info.path]), 'utf8')
  })));
  for (const item of cases) {
    const chosen = dispatchPrompt({ sourceSkills }, item.text);
    rows.push({ arm, case: item.id, owner: chosen?.name ?? null });
  }
}
const receipt = {
  description: 'One existing deterministic classifier applied to the registered catalog snapshots. Only the public owner is returned. This check excludes user clarifications, mode, instruction reads, and live model behavior.',
  classifierSha256: createHash('sha256').update(await readFile(runnerPath)).digest('hex'),
  registrationSha256: createHash('sha256').update(await readFile(path.join(out, 'registration.json'))).digest('hex'),
  providerCalls: 0, rows
};
await writeFile(path.join(out, 'offline-dispatch.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log('Recorded', rows.length, 'deterministic catalog-owner lookups. Provider calls 0.');
