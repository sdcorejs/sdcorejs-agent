import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('Next.js preserves the real contact adapter and explains the validation order', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const answer = entry.split('## Read-only answers')[1];
  assert.match(answer, /synthetic.*SDK.*approval.*destination.*send/i);
  assert.match(answer, /JSON-LD.*parse.*rendered.*compare/i);
  assert.match(answer, /1200×630.*private/i);
  assert.match(answer, /private.*even with approval.*approved public URL.*action and destination/i);
  const guide = name => readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code', name + '.md'), 'utf8');
  const email = await guide('contact-email');
  assert.match(email, /real (?:email )?adapter.*only the (?:provider )?SDK/is);
  assert.match(email, /synthetic.*approval.*destination.*send/is);
  const form = await guide('contact-form');
  assert.match(form, /limit.*before decoding.*filled string.*before strict.*deliver/is);
  assert.match(form, /client.*before (?:a )?POST/is);
});

async function readOnlyAdvice(topic) {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const section = entry.split('## Read-only answers')[1].split('\n## ')[0];
  const advice = section.split(/\n- \*\*/u).find(item => item.startsWith(topic + '.**'));
  assert.ok(advice, `Missing advice for ${topic}`);
  return advice;
}

test('Next.js contact advice checks the real message and a sanitized delivery failure', async () => {
  const advice = await readOnlyAdvice('Contact test plan');
  assert.match(advice, /first (?:sentence|bullet).*reply address.*plain text.*escaped HTML/is);
  assert.match(advice, /real.*adapter.*synthetic.*only the provider SDK.*capture and disable webhooks/is);
  assert.match(advice, /fail.*generic.*500.*without provider details/is);
  assert.match(advice, /approval.*destination.*send/is);
});

test('Next.js distinguishes request processing order from test execution order', async () => {
  const advice = await readOnlyAdvice('Contact outcomes');
  assert.match(advice, /first.*request.*limit.*decode JSON.*honeypot.*strict validation.*deliver/i);
  assert.match(advice, /fresh window.*first.*200.*one delivery.*429.*Retry-After/i);
  const capture = await readOnlyAdvice('Contact test plan');
  assert.match(capture, /first bullet.*approval.*destination.*send.*force.*500/i);
  assert.match(capture, /`Please send A & B`.*`Please send A &amp; B`/);
});

test('contact outcome advice separates blocked submissions from both direct POST results', async () => {
  const outcomes = await readOnlyAdvice('Contact outcomes');
  const rows = outcomes.split('\n');
  assert.ok(rows.some(line => /browser.*strict.*before POST.*no HTTP.*0 deliveries/i.test(line)));
  assert.ok(rows.some(line => /direct POST.*filled string.*200.*0 deliveries/i.test(line)));
  assert.ok(rows.some(line => /direct POST.*invalid.*400.*0 deliveries/i.test(line)));
  assert.ok(rows.some(line => /fresh window.*200.*one delivery.*429.*Retry-After.*seconds.*0 deliveries/i.test(line)));
});

test('short contact answers keep the retry header with each throttled result', async () => {
  const outcomes = await readOnlyAdvice('Contact outcomes');
  assert.match(outcomes, /status.*Retry-After.*deliver(?:ies|y count).*even.*(?:counts|brief)/i);
  assert.match(outcomes, /remaining.*seconds.*header.*body.*minutes/i);
});

test('Next.js handover advice covers both an empty example and an offline test', async () => {
  const advice = await readOnlyAdvice('Contact handover');
  assert.match(advice, /\.env\.example.*`RESEND_API_KEY=`/is);
  assert.match(advice, /owner.*server runtime.*never.*NEXT_PUBLIC_/is);
  assert.match(advice, /synthetic.*local capture.*no provider calls or webhooks/is);
});

test('Next.js layout advice includes mobile navigation, image semantics and reflow', async () => {
  const advice = await readOnlyAdvice('Mobile layout');
  assert.match(advice, /fix the overflowing child[^.]*\. Avoid clipping the body\./i);
  assert.match(advice, /mobile (menu|navigation)/i);
  assert.match(advice, /next\/image.*sizes.*alt.*decorative.*hero/is);
  assert.match(advice, /phone width.*zoom.*reflow.*tap targets/is);
});

