import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

async function importRepoModule(relativePath) {
  return import(pathToFileURL(path.join(repoRoot, relativePath)).href);
}

test('basic Next.js profile does not infer i18n, contact, analytics, CMS, or advanced SEO', async () => {
  const { resolveNextjsExecution } = await importRepoModule(
    '_refs/nextjs/execution-contract.mjs',
  );
  const result = resolveNextjsExecution({
    project_profile: 'nextjs-build-website',
    execution_profile: 'developer',
    website_profile: 'basic',
    explicit_profile_approval: true,
    scope: 'site',
    site: { repository_id: 'github.com/acme/site' },
    execution_host_repository_id: 'github.com/acme/tooling',
    requested_features: ['init-site', 'theme', 'pages', 'responsive'],
  });
  assert.equal(result.status, 'resolved');
  assert.equal(result.production_eligible, true);
  for (const feature of [
    'i18n',
    'contact-form',
    'seo-advanced',
    'analytics',
    'cms-integration',
  ]) {
    assert.equal(result.approved_features.includes(feature), false);
  }
});

test('feature packs require approved requirements or an explicit approved profile', async () => {
  const { resolveNextjsExecution } = await importRepoModule(
    '_refs/nextjs/execution-contract.mjs',
  );
  const base = {
    project_profile: 'nextjs-build-website',
    execution_profile: 'developer',
    website_profile: 'basic',
    explicit_profile_approval: true,
    scope: 'site',
    site: { repository_id: 'github.com/acme/site' },
    execution_host_repository_id: 'github.com/acme/site',
  };
  const blocked = resolveNextjsExecution({
    ...base,
    requested_features: ['contact-form'],
  });
  assert.equal(blocked.status, 'blocked');
  assert.match(blocked.blockers.join(' '), /approved scope/iu);

  const approved = resolveNextjsExecution({
    ...base,
    requested_features: ['contact-form'],
    approved_requirement_features: ['contact-form'],
  });
  assert.equal(approved.status, 'resolved');
  assert.deepEqual(approved.approved_features, ['contact-form']);
});

test('an existing site can run only the features approved by its requirement without selecting a profile', async () => {
  const { resolveNextjsExecution } = await importRepoModule('_refs/nextjs/execution-contract.mjs');
  const request = {
    project_profile: 'nextjs-build-website',
    execution_profile: 'developer',
    scope: 'site',
    site: { repository_id: 'github.com/acme/site' },
    execution_host_repository_id: 'github.com/acme/tooling',
    requested_features: ['contact-form'],
    approved_requirement_features: ['contact-form'],
  };
  for (const profile of [{}, { website_profile: 'basic', explicit_profile_approval: false }]) {
    const resolved = resolveNextjsExecution({ ...request, ...profile });
    assert.equal(resolved.status, 'resolved');
    assert.equal(resolved.website_profile, null);
    assert.deepEqual(resolved.approved_features, ['contact-form']);
    assert.equal(resolved.write_target, 'github.com/acme/site');
    const extra = resolveNextjsExecution({ ...request, ...profile, requested_features: ['contact-form', 'theme'] });
    assert.equal(extra.status, 'blocked');
  }
  for (const overrides of [
    { approved_requirement_features: [] },
    { requested_features: [] },
    { requested_features: ['not-a-feature'], approved_requirement_features: ['not-a-feature'] },
    { website_profile: 'constructor', explicit_profile_approval: true },
    { explicit_profile_approval: true },
    { site: {} },
  ]) assert.equal(resolveNextjsExecution({ ...request, ...overrides }).status, 'blocked');
});

