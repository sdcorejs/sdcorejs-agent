#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { access, lstat, open, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { discoverUiCapabilities } from './ui-capabilities.mjs';
import { collectProjectInstructions } from './project-instructions.mjs';
import {
  parseConventionDocument,
  projectConventionContext,
  validateConventionPolicy,
  validateConventionRule,
} from './convention-contract.mjs';
import {
  CONVENTION_POLICY_PATH,
  CONVENTION_ROOT,
  classifyConventionPath,
} from './convention-paths.mjs';
import { stableRepositoryId } from './repository-contract.mjs';
import { evaluateMemoryRecheck } from './memory-recheck.mjs';
import { memoryHeader as readNoteFields } from './memory-policy.mjs';
import { systemRegistry } from './system-registry.mjs';

const execFileAsync = promisify(execFile);

const SUMMARY_SECTIONS = [
  'Purpose',
  'Read First',
  'Stack and Workspace',
  'Application and Module Map',
  'Entrypoints and Main Runtime Flows',
  'Source-of-Truth and Generated Boundaries',
  'Commands',
  'Conventions and Invariants',
  'Task-to-Path Navigation',
  'Known Unknowns',
  'Refresh Triggers',
];

const SKIPPED_DIRS = new Set([
  '.git',
  '.angular',
  '.cache',
  '.next',
  '.turbo',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'playwright-report',
  'test-results',
]);
const ARTIFACT_SKIPPED_DIRS = new Set([
  'cache',
  'caches',
  'codegraph-cache',
  'storage',
  'temp',
  'tmp',
  'trace',
  'traces',
]);

const WORKSPACE_CONFIG_PATTERN =
  /(?:^|\/)(?:angular\.json|lerna\.json|nest-cli\.json|nx\.json|pnpm-workspace\.ya?ml|turbo\.json|workspace\.json|next\.config\.[^/]+)$/i;