test('Next.js combines preview diagnostics with the documented length bounds and JSON-LD check', async () => {
  const diagnostics = await readOnlyAdvice('Metadata diagnostics');
  const content = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/content-quality.md'), 'utf8');
  for (const [field, operator, bound] of [
    ['fullTitle', '<', 30], ['fullTitle', '>', 60],
    ['description', '<', 120], ['description', '>', 160],
  ]) {
    const condition = `${field}.length ${operator} ${bound}`;
    assert.ok(content.includes(condition) && diagnostics.includes(condition), condition);
  }
  assert.match(diagnostics, /field.*length.*never.*content/i);
  const links = await readOnlyAdvice('Localized links');
  assert.match(links, /JSON-LD.*round.trip/i);
});

test('Next.js exposes read-only contact and locale questions without authorizing new features', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const description = entry.split('\n').find(line => line.startsWith('description:'));
  assert.match(description, /questions.*contact.*localized URLs/i);
  assert.match(description, /omit i18n and contact unless approved/i);
  const outcome = (await readOnlyAdvice('Contact outcomes')).replace(/\s+/gu, ' ');
  assert.match(outcome, /fresh.*window.*429.*Retry-After/i);
  assert.match(outcome, /before strict validation/i);
  assert.match(outcome, /200 · 0 deliveries · before strict validation.*client.*before POST/i);
  const form = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/contact-form.md'), 'utf8');
  const direct = form.split('POST a non-empty honeypot string')[1].split('\n5.')[0];
  assert.match(direct, /200.*before strict validation.*before POST/is);
});

test('Next.js checks the actual SSR data and preview asset before any sharing', async () => {
  const guide = name => readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code', name + '.md'), 'utf8');
  const seo = await guide('seo');
  assert.match(seo, /textContent.*JSON\.parse.*deep.*both.*original/is);
  const rendered = seo.split('#### Verify rendered JSON-LD')[1].split('### Step 4')[0];
  assert.match(rendered, /private staging.*URL.*screenshots.*local/is);
  assert.match(rendered, /approved public URL.*permission.*action and destination/is);
  assert.ok(rendered.includes('(og-preview.md#step-5--verify-the-preview)'));
  const preview = await guide('og-preview');
  const verify = preview.split('### Step 5')[1].split('#### A.')[0];
  assert.match(verify, /absolute.*1200×630.*private.*approval.*action and destination/is);
  assert.match(verify, /private.*even with approval.*approved public URL/is);
  assert.doesNotMatch(preview, /Always verify on each target platform|Verify on at least Facebook|Ship without testing on Zalo|Test the top 2 minimum/i);
  const layout = await guide('responsive');
  assert.match(layout, /next\/image.*sizes.*alt/is);
  assert.match(layout, /UX-A11Y-TARGET/);
  assert.doesNotMatch(layout, /### MUST DO[\s\S]*### MUST NOT/);
});

test('Next.js pairs the 429 response with its header and covers social card metadata', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const description = entry.split('\n').find(line => line.startsWith('description:'));
  assert.match(description, /social cards?.*JSON-LD/i);
  const answers = entry.split('## Read-only answers')[1];
  assert.match(answers, /429[^\n]*Retry-After: <seconds>.*0 deliver/i);
  assert.match(answers, /social preview.*JSON-LD/i);
  assert.match(answers, /locale.*alternate.*sitemap/i);
});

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

test('contact verification isolates delivery and keeps credentials out of starter files', async () => {
  const recipe = name => readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code', name), 'utf8');
  const starter = await recipe('init-site.md');
  const contact = await recipe('contact-form.md');
  const adapter = await recipe('contact-email.md');
  assert.match(contact, /\]\(contact-email\.md\)/u);
  assert.match(starter, /^RESEND_API_KEY=$/mu);
  assert.match(starter, /^REVALIDATE_SECRET=$/mu);
  assert.doesNotMatch(starter + contact + adapter, /(?:fill|copy|write).*\.env\.local|\.env\.local.*real values/iu);
  const checks = contact.split('### Step 7')[1].split('\n## ')[0];
  assert.match(checks, /capture transport/iu);
  assert.match(checks, /explicit approval/iu);
  assert.match(checks, /429[\s\S]*Retry-After/u);
  assert.match(checks, /400[\s\S]*honeypot[\s\S]*no email/iu);
  assert.doesNotMatch(contact + adapter, /console\.(?:warn|error)\(.*,\s*err\b/u);
});

