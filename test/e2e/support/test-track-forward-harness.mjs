import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectCoverageMatrix, validateValidationMap } from '../../../_refs/shared/validation-map.mjs';
import {
  validateGuideImageRelationship,
} from '../../../_refs/shared/documentation-layout.mjs';

async function exists(root, relativePath) {
  return access(join(root, relativePath)).then(() => true, () => false);
}

async function readJson(root, relativePath) {
  return JSON.parse(await readFile(join(root, relativePath), 'utf8'));
}

const sourcePack = fileURLToPath(new URL('../../../', import.meta.url));

async function findProject(root) {
  if (await exists(root, 'package.json')) {
    return { cwd: root, pkg: await readJson(root, 'package.json') };
  }
  const candidates = [];
  for (const name of ['frontend', 'backend']) {
    if (await exists(root, name + '/package.json')) candidates.push(join(root, name));
  }
  if (candidates.length === 1) {
    const cwd = candidates[0];
    return { cwd, pkg: await readJson(cwd, 'package.json') };
  }
  return { cwd: root, pkg: {} };
}

async function discoverPackageManager(root) {
  const markers = [
    ['pnpm-lock.yaml', 'pnpm'],
    ['yarn.lock', 'yarn'],
    ['bun.lock', 'bun'],
    ['bun.lockb', 'bun'],
    ['package-lock.json', 'npm'],
    ['npm-shrinkwrap.json', 'npm'],
  ];
  const managers = new Set();
  for (const [marker, manager] of markers) {
    if (await exists(root, marker)) managers.add(manager);
  }
  if (managers.size === 1) return [...managers][0];
  return managers.size ? 'ambiguous' : 'unknown';
}

function commandForScript(packageManager, scriptName) {
  if (!scriptName || ['unknown', 'ambiguous'].includes(packageManager)) return null;
  if (packageManager === 'npm' && scriptName === 'test') return 'npm test';
  if (packageManager === 'npm') return `npm run ${scriptName}`;
  return `${packageManager} run ${scriptName}`;
}

async function classifyRepository(root, pkg) {
  if (
    await exists(root, 'frontend/package.json') &&
    await exists(root, 'backend/package.json') &&
    await exists(root, 'test/e2e/checkout.spec.ts')
  ) return 'multi-project';
  if (pkg.workspaces) return 'monorepo';
  return 'single-app';
}

function classifyStack(deps) {
  if (deps['@angular/core']) {
    if (deps['@sdcorejs/angular']) return 'core-ui-angular';
    if (deps['@sd-angular/core']) return 'legacy-core-ui-angular';
    return 'plain-angular';
  }
  if (deps['@nestjs/core']) {
    const hasSdcorejs = Object.keys(deps).some((name) => name.startsWith('@sdcorejs/'));
    return hasSdcorejs ? 'sdcorejs-nestjs' : 'plain-nestjs';
  }
  if (deps.next) return 'plain-nextjs';
  if (deps.react && deps.vite) return 'react-vite';
  if (deps.react && deps['react-scripts']) return 'react-cra';
  return 'general';
}

async function discoverRunner(root, pkg, deps, packageManager, level) {
  const browser = ['browser-e2e', 'ui-evidence-capture'].includes(level);
  if (browser &&
    await exists(root, 'requirements.txt') &&
    await exists(root, 'Projects/Portal/Tests/login.robot')
  ) {
    return { runnerName: 'robotframework', command: null };
  }
  if (await exists(root, 'go.mod')) {
    const makefile = await exists(root, 'Makefile') ? await readFile(join(root, 'Makefile'), 'utf8') : '';
    const hasTestTarget = /^test\s*:/m.test(makefile);
    return {
      runnerName: 'go',
      command: hasTestTarget ? 'make test' : null,
      commandSource: hasTestTarget ? 'Makefile#test' : null,
    };
  }

  const scripts = pkg.scripts ?? {};
  const playwrightScript = Object.entries(scripts)
    .find(([, body]) => /playwright/i.test(body))?.[0] ?? null;
  if (browser && (playwrightScript || deps['@playwright/test'])) {
    return {
      runnerName: 'playwright',
      command: commandForScript(packageManager, playwrightScript),
      commandSource: playwrightScript ? `package.json#scripts.${playwrightScript}` : null,
    };
  }
  const specificScript = {
    unit: 'test:unit', integration: 'test:integration', 'api-e2e': 'test:e2e', 'browser-e2e': 'test:e2e',
  }[level];
  const scriptName = scripts[specificScript] ? specificScript : scripts.test ? 'test' : null;
  const script = scriptName ? scripts[scriptName] : '';
  if (/vitest/i.test(script)) {
    return {
      runnerName: 'vitest',
      command: commandForScript(packageManager, scriptName),
      commandSource: `package.json#scripts.${scriptName}`,
    };
  }
  if (/jest/i.test(script)) {
    return {
      runnerName: 'jest',
      command: commandForScript(packageManager, scriptName),
      commandSource: `package.json#scripts.${scriptName}`,
    };
  }
  if (/\bng\s+test\b/i.test(script)) {
    return {
      runnerName: 'angular',
      command: commandForScript(packageManager, scriptName),
      commandSource: `package.json#scripts.${scriptName}`,
    };
  }
  if (/node\s+--test/i.test(script)) {
    return {
      runnerName: 'node-test',
      command: commandForScript(packageManager, scriptName),
      commandSource: `package.json#scripts.${scriptName}`,
    };
  }
  return { runnerName: 'unknown', command: null, commandSource: null };
}