const LOCKFILE_PATTERN =
  /(?:^|\/)(?:bun\.lockb?|npm-shrinkwrap\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i;
const PACKAGE_MANIFEST_PATTERN = /(?:^|\/)package\.json$/i;
const ENTRYPOINT_PATTERN =
  /(?:^|\/)(?:main|index|server|bootstrap)\.[cm]?[jt]sx?$|(?:^|\/)(?:app|pages)\/.*\/(?:page|layout|route)\.[cm]?[jt]sx?$/i;
const ADAPTER_ENTRYPOINT_PATTERN =
  /^(?:AGENTS\.md|CLAUDE\.md|skills\/orchestration\/using-skills\.md|scripts\/sync-skills\.mjs|\.claude-plugin\/plugin\.json|plugin\/hooks\/(?:hooks\.json|session-start(?:\.mjs)?)|\.github\/copilot-instructions\.md|\.github\/chatmodes\/[^/]+\.md|\.cursor\/rules\/[^/]+\.mdc)$/i;

export async function assembleProjectContext({
  blueprint,
  root,
  requestScope = '',
  memoryEvidence = {},
  tracks = [],
  stackProfiles = [],
  explicitFiles = [],
  taskShape = 'small',
  graphProvider,
  changeRef,
  writesAllowed = false,
  localRuntimeWritesConsented = false,
  conventionCategories = [],
  conventionModuleIds = [],
  ui = {},
} = {}) {
  const targetRoot = path.resolve(root ?? process.cwd());
  const files = await listRepositoryFiles(targetRoot);
  const targetRootKind = await classifyTargetRoot(targetRoot, files);
  const summaryPath = path.join(targetRoot, '.sdcorejs', 'summary.md');
  const summaryText = await readFile(summaryPath, 'utf8').catch(() => null);
  const declaredEntrypoints = extractDeclaredEntrypoints(summaryText);
  const fingerprintResult = await computeProjectFingerprints(targetRoot, files, {
    declaredEntrypoints,
  });
  const summaryResult = assessSummaryFreshness(summaryText, fingerprintResult.fingerprints);
  const provider = graphProvider ?? detectExistingGraphProvider(targetRoot, files, fingerprintResult.packageJsonRecords);
  const codeContext = chooseCodeContextStrategy({
    taskShape,
    explicitFiles,
    summaryStatus: summaryResult.status,
    graphProvider: provider,
    requestScope,
  });
  const relatedArtifacts = await findRelatedArtifacts(targetRoot, {
    requestScope,
    changeRef,
    owner:memoryEvidence?.owner_repository_id,
  });
  const memoryChecks = [];
  for (const relative of relatedArtifacts.memories) {
    const json = relative.endsWith('.json');
    const prefix = await memoryHeader(path.join(targetRoot, relative), json).catch(() => '');
    let metadata;
    try { metadata = json ? JSON.parse(prefix) : readNoteFields(prefix); }
    catch { metadata = {}; }
    memoryChecks.push({ path: relative, ...evaluateMemoryRecheck(metadata, memoryEvidence) });
  }
  const gitEvidence = await readGitEvidence(targetRoot);
  const conventions = await collectConventionProjection(targetRoot, {
    categories: conventionCategories,
    moduleIds: conventionModuleIds,
  });
  const instructions = await collectProjectInstructions(targetRoot, {
    targetPaths: explicitFiles.map(target => typeof target === 'string' ? normalizeRelativePath(target) : target),
  });

  const uiCapabilities = await discoverUiCapabilities({ ...ui, root: targetRoot,
    targets: explicitFiles.map(normalizeRelativePath), instructions: instructions.sources, conventions: conventions.loaded_paths });
  const adoption = blueprint && (await import('./blueprint-adoption.mjs')).reviewBlueprint({
    ...blueprint, root: targetRoot, explicitFiles,
  });
  return {
    project_context: {
      ...(adoption && { blueprint_adoption: adoption }),
      ...(uiCapabilities && { ui_capabilities: uiCapabilities }),
      target_root: targetRoot,
      target_root_kind: targetRootKind,
      request_scope: requestScope,
      tracks,
      stack_profiles: stackProfiles,
      summary: {
        status: summaryResult.status,
        schema: summaryResult.schema,
        path: summaryResult.exists ? '.sdcorejs/summary.md' : 'none',
        usable_sections: summaryResult.usableSections,
        invalidated_sections: summaryResult.invalidatedSections,
      },
      related_artifacts: relatedArtifacts,
      memory_policy: { checks: memoryChecks, authority: 'advisory', current_source_precedence: true },
      instructions,
      conventions,
      code_context: codeContext,
      current_evidence: {
        files: explicitFiles.map(normalizeRelativePath),
        diffs: gitEvidence.paths,
        commands: gitEvidence.commands,
      },
      writes_allowed: Boolean(writesAllowed),
      // Conversation-local runtime state is a separate boundary from durable
      // writes. It stays false until the user confirms it for the current
      // purpose, so a capable runtime never implies permission.
      local_runtime_writes_allowed_after_consent: Boolean(localRuntimeWritesConsented),
      redaction_applied: true,
      legacy_notice: await exists(path.join(targetRoot, '.sdcorejs', 'tasks', 'current-session.md'))
        ? 'legacy session checkpoint ignored; it was not read'
        : 'none',
    },
    fingerprints: fingerprintResult.fingerprints,
    fingerprint_evidence: fingerprintResult.evidence,
    graph_provider: provider ?? null,
  };
}

/**
 * Read-only projection of `.sdcorejs/conventions/**` for `project_context`.
 *
 * Only the categories the current task actually touches are loaded, and only
 * rule identifiers and paths are returned. Loading every rule body into every
 * context would recreate the single mutable catalog the one-rule-per-file layout
 * exists to avoid, just in memory instead of on disk.
 *
 * An unparseable or schema-invalid rule is reported through `invalid_paths`
 * rather than repaired or guessed at, because a rule nobody can validate must
 * not quietly become enforceable.
 */
export async function collectConventionProjection(
  root,
  { categories = [], moduleIds = [] } = {},
) {
  const targetRoot = path.resolve(root);
  const conventionRoot = path.join(targetRoot, CONVENTION_ROOT);
  if (!(await exists(conventionRoot))) {
    return projectConventionContext({ policy_status: 'missing' });
  }

  const policyText = await readFile(path.join(targetRoot, CONVENTION_POLICY_PATH), 'utf8').catch(
    () => null,
  );
  let policyStatus = 'missing';
  let bootstrapPolicy;
  if (policyText != null) {
    const parsed = await parseConventionDocument(policyText);
    policyStatus = parsed.ok
      ? validateConventionPolicy(parsed.document, { path: CONVENTION_POLICY_PATH }).ok
        ? 'valid'
        : 'invalid'
      : 'invalid';
    if (policyStatus === 'valid') bootstrapPolicy = parsed.document.project_bootstrap;
  }

  const categoryFilter = new Set(categories);
  const moduleFilter = new Set(moduleIds);
  const discovered = [];
  const unreadable = [];
  await collectFiles(conventionRoot, conventionRoot, discovered, unreadable);

  const rules = [];
  // A directory we could not read is reported, never silently treated as empty.
  // "No conventions exist" and "the conventions could not be read" lead to very
  // different reviews, and only one of them is safe to act on.
  const invalidPaths = [...unreadable];
  for (const relative of discovered) {
    const repositoryRelativePath = `${CONVENTION_ROOT}/${relative}`;
    if (repositoryRelativePath === CONVENTION_POLICY_PATH) continue;
    const classification = classifyConventionPath(repositoryRelativePath);
    if (!classification.ok) {
      invalidPaths.push(repositoryRelativePath);
      continue;
    }
    if (categoryFilter.size > 0 && !categoryFilter.has(classification.category)) continue;
    if (
      classification.scope_kind === 'module' &&
      moduleFilter.size > 0 &&
      !moduleFilter.has(classification.module_id)
    ) {
      continue;
    }
    const text = await readFile(path.join(targetRoot, repositoryRelativePath), 'utf8').catch(
      () => null,
    );
    const parsed = text == null ? { ok: false } : await parseConventionDocument(text);
    if (!parsed.ok || !validateConventionRule(parsed.document, { path: repositoryRelativePath }).ok) {
      invalidPaths.push(repositoryRelativePath);
      continue;
    }
    rules.push({ ...parsed.document, artifact_path: repositoryRelativePath });
  }

  const projection = projectConventionContext({
    policy_status: policyStatus,
    policy_path: policyStatus === 'missing' ? 'none' : CONVENTION_POLICY_PATH,
    rules,
    invalid_paths: invalidPaths,
  });
  if (bootstrapPolicy) projection.project_bootstrap = {
    mode: bootstrapPolicy.mode,
    target: bootstrapPolicy.target ?? null,
    template_version: bootstrapPolicy.template_version ?? null,
    authority: 'not-evaluated-read-only',
  };
  return projection;
}

async function collectFiles(base, current, result, unreadable = []) {
  let entries;
  try {
    entries = await readdir(current, { withFileTypes: true });
  } catch {
    const relative = path.relative(base, current).replaceAll('\\', '/');
    unreadable.push(`${CONVENTION_ROOT}${relative ? `/${relative}` : ''}`);
    return;
  }
  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) {
      if (ARTIFACT_SKIPPED_DIRS.has(entry.name)) continue;
      await collectFiles(base, absolute, result, unreadable);
    } else if (entry.isFile()) {
      result.push(path.relative(base, absolute).replaceAll('\\', '/'));
    }
  }
}