function loadRecipeModule(source, marker, modules, env = {}) {
  const blocks = [...source.matchAll(/```typescript\r?\n([\s\S]*?)\r?\n```/gu)];
  const snippet = blocks.find(([, code]) => code.includes(marker))?.[1];
  assert.ok(snippet, marker);
  return compileRecipe(snippet, modules, { env });
}

function compileRecipe(snippet, modules, { env = {}, fileName = 'recipe.ts' } = {}) {
  const { outputText } = ts.transpileModule(snippet, {
    fileName,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const api = {};
  Function('exports', 'require', 'process', outputText)(api, name => {
    assert.ok(modules.has(name), name);
    return modules.get(name);
  }, { env });
  return api;
}

test('contact route counts honeypot posts but never sends them to the provider', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/contact-form.md'), 'utf8');
  let attempts = 0;
  const sent = [];
  const validated = [];
  const contactSchema = {
    safeParse(data) {
      validated.push(data.website);
      return data.website === ''
        ? { success: true, data }
        : { success: false, error: { flatten: () => ({ fieldErrors: { website: ['invalid'] } }) } };
    },
  };
  const { POST } = loadRecipeModule(source, 'export async function POST(', new Map([
    ['next/server', { NextResponse: Response }],
    ['@/lib/contact-client-ip.mjs', { clientIp: () => 'unknown' }],
    ['@/lib/rate-limit', { rateLimit: () => ({ allowed: ++attempts <= 3, remainingMs: 1000 }) }],
    ['@/lib/contact-schema', { contactSchema }],
    ['@/lib/email', { sendContactEmail: async payload => sent.push(payload) }],
  ]));
  const submit = (website, email) => POST(new Request('https://example.org/api/contact', {
    method: 'POST', body: JSON.stringify({ website, email }),
  }));
  const ignored = await submit('filled', 'invalid');
  assert.equal(ignored.status, 200);
  assert.deepEqual(await ignored.json(), { ok: true });
  assert.deepEqual(validated, [], 'a filled string must return before strict validation');
  assert.equal((await submit(123)).status, 400);
  assert.deepEqual(sent, []);
  assert.equal((await submit('')).status, 200);
  assert.equal((await submit('filled')).status, 429);
  assert.deepEqual(validated, [123, '']);
  assert.deepEqual(sent, [{ website: '' }]);
  const advice = await readOnlyAdvice('Contact outcomes');
  assert.match(advice, /before strict validation.*client.*before POST.*no (?:HTTP )?response/is);
});

test('a fresh contact window allows five deliveries and returns remaining seconds on the sixth', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/contact-form.md'), 'utf8');
  let attempts = 0;
  let deliveries = 0;
  let parses = 0;
  const { POST } = loadRecipeModule(source, 'export async function POST(', new Map([
    ['next/server', { NextResponse: Response }],
    ['@/lib/contact-client-ip.mjs', { clientIp: () => 'same-client' }],
    ['@/lib/rate-limit', { rateLimit: (key, { max, windowMs }) => {
      assert.equal(key, 'contact:same-client');
      assert.equal(windowMs, 15 * 60_000);
      return { allowed: ++attempts <= max, remainingMs: 61_001 };
    } }],
    ['@/lib/contact-schema', { contactSchema: { safeParse: data => ({ success: true, data }) } }],
    ['@/lib/email', { sendContactEmail: async () => { deliveries++; } }],
  ]));
  const submit = () => POST({ headers: new Headers(), async json() { parses++; return { website: '' }; } });
  for (let i = 0; i < 5; i++) assert.equal((await submit()).status, 200);
  const limited = await submit();
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '62');
  assert.deepEqual(await limited.json(), { ok: false, code: 'rate_limited', minutes: 2 });
  assert.deepEqual({ attempts, parses, deliveries }, { attempts: 6, parses: 5, deliveries: 5 });
});