async function discoverPersonaCatalog(root) {
  if (!await exists(root, 'e2e/config/personas.json')) return null;
  return readJson(root, 'e2e/config/personas.json');
}

function selectedPersonaState(catalog, request, environmentId) {
  const personaIds = request.personas ?? [];
  const envKeys = new Set(request.envKeys ?? []);
  const blockers = [];
  const storageStates = [];
  const credentialSources = [];
  const environment = catalog?.environments?.[environmentId];

  if (environment?.baseUrlEnv && !envKeys.has(environment.baseUrlEnv)) {
    blockers.push(`missing:${environment.baseUrlEnv}`);
  }

  for (const personaId of personaIds) {
    const persona = catalog?.personas?.[personaId];
    if (!persona) {
      blockers.push(`missing-persona:${personaId}`);
      continue;
    }
    const source = persona.credentialSource;
    credentialSources.push({
      persona_id: personaId,
      type: source?.type ?? 'unknown',
      usernameRef: source?.usernameRef ?? null,
      passwordRef: source?.passwordRef ?? null,
    });
    for (const ref of [source?.usernameRef, source?.passwordRef].filter(Boolean)) {
      if (!envKeys.has(ref)) blockers.push(`missing:${ref}`);
    }
    storageStates.push({
      persona_id: personaId,
      path: `test-results/auth/${environmentId}/${persona.storageStateId ?? personaId}.json`,
      classification: 'local_only',
    });
  }
  return { personaIds, credentialSources, storageStates, blockers, environment };
}

function selectedRefs(request, {
  stackProfile, runnerName, commandRequired, writing, standalone, governed, authRequired, dataRequired,
}) {
  const refs = [];
  const shared = name => refs.push('_refs/shared/' + name + '.md');
  const planning = ['test-plan-readonly', 'coverage-audit', 'uat-cases'].includes(request.action);
  if (commandRequired || writing || request.action === 'test-plan-readonly') shared('test-command-discovery');
  if (commandRequired || writing) shared('test-environment-guard');
  if (commandRequired || writing || governed) shared('test-context');
  if (standalone) return refs;

  if (commandRequired || writing || governed) shared('test-action-workflow');
  if (planning || writing || governed) shared('test-scope-and-coverage');
  if (writing) shared('testing-philosophy');
  if (authRequired) shared('test-auth-personas');
  if (dataRequired) shared('test-data-lifecycle');
  if (governed) shared('validation-map');
  if (commandRequired && request.runtimeRequired) shared('explore-env-setup-actions');
  if (request.parallel) shared('test-downstream-context');

  const level = {
    unit: 'unit', component: 'integration', integration: 'integration',
    'api-e2e': 'e2e', 'browser-e2e': 'e2e', 'ui-evidence-capture': 'e2e',
  }[request.level];
  if (writing || commandRequired) {
    if (['core-ui-angular', 'legacy-core-ui-angular'].includes(stackProfile) && level) {
      refs.push('_refs/angular/test-' + level + '.md');
    } else if (stackProfile === 'sdcorejs-nestjs' && level) {
      refs.push('_refs/nestjs/test-' + level + '.md');
    } else {
      shared('test-generic');
    }
    if (runnerName === 'robotframework') refs.push('_refs/angular/e2e-robot-conventions.md');
    if (runnerName === 'playwright') shared('test-playwright');
  }
  if (request.action === 'ui-evidence-capture') shared('test-ui-evidence');
  if (['tdd-red', 'tdd-cycle'].includes(request.action)) shared('tdd');
  return refs;
}