export async function computeProjectFingerprints(root, knownFiles, { declaredEntrypoints = [] } = {}) {
  const targetRoot = path.resolve(root);
  const files = knownFiles ?? await listRepositoryFiles(targetRoot);
  const fileSet = new Set(files);
  const workspaceRecords = [];
  const dependencyRecords = [];
  const entrypointRecords = [];
  const keyEntrypoints = new Set();
  const packageJsonRecords = [];

  for (const relativePath of files) {
    if (
      !WORKSPACE_CONFIG_PATTERN.test(relativePath) &&
      !LOCKFILE_PATTERN.test(relativePath) &&
      !PACKAGE_MANIFEST_PATTERN.test(relativePath)
    ) {
      continue;
    }

    const absolutePath = path.join(targetRoot, relativePath);
    const content = await readFile(absolutePath, 'utf8').catch(() => null);
    if (content === null) continue;

    if (WORKSPACE_CONFIG_PATTERN.test(relativePath)) {
      workspaceRecords.push(`${relativePath}\0${content}`);
    }
    if (LOCKFILE_PATTERN.test(relativePath) || PACKAGE_MANIFEST_PATTERN.test(relativePath)) {
      if (LOCKFILE_PATTERN.test(relativePath)) {
        dependencyRecords.push(`${relativePath}\0${content}`);
      }
    }
    if (PACKAGE_MANIFEST_PATTERN.test(relativePath)) {
      const parsed = safeJsonParse(content);
      packageJsonRecords.push({ path: relativePath, content, parsed });
      if (parsed) {
        const workspaceShape = {
          name: parsed.name ?? null,
          private: parsed.private ?? null,
          type: parsed.type ?? null,
          workspaces: parsed.workspaces ?? null,
        };
        workspaceRecords.push(`${relativePath}#workspace\0${stableStringify(workspaceShape)}`);
        const dependencyShape = {
          packageManager: parsed.packageManager ?? null,
          engines: parsed.engines ?? null,
          scripts: parsed.scripts ?? null,
          dependencies: parsed.dependencies ?? null,
          devDependencies: parsed.devDependencies ?? null,
          optionalDependencies: parsed.optionalDependencies ?? null,
          peerDependencies: parsed.peerDependencies ?? null,
          peerDependenciesMeta: parsed.peerDependenciesMeta ?? null,
          overrides: parsed.overrides ?? null,
          resolutions: parsed.resolutions ?? null,
        };
        dependencyRecords.push(`${relativePath}#dependencies\0${stableStringify(dependencyShape)}`);

        const packageEntrypoints = collectPackageEntrypoints(relativePath, parsed);
        entrypointRecords.push(
          `${relativePath}#entrypoint-fields\0${stableStringify(packageEntrypoints.fields)}`
        );
        for (const entrypoint of packageEntrypoints.paths) {
          keyEntrypoints.add(entrypoint);
          entrypointRecords.push(
            `package-entrypoint:${entrypoint}\0exists=${fileSet.has(entrypoint)}`
          );
        }
      }
    }
  }

  const sourceRoots = detectSourceRoots(files);
  const discoveredEntrypoints = files
    .filter((item) => ENTRYPOINT_PATTERN.test(item) || ADAPTER_ENTRYPOINT_PATTERN.test(item))
    .sort();
  for (const entrypoint of discoveredEntrypoints) {
    keyEntrypoints.add(entrypoint);
    entrypointRecords.push(`discovered-entrypoint:${entrypoint}\0exists=true`);
  }
  for (const declared of declaredEntrypoints.map(normalizeRelativePath).filter(Boolean)) {
    keyEntrypoints.add(declared);
    entrypointRecords.push(`declared-entrypoint:${declared}\0exists=${fileSet.has(declared)}`);
  }
  const sourceRootRecords = sourceRoots.map((item) => `root:${item}`);

  return {
    fingerprints: {
      workspace_structure: hashRecords(workspaceRecords),
      dependency_manifests: hashRecords(dependencyRecords),
      source_roots: hashRecords(sourceRootRecords),
      entrypoint_contract: hashRecords(entrypointRecords),
    },
    evidence: {
      workspace_configs: files.filter((item) => WORKSPACE_CONFIG_PATTERN.test(item)),
      package_manifests: files.filter((item) => PACKAGE_MANIFEST_PATTERN.test(item)),
      lockfiles: files.filter((item) => LOCKFILE_PATTERN.test(item)),
      source_roots: sourceRoots,
      key_entrypoints: [...keyEntrypoints].sort(),
    },
    packageJsonRecords,
  };
}

