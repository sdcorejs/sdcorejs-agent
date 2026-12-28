import { cp, mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = await realpath(path.resolve(here, '../../..'));
const source = path.join(root, 'codex/skills');
const parent = await realpath(process.argv[2] ?? tmpdir());
const relative = path.relative(root, parent);
if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep)) {
  throw new Error('Choose a temporary directory outside the repository.');
}

const staging = await mkdtemp(path.join(parent, 'guide-tier3-'));
const copy = (from, to) => cp(from, to, { recursive: true, force: false, errorOnExist: true });

// Preserve the installed relative paths without putting test prompts in a release.
await copy(path.join(source, '_refs'), path.join(staging, '_refs'));
for (const skill of ['sdcorejs-angular', 'sdcorejs-nextjs']) {
  const target = path.join(staging, skill);
  await copy(path.join(source, skill), target);
  await copy(path.join(here, skill, 'evals'), path.join(target, 'evals'));
}
console.log(staging);