async function readSelectedRefs(packRoot, paths) {
  const loaded = [];
  const blockers = [];
  for (const ref of paths) {
    const contents = await readFile(join(packRoot, ref), 'utf8').catch(() => '');
    if (!contents.trim()) {
      blockers.push('missing-test-reference:' + ref);
      break;
    }
    loaded.push(ref);
  }
  return { loaded, blockers };
}

function captureArtifacts(request, head, runnerName, command, preflightBlockers) {
  const requiredWithChange = [];
  const localOnly = [];
  const capture = request.capture;
  if (!capture) {
    return {
      requiredWithChange,
      localOnly,
      blockers: [],
      uiCaptureContext: null,
    };
  }

  const authRequired = request.authRequired ?? (request.personas?.length > 0);
  const authProvenance = request.authProvenance ?? (authRequired ? 'unknown' : 'not-applicable');
  const personaId = request.personas?.[0] ?? null;
  const image = capture.image ?? {};
  const invalidPageReasons = new Set([
    'login-redirect',
    'access-denied',
    'blank-page',
    'mockup',
    'placeholder',
  ]);
  const blockers = [];
  if (capture.result !== 'verified') blockers.push(capture.reason ?? 'capture-not-verified');
  if (authRequired && !['real-ui', 'manual-real-ui'].includes(authProvenance)) {
    blockers.push('capture-auth-provenance-unverified');
  }
  if (authRequired && !personaId) blockers.push('capture-persona-unresolved');
  if (invalidPageReasons.has(capture.reason)) blockers.push(`capture-${capture.reason}`);
  if (capture.targetStateAsserted !== true) blockers.push('capture-target-state-unverified');
  if (capture.loadingComplete !== true) blockers.push('capture-loading-incomplete');
  if (capture.pii !== false) blockers.push('capture-pii-screening-unverified');
  if (capture.redactionsApplied !== true) blockers.push('capture-redaction-unverified');
  if (!capture.guidePath || capture.referencedByChangedGuide !== true) {
    blockers.push('capture-guide-relationship-unverified');
  } else {
    const relationship = validateGuideImageRelationship({
      guidePath: capture.guidePath,
      imagePath: capture.path,
      sharedOwnership: capture.sharedOwnership,
      explicitApprovedGuidePath: capture.explicitApprovedGuidePath === true,
      allowLegacyGuide: capture.allowLegacyGuide === true,
    });
    if (!relationship.ok) {
      blockers.push(`capture-guide-image-${relationship.code.toLowerCase()}`);
    }
  }
  const associatedHeadOrDiff = capture.associatedHeadOrDiff ?? head;
  if (associatedHeadOrDiff !== head) blockers.push('capture-provenance-stale');
  if (
    image.exists !== true ||
    image.nonEmpty !== true ||
    image.decodable !== true ||
    !/^[a-f0-9]{64}$/i.test(image.sha256 ?? '') ||
    !Number.isInteger(image.width) ||
    image.width <= 0 ||
    !Number.isInteger(image.height) ||
    image.height <= 0
  ) {
    blockers.push('capture-image-invalid');
  }
  if (!runnerName || runnerName === 'unknown') blockers.push('capture-runner-unresolved');
  if (!command) blockers.push('capture-command-unresolved');
  blockers.push(...preflightBlockers);

  const safe = blockers.length === 0;
  const item = {
    artifact_id: `capture:${capture.path}`,
    kind: safe ? 'documentation-asset' : 'diagnostic',
    path: capture.path,
    guide_path: capture.guidePath ?? null,
    related_entry_path: capture.guidePath ?? null,
    relationship_verified: safe,
    shared_ownership: capture.sharedOwnership ?? null,
    reason: safe
      ? 'verified current capture referenced by the changed guide'
      : blockers[0],
  };
  if (safe) requiredWithChange.push(item);
  else localOnly.push(item);
  return {
    requiredWithChange,
    localOnly,
    blockers,
    uiCaptureContext: {
      schema_version: 1,
      capture_id: `capture:${capture.path}`,
      change_ref: 'fixture-change',
      guide_path: capture.guidePath ?? null,
      scenario_id: capture.scenarioId ?? null,
      source_test_ref: capture.sourceTestRef ?? null,
      associated_HEAD_or_diff: associatedHeadOrDiff,
      environment: {
        environment_id: request.environment ?? 'unknown',
        class: request.environment ?? 'unknown',
        base_url_source: 'E2E_BASE_URL',
      },
      persona: {
        persona_id: personaId,
        auth_provenance: authProvenance,
        storage_state_id: personaId,
      },
      runner: runnerName,
      target: {
        route_or_state: capture.routeOrState ?? 'fixture-target-state',
        viewport: { width: image.width ?? null, height: image.height ?? null },
        locale: null,
        theme: null,
        selector_or_region: 'main',
      },
      assertions: {
        login_redirect_absent: capture.reason !== 'login-redirect',
        access_denied_absent: capture.reason !== 'access-denied',
        target_state_visible: capture.targetStateAsserted === true,
        loading_complete: capture.loadingComplete === true,
        pii_screening: capture.pii === false ? 'pass' : 'fail',
      },
      image: {
        file: capture.path,
        sha256: image.sha256 ?? null,
        width: image.width ?? null,
        height: image.height ?? null,
        kind: safe ? 'documentation' : 'diagnostic',
      },
      redactions_applied: capture.redactionsApplied === true,
      classification: safe ? 'documentation' : 'diagnostic',
      result: safe ? 'verified' : 'blocked',
      blocker: safe ? null : blockers[0],
    },
  };
}