test('trap and validation requests consume quota independently of the fresh delivery test', async () => {
  const guide = name => readFile(path.join(repoRoot, '_refs/nextjs/build-website', name), 'utf8');
  const route = await guide('write-code/contact-form.md');
  const limits = await guide('contact-form-refs.md');
  const exercise = async inputs => {
    const outbox = [];
    const { POST } = loadRecipeModule(route, 'export async function POST(', new Map([
      ['next/server', { NextResponse: Response }],
      ['@/lib/contact-client-ip.mjs', { clientIp: () => 'one-client' }],
      ['@/lib/rate-limit', loadRecipeModule(limits, 'export function rateLimit(', new Map())],
      ['@/lib/contact-schema', { contactSchema: { safeParse: data => data.email === 'invalid'
        ? { success: false, error: { flatten: () => ({ fieldErrors: {} }) } }
        : { success: true, data } } }],
      ['@/lib/email', { sendContactEmail: async data => outbox.push(data) }],
    ]));
    const statuses = [];
    for (const body of inputs) {
      const res = await POST({ headers: new Headers(), json: async () => body });
      statuses.push(res.status);
      if (res.status === 429) assert.ok(Number(res.headers.get('Retry-After')) > 0);
    }
    return { statuses, deliveries: outbox.length };
  };
  const valid = { website: '', email: 'tester@example.test' };
  const invalid = { ...valid, email: 'invalid' };
  const trap = { ...invalid, website: 'filled' };
  assert.deepEqual(await exercise([trap, invalid, valid, valid, valid, valid]),
    { statuses: [200, 400, 200, 200, 200, 429], deliveries: 3 });
  assert.deepEqual(await exercise(Array(6).fill(valid)),
    { statuses: [200, 200, 200, 200, 200, 429], deliveries: 5 });
  const plan = route.split('### Step 7')[1].split('## Rules')[0];
  assert.match(plan, /fresh window.*(?:trap|honeypot).*invalid.*quota/is);
});

test('SEO helpers keep the site prefix and append routes outside any query or fragment', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/seo.md'), 'utf8');
  for (const [site, base] of [
    ['https://example.org/?', 'https://example.org'],
    ['https://example.org:8443/docs/?campaign=test#section', 'https://example.org:8443/docs'],
    ['https://example.org/a%20b///', 'https://example.org/a%20b'],
    [undefined, 'http://localhost:3000'],
  ]) {
    const company = { name: 'Product', tagline: 'Example' };
    const modules = new Map([['./company', { company }], ['@/config/company', { company }]]);
    const load = marker => loadRecipeModule(source, marker, modules, { NEXT_PUBLIC_SITE_URL: site });
    const helpers = load('export function absoluteUrl(');
    modules.set('@/config/seo', helpers);
    assert.equal(helpers.absoluteUrl(), base);
    assert.equal(helpers.localizedUrl('es', '/'), base + '/es');
    assert.equal(helpers.localizedUrl('es', 'catalogo'), base + '/es/catalogo');
    assert.equal(helpers.absoluteUrl('/share.png?v=3'), base + '/share.png?v=3');
    const { buildMetadata } = load('export function buildMetadata(');
    const meta = buildMetadata({ locale: 'en', path: 'san-pham' });
    assert.equal(meta.metadataBase.href, base + '/');
    assert.equal(meta.alternates.canonical, base + '/en/san-pham');
    assert.equal(meta.alternates.languages['en-US'], meta.alternates.canonical);
    const pages = load('export default function sitemap(').default();
    assert.ok(pages.some(page => page.url === meta.alternates.canonical));
  }
});