export function assessSummaryFreshness(summaryText, currentFingerprints) {
  if (summaryText === null || summaryText === undefined) {
    return {
      exists: false,
      schema: 'missing',
      status: 'missing',
      usableSections: [],
      invalidatedSections: [],
      validationErrors: [],
    };
  }

  const metadata = parseSummaryMetadata(summaryText);
  const usableSections = SUMMARY_SECTIONS.filter((section) =>
    new RegExp(`^## ${escapeRegExp(section)}\\s*$`, 'm').test(summaryText)
  );
  if (Number(metadata.schema_version) !== 2 || metadata.kind !== 'project-summary') {
    return {
      exists: true,
      schema: 'legacy-schema',
      status: 'unknown',
      usableSections,
      invalidatedSections: [],
      validationErrors: [],
    };
  }

  const validationErrors = validateSummaryV2(summaryText);
  if (validationErrors.length > 0) {
    return {
      exists: true,
      schema: 'v2-invalid',
      status: 'stale',
      usableSections: [],
      invalidatedSections: SUMMARY_SECTIONS,
      validationErrors,
    };
  }

  const invalidated = new Set();
  const mismatches = [];
  const unknowns = [];
  const mapping = {
    workspace_structure: [
      'Stack and Workspace',
      'Application and Module Map',
      'Entrypoints and Main Runtime Flows',
      'Task-to-Path Navigation',
    ],
    dependency_manifests: [
      'Stack and Workspace',
      'Commands',
      'Conventions and Invariants',
    ],
    source_roots: [
      'Application and Module Map',
      'Entrypoints and Main Runtime Flows',
      'Task-to-Path Navigation',
    ],
    entrypoint_contract: [
      'Application and Module Map',
      'Entrypoints and Main Runtime Flows',
      'Task-to-Path Navigation',
    ],
  };

  for (const [key, sections] of Object.entries(mapping)) {
    const stored = metadata.fingerprints?.[key] ?? 'unknown';
    const current = currentFingerprints?.[key] ?? 'unknown';
    if (stored === 'unknown' || current === 'unknown' || !stored || !current) {
      unknowns.push(key);
      continue;
    }
    if (stored !== current) {
      mismatches.push(key);
      sections.forEach((section) => invalidated.add(section));
    }
  }

  const independentMismatches = mismatches.filter(
    (key) => key !== 'entrypoint_contract' || !mismatches.includes('source_roots')
  );
  let status = 'fresh';
  if (
    independentMismatches.length >= 2 ||
    (mismatches.includes('workspace_structure') && mismatches.includes('source_roots'))
  ) {
    status = 'stale';
  } else if (independentMismatches.length === 1) {
    status = 'partially-stale';
  } else if (unknowns.length > 0) {
    status = 'unknown';
  }

  return {
    exists: true,
    schema: 'v2',
    status,
    usableSections: usableSections.filter((section) => !invalidated.has(section)),
    invalidatedSections: [...invalidated],
    validationErrors,
    mismatches,
    unknowns,
  };
}

export function validateSummaryV2(summaryText) {
  const metadata = parseSummaryMetadata(summaryText);
  const errors = [];
  const forbiddenKeys = [
    'branch',
    'current_branch',
    'current_head',
    'current_plan',
    'current_spec',
    'current_task',
    'git_head',
    'session_status',
    'verification_status',
    'working_tree_status',
  ];
  for (const key of forbiddenKeys) {
    if (Object.hasOwn(metadata, key)) errors.push(`forbidden volatile frontmatter key: ${key}`);
  }

  const forbiddenBodyPatterns = [
    /^##\s+Current (?:Branch|Task|Plan|Spec|Session|Status)\b/im,
    /^##\s+Open Context\b/im,
    /^##\s+Resume From Here\b/im,
    /^\s*(?:Current branch|Current HEAD|Current task|Current approved (?:spec|plan)|Working-tree status|Session status|Verification status)\s*:/im,
    /\bResume from here\b/i,
  ];
  for (const pattern of forbiddenBodyPatterns) {
    if (pattern.test(summaryText)) errors.push(`forbidden volatile summary content: ${pattern}`);
  }

  if (Number(metadata.schema_version) !== 2) errors.push('schema_version must be 2');
  if (metadata.kind !== 'project-summary') errors.push('kind must be project-summary');
  const registryTracks = new Set(systemRegistry.tracks.map(({ id }) => id));
  const registryProfiles = new Set(systemRegistry.stack_profiles.map(({ id }) => id));
  for (const track of extractFrontmatterList(summaryText, 'tracks')) {
    const canonical = systemRegistry.aliases[track] ?? track;
    if (!registryTracks.has(canonical)) errors.push(`unknown summary track: ${track}`);
  }
  for (const profile of extractFrontmatterList(summaryText, 'stack_profiles')) {
    if (!registryProfiles.has(profile)) errors.push(`unknown summary stack profile: ${profile}`);
  }
  if (/\b[A-Za-z]:\\|\/(?:Users|home)\//.test(summaryText)) {
    errors.push('committed summary must use repository-relative paths');
  }
  return errors;
}