test('Next.js module artifacts route to module owner and never default to portal', async () => {
  const { resolveNextjsExecution } = await importRepoModule(
    '_refs/nextjs/execution-contract.mjs',
  );
  const base = {
    project_profile: 'nextjs-build-website',
    execution_profile: 'developer',
    website_profile: 'basic',
    explicit_profile_approval: true,
    scope: 'module',
    execution_host_repository_id: 'github.com/acme/portal',
    portal: { repository_id: 'github.com/acme/portal' },
    topology: {
      modules: [
        {
          module_id: 'catalog-site',
          repository_id: 'github.com/acme/catalog-site',
          role: 'module',
          available: true,
          writable: true,
        },
      ],
    },
  };
  const resolved = resolveNextjsExecution({
    ...base,
    requested_module: 'catalog-site',
    requested_features: ['pages'],
  });
  assert.equal(resolved.owner_repository_id, 'github.com/acme/catalog-site');
  assert.notEqual(resolved.owner_repository_id, resolved.execution_host_repository_id);

  const missing = resolveNextjsExecution({
    ...base,
    requested_module: 'missing',
    requested_features: ['pages'],
  });
  assert.equal(missing.status, 'blocked');
  assert.equal(missing.owner_repository_id, null);
  assert.match(missing.blockers.join(' '), /portal fallback is forbidden/iu);
});

test('Next.js skill dispatches only approved features and executable references validate', async () => {
  const skill = await readFile(
    path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'),
    'utf8',
  );
  assert.match(skill, /approved feature set|approved_features/iu);
  assert.match(skill, /basic.*(?:does not|never).*(?:i18n|contact)/isu);
  assert.doesNotMatch(skill, /Skip `i18n\.md` even for single-language sites/iu);
  assert.doesNotMatch(skill, /Treating `contact-form\.md` as optional/iu);
  const { validateNextjsExecutableReferences } = await importRepoModule(
    'scripts/check-executable-references.mjs',
  );
  assert.deepEqual(await validateNextjsExecutableReferences(), []);
});

test('contact recipe and golden use the same proxy identity contract', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'nextjs-contact-identity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const output = path.join(root, 'contact');
  const { generateNextjsGoldenProject } = await importRepoModule('_refs/nextjs/generator/generate-golden-project.mjs');
  await generateNextjsGoldenProject({ output, outputRoot: root, profile: 'contact' });
  const { clientIp } = await import(pathToFileURL(path.join(output, 'src/lib/contact-core.mjs')));
  const headers = new Headers({
    'x-forwarded-for': '192.0.2.1',
    'x-real-ip': '192.0.2.2',
    'x-contact-client-ip': '2001:db8::5',
  });

  assert.equal(clientIp(headers), 'unknown', 'the default origin shares one fallback identity');
  assert.equal(clientIp(headers, '1'), '2001:db8::5', 'the configured ingress supplies one IP');
  headers.delete('x-contact-client-ip');
  assert.equal(clientIp(headers, '1'), 'unknown');
  for (const invalid of ['malformed', '192.0.2.1, 192.0.2.2']) {
    headers.set('x-contact-client-ip', invalid);
    assert.equal(clientIp(headers, '1'), 'unknown');
  }
  const helperPath = '_refs/nextjs/build-website/contact-client-ip.mjs';
  const recipePath = path.join(repoRoot, '_refs/nextjs/build-website/write-code/contact-form.md');
  const recipe = await readFile(recipePath, 'utf8');
  const route = await readFile(path.join(output, 'src/app/api/contact/route.ts'), 'utf8');
  const link = recipe.match(/\[the client identity helper\]\(([^)]+)\)/u);
  assert.ok(link, 'recipe links to the shared identity helper');
  assert.equal(path.resolve(path.dirname(recipePath), link[1]), path.join(repoRoot, helperPath),
    'the link must open the shared helper from the recipe directory');
  assert.equal(await readFile(path.join(output, 'src/lib/contact-client-ip.mjs'), 'utf8'),
    await readFile(path.join(repoRoot, helperPath), 'utf8'));
  for (const source of [recipe, route]) {
    assert.match(source, /clientIp\(\w+\.headers, process\.env\.CONTACT_TRUSTED_PROXY\)/u);
  }
  assert.match(recipe, /rateLimit\(`contact:\$\{ip\}`/u);
});