test('SEO metadata and sitemap use the same localized URLs for root and nested routes', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/seo.md'), 'utf8');
  const env = { NEXT_PUBLIC_SITE_URL: 'https://example.com/' };
  const company = { name: 'Example', tagline: 'Test site' };
  const modules = new Map([['./company', { company }], ['@/config/company', { company }]]);
  const load = marker => loadRecipeModule(source, marker, modules, env);
  modules.set('@/config/seo', load('export function absoluteUrl('));
  const { buildMetadata } = load('export function buildMetadata(');
  const sitemap = load('export default function sitemap(').default();
  for (const route of ['/', '/san-pham']) {
    const { languages } = buildMetadata({ path: route }).alternates;
    for (const [locale, language] of [['vi', 'vi-VN'], ['en', 'en-US']]) {
      const url = 'https://example.com/' + locale + (route === '/' ? '' : route);
      assert.equal(languages[language], url);
      const metadata = buildMetadata({ locale, path: route });
      assert.equal(metadata.alternates.canonical, url);
      assert.equal(metadata.openGraph.url, url);
      assert.equal(metadata.openGraph.images[0].url, 'https://example.com/og-default.png');
      const entry = sitemap.find(item => item.url === url);
      assert.equal(entry?.alternates.languages[locale], url);
    }
  }
  assert.deepEqual(buildMetadata({ path: 'san-pham' }).alternates, buildMetadata({ path: '/san-pham' }).alternates);
});

test('Localized sitemap resolves per-language slugs without adding a trailing slash to locale roots', async () => {
  const guide = name => readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code', name + '.md'), 'utf8');
  const modules = new Map([['./company', { company: { name: 'Store' } }]]);
  const env = { NEXT_PUBLIC_SITE_URL: 'https://example.com/' };
  modules.set('@/config/seo', loadRecipeModule(await guide('seo'), 'export function absoluteUrl(', modules, env));
  const routing = { locales: ['vi', 'en'], pathnames: { '/': '/', '/san-pham': { vi: '/san-pham', en: '/products' } } };
  modules.set('@/i18n/routing', { routing });
  const sitemap = loadRecipeModule(await guide('i18n'), 'export default function sitemap(', modules, env).default();
  const languages = { vi: 'https://example.com/vi/san-pham', en: 'https://example.com/en/products' };
  assert.deepEqual(sitemap.map(row => row.url), ['https://example.com/vi', 'https://example.com/en', ...Object.values(languages)]);
  assert.deepEqual(sitemap[2].alternates.languages, languages);
  assert.deepEqual(sitemap[3].alternates.languages, languages);
});

test('JSON-LD builders round-trip two records and never invent business hours', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/seo.md'), 'utf8');
  const company = {
    name: 'Đà Nẵng < 3 & Co.', tagline: 'Site', address: '1 Example St',
    social: {}, phone: '123', email: 'contact@example.com', openingHours: '',
  };
  const modules = new Map([['./company', { company }], ['@/config/company', { company }]]);
  const load = marker => loadRecipeModule(source, marker, modules, { NEXT_PUBLIC_SITE_URL: 'https://example.com/' });
  modules.set('@/config/seo', load('export function absoluteUrl('));
  const { organizationJsonLd, localBusinessJsonLd } = load('export function organizationJsonLd(');
  for (const hours of ['', 'Mo-Fr 09:30-16:00']) {
    company.openingHours = hours;
    const pair = [organizationJsonLd(), localBusinessJsonLd()];
    assert.deepEqual(JSON.parse(JSON.stringify(pair)), pair);
    assert.equal(Object.hasOwn(pair[1], 'openingHours'), Boolean(hours));
    if (hours) assert.equal(pair[1].openingHours, hours);
    assert.equal(Object.hasOwn(pair[1], 'openingHoursSpecification'), false);
  }
});