export function chooseCodeContextStrategy({
  taskShape = 'small',
  explicitFiles = [],
  summaryStatus = 'missing',
  graphProvider,
  requestScope = '',
} = {}) {
  const normalizedFiles = explicitFiles.map(normalizeRelativePath);
  const multiModule = ['cross-layer', 'multi-module', 'architecture', 'impact-analysis'].includes(taskShape);

  if (multiModule && graphProvider) {
    return {
      strategy: 'existing-codegraph',
      scope: requestScope,
      entrypoints: normalizedFiles,
      evidence_paths: graphProvider.evidence ?? [],
      unresolved_relationships: [],
      provider: {
        name: graphProvider.name ?? 'existing-provider',
        command: graphProvider.command ?? 'documented read-only query',
        read_only: true,
        cache_policy: 'local-only',
      },
    };
  }
  if (multiModule) {
    return {
      strategy: 'scoped-code-map',
      scope: requestScope,
      entrypoints: normalizedFiles,
      evidence_paths: normalizedFiles,
      unresolved_relationships: [],
    };
  }
  if (normalizedFiles.length > 0 || summaryStatus !== 'fresh') {
    return {
      strategy: 'targeted-read',
      scope: requestScope,
      entrypoints: normalizedFiles,
      evidence_paths: normalizedFiles,
      unresolved_relationships: [],
    };
  }
  return {
    strategy: 'summary-only',
    scope: requestScope,
    entrypoints: [],
    evidence_paths: ['.sdcorejs/summary.md'],
    unresolved_relationships: [],
  };
}

export function detectExistingGraphProvider(root, files = [], packageJsonRecords = []) {
  if (files.includes('nx.json')) {
    return {
      name: 'nx',
      command: 'use the repository-documented read-only graph query',
      evidence: ['nx.json'],
      read_only: true,
      cache_policy: 'local-only',
    };
  }
  for (const record of packageJsonRecords) {
    const scripts = record.parsed?.scripts ?? {};
    for (const [name, command] of Object.entries(scripts)) {
      if (!/(?:code|dep(?:endency)?)[-:]?graph|graph:query|query:graph/i.test(`${name} ${command}`)) continue;
      return {
        name,
        command,
        evidence: [record.path],
        read_only: true,
        cache_policy: 'local-only',
      };
    }
  }
  return null;
}

async function listRepositoryFiles(root) {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      { cwd: root, encoding: 'buffer', maxBuffer: 20 * 1024 * 1024 }
    );
    const candidates = stdout
      .toString('utf8')
      .split('\0')
      .filter(Boolean)
      .map(normalizeRelativePath)
      .filter((item) => !isSkippedPath(item));
    const present = await Promise.all(
      candidates.map(async (item) => await exists(path.join(root, item)) ? item : null)
    );
    return present.filter(Boolean).sort();
  } catch {
    const result = [];
    await walk(root, root, result);
    return result.sort();
  }
}

async function walk(root, current, result) {
  if (result.length >= 20_000) return;
  const entries = await readdir(current, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (entry.isDirectory() && SKIPPED_DIRS.has(entry.name)) continue;
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) {
      await walk(root, absolute, result);
    } else if (entry.isFile()) {
      const relative = normalizeRelativePath(path.relative(root, absolute));
      if (!isSkippedPath(relative)) result.push(relative);
    }
  }
}

function detectSourceRoots(files) {
  const roots = new Set();
  const rootNames = new Set([
    '_refs',
    'app',
    'apps',
    'authoring',
    'backend',
    'design',
    'frontend',
    'lib',
    'libs',
    'packages',
    'plugin',
    'product',
    'projects',
    'scripts',
    'site',
    'skills',
    'src',
    'test',
    'tests',
  ]);
  for (const relativePath of files) {
    const parts = relativePath.split('/');
    if (rootNames.has(parts[0])) {
      if (['apps', 'libs', 'packages', 'projects'].includes(parts[0]) && parts.length > 1) {
        roots.add(`${parts[0]}/${parts[1]}`);
      } else {
        roots.add(parts[0]);
      }
    }
  }
  return [...roots].sort();
}

