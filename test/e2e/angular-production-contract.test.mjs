import { readPublishedContract as readFile } from './support/published-contract.mjs';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('Angular references separate prototype approval from shared fixture checks', async () => {
  const ref = (file) => readFile(path.join(repoRoot, '_refs/angular', file), 'utf8');
  const prototype = await ref('write-code/po-ba-prototype.md');
  const mock = await ref('write-code/mock-api-input.md');
  const mode = mock.split('## Service Mode Decision')[1].split('\n## ')[0];
  assert.match(mode, /po-ba-prototype\.md#mock-first-service-mode/);
  assert.match(mode, /live.*runnable backend.*base URL.*auth/is);
  assert.doesNotMatch(mode, /MockCrudStore|localStorage/);
  const local = prototype.split('## Mock-first service mode')[1].split('\n## ')[0];
  assert.match(local, /mock-service.*approved assumptions.*localStorage.*MockCrudStore/is);
  assert.match(local, /public service methods.*payloads.*status.*error/is);
  const seeds = prototype.split('## Mock data rules')[1].split('\n## ')[0];
  assert.match(seeds, /approved row count.*if absent, stop/is);
  assert.match(seeds, /\(mock-api-input\.md#shared-fixture-quality\)/);
  assert.doesNotMatch(seeds, /20-40/);
  const quality = mock.split('### Shared fixture quality')[1].split('\n## ')[0];
  assert.match(quality, /secrets.*important state.*orphaned foreign keys.*edge cases/is);
  assert.doesNotMatch(quality, /20-40/);
  assert.match(mock, /20-40 row/);
  const review = await ref('review-code.md');
  assert.doesNotMatch(review, /^### API\/service model boundary$/m);
  assert.match(review, /Service contract vs raw API vs ViewModel boundary.*raw API types.*UI-only fields.*mapper\/tests/is);
  for (const [file, focus] of [['init-entity', /CRUD.*functional/i], ['init-module', /providers.*integration/i]]) {
    const guide = await ref('write-code/' + file + '.md');
    const contents = guide.split('## Contents')[1].split('\n## ')[0];
    assert.match(contents.replaceAll('\n', ' '), focus);
  }
});

test('Angular prototype and entity instructions link to the published setup rules', async () => {
  const root = path.join(repoRoot, 'codex/skills/sdcorejs-angular/references/angular');
  for (const [source, target, section] of [
    ['write-code/po-ba-prototype.md', 'write-code/init-portal.md', 'Template-first portal baseline'],
    ['write-code/init-entity.md', 'templates/list.md', 'Table configuration'],
  ]) {
    const entry = await readFile(path.join(root, source), 'utf8');
    const link = [...entry.matchAll(/\]\(([^)#]+)#([^)]+)\)/g)].find(([, file, fragment]) =>
      path.resolve(root, path.dirname(source), file) === path.join(root, target)
      && fragment === section.toLowerCase().replaceAll(' ', '-'));
    assert.ok(link, `${source} must lead to ${target}#${section}`);
    const contents = await readFile(path.resolve(root, path.dirname(source), link[1]), 'utf8');
    assert.ok(contents.split('\n').includes('## ' + section), `Missing target section in ${target}`);
  }
});

test('a dependent selector review separates record hydration from user changes', async () => {
  const review = await readFile(path.join(repoRoot, 'skills/shared/workflow/review.md'), 'utf8');
  const check = review.split('**Dependent selectors.**')[1]?.split('\n- **')[0];
  assert.ok(check);
  assert.match(check, /user change.*clear.*pending/is);
  assert.match(check, /hydration.*preserve.*valid/is);
  assert.match(check, /unverified/i);
  assert.match(check, /reopen.*saved.*remains selected/is);
  assert.match(check, /first sentence.*hydration.*preserve.*user change.*clear/is);
  const angular = await readFile(path.join(repoRoot, 'skills/tracks/angular/sdcorejs-angular.md'), 'utf8');
  const answer = angular.split('## Read-only answers')[1];
  assert.match(answer, /retry.*eligibility.*refresh/i);
  assert.match(answer, /direct.*before.*load.*grant/i);
});

test('Core UI table mapping is discoverable and tests the outgoing update body', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/angular/sdcorejs-angular.md'), 'utf8');
  const description = entry.match(/^description: (.+)$/m)[1];
  assert.match(description, /Core UI table.*DTO.*(?:update|payload)/i);
  assert.match(description, /exclude plain Angular/i);
  const section = entry.split('## Read-only answers')[1].split('## Worked example')[0];
  const mapping = section.split('\n\n').find(block => block.startsWith('**Table'));
  assert.ok(mapping, 'Give a read-only table mapping example');
  assert.match(mapping, /response DTO.*service contract.*(?:screen|view model)/is);
  assert.match(mapping, /checked.*expanded.*label/is);
  assert.match(mapping, /allow.?list.*(?:assert|expect).*exact.*\{\s*name:\s*'Ada'\s*\}/is);
  assert.match(mapping, /(?:change|toggle).*same (?:body|payload)/is);
});

test('Angular selector advice pairs the fix with both late-response regressions', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/angular/sdcorejs-angular.md'), 'utf8');
  const advice = entry.split('## Read-only answers')[1].split('\n\n')
    .find(paragraph => /dependent selector/i.test(paragraph));
  assert.ok(advice);
  assert.match(advice, /hydration.*preserve.*valid/is);
  assert.match(advice, /user change.*clear.*options.*selection.*immediately/is);
  assert.match(advice, /request.*(generation|token).*latest.*(error|failure)/is);
  assert.match(advice, /control.*repeat.*newest.*(older|late)/is);
  assert.match(advice, /clear.*parent.*pending.*resolve.*empty.*null/is);
});

test('Angular distinguishes record identity from the grant for each child operation', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/angular/sdcorejs-angular.md'), 'utf8');
  const answer = entry.split('## Read-only answers')[1];
  assert.match(answer, /each.*child.*grant/i);
  assert.match(answer, /operation names only/i);
  assert.match(answer, /codes unknown.*actions unavailable/is);
  assert.match(answer, /create.*view.*update.*delete.*no.*example/is);
  assert.match(answer, /loaded.*parent.*DETAIL/i);
  const guide = await readFile(path.join(repoRoot, '_refs/angular/write-code/form-sections.md'), 'utf8');
  const crud = guide.split('## Parent detail-scoped child CRUD')[1].split(/\n## /)[0];
  assert.match(crud, /loaded parent detail record/i);
  assert.match(crud, /verified child (permission|grant) for each action/i);
  assert.match(crud, /missing grant.*unavailable/i);
  assert.match(crud, /operation.*unknown.*unavailable/is);
  assert.doesNotMatch(crud, /`ORDER_CREATE`/);
  assert.match(crud, /refresh the child collection by parent id/);
});

test('an independent child editor needs both a loaded detail record and its own action grant', async () => {
  const guide = await readFile(path.join(repoRoot, '_refs/angular/write-code/form-sections.md'), 'utf8');
  const crud = starterSnippet(guide, 'Parent detail-scoped child CRUD');
  const { outputText } = ts.transpileModule(crud, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const api = {};
  Function('exports', outputText)(api);
  const { canOpenChildEditor } = api;
  for (const action of ['create', 'update']) {
    const access = { [action]: true };
    for (const mode of ['CREATE', 'UPDATE']) {
      assert.equal(canOpenChildEditor(mode, 'loaded', action, access), false);
    }
    for (const id of [undefined, null, '']) {
      assert.equal(canOpenChildEditor('DETAIL', id, action, access), false);
    }
    assert.equal(canOpenChildEditor('DETAIL', 'loaded', action, {}), false);
    assert.equal(canOpenChildEditor('DETAIL', 'loaded', action, { [action]: false }), false);
    assert.equal(canOpenChildEditor('DETAIL', 'loaded', action, access), true);
    const other = action === 'create' ? 'update' : 'create';
    assert.equal(canOpenChildEditor('DETAIL', 'loaded', other, access), false);
  }
  const detail = guide.split('\n').find(line => line.startsWith('| `DETAIL`'));
  assert.match(detail, /loaded.*child grant.*modal.*child API.*refresh.*tab/i);
});

test('Angular scaffolding has one set of rules and observable checks for mutations and routing', async () => {
  const guide = name => readFile(path.join(repoRoot, '_refs/angular/write-code', name + '.md'), 'utf8');
  const actions = await guide('actions');
  assert.match(actions, /list-wide.*without a selection.*toolbar/i);
  assert.match(actions, /cancel.*zero (?:service calls|writes)/i);
  assert.match(actions, /stale.*status/i);
  const header = actions.split('```html')[1].split('```')[0];
  assert.equal((header.match(/<sd-button\b/g) ?? []).length, (header.match(/<\/sd-button>/g) ?? []).length);
  for (const binding of ['saveGrant', 'submitGrant', 'approveGrant', 'rejectGrant', 'editGrant']) {
    assert.match(header, new RegExp(`\\*sdPermission="${binding}; key: '<module>'"`));
  }
  assert.match(await guide('init-module'), /root.*cannot.*feature.route/i);
  const portal = await guide('init-portal');
  assert.match(portal, /without grants.*deny access before loading data/is);
  assert.doesNotMatch(portal, /## Validation Checklist/);
  const entity = await guide('init-entity');
  assert.match(entity, /route grant.*child grant.*rendered button/i);
  assert.doesNotMatch(entity, /Testing Skeletons|## Implementation Checklist/);
  assert.match(entity, /invalid form blocks save/);
});

test('Angular review keeps embedded rows read-only and checks independently authorized child actions', async () => {
  const review = await readFile(path.join(repoRoot, '_refs/angular/review-code.md'), 'utf8');
  assert.match(review, /DETAIL.*embedded.*read-only/i);
  assert.match(review, /independent.*child.*grant/i);
  assert.match(review, /\]\(#utility-first-styling\)/);
  assert.match(review, /small local.*Low.*Medium/i);
  assert.match(review, /mb-16.*mb-3/);
});

async function importRepoModule(relativePath) {
  return import(pathToFileURL(path.join(repoRoot, relativePath)).href);
}

test('Angular execution contract resolves application and module owners without portal fallback', async () => {
  const { resolveAngularExecution } = await importRepoModule(
    '_refs/angular/execution-contract.mjs',
  );
  const topology = {
    modules: [
      {
        module_id: 'orders',
        repository_id: 'github.com/acme/orders',
        role: 'module',
        available: true,
        writable: true,
      },
    ],
  };
  const moduleResult = resolveAngularExecution({
    project_profile: 'core-ui-angular',
    execution_profile: 'developer',
    scope: 'module',
    requested_module: 'orders',
    topology,
    execution_host_repository_id: 'github.com/acme/portal',
    application: { repository_id: 'github.com/acme/app' },
    portal: { repository_id: 'github.com/acme/portal' },
  });
  assert.equal(moduleResult.status, 'resolved');
  assert.equal(moduleResult.owner_repository_id, 'github.com/acme/orders');

  const missing = resolveAngularExecution({
    project_profile: 'core-ui-angular',
    execution_profile: 'developer',
    scope: 'module',
    requested_module: 'billing',
    topology,
    execution_host_repository_id: 'github.com/acme/portal',
    application: { repository_id: 'github.com/acme/app' },
    portal: { repository_id: 'github.com/acme/portal' },
  });
  assert.equal(missing.status, 'blocked');
  assert.equal(missing.owner_repository_id, null);
  assert.match(missing.blockers.join(' '), /portal fallback is forbidden/iu);

  const application = resolveAngularExecution({
    project_profile: 'core-ui-angular',
    execution_profile: 'developer',
    scope: 'application',
    execution_host_repository_id: 'github.com/acme/tooling',
    application: { repository_id: 'github.com/acme/app' },
  });
  assert.equal(application.owner_repository_id, 'github.com/acme/app');
  assert.equal(application.owner_repository_role, 'standalone');
});

test('technical prototype and optional Angular packs require explicit approved scope', async () => {
  const { resolveAngularExecution } = await importRepoModule(
    '_refs/angular/execution-contract.mjs',
  );
  const base = {
    project_profile: 'core-ui-angular',
    execution_profile: 'technical-prototype',
    scope: 'application',
    execution_host_repository_id: 'github.com/acme/app',
    application: { repository_id: 'github.com/acme/app' },
  };
  assert.equal(resolveAngularExecution(base).status, 'blocked');
  assert.equal(
    resolveAngularExecution({ ...base, explicit_profile_approval: true }).status,
    'blocked',
  );
  const approved = resolveAngularExecution({
    ...base,
    explicit_profile_approval: true,
    prototype_assumptions: ['mock service is demo-only'],
    requested_optional_features: ['seed-data'],
    approved_optional_features: ['seed-data'],
  });
  assert.equal(approved.status, 'resolved');
  assert.equal(approved.production_eligible, false);

  assert.equal(
    resolveAngularExecution({
      ...base,
      execution_profile: 'developer',
      requested_optional_features: ['admin'],
    }).status,
    'blocked',
  );
  assert.equal(
    resolveAngularExecution({
      ...base,
      execution_profile: 'developer',
      requested_optional_features: ['admin'],
      approved_optional_features: ['admin'],
    }).status,
    'resolved',
  );
});

test('Angular policy keeps meaningful verification mandatory and admin/prototype conditional', async () => {
  const [skill, prototypeReference, adminReference] = await Promise.all([
    readFile(path.join(repoRoot, 'skills/tracks/angular/sdcorejs-angular.md'), 'utf8'),
    readFile(path.join(repoRoot, '_refs/angular/write-code/po-ba-prototype.md'), 'utf8'),
    readFile(path.join(repoRoot, '_refs/angular/write-code/admin-screens.md'), 'utf8'),
  ]);
  assert.match(skill, /technical-prototype.*explicit/isu);
  assert.match(skill, /Verification is mandatory and risk-based[\s\S]*TDD or post-hoc/isu);
  assert.match(skill, /finish gate.*integration.*E2E/isu);
  assert.doesNotMatch(skill, /admin-screens.*ALWAYS runs/isu);
  assert.doesNotMatch(skill, /Every generated portal includes the admin screens/isu);
  assert.match(prototypeReference, /not production/iu);
  assert.match(prototypeReference, /explicit opt-in/iu);
  assert.match(adminReference, /approved requirement|approved.*profile/iu);
  assert.doesNotMatch(adminReference.slice(0, 300), /\bALWAYS\b/u);
});

test('portal samples require explicit feature scope independently of seed data', async () => {
  const { resolveAngularExecution } = await importRepoModule('_refs/angular/execution-contract.mjs');
  const base = {
    project_profile: 'core-ui-angular', execution_profile: 'developer', scope: 'application',
    application: { repository_id: 'github.com/acme/portal' }, execution_host_repository_id: 'github.com/acme/portal',
  };
  assert.deepEqual(resolveAngularExecution(base).approved_optional_features, []);
  assert.equal(resolveAngularExecution({ ...base, requested_optional_features: ['sample-entities'] }).status, 'blocked');
  const sample = { ...base, requested_optional_features: ['sample-entities'], approved_optional_features: ['sample-entities'] };
  assert.deepEqual(resolveAngularExecution(sample).approved_optional_features, ['sample-entities']);
  assert.equal(resolveAngularExecution({ ...sample, requested_optional_features: ['sample-entities', 'seed-data'] }).status, 'blocked');
});

test('default portal shell has no sample dependency, route or menu entry', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/angular/templates/init-portal-templates.md'), 'utf8');
  for (const heading of ['app.routes.ts', 'main.ts', 'Shell menu']) {
    const example = starterSnippet(source, heading);
    const baseline = example.replace(/^[ \t]*\/\/ \{\{#SAMPLE_ENTITIES\}\}[\s\S]*?\/\/ \{\{\/SAMPLE_ENTITIES\}\}[^\n]*/gmu, '');
    assert.doesNotMatch(baseline, /@sample|SampleModule|['"](?:\/?sample(?:\/|['"])|\.\.\/libs\/sample)/u, heading);
    assert.match(example, /SAMPLE_ENTITIES/u, heading);
  }
});

test('Angular dispatch reaches the per-file guides and their internal links resolve', async () => {
  const read = file => readFile(path.join(repoRoot, file), 'utf8');
  const skill = await read('skills/tracks/angular/sdcorejs-angular.md');
  const orchestrator = await read('_refs/angular/orchestrator-generation.md');
  for (const name of ['list', 'detail', 'create', 'update', 'routes', 'model', 'service']) {
    const file = '_refs/angular/templates/' + name + '.md';
    const guide = await read(file);
    assert.ok(skill.includes(file), name);
    assert.ok(orchestrator.includes('(templates/' + name + '.md)'), name);
    for (const [, link] of guide.matchAll(/\]\(([^)#]+\.md)(?:#[^)]+)?\)/gu)) {
      await read(path.join(path.dirname(file), link));
    }
    for (const [, label, body] of guide.matchAll(/^```([^\n]+)\n([\s\S]*?)^```/gmu)) {
      assert.match(label, /executable-reference=partial-example/u);
      assert.doesNotMatch(body, /@Component\(|class \w+Component|<sd-page[ >]/u);
    }
  }
  for (const name of ['init-portal', 'init-module']) {
    const file = '_refs/angular/write-code/' + name + '.md';
    const source = await read(file);
    for (const [, link] of source.matchAll(/\]\(([^)#]+(?:\.md|\.png))(?:#[^)]+)?\)/gu)) {
      if (link.startsWith('https://')) continue;
      await readFile(path.resolve(repoRoot, path.dirname(file), link));
    }
  }
  const detail = await read('_refs/angular/templates/detail.md');
  assert.ok(detail.includes('src/libs/<module>/features/<entity>/pages/detail/detail.component.ts'));
});

test('Core UI templates use the published directive name and the project-selected import prefix', async () => {
  const templates = path.join(repoRoot, '_refs/angular/templates');
  const names = (await readdir(templates)).filter((name) => name.endsWith('.md'));
  for (const name of names) {
    const source = await readFile(path.join(templates, name), 'utf8');
    assert.doesNotMatch(source, /from ['"]@sdcorejs\/angular\/|SdTabelCellDefDirective/u, name);
  }
});

function starterSnippet(markdown, heading) {
  const section = markdown.split(/^(?=## )/mu).find((part) => part.startsWith(`## ${heading}`));
  assert.ok(section, `Missing template for ${heading}`);
  return section.match(/```typescript\n([\s\S]*?)```/u)[1];
}

for (const starter of ['portal', 'module']) {
  test(`${starter} permission configuration starts enabled with no grants`, async () => {
    const template = await readFile(path.join(repoRoot, `_refs/angular/templates/init-${starter}-templates.md`));
    const source = starterSnippet(template, 'permission.configuration.ts');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true },
    });
    const configExports = {};
    Function('exports', 'require', outputText)(configExports, () => ({ Injectable: () => (ctor) => ctor }));
    const config = new configExports.PermissionConfiguration();
    assert.equal(config.key, starter === 'module' ? '[module]' : undefined);
    assert.equal(config.disabled, false);
    assert.deepEqual(await config.loadPermissions(), []);
  });
}

test('starter boots on the layout home and protects the sample and standalone module routes', async () => {
  const [portal, module] = await Promise.all(['portal', 'module'].map((name) =>
    readFile(path.join(repoRoot, `_refs/angular/templates/init-${name}-templates.md`))));
  const routes = starterSnippet(portal, 'app.routes.ts');
  assert.match(routes, /redirectTo: 'layout\/home'/u);
  assert.match(routes, /canActivateChild: \[SdPermissionGuard\]/u);
  const layout = starterSnippet(portal, 'layout.configuration.ts');
  const review = await readFile(path.join(repoRoot, '_refs/angular/review-code.md'), 'utf8');
  assert.match(review, /default domain can omit the key/u);
  assert.doesNotMatch(review, /permission codes:[^\n]*strict format/iu);
  assert.doesNotMatch(layout, /^\s*homeUrl\s*=/mu, 'Core UI renders its home when no redirect is configured');
  // Evaluate the public examples without loading components. This checks actual
  // route ownership and menu grants and also catches drift in the route export.
  const readExports = (heading) => {
    const { outputText } = ts.transpileModule(starterSnippet(portal, heading), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    Function('exports', outputText)(exports);
    return exports;
  };
  const { sampleRoutes } = readExports('sample/routes.ts');
  const { menus } = readExports('Shell menu');
  assert.match(routes, /then\(m => m\.sampleRoutes\)/u);
  for (const entity of ['order', 'customer']) {
    const mount = sampleRoutes.find(route => route.path === entity);
    const list = mount.children.find(route => route.path === '' && route.pathMatch === 'full');
    const menu = menus.find(item => item.path === '/sample/' + entity);
    assert.equal(mount.data?.permission, undefined, 'sibling actions can have independent grants');
    assert.equal(list.data.permission, 'SAMPLE_' + entity.toUpperCase() + '_LIST');
    assert.equal(menu.permission, list.data.permission);
    assert.equal(list.data.permissionKey, undefined, 'starter registers the default permission domain');
    assert.equal(menu.permissionKey, list.data.permissionKey);
    assert.equal(typeof list.loadComponent, 'function');
  }
  assert.doesNotMatch(layout, /^\s*menu\s*=/mu);
  assert.match(portal.toString(), /<sd-layout \[menus\]="menus">/u);
  const bootstrap = starterSnippet(portal, 'main.ts');
  assert.match(bootstrap, /importProvidersFrom\(\s*SdApiModule/u);
  assert.doesNotMatch(bootstrap, /provideHttpClient\(/u, 'the pinned starter module already supplies the client');
  assert.match(portal.toString(), /Host-owned HTTP client[\s\S]*provideHttpClient\(withInterceptorsFromDi\(\)\)/u);
  assert.match(portal.toString(), /SD_PERMISSION_PUBLIC[\s\S]*every business leaf protected/u);
  assert.match(starterSnippet(module, 'guards/[module].guard.ts'), /SdPermissionGuard as \[moduleCamel\]Guard/u);
  assert.match(starterSnippet(module, 'routes.ts'), /canActivateChild: \[\[moduleCamel\]Guard\]/u);
});

test('worked entity examples preserve ID entry, sparse rows and confirmed-write ownership', async () => {
  const guide = name => readFile(path.join(repoRoot, '_refs/angular/templates', name + '.md'), 'utf8');
  const [drawer, forms, routes, service, product] = await Promise.all(
    ['entity-drawer', 'reactive-form-templates', 'routes', 'service', 'example-product'].map(guide),
  );
  assert.match(drawer, /row is partial or stale, load the full record/u);
  assert.match(drawer, /invalid ID stops the update/u);
  assert.match(forms, /Detail with ID[^\n]*read-only[^\n]*Omit save controls/u);
  assert.match(routes, /cold Observable[^.]*router subscribes and can cancel/u);
  assert.match(service, /Separate browser tabs or windows have separate memory/u);
  assert.match(product, /retained list reloads its current query once/u);
  for (const source of [drawer, forms, product]) {
    assert.doesNotMatch(source, /@Component\(|console\.log\(payload\)|isDetail\s*=\s*computed\(\(\) => false/u);
  }
});

test('admin deletion examples bind every route to permission, confirmation and an isolated denial check', async () => {
  const guide = file => readFile(path.join(repoRoot, '_refs/angular/write-code', file), 'utf8');
  const primary = await guide('admin-screens.md');
  assert.match(primary, /Cancellation sends no request/);
  assert.match(primary, /server-side authorization[\s\S]*re-read[\s\S]*unchanged/);
  assert.match(primary, /disposable records in an isolated/);
  assert.match(primary, /approved enterprise[\s\S]*\(admin-enterprise\.md\)/);
  const enterprise = await guide('admin-enterprise.md');
  for (const [source, names] of [[primary, ['user', 'role']], [enterprise, ['tenant', 'department']]]) {
    for (const name of names) {
      assert.ok(source.includes('| `DELETE` | `/api/admin/' + name + '/:id` |'));
      assert.ok(source.includes('admin_' + name + ':delete'));
    }
    assert.match(source, /confirm/i);
  }
  assert.doesNotMatch(primary, /admin_(tenant|department):delete/);
});

test('admin services keep each record identifier in one path segment', async () => {
  for (const [file, resource, service] of [
    ['admin-screens', 'user', 'AccountApiService'],
    ['admin-enterprise', 'tenant', 'TenantApiService'],
    ['admin-enterprise', 'department', 'DepartmentApiService'],
  ]) {
    const guide = await readFile(path.join(repoRoot, '_refs/angular/write-code', file + '.md'), 'utf8');
    const snippet = guide.split(/```typescript\r?\n/u)
      .find(block => block.includes('export class ' + service + ' ')).split('```')[0];
    const { outputText } = ts.transpileModule(snippet, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true },
    });
    const api = {};
    const http = Object.fromEntries(['get', 'put', 'post', 'delete'].map(method => [method, url => [method, url]]));
    Function('exports', 'Injectable', 'inject', 'HttpClient', outputText)(api, () => target => target, token => token, http);
    const client = new api[service]();
    const id = 'region A/42';
    const record = '/api/admin/' + resource + '/region%20A%2F42';
    assert.deepEqual(client.detail(id), ['get', record]);
    assert.deepEqual(client.update(id, {}), ['put', record]);
    assert.deepEqual(client.delete(id), ['delete', record]);
    if (resource === 'user') {
      assert.deepEqual(client.resetPassword(id, ''), ['post', record + '/reset-password']);
      assert.deepEqual(client.setEnabled(id, true), ['put', record + '/enabled']);
      assert.deepEqual(client.assignRoles(id, []), ['post', record + '/roles']);
    }
  }
});

test('permission grid keeps each model and action pair distinct', async () => {
  const guide = await readFile(path.join(repoRoot, '_refs/angular/write-code/admin-screens.md'), 'utf8');
  const fields = guide.slice(guide.indexOf('readonly allPermissions'), guide.indexOf('\ntogglePermission('));
  const { outputText } = ts.transpileModule('export class Grid {' + fields + '}', {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const api = {};
  const signal = value => Object.assign(() => value, { set: next => { value = next; } });
  Function('exports', 'signal', 'computed', outputText)(api, signal, get => get);
  const grid = new api.Grid();
  const permissions = [
    { model: 'team:member', action: 'view', code: 'a' },
    { model: 'team', action: 'member:view', code: 'b' },
  ];
  grid.allPermissions.set(permissions);
  grid.selectedCodes.set(new Set(['a']));
  const cells = grid.permissionGrid().flatMap(row => row.cells);
  assert.deepEqual(cells.filter(cell => cell.permission).map(cell => cell.permission.code).sort(), ['a', 'b']);
  assert.deepEqual(cells.filter(cell => cell.checked).map(cell => cell.permission.code), ['a']);
});

test('enterprise selectors immediately clear the department and ignore late responses for an earlier tenant', async () => {
  const guide = await readFile(path.join(repoRoot, '_refs/angular/write-code/admin-enterprise.md'), 'utf8');
  const fragment = guide.split('#### Account create/edit drawer')[1].split('```typescript')[1].split('```')[0];
  const { outputText } = ts.transpileModule('export class Drawer {' + fragment + '\n}', {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const api = {};
  const signal = initial => {
    let value = initial;
    return Object.assign(() => value, { set: next => { value = next; } });
  };
  Function('exports', 'signal', 'firstValueFrom', outputText)(api, signal, value => value);
  const drawer = new api.Drawer();
  const pending = [];
  drawer.deptApi = { paging: ({ tenantCode }) => new Promise((resolve, reject) => pending.push({ tenantCode, resolve, reject })) };
  const model = { departmentCode: 'old' };
  drawer.form = { patchValue: patch => Object.assign(model, patch) };
  const errors = [];
  drawer.notify = { error: message => errors.push(message) };
  drawer.departments.set(['old']);
  const first = drawer.onTenantChange('a');
  assert.equal(model.departmentCode, null);
  assert.deepEqual(drawer.departments(), []);
  const second = drawer.onTenantChange('b');
  assert.deepEqual(pending.map(item => item.tenantCode), ['a', 'b']);
  pending[1].resolve({ data: ['b1'] });
  await second;
  model.departmentCode = 'b1';
  pending[0].resolve({ data: ['a1'] });
  await first;
  assert.deepEqual(drawer.departments(), ['b1']);
  assert.equal(model.departmentCode, 'b1');
  const late = drawer.onTenantChange('a');
  await drawer.onTenantChange(null);
  pending[2].resolve({ data: ['a1'] });
  await late;
  assert.deepEqual(drawer.departments(), []);
  assert.equal(model.departmentCode, null);
  // Returning to the same ID must not make the original request current again.
  for (const staleFails of [false, true]) {
    const start = pending.length;
    const original = drawer.onTenantChange('a');
    const other = drawer.onTenantChange('b');
    const current = drawer.onTenantChange('a');
    const [a1, b, a2] = pending.slice(start);
    assert.deepEqual([a1.tenantCode, b.tenantCode, a2.tenantCode], ['a', 'b', 'a']);
    a2.resolve({ data: ['new'] });
    await current;
    model.departmentCode = 'new';
    b.resolve({ data: ['other'] });
    await other;
    if (staleFails) a1.reject(Error('stale'));
    else a1.resolve({ data: ['old'] });
    await original;
    assert.deepEqual(drawer.departments(), ['new']);
    assert.equal(model.departmentCode, 'new');
    assert.deepEqual(errors, []);
  }
  const failed = drawer.onTenantChange('b');
  pending.at(-1).reject(Error('unavailable'));
  await failed;
  assert.equal(errors.length, 1);
  assert.deepEqual(drawer.departments(), []);
});

test('a cold lazy editor can resolve its upload key without sharing mutable drafts', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/angular/sdcorejs-angular.md'), 'utf8');
  const advice = entry.split('## Read-only answers')[1].split('## Worked example')[0];
  assert.match(advice, /both upload configurations.*app root.*distinct keys/i);
  assert.match(advice, /root.*cannot.*lazy.*provider/i);
  assert.match(advice, /draft.*per editor.*direct entry.*each/i);
  assert.match(advice, /clear.*no (?:new )?request/is);
});

test('the saved draft retry admits one eligible transition and one refresh on success', async () => {
  const doc = await readFile(path.join(repoRoot, '_refs/angular/write-code/actions.md'), 'utf8');
  const code = doc.split('### Retry after a partial save')[1]?.match(/```ts\n([\s\S]*?)\n```/)?.[1];
  assert.ok(code, 'missing retry example');
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const retry = new Function(js + '\nreturn retrySubmission;')();
  const calls = [];
  let complete;
  const port = {
    eligible: () => true,
    permitted: () => true,
    submit: id => new Promise(resolve => { calls.push(['submit', id]); complete = resolve; }),
    refresh: id => calls.push(['refresh', id]),
  };
  const saved = { id: 'draft-9', pending: false, submitted: false };
  for (const key of ['eligible', 'permitted']) await retry(saved, { ...port, [key]: () => false });
  await retry({ ...saved, id: null }, port);
  assert.deepEqual(calls, []);
  const pending = retry(saved, port);
  await retry(saved, port);
  assert.deepEqual(calls, [['submit', 'draft-9']]);
  complete(false);
  assert.equal(await pending, 'saved-only');
  assert.deepEqual(saved, { id: 'draft-9', pending: false, submitted: false });
  const next = retry(saved, port);
  complete(true);
  await next;
  await retry(saved, port);
  assert.deepEqual(calls, [['submit', 'draft-9'], ['submit', 'draft-9'], ['refresh', 'draft-9']]);
  assert.equal(saved.pending, false);
  assert.equal(saved.submitted, true);

  const uncertain = { id: 'draft-10', pending: false, submitted: false };
  const lostResponse = { ...port, submit: async () => { throw new Error('timeout'); } };
  assert.equal(await retry(uncertain, lostResponse), 'verify-status');
  assert.equal(uncertain.pending, false);
  assert.equal(uncertain.needsRecheck, true);
  await retry(uncertain, port);
  assert.equal(calls.length, 3);
  const staleView = { id: 'draft-11', pending: false, submitted: false };
  await assert.rejects(retry(staleView, {
    ...port, submit: async () => true, refresh() { throw new Error('offline'); },
  }), /offline/);
  assert.equal(staleView.submitted, true);
  assert.equal(staleView.pending, false);
  await retry(staleView, port);
  assert.equal(calls.length, 3);
});

test('Angular injector advice verifies cold links without warming another editor first', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/angular/sdcorejs-angular.md'), 'utf8');
  const advice = entry.split('## Read-only answers')[1].split('**Dependent selectors')[0];
  assert.match(advice, /direct(?:ly)? (?:link|entry).*each editor/is);
  assert.match(advice, /fresh.*(?:upload key|configuration).*draft/is);
});