test('the short JSON-LD answer pairs the React example with a check on the rendered records', async () => {
  const skill = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const section = skill.split('## Check the answer before sending')[1];
  assert.ok(section);
  const render = section.match(/```tsx\r?\n([\s\S]*?)\r?\n```/u)?.[1];
  const check = section.match(/```ts\r?\n([\s\S]*?)\r?\n```/u)?.[1];
  assert.ok(render && check);
  const source = [
    'export function render(organizationJsonLd, localBusinessJsonLd) {', render, '}',
    'export function verify(assert, page, records) {', check, '}',
  ].join('\n');
  const runtime = { jsx: (tag, props) => ({ tag, ...props }) };
  const api = compileRecipe(source, new Map([['react/jsx-runtime', runtime]]), { fileName: 'example.tsx' });
  const records = [{ name: 'Test < Place' }, { address: 'Huế & Hà Nội' }];
  const script = api.render(() => records[0], () => records[1]);
  assert.equal(script.tag, 'script');
  assert.equal(script.type, 'application/ld+json');
  assert.equal(typeof script.children, 'string');
  assert.doesNotMatch(script.children, /</);
  const page = {
    querySelector(selector) {
      assert.equal(selector, 'script[type="application/ld+json"]');
      return { textContent: script.children };
    },
  };
  api.verify(assert, page, records);
  script.children = script.children.replace('Huế', 'Hue');
  assert.throws(() => api.verify(assert, page, records), assert.AssertionError);
});

test('the page check extracts JSON-LD from the initial document and compares both original records', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/seo.md'), 'utf8');
  const { assertPageJsonLd } = loadRecipeModule(source, 'export function assertPageJsonLd(', new Map([
    ['node:assert/strict', assert],
  ]));
  const records = [{ name: 'A < B' }, { address: 'Đà Nẵng & Huế' }];
  const page = (...values) => ({
    querySelectorAll(selector) {
      assert.equal(selector, 'script[type="application/ld+json"]');
      return values.map(textContent => ({ textContent }));
    },
  });
  const text = JSON.stringify(records).replace(/</g, '\\u003c');
  assertPageJsonLd(page(text), records);
  for (const invalid of [page(), page(text, text), page(text.replace('Huế', 'Hue')), page('[]')]) {
    assert.throws(() => assertPageJsonLd(invalid, records), assert.AssertionError);
  }
});

test('JSON-LD verification rejects changed, missing, duplicated and unescaped rendered data', async () => {
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/seo.md'), 'utf8');
  const { assertRenderedJsonLd } = loadRecipeModule(source, 'export function assertRenderedJsonLd(', new Map([
    ['node:assert/strict', assert],
  ]));
  const records = [{ name: 'A < B' }, { address: 'Đà Nẵng & Huế' }];
  const text = '[{"name":"A \\u003c B"},{"address":"Đà Nẵng & Huế"}]';
  assertRenderedJsonLd([text], records);
  for (const scripts of [
    [], [text, text], [text.replace('Huế', 'Hue')], ['[{"name":"A \\u003c B"}]'],
    [JSON.stringify(records)],
  ]) {
    assert.throws(() => assertRenderedJsonLd(scripts, records), assert.AssertionError);
  }
});

test('Next 16 route recipes await dynamic params before reading locale or slug', async () => {
  for (const name of ['architecture-principles', ...['i18n', 'seo', 'init-site', 'pages-and-blocks', 'og-preview'].map(n => 'write-code/' + n)]) {
    const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website', name + '.md'), 'utf8');
    assert.doesNotMatch(source, /params:\s*\{|params\.(?:locale|slug)\b/u, name);
    assert.match(source, /await params/u, name);
  }
});

test('review probes accept both directive quotes and check only selected pages', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'next-cache-probe-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { writeFile } = await import('node:fs/promises');
  const { spawnSync } = await import('node:child_process');
  const pages = ['single', 'double', 'plain'].map(name => path.join(root, name + '.tsx'));
  await Promise.all(["'use cache';", '"use cache";', '// "use cache"'].map((line, i) =>
    writeFile(pages[i], `export default async function Page() {\n  ${line}\n  return null;\n}\n`)));
  for (const name of ['review-code', 'review-performance']) {
    const review = await readFile(path.join(repoRoot, '_refs/nextjs/build-website', name + '.md'), 'utf8');
    const command = review.match(/node ([\w./-]*probe-page-cache\.mjs) "\$@"/u);
    assert.ok(command, name + ' invokes the selected-page cache probe');
    const run = (...files) => spawnSync(process.execPath, [path.join(repoRoot, command[1]), ...files], { encoding: 'utf8' });
    assert.equal(run().stdout, '');
    const result = run(...pages);
    assert.equal(result.status, 0, result.stderr);
    const lines = result.stdout.trimEnd().split(/\r?\n/u);
    assert.equal(lines.length, pages.length);
    for (const [i, file] of pages.entries()) {
      assert.ok(lines[i].startsWith((i === 2 ? 'MISSING-CACHE: ' : 'CACHE: ') + file + ' ('), result.stdout);
    }
  }
});