async function classifyTargetRoot(root, files) {
  const rootPackage = await readFile(path.join(root, 'package.json'), 'utf8').catch(() => null);
  const packageName = safeJsonParse(rootPackage)?.name;
  if (
    packageName === 'sdcorejs-agent' &&
    files.includes('AGENTS.md') &&
    files.includes('skills/shared/workflow/explore.md') &&
    files.includes('scripts/sync-skills.mjs')
  ) {
    return 'sdcorejs-agent-authoring-repo';
  }
  if (files.some((item) => item.startsWith('skills/')) && files.some((item) => item.startsWith('_refs/'))) {
    return 'skill-pack-authoring-repo';
  }
  if (files.length > 0) return 'target-project';
  return 'unknown';
}

// Keep task retrieval separate from ticket/spec relationship rules.
const GENERIC_TERMS = new Set([
  'project', 'shared', 'memory', 'memories', 'general', 'lesson', 'angular',
  'nestjs', 'nextjs', 'react', 'test', 'src', 'none', 'unknown', 'the', 'and',
  'for', 'with', 'this', 'from', 'that', 'fix', 'file', 'page', 'module',
]);

const GENERIC_PAIRS = new Set([
  'is a','is an','is it','it is','la gi','as a','as an','of a','of an','to a','to an','in a','in an',
  'at a','at an','by a','on a','on an','to be','if a','if an','be a','be an',
]);