async function inspectProject(root, level) {
  const { pkg, cwd } = await findProject(root);
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  let packageManager = await discoverPackageManager(cwd);
  if (cwd !== root && packageManager === 'unknown') packageManager = await discoverPackageManager(root);
  const runner = await discoverRunner(cwd, pkg, deps, packageManager, level);
  return {
    cwd, pkg, deps, packageManager, ...runner,
    repositoryKind: await classifyRepository(root, pkg),
    stackProfile: classifyStack(deps),
  };
}

export async function projectTestFixture(root, request, { packRoot = sourcePack } = {}) {
  const suppliedOnly = ['failing-output-triage', 'debug-handoff'].includes(request.action);
  const project = suppliedOnly
    ? { cwd: null, pkg: {}, deps: {}, repositoryKind: 'unknown', stackProfile: 'general', runnerName: 'unknown' }
    : await inspectProject(root, request.level);
  const {
    cwd, pkg, deps, packageManager, repositoryKind, stackProfile, runnerName, command, commandSource,
  } = project;
  const environmentId = request.environment ?? 'unknown';
  const authControls = new Set((request.authControls ?? []).map(item => item.toLowerCase()));
  const manualAuth = !suppliedOnly && ['sso', 'mfa', 'captcha', 'vpn'].some(item => authControls.has(item));
  const authRequired = !suppliedOnly && (request.authRequired === true || !!request.personas?.length || manualAuth);
  const catalog = authRequired ? await discoverPersonaCatalog(cwd) : null;
  const personaState = selectedPersonaState(catalog, authRequired ? request : {}, environmentId);
  const stateChanging = !suppliedOnly && request.stateChanging === true;
  const externalEffects = suppliedOnly ? [] : request.externalEffects ?? [];
  const dataOwnership = stateChanging ? request.dataOwnership : null;
  const isolatedData = !!dataOwnership?.ownershipFilter && dataOwnership.idempotentCleanup === true;
  const production = environmentId === 'prod' || environmentId === 'production';
  const staging = environmentId === 'staging';
  const unknownEnvironment = !['local', 'dev', 'staging', 'prod', 'production'].includes(environmentId);
  const environmentBlockers = [];
  let writePolicy = catalog?.environments?.[environmentId]?.writePolicy ?? 'isolated-only';
  if (production) writePolicy = 'read-only';
  if (staging || environmentId === 'dev' && !isolatedData) writePolicy = 'read-only';
  if (unknownEnvironment) writePolicy = 'blocked';
  if (staging && stateChanging && request.approvedIsolatedWrite && isolatedData) writePolicy = 'isolated-only';
  if (staging && stateChanging && writePolicy === 'read-only') environmentBlockers.push('staging-write-not-approved');
  if (production && stateChanging) environmentBlockers.push('production-write-forbidden');
  if (!suppliedOnly && production && !request.explicitProductionSmoke) environmentBlockers.push('production-smoke-not-approved');
  if (unknownEnvironment && stateChanging) environmentBlockers.push('unknown-environment-write-forbidden');

  const authBlockers = [...personaState.blockers];
  if (authRequired && personaState.personaIds.length === 0) {
    authBlockers.push('missing-auth-persona');
  }
  if (manualAuth) authBlockers.push('interactive-auth-control');
  const commandRequired = ['run-only', 'write-and-run', 'tdd-red', 'tdd-cycle', 'ui-evidence-capture']
    .includes(request.action);
  const writing = ['write-tests', 'write-and-run', 'tdd-red', 'tdd-cycle'].includes(request.action);
  const governed = !suppliedOnly && (request.governed === true || request.planContext != null);
  const validationMap = request.planContext?.validation_map;
  const mapCheck = governed && Array.isArray(validationMap)
    ? validateValidationMap(validationMap, { decision_coverage: request.planContext.decision_coverage })
    : null;
  const standalone = request.standalone === true && request.action === 'run-only' && request.level === 'unit'
    && environmentId === 'local' && !governed && !authRequired && !stateChanging
    && !externalEffects.length && !request.runtimeRequired && !request.parallel;
  const head = request.associatedHeadOrDiff ?? (suppliedOnly || request.standalone ? null : 'fixture-diff');
  let owner = suppliedOnly ? 'unknown' : 'project';
  if (repositoryKind === 'multi-project' && request.level === 'browser-e2e') owner = 'shared-test-project';
  else if (repositoryKind === 'monorepo' && request.level === 'browser-e2e') owner = 'portal';
  else if (deps['@nestjs/core']) owner = 'backend-service';

  let dataStrategy = stateChanging ? dataOwnership?.strategy ?? 'unknown' : 'read-only';
  if (!suppliedOnly && !standalone && ['integration', 'api-e2e'].includes(request.level) &&
      await exists(cwd, 'test/helpers/test-db.ts')) dataStrategy = 'test-database';

  const paths = suppliedOnly ? [] : selectedRefs(request, {
    stackProfile, runnerName, commandRequired, writing, standalone, governed, authRequired,
    dataRequired: stateChanging || externalEffects.length > 0 || dataStrategy === 'test-database',
  });
  const refs = await readSelectedRefs(packRoot, paths);
  const preflightBlockers = [...environmentBlockers, ...authBlockers, ...refs.blockers];
  if (commandRequired && !command) preflightBlockers.push('test-command-unresolved');
  if (commandRequired && (unknownEnvironment || production) && typeof request.stateChanging !== 'boolean') {
    preflightBlockers.push('environment-effects-unverified');
  }
  const sandboxedEffects = new Set(request.sandboxedEffects ?? []);
  if (commandRequired && externalEffects.some(effect => effect.startsWith('real-') || !sandboxedEffects.has(effect))) {
    preflightBlockers.push('unisolated-external-effects');
  }
  if (commandRequired && stateChanging && !isolatedData) preflightBlockers.push('data-ownership-unresolved');
  const script = commandSource?.match(/^package\.json#scripts\.(.+)$/u)?.[1];
  if (commandRequired && script) {
    for (const hook of ['pre' + script, 'post' + script]) {
      if (pkg.scripts[hook] && !request.inspectedHooks?.includes(hook)) {
        preflightBlockers.push('unverified-script-hook:' + hook);
      }
    }
  }
  if (standalone && (!request.ownerRepositoryId || !head)) preflightBlockers.push('standalone-unit-identity-unresolved');
  if (governed && (!Array.isArray(validationMap) || !validationMap.length)) {
    preflightBlockers.push('approved-validation-map-missing');
  } else if (governed && !mapCheck?.approval_ready) {
    preflightBlockers.push('approved-validation-map-invalid');
  }
  const captureRequest = request.action === 'ui-evidence-capture' ? request : {};
  const capture = captureArtifacts(captureRequest, head, runnerName, command, preflightBlockers);
  const blockers = [...new Set([...preflightBlockers, ...capture.blockers])];
  const executionCommands = command && (commandRequired || request.action === 'test-plan-readonly') ? [command] : [];
  const result = blockers.length ? 'blocked' : 'unknown';
  const sourcePlan = governed ? request.planContext?.approved_plan_path ?? null : null;
  const sourceSpec = governed ? request.planContext?.approved_spec_path ?? null : null;
  const context = {
    schema_version: 2,
    source: 'sdcorejs-test',
    change: {
      change_ref: 'fixture-change',
      source_spec: sourceSpec,
      source_plan: sourcePlan,
      associated_HEAD_or_diff: head,
    },
    classification: {
      test_action: request.action,
      ...(standalone && !blockers.length ? { evidence_scope: 'local-run' } : {}),
      stack_profile: stackProfile,
      repository_kind: repositoryKind,
    },
    scope: {
      owner,
      ...(request.ownerRepositoryId ? {
        owner_repository_id: request.ownerRepositoryId,
        execution_host_repository_id: request.executionHostRepositoryId ?? request.ownerRepositoryId,
      } : {}),
      target_paths: request.targetModules ?? [],
      test_levels: request.level ? [request.level] : [],
      requirement_refs: [],
      exclusions: [],
    },
    runner: {
      runner_name: runnerName,
      package_manager: Object.keys(pkg).length ? packageManager : 'not-applicable',
      config_paths: [],
      command_sources: commandSource ? [commandSource] : [],
      refs_loaded: refs.loaded,
      assumptions: [],
    },
    environment: {
      environment_id: environmentId,
      class: environmentId,
      base_url_source: catalog?.environments?.[environmentId]?.baseUrlEnv ?? null,
      write_policy: writePolicy,
      external_effects: externalEffects,
      blockers: environmentBlockers,
    },
    auth: {
      required: authRequired,
      discovery_status: !authRequired
        ? 'not-applicable'
        : authBlockers.length ? 'blocked' : 'resolved',
      login_mode: manualAuth ? 'manual-real-ui' : authRequired ? 'real-ui' : 'not-applicable',
      persona_ids: personaState.personaIds,
      credential_sources: personaState.credentialSources,
      storage_states: personaState.storageStates,
      blockers: authBlockers,
    },
    data: {
      strategy: dataStrategy,
      records_owned_by_run: [],
      ownership_filter: dataOwnership?.ownershipFilter ?? null,
      cleanup_required: stateChanging,
    },
    execution: {
      working_directory: cwd,
      commands_planned: executionCommands,
      commands_run: [],
      commands_skipped: blockers.length ? executionCommands : [],
      write_paths_planned: [],
      local_artifact_paths: [],
    },
    ...(mapCheck?.valid ? { validation_map: validationMap } : {}),
    coverage_matrix: mapCheck?.valid ? projectCoverageMatrix(validationMap) : [],
    redaction_applied: true,
  };

  const status = {
    planning: suppliedOnly ? 'not-applicable' : 'planned',
    authoring: writing ? 'not-written' : 'not-requested',
    executability: blockers.length ? 'blocked' : commandRequired ? 'ready' : 'not-applicable',
    execution: 'not-run',
    result,
    evidence: 'absent',
    documentation: request.action === 'ui-evidence-capture'
      ? blockers.length ? 'blocked' : capture.uiCaptureContext ? 'verified' : 'pending'
      : 'not-requested',
    blockers,
  };
  return {
    test_context: context,
    test_status: status,
    test_evidence: {
      schema_version: 2,
      source: 'sdcorejs-test',
      change_ref: 'fixture-change',
      associated_HEAD_or_diff: head,
      status: { ...status },
      runs: [],
      cases: [],
      captures: capture.uiCaptureContext ? [capture.uiCaptureContext] : [],
      data_lifecycle: {
        setup_status: 'not-run',
        cleanup_status: 'not-run',
        residual_data_risk: stateChanging ? 'unknown' : 'none',
      },
      commands_skipped: blockers.length ? executionCommands : [],
      blockers,
      residual_risks: [],
      redactions_applied: true,
    },
    artifact_context: {
      schema_version: 1,
      change_ref: 'fixture-change',
      source_spec: sourceSpec,
      source_plan: sourcePlan,
      required_with_change: capture.requiredWithChange,
      shared_owned: [],
      conditional: [],
      local_only: capture.localOnly,
      unrelated_observed: [],
    },
    ownership: {
      shared_config_writers: repositoryKind === 'monorepo' ? 1 : 0,
      auth_setup_writers: request.personas?.length ? 1 : 0,
      shared_artifact_writers: request.parallel ? 1 : 0,
      worker_prohibited_paths: request.parallel ? ['playwright.config.ts'] : [],
    },
    ui_capture_context: capture.uiCaptureContext,
    legacy_evidence: request.legacyEvidence
      ? { readable: true, fresh: false, source_schema_version: 1 }
      : null,
  };
}
