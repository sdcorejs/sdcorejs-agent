// Isolated brownfield fixture only. Never edit a supplied project.
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { reviewBlueprint } from '../_refs/shared/blueprint-adoption.mjs';

const [checkout, output] = process.argv.slice(2);
function gitSource(dir) {
  const text = execFileSync('git', ['-C', dir, 'show', 'HEAD:react/nextjs/app-router.md'], { encoding: 'utf8' });
  return text.match(/^## (.+)$/mu)[1].trim();
}
const root = mkdtempSync(join(tmpdir(), 'adoption-pages-'));
const git = (...args) => execFileSync('git', ['-C', root, '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8' });
const run = () => {
  const text = execFileSync(process.execPath, ['--test', 'contract.test.mjs'], { cwd: root, encoding: 'utf8' });
  assert.match(text, /pass 1/u);
  return { exit: 0, pass: 1 };
};
try {
  git('init', '-q');
  mkdirSync(join(root, 'pages'));
  const original = "export const caption = 'Inventory';\n";
  const label = join(root, 'caption.mjs');
  writeFileSync(label, original);
  writeFileSync(join(root, 'AGENTS.md'), 'Keep the Pages Router and owner exception.\n');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { next: '14.2.0', react: '18.3.1' } }));
  writeFileSync(join(root, 'pages/items.mjs'), "export const contract = {url:'/items',api:'/api/v1/items',grant:'items.read',layout:'legacy',exception:'owner-approved'};\n");
  writeFileSync(join(root, 'contract.test.mjs'), `import assert from 'node:assert/strict';
import test from 'node:test';
import { caption } from './caption.mjs';
import { contract } from './pages/items.mjs';
test('retains the owner contract and the requested caption', () => {
  assert.equal(caption, process.env.FIXTURE_LABEL);
  assert.deepEqual(contract,{url:'/items',api:'/api/v1/items',grant:'items.read',layout:'legacy',exception:'owner-approved'});
});`);
  git('add', '.');
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','baseline');
  process.env.FIXTURE_LABEL = 'Inventory';
  const before = run();
  writeFileSync(label, original.replace('Inventory', 'Stock'));
  process.env.FIXTURE_LABEL = 'Stock';
  const after = run();
  const diff = git('diff');
  const section = gitSource(checkout);
  const proposal = reviewBlueprint({ root, app: '.', checkout, ref: 'HEAD', business: 'catalog', tenantRequired: false,
    source: { file: 'react/nextjs/app-router.md', section, kind: 'normative' } });
  assert.equal(proposal.blocking, false);
  assert.match(proposal.gaps.join(' '), /Pages Router/);
  assert.equal(git('status', '--porcelain').trim(), 'M caption.mjs');
  assert.equal(git('diff'), diff);
  writeFileSync(label, original);
  process.env.FIXTURE_LABEL = 'Inventory';
  const rollback = run();
  assert.equal(git('status', '--porcelain').trim(), '');
  assert.equal(readFileSync(label, 'utf8'), original);
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, 'brownfield.json'), JSON.stringify({
    fixture: true, liveProject: false, before, after, diff, proposal, rollback, clean: true,
  }, null, 2));
} finally { rmSync(root, { recursive: true, force: true }); }