function memoryTerms(value) {
  if (typeof value !== 'string') return [];
  const words = value.replace(/<[^>\n]*>/gu,' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('\u0111', 'd').match(/[\p{L}\p{N}]+/gu) ?? [];
  const terms = words.filter(word => word.length >= 3 && !GENERIC_TERMS.has(word) && !/^\d+$/u.test(word));
  // Mark both words of each filler phrase before forming short topics. Removing
  // them would join otherwise unrelated syllables on either side of a question.
  const filler=new Set();
  for (let i=1; i<words.length; i++) {
    if (GENERIC_PAIRS.has(words[i-1]+' '+words[i])) filler.add(i-1).add(i);
  }
  for (let i=1; i<words.length; i++) {
    if (filler.has(i-1) || filler.has(i)) continue;
    const pair=words[i-1]+' '+words[i];
    if (pair.length>=4 && /^\p{L}{1,2} \p{L}{1,2}$/u.test(pair)) terms.push(pair);
  }
  return terms;
}

// Read just the front of Markdown and reject oversized structured records.
async function memoryHeader(absolute, json) {
  const file = await open(absolute, 'r');
  try {
    const bytes = Buffer.alloc(json ? 65537 : 8192);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    if (json && bytesRead === bytes.length) return '';
    return bytes.toString('utf8', 0, bytesRead);
  } finally { await file.close(); }
}

async function scoreMemory(absolute, relative, query, ticket, owner) {
  const json = relative.endsWith('.json');
  if (!json && !relative.endsWith('.md')) return 0;
  if (/^(?:policy|config|index|memory)\.(?:json|md)$/iu.test(path.basename(relative))) return 0;
  const head = await memoryHeader(absolute, json).catch(() => '');
  if (!head || head.includes('\0')) return 0;
  const meta = parseRelationshipMetadata(head);
  if (meta.artifact_kind != null && meta.artifact_kind !== 'memory') return 0;
  if (owner && meta.owner_repository_id && meta.owner_repository_id !== owner) return 0;
  const scope = meta.applicability;
  if (json && !scope && meta.artifact_kind !== 'memory') return 0;
  const terms = new Map();
  function add(value, weight) {
    for (const term of memoryTerms(value)) terms.set(term, Math.max(terms.get(term) ?? 0, weight));
  }
  for (const field of ['keywords', 'paths', 'modules', 'boundaries']) {
    if (Array.isArray(scope?.[field])) for (const item of scope[field]) add(item, 5);
  }
  for (const value of [meta.name, meta.applies_to, meta.concept_id]) add(value, 5);
  // An exact short topic outranks the same syllables inside a longer heading.
  const title = memoryTerms(meta.name);
  if (title.length===1 && title[0].includes(' ') && meta.name.trim().split(/\s+/u).length===2) {
    terms.set(title[0],6);
  }
  if (!json) {
    for (const value of extractFrontmatterList(head, 'applies_to')) add(value, 5);
    add(head.match(/^#{1,3}[ \t]+(.+)$/mu)?.[1], 4);
  }
  add(meta.description, 3);
  add(path.parse(relative).name, 2);
  add(meta.artifact_id, 1);
  let score = 0;
  for (const word of query) score += terms.get(word) ?? 0;
  const ref = String(meta.change_ref ?? '').trim().toLowerCase();
  if (score && ticket && ticket === ref && ref !== 'shared-project-memory') score += 2;
  return score;
}

async function checkoutOwner(root) {
  try {
    const {stdout} = await execFileAsync('git',['remote','get-url','origin'],{cwd:root});
    return stableRepositoryId({remote_url:stdout.trim()});
  } catch {
    // Offline and legacy folders may still supply advisory matches.
    return null;
  }
}

async function findRelatedArtifacts(root, { requestScope, changeRef, owner }) {
  const buckets = {
    specs: [],
    plans: [],
    docs: [],
    handoffs: [],
    tasks: [],
    memories: [],
    blueprints: [],
    tickets: [],
  };
  const base = path.join(root, '.sdcorejs');
  if (!(await lstat(base).catch(() => null))?.isDirectory()) return buckets;
  const memories = [];
  const query = new Set(memoryTerms(requestScope));
  const normalizedChangeRef = String(changeRef ?? '').trim().toLowerCase();

  const candidates = [];
  await walkArtifactFiles(base, base, candidates);
  if (query.size && candidates.some(name=>name.startsWith('memories/'))) {
    // A retained observation cannot select a foreign repository after an origin change.
    owner=(await checkoutOwner(root)) ?? owner;
  }
  const tokens = `${requestScope}`
    .toLowerCase()
    .split(/[^a-z0-9_-]+/)
    .filter((item) => item.length >= 3);

  for (const relative of candidates) {
    if (relative === 'tasks/current-session.md' || relative.startsWith('tasks/sessions/')) continue;
    if (relative.startsWith('tickets/') && !/\/(?:snapshots|delivery)\//u.test(relative)) continue;
    const absolute = path.join(base, relative);
    if (relative.startsWith('memories/')) {
      if (query.size) {
        const score = await scoreMemory(absolute, relative, query, normalizedChangeRef, owner);
        if (score) memories.push({ score, path: `.sdcorejs/${relative}` });
      }
      continue;
    }
    const raw = await readFile(absolute, 'utf8').catch(() => '');
    const head = relative.endsWith('.json') ? raw : raw.slice(0, 8000);
    const metadata = parseRelationshipMetadata(head);
    const relationshipValues = [
      metadata.artifact_id,
      metadata.contract_id,
      metadata.requirement_id,
      metadata.change_ref,
      metadata.supersedes,
      metadata.source_spec,
      metadata.source_plan,
      metadata.parent_repository_id,
      ...(Array.isArray(metadata.applicability?.keywords) ? metadata.applicability.keywords : []),
      ...(Array.isArray(metadata.applicability?.modules) ? metadata.applicability.modules : []),
      ...(Array.isArray(metadata.applicability?.paths) ? metadata.applicability.paths : []),
    ]
      .filter(isNonEmptyString)
      .map((value) => value.toLowerCase());
    const relationshipMatch =
      normalizedChangeRef !== '' && relationshipValues.includes(normalizedChangeRef);
    const scopedMetadataMatch =
      normalizedChangeRef === '' &&
      tokens.some(
        (token) =>
          relationshipValues.some((value) => value === token || value.includes(token)) ||
          relative.toLowerCase().includes(token),
      );
    const relevant =
      /^blueprints\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/u.test(relative) ||
      relationshipMatch ||
      (normalizedChangeRef === '' && tokens.length === 0) ||
      scopedMetadataMatch;
    if (!relevant) continue;
    if (relative.startsWith('tickets/') && !relationshipMatch && !scopedMetadataMatch) continue;
    const repoPath = `.sdcorejs/${normalizeRelativePath(relative)}`;
    if (relative.startsWith('specs/')) buckets.specs.push(repoPath);
    else if (relative.startsWith('plans/')) buckets.plans.push(repoPath);
    else if (relative.startsWith('docs/')) buckets.docs.push(repoPath);
    else if (relative.startsWith('handoffs/')) buckets.handoffs.push(repoPath);
    else if (relative.startsWith('tasks/')) buckets.tasks.push(repoPath);
    else if (relative.startsWith('blueprints/')) buckets.blueprints.push(repoPath);
    else if (relative.startsWith('tickets/')) buckets.tickets.push(repoPath);
  }
  buckets.memories = memories.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path, 'en'))
    .slice(0, 3).map(item => item.path);
  return buckets;
}

function parseRelationshipMetadata(content) {
  if (content.trimStart().startsWith('{')) {
    try {
      const value = JSON.parse(content);
      return value && !Array.isArray(value) && typeof value === 'object' ? value : {};
    } catch { return {}; }
  }
  const block = extractFrontmatter(content);
  const metadata = {};
  for (const line of block.split(/\r?\n/u)) {
    const match = line.match(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/u);
    if (match && match[2]) metadata[match[1]] = parseScalar(match[2]);
  }
  return metadata;
}

async function walkArtifactFiles(base, current, result) {
  const entries = await readdir(current, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory() && ARTIFACT_SKIPPED_DIRS.has(entry.name)) continue;
    if (entry.isDirectory()) await walkArtifactFiles(base, absolute, result);
    else if (entry.isFile() && /\.(?:md|json|ya?ml)$/i.test(entry.name)) {
      result.push(normalizeRelativePath(path.relative(base, absolute)));
    }
  }
}

async function readGitEvidence(root) {
  try {
    const { stdout } = await execFileAsync('git', ['status', '--short'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 5 * 1024 * 1024,
    });
    return {
      paths: stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => normalizeRelativePath(line.slice(3).trim())),
      commands: ['git status --short'],
    };
  } catch {
    return { paths: [], commands: [] };
  }
}