test('CMS webhook guidance matches the stale-while-revalidate tag profile', async () => {
  const recipe = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/caching.md'), 'utf8');
  const webhook = recipe.split('### Case 1 — CMS webhook')[1].split('### Case 2')[0];
  assert.match(webhook, /revalidateTag\(tag, ['"]max['"]\)/u);
  assert.doesNotMatch(webhook, /next (?:visitor|request) (?:gets|receives) fresh content/iu);
  assert.match(webhook, /stale-while-revalidate|stale[^.]+background/iu);
});

test('cache components and the cache directive follow approved caching independently of i18n', async () => {
  const { renderNextConfig } = await importRepoModule('_refs/nextjs/generator/next-config.mjs');
  for (const profile of ['basic', 'standard', 'full', 'i18n']) {
    assert.doesNotMatch(renderNextConfig(profile), /cacheComponents/u);
    assert.match(renderNextConfig(profile, ['caching']), /cacheComponents: true/u);
  }
  const pageRecipe = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/pages-and-blocks.md'), 'utf8');
  assert.doesNotMatch(pageRecipe, /^\s*['"]use cache['"]/mu);
});

for (const profile of ['contact', 'contact-i18n', 'caching']) {
  test(`golden ${profile} renders the maintained Next.js recipe`, async (t) => {
    const root = await mkdtemp(path.join(tmpdir(), 'next-recipe-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const output = path.join(root, 'site');
    const { generateNextjsGoldenProject } = await importRepoModule('_refs/nextjs/generator/generate-golden-project.mjs');
    await generateNextjsGoldenProject({ output, outputRoot: root, profile });
    const file = (p) => readFile(path.join(output, p), 'utf8');
    if (profile === 'caching') {
      assert.match(await file('next.config.ts'), /cacheComponents: true/u);
      assert.match(await file('src/app/page.tsx'), /'use cache';/u);
      return;
    }
    const recipe = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/contact-form.md'), 'utf8');
    const canonical = '_refs/nextjs/generator/contact-form-files.mjs';
    assert.ok(recipe.includes(canonical), 'recipe and golden use the same renderer');
    const { renderContactFormFiles } = await importRepoModule(canonical);
    const localized = profile === 'contact-i18n';
    for (const [name, expected] of Object.entries(await renderContactFormFiles({ i18n: localized }))) {
      assert.equal(await file(name), expected, name);
    }
    const route = await file(localized ? 'src/app/[locale]/contact/page.tsx' : 'src/app/contact/page.tsx');
    assert.match(route, /<ContactForm\b/u);
    assert.match(await file('src/components/sections/contact-form.tsx'), /<form onSubmit=/u);
    const adapter = await file('src/lib/contact-text.ts');
    assert.equal(adapter.includes("from 'next-intl'"), localized);
    assert.equal(Boolean(JSON.parse(await file('package.json')).dependencies['next-intl']), localized);
  });
}

test('Next.js discovery includes direct contact POST validation and request limits', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const description = entry.split('\n').find(line => line.startsWith('description:'));
  assert.match(description, /contact.*POST.*honeypot.*validation.*rate limit/i);
});

test('social preview advice connects localized identity to the rendered JSON-LD', async () => {
  const preview = await readOnlyAdvice('Social preview');
  assert.match(preview, /normaliz.*locale.*canonical.*page references/i);
  assert.match(preview, /preserve.*organization.*site URL/i);
  assert.match(preview, /validated.*array.*escape.*<.*one script text child/i);
  assert.match(preview, /JSON\.parse.*textContent.*compare.*original/i);
});

test('mobile advice pairs the image decision with observable zoom and touch checks', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const opening = entry.split('## Worked example')[0];
  assert.match(opening, /^description: .*mobile layout.*image priority.*alt text.*preview/im);
  const example = opening.match(/<Image\s[^>]*\/>/u)?.[0];
  assert.ok(example, 'Show an image with its accessible name, slot width and loading policy together');
  assert.match(example, /alt="[^"]+"/);
  assert.match(example, /sizes="[^"]+"/);
  assert.match(example, /loading="lazy"/);
  assert.doesNotMatch(example, /priority|preload/);
  assert.match(opening, /mobile.*alt="[^"]+".*alt="".*caption/is);
  assert.match(opening, /text zoom.*reflow.*tap targets/is);
  const mobile = await readOnlyAdvice('Mobile layout');
  assert.match(mobile, /phone width.*200% text zoom.*reflow.*(?:horizontal|sideways)/is);
  assert.match(mobile, /tap targets.*(?:adjacent|neighbor)/is);
});

test('mobile image advice distinguishes contextual alt text from decorative images', async () => {
  const mobile = await readOnlyAdvice('Mobile layout');
  assert.match(mobile, /alt.*(?:context|distinguishing).*caption/is);
  assert.match(mobile, /alt="".*decorative/i);
  assert.match(mobile, /overflowing child.*keyboard.*zoom.*reflow.*tap targets/is);
});

test('phone guidance pairs product image alt text with sizes before layout details', async () => {
  const mobile = await readOnlyAdvice('Mobile layout');
  assert.match(mobile.split('.** ')[1].split('. ')[0], /next\/image.*sizes.*alt.*hero/i);
  const source = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/responsive.md'), 'utf8');
  const card = source.split('// Feature card image')[1].split('/>')[0];
  assert.match(card, /alt=\{[^}]+\}/);
  assert.doesNotMatch(card, /priority|preload|loading="eager"/i);
  assert.match(card, /25vw.*50vw.*100vw/);
});

test('Next.js discovery covers read-only starter scope and contact route regressions', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const description = entry.match(/^description: (.*)$/m)[1];
  assert.match(description, /read.only/i);
  assert.match(description, /brochure|starter/i);
  assert.match(description, /contact route/i);
  assert.match(description, /regression/i);
  const basic = await readOnlyAdvice('Basic site');
  assert.match(basic, /pages.*theme.*responsive/is);
  assert.match(basic, /defer.*form.*analytics.*(?:language|locale|i18n).*approv/is);
  assert.match(basic, /(?:skip|no|avoid).*dependenc.*credential/is);
});

test('a brief contact answer keeps request order and retry units with the expected outcomes', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const opening = entry.split('## Worked example')[0];
  const form = await readFile(path.join(repoRoot, '_refs/nextjs/build-website/write-code/contact-form.md'), 'utf8');
  const verification = form.split('### Step 7')[1].split('1. Submit')[0];
  for (const guidance of [opening, verification]) {
    assert.match(guidance, /limit.*(?:decod|read|pars).*JSON.*honeypot.*strict.*deliver/is);
    assert.match(guidance, /429.*Retry-After.*seconds/is);
    assert.match(guidance, /(?:before|no|without).*POST/is);
  }
});

test('the initial guidance exposes blank setup values and the JSON-LD rendering contract', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const opening = entry.split('## Worked example')[0];
  assert.match(opening, /\.env\.example.*`RESEND_API_KEY=`/is);
  assert.match(opening, /JSON-LD.*(?:one|single).*text child.*JSON\.parse/is);
});

test('gallery images fit their rendered slot while retaining the intrinsic ratio', async () => {
  const entry = await readFile(path.join(repoRoot, 'skills/tracks/nextjs/sdcorejs-nextjs.md'), 'utf8');
  const image = entry.match(/<Image\s[^>]*\/>/u)?.[0];
  const classes = image?.match(/className="([^"]*)"/u)?.[1].split(/\s+/u);
  assert.ok(classes?.includes('w-full') && classes.includes('h-auto'));
});

test('contact test isolation accounts for admitted invalid requests only', async () => {
  const outcomes = await readOnlyAdvice('Contact outcomes');
  assert.doesNotMatch(outcomes, /every POST consumes quota/i);
  assert.match(outcomes, /(?:trap|honeypot).*invalid.*(?:slots|quota)/i);
});