function parseSummaryMetadata(text) {
  const block = extractFrontmatter(text);
  const result = { fingerprints: {} };
  let section = null;
  for (const line of block.split(/\r?\n/)) {
    const top = line.match(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/);
    if (top) {
      const [, key, raw] = top;
      section = raw ? null : key;
      if (key === 'fingerprints' && !raw) {
        result.fingerprints ??= {};
      } else {
        result[key] = parseScalar(raw);
      }
      continue;
    }
    const nested = line.match(/^\s{2}([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/);
    if (nested && section === 'fingerprints') {
      result.fingerprints[nested[1]] = parseScalar(nested[2]);
    }
  }
  return result;
}

function extractDeclaredEntrypoints(text) {
  if (!text) return [];
  const frontmatter = extractFrontmatter(text);
  const inline = frontmatter.match(/^\s*key_entrypoints:\s*\[(.*?)\]\s*$/m);
  if (inline) {
    return inline[1]
      .split(',')
      .map((item) => parseScalar(item))
      .filter(isNonEmptyString);
  }
  const block = frontmatter.match(
    /^\s*key_entrypoints:\s*\r?\n((?:\s+-\s+.*(?:\r?\n|$))+)/m
  );
  if (!block) return [];
  return block[1]
    .split(/\r?\n/)
    .map((line) => line.match(/^\s+-\s+(.*?)\s*$/)?.[1])
    .filter(Boolean)
    .map(parseScalar)
    .filter(isNonEmptyString);
}

function extractFrontmatterList(text, field) {
  const frontmatter = extractFrontmatter(text);
  const escapedField = escapeRegExp(field);
  const inline = frontmatter.match(
    new RegExp(`^\\s*${escapedField}:\\s*\\[(.*?)\\]\\s*$`, 'mu'),
  );
  if (inline) {
    return inline[1]
      .split(',')
      .map((item) => parseScalar(item))
      .filter(isNonEmptyString);
  }
  const block = frontmatter.match(
    new RegExp(
      `^\\s*${escapedField}:\\s*\\r?\\n((?:\\s+-\\s+.*(?:\\r?\\n|$))+)`,
      'mu',
    ),
  );
  if (!block) return [];
  return block[1]
    .split(/\r?\n/u)
    .map((line) => line.match(/^\s+-\s+(.*?)\s*$/u)?.[1])
    .filter(Boolean)
    .map(parseScalar)
    .filter(isNonEmptyString);
}

function collectPackageEntrypoints(manifestPath, manifest) {
  const fields = {
    main: manifest.main ?? null,
    bin: manifest.bin ?? null,
    exports: manifest.exports ?? null,
    module: manifest.module ?? null,
    browser: manifest.browser ?? null,
    types: manifest.types ?? null,
  };
  const base = path.posix.dirname(manifestPath);
  const values = [];
  collectStringLeaves(fields, values);
  const paths = values
    .filter(looksLikeEntrypointPath)
    .map((value) => normalizeRelativePath(path.posix.join(base === '.' ? '' : base, value)))
    .sort();
  return { fields, paths: [...new Set(paths)] };
}

function collectStringLeaves(value, output) {
  if (typeof value === 'string') {
    output.push(value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectStringLeaves(item, output));
    return;
  }
  if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => collectStringLeaves(item, output));
  }
}

function looksLikeEntrypointPath(value) {
  return (
    value.startsWith('./') ||
    value.startsWith('../') ||
    /[\\/]/.test(value) ||
    /\.[cm]?[jt]sx?$/.test(value)
  );
}

function extractFrontmatter(text) {
  const normalized = text.replace(/^\uFEFF/, '');
  if (!normalized.startsWith('---')) return '';
  const match = normalized.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  return match?.[1] ?? '';
}

function parseScalar(value) {
  const trimmed = value.trim();
  if (/^(?:null|none)$/i.test(trimmed)) return null;
  if (/^(?:true|false)$/i.test(trimmed)) return trimmed === 'true';
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed.replace(/^(['"])([\s\S]*)\1$/, '$2');
}

function hashRecords(records) {
  if (records.length === 0) return 'unknown';
  const hash = createHash('sha256');
  for (const record of [...records].sort()) hash.update(record).update('\0');
  return `sha256:${hash.digest('hex')}`;
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function safeJsonParse(value) {
  try {
    return typeof value === 'string' ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeRelativePath(value) {
  return String(value ?? '').replaceAll('\\', '/').replace(/^\.\//, '');
}

function isSkippedPath(relativePath) {
  const parts = normalizeRelativePath(relativePath).split('/');
  return parts.some((part) => SKIPPED_DIRS.has(part));
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await assembleProjectContext({
    root: args.root,
    requestScope: args.request,
    explicitFiles: args['explicit-file'] ?? [],
    taskShape: args['task-shape'] ?? 'small',
    changeRef: args['change-ref'],
    writesAllowed: false,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith('--')) throw new Error(`Unknown argument: ${key}`);
    const name = key.slice(2);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for --${name}`);
    index += 1;
    if (name === 'explicit-file') {
      result[name] ??= [];
      result[name].push(value);
    } else {
      result[name] = value;
    }
  }
  return result;
}

if (import.meta.main) {
  main().catch((error) => {
    process.stderr.write(`${error?.stack ?? error}\n`);
    process.exitCode = 1;
  });
}
