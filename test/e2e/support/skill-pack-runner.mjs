import { readdir, readFile, realpath } from 'node:fs/promises';
import { reviewSources } from '../../../authoring/evals/review-behavior/evidence-contract.mjs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { fileURLToPath } from 'node:url';
import { rewritePackageRefs } from '../../../_refs/harness/skill-resource-paths.mjs';
import { assessReadOnlyOpportunity } from '../../../_refs/orchestration/parallel-protocol.mjs';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'any',
  'as',
  'at',
  'for',
  'from',
  'in',
  'into',
  'is',
  'it',
  'of',
  'on',
  'or',
  'the',
  'this',
  'to',
  'with'
]);

const LOCALIZED_ALIASES = new Map([
  ['them', ['add', 'create']],
  ['tao', ['create']],
  ['chay', ['run']],
  ['nop', ['submit']],
  ['sua', ['fix', 'repair', 'resolve']],
  ['loi', ['issue', 'issues', 'finding', 'findings', 'error']],
  ['xay', ['build', 'create']],
  ['dung', ['build', 'create']],
  ['thiet', ['design', 'wireframe', 'mockup']],
  ['ke', ['design', 'wireframe', 'mockup']],
  ['man', ['screen', 'ui']],
  ['hinh', ['screen', 'ui']],
  ['giao', ['ui', 'interface']],
  ['dien', ['ui', 'interface']],
  ['nut', ['button', 'action']],
  ['don', ['order']],
  ['hang', ['order']],
  ['giua', ['between', 'compare']],
  ['drawer', ['drawer', 'side-drawer']],
  ['full', ['full', 'page']],
  ['page', ['page']],
  ['detail', ['detail']],
  ['approve', ['approve', 'approval', 'workflow']],
  ['scaffold', ['scaffold', 'bootstrap', 'init']],
  ['backend', ['backend', 'nestjs']],
  ['viet', ['write']],
  ['ghi', ['write']],
  ['thay', ['changes']],
  ['doi', ['changes']],
  ['mem', ['software', 'app', 'system']],
  ['quan', ['manage', 'management']],
  ['ly', ['manage', 'management']],
  ['lop', ['class', 'classroom']],
  ['hoc', ['school', 'classroom']],
  ['png', ['png', 'preview', 'mockup']],
  ['wireframe', ['wireframe', 'design']],
  ['mockup', ['mockup', 'design']],
  ['kiem', ['check', 'review']],
  ['tra', ['check', 'review']],
  ['dieu', ['investigate']],
  ['tim', ['find', 'root-cause']],
  ['nguyen', ['cause', 'root-cause']],
  ['nhan', ['cause', 'root-cause']],
  ['goc', ['root-cause']],
  ['bao', ['security']],
  ['mat', ['security']],
  ['yeu', ['requirement']],
  ['cau', ['requirement']],
  ['day', ['complete']],
  ['du', ['complete']],
  ['sap', ['upcoming', 'next']],
  ['toi', ['upcoming', 'next']],
  ['vua', ['previous']],
  ['roi', ['previous']],
  ['kien', ['architecture']],
  ['truc', ['architecture']],
  ['huong', ['guide', 'setup']],
  ['dan', ['guide', 'setup']],
  ['lan', ['previous']],
  ['truoc', ['previous', 'resume', 'recover']],
  ['context', ['context', 'resume', 'recover']],
  ['setup', ['setup', 'env', 'environment']],
  ['local', ['local', 'setup', 'env']],
  ['lap', ['plan']],
  ['trien', ['implement']],
  ['khai', ['implement']],
  ['thuc', ['execute', 'run']],
  ['thi', ['execute', 'run']],
  ['hoach', ['plan']],
  ['chia', ['split']],
  ['nhieu', ['multiple']],
  ['song', ['parallel']],
  ['chot', ['confirmed']],
  ['duyet', ['approved']]
]);

const SKILL_HINTS = [
  { skill: 'sdcorejs-brainstorming', words: ['brainstorm', 'brainstorming', 'requirements', 'clarify', 'unsure', 'deciding', 'between', 'compare', 'should'] },
  { skill: 'sdcorejs-ai-agent', words: ['ai-agent', 'agentic', 'responses', 'assistant', 'capability-profile', 'engine-profile'] },
  { skill: 'sdcorejs-angular', words: ['angular', 'portal', 'screen', 'screens', 'list', 'detail', 'form', 'approve', 'approval', 'bulk', 'export', 'action', 'drawer'] },
  { skill: 'sdcorejs-nestjs', words: ['nestjs', 'backend', 'module', 'entity', 'crud', 'endpoint', 'scaffold'] },
  { skill: 'sdcorejs-nextjs', words: ['nextjs', 'website', 'landing', 'seo', 'sitemap', 'og', 'contact'] },
  { skill: 'sdcorejs-product', words: ['product', 'po', 'story', 'stories', 'acceptance', 'criteria', 'requirement', 'requirements', 'traceability', 'uat', 'ledger', 'gap', 'implementation', 'implement', 'complete'] },
  { skill: 'sdcorejs-design', words: ['design', 'ui', 'ux', 'screen', 'wireframe', 'mockup', 'png', 'preview', 'handoff', 'flow', 'flows', 'story', 'stories'] },
  { skill: 'sdcorejs-documentation', words: ['documentation', 'docs', 'doc', 'document', 'code-documentation', 'docstring', 'doc-comment', 'comment', 'comments', 'jsdoc', 'tsdoc', 'api', 'function', 'functions', 'class', 'classes', 'guide', 'user-guide', 'end-user', 'manual', 'technical', 'taskid', 'ticket', 'issue', 'record', 'save', 'convert', 'standardize', 'rewrite', 'improve', 'structure'] },
  { skill: 'sdcorejs-simplify', words: ['simplify', 'simplification', 'refine', 'refinement', 'clean-up', 'cleanup', 'clarity', 'maintainability', 'current-diff', 'behavior-preserving'] },
  { skill: 'sdcorejs-cleanup', words: ['cleanup', 'quarantine', 'deduplicate', 'unused', 'temp', 'scratch', 'cache', 'previews', 'superseded'] },
  { skill: 'sdcorejs-explore', words: ['explore', 'summary', 'overview', 'project', 'codebase', 'repo', 'system', 'map', 'architecture', 'trace', 'flow', 'setup', 'env', 'environment', 'resume', 'recover', 'context', 'persona', 'memory', 'memories', 'remember', 'harvest'] },
  { skill: 'sdcorejs-review', words: ['review', 'audit', 'security', 'performance', 'accessibility', 'a11y', 'architecture', 'scored', 'full', 'comprehensive'] },
  { skill: 'sdcorejs-ship', words: ['verify', 'acceptance', 'criteria', 'final', 'gate', 'branch', 'ready', 'ship', 'push', 'release', 'tag', 'merge', 'dependency', 'dependencies', 'package', 'outdated', 'audit', 'bump'] },
  { skill: 'sdcorejs-git', words: ['commit', 'changes', 'save', 'worktree', 'pr', 'pull', 'request', 'changelog', 'notes'] },
  { skill: 'sdcorejs-repair-loop', words: ['fix', 'apply', 'repair', 'resolve', 'finding', 'findings', 'review', 'issues', 'issue', 'critical', 'failed', 'failures', 'verify-before-done'] },
  { skill: 'sdcorejs-debug', words: ['debug', 'root-cause', 'bug', 'repro', 'failing', 'failure', 'failed', 'fail', 'error', 'wrong', 'flaky', 'ci-only', 'prod-only', 'runtime', 'stack', 'trace', 'investigate', 'resolve', 'slow', 'broken', 'throws'] }
];

function hasContentIntent(prompt) {
  const text = normalizePromptText(prompt);
  const channel = /\b(facebook|tiktok|instagram|linkedin|youtube|social)\b/u.test(text);
  // Classify the requested output, not technical vocabulary in its topic/source.
  const destination = /\brepurpose\b/u.test(text) ? text.split(/\binto\b/u).at(-1) : text;
  const request = destination.split(/\b(?:about|explaining|covering|discussing|why|how|on|for|ve)\b/u, 1)[0];
  const editorial = /\b(caption|post|posts|editorial|repurpose|storyboard|video script|marketing video|content strategy)\b/u.exec(request);
  const software = /\b(?:prd|acceptance criteria|api documentation|api docs|tests|code|components?|endpoints?|functions?|modules?)\b/u.exec(request);
  const action = /\b(?:implement|debug|refactor)\b/u.exec(request);
  const softwareAction = (action && action.index < (editorial?.index ?? Infinity)) ||
    (/\b(?:build|create|generate|develop|implement|fix)\b/u.test(request) && software !== null);
  const softwareOutput = (software && software.index < (editorial?.index ?? Infinity)) ||
    /\b(?:post (?:endpoint|route)|(?:post|caption|video script) (?:(?:preview|generator|editing) )?(?:editor|scheduler|component|generator))\b/u.test(request);
  return !softwareAction && !softwareOutput &&
    ((channel && editorial !== null) || /\b(personal brand|brand voice|content strategy)\b/u.test(request));
}

const PRIORITY_RULES = [
  { skill: 'sdcorejs-content', when: ({prompt}) => hasContentIntent(prompt) },
  {
    // Task-breakdown mode: new role tasks or tickets from PRDs, stories, a sprint
    // or a board. Recording the requirement of one existing TASKID stays with
    // documentation.
    skill: 'sdcorejs-product',
    when: ({ prompt, tokens }) =>
      hasAny(tokens, ['task', 'tasks', 'ticket', 'tickets']) &&
      hasAny(tokens, ['prd', 'prds', 'story', 'stories', 'us', 'sprint', 'board', 'backlog']) &&
      (/\bbreak(?:s|ing)?\s+down\b/u.test(prompt) || /\b(?:tach|ra\s+soat)\b/u.test(prompt) ||
        hasAny(tokens, ['create', 'tao', 'review'])) &&
      !/\brecord\b/u.test(prompt)
  },
  {
    skill: null,
    when: ({ prompt, tokens }) =>
      /^what is the difference\b/u.test(prompt) &&
      hasAny(tokens, ['drawer', 'dialog', 'sidebar', 'table', 'card']) &&
      !hasAny(tokens, ['implement', 'build', 'create', 'fix', 'review', 'audit'])
  },
  {
    skill: null,
    when: ({ prompt, tokens }) =>
      /\b(fix|correct)\b/.test(prompt) &&
      /\b(typo|spelling)\b/.test(prompt) &&
      !hasAny(tokens, ['debug', 'test', 'tests', 'failing', 'failure'])
  },
  {
    // A concrete site question can mention tests, local checks or agreement
    // between outputs without asking for test work or a technology choice.
    skill: 'sdcorejs-nextjs',
    when: ({ prompt, tokens }) => hasNextJsGuidanceIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens, formIntent, engineIntent }) =>
      formIntent === 'choice' ||
      /\bphan\s+van\b/.test(prompt) ||
      (/\bnot\s+sure\b/.test(prompt) && !formIntent && !engineIntent) ||
      /\bchua\s+ro\b/.test(prompt) ||
      /\bplan(n?ing)?\b.*\b(migrat(e|ing|ion)|adopt(ing)?|install)\b/.test(prompt) ||
      (
        hasAny(tokens, ['brainstorm', 'unsure', 'deciding', 'between', 'compare', 'should', 'clarify']) &&
        !formIntent && !engineIntent &&
        !hasDirectTestWorkIntent(prompt, tokens) &&
        !hasArchitectureDesignIntent(prompt, tokens)
      )
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) =>
      hasUnresolvedStandaloneAuthIntent(prompt, tokens) ||
      hasUnsupportedChatGptAppBuildIntent(prompt, tokens) ||
      hasUnderSpecifiedApplicationBuildIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-cleanup',
    when: ({ prompt, tokens }) => hasDirectCleanupIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) => hasUnapprovedParallelWriteIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-repair-loop',
    when: ({ prompt, tokens }) => hasRepairLoopIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-parallel-dispatch',
    when: ({ prompt, tokens }) =>
      !declinesParallel(prompt) &&
      hasAny(tokens, ['parallel']) &&
      hasAny(tokens, ['review', 'audit']) &&
      (/\bread[- ]only\b/.test(prompt) || !hasAny(tokens, ['fix', 'repair', 'implement', 'write', 'edit']))
  },
  {
    skill: 'sdcorejs-review',
    when: ({ prompt, tokens }) => hasReviewIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-angular',
    when: ({ prompt, tokens }) =>
      /\bstatic\b.*\b(copy|style)\b|\b(copy|style)[- ]only\b/u.test(prompt) &&
      hasAny(tokens, ['angular', 'portal', 'page', 'screen'])
  },
  {
    skill: 'sdcorejs-architecture',
    when: ({ prompt, tokens }) => hasArchitectureDesignIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) =>
      hasAny(tokens, ['architecture']) &&
      hasAny(tokens, ['design', 'define', 'choose', 'compare', 'should']) &&
      !hasAny(tokens, ['approved', 'confirmed', 'spec']) &&
      !hasAny(tokens, ['map', 'review', 'audit', 'simplify'])
  },
  {
    skill: 'sdcorejs-spec',
    when: ({ prompt, tokens }) =>
      (tokens.has('spec') || /^(?:write|create)\s+(?:(?:a|the)\s+)?specification\b/.test(prompt)) &&
      (
        hasAny(tokens, ['confirmed', 'approved', 'requirements', 'requirement', 'revise', 'revision', 'changed', 'change', 'write', 'create']) ||
        /\b(chot|approve|approved)\b/.test(prompt)
      ) &&
      !hasAny(tokens, ['plan', 'execute', 'run', 'parallel', 'split']) &&
      !hasArchitectureBypassIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-plan',
    when: ({ prompt, tokens }) =>
      tokens.has('plan') &&
      hasAny(tokens, ['spec', 'approved', 'approve', 'revision', 'implementation', 'implement', 'update']) &&
      (
        !hasAny(tokens, ['execute', 'run', 'continue', 'resume', 'implement', 'generate', 'parallel', 'split', 'agent', 'agents']) ||
        /\blap\s+(?:ke\s+hoach|plan)\b/.test(prompt)
      )
  },
  {
    skill: 'sdcorejs-subagent-driven-development',
    when: ({ prompt, tokens }) =>
      (
        tokens.has('split') ||
        hasAny(tokens, ['subagent', 'subagents', 'delegate', 'delegated', 'fleet']) ||
        /\bfresh\s+(?:sub)?agents?\b/.test(prompt) ||
        (tokens.has('parallel') && hasAny(tokens, ['agent', 'agents', 'multiple'])) ||
        (/\bsong\s+song\b/.test(prompt) && hasAny(tokens, ['split', 'agent', 'agents', 'multiple']))
      ) &&
      hasAny(tokens, ['plan', 'approved', 'approve'])
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) => hasUnderSpecifiedAiAgentIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-ai-agent',
    when: ({ prompt, tokens }) => hasConfirmedAiAgentImplementationIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-execute-plan',
    when: ({ prompt, tokens }) =>
      hasAny(tokens, ['approved', 'approve', 'plan', 'snapshot']) &&
      hasAny(tokens, ['execute', 'run', 'continue', 'resume', 'implement', 'generate']) &&
      !hasAny(tokens, ['test', 'tests', 'review'])
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) => hasBroadSimplifyPlanningIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-simplify',
    when: ({ prompt, tokens }) => hasDirectSimplifyIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) =>
      hasSimplifyIntent(prompt, tokens) &&
      !hasCompetingSimplifyOwnerIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-test',
    when: ({ prompt, tokens }) =>
      hasFailingOutputTriageIntent(prompt, tokens) ||
      (
        hasDirectTestWorkIntent(prompt, tokens) &&
        !hasProductCoverageIntent(prompt, tokens) &&
        !hasDiagnosticRequest(prompt) &&
        !hasAny(tokens, ['debug', 'root-cause', 'fix', 'repair', 'resolve']) &&
        !hasDocumentationIntent(prompt, tokens)
      )
  },
  {
    skill: 'sdcorejs-product',
    when: ({ prompt, tokens }) =>
      hasProductIntent(prompt, tokens) &&
      (!hasDirectTestWorkIntent(prompt, tokens) || hasProductCoverageIntent(prompt, tokens)) &&
      !hasAny(tokens, ['angular', 'portal', 'screen', 'screens', 'ui', 'wireframe', 'mockup', 'design'])
  },
  {
    skill: 'sdcorejs-debug',
    when: ({ prompt, tokens, engineIntent }) =>
      (
        engineIntent === 'diagnose' ||
        hasDiagnosticRequest(prompt) ||
        hasAny(tokens, ['debug', 'root-cause', 'repro', 'failing', 'failure', 'failed', 'fail', 'error', 'wrong', 'bug', 'flaky', 'investigate', 'resolve', 'broken', 'throws']) ||
        /\bfix\b.*\bbug\b/.test(prompt) ||
        /\bstack\b.*\btrace\b/.test(prompt) ||
        /\bci-only\b|\bprod-only\b/.test(prompt) ||
        /\bruntime\b.*\berror\b/.test(prompt) ||
        (tokens.has('slow') && hasAny(tokens, ['debug', 'why', 'investigate', 'regression']))
      ) &&
      !hasFailingOutputTriageIntent(prompt, tokens) &&
      !hasShipVerificationIntent(prompt, tokens) &&
      !hasReviewIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-design',
    when: ({ prompt, tokens }) =>
      (hasAny(tokens, ['design', 'ui', 'ux', 'wireframe', 'mockup', 'png', 'preview', 'handoff']) ||
        (hasAny(tokens, ['flow', 'flows']) && hasAny(tokens, ['screen', 'screens', 'user', 'journey']))) &&
      !hasDocumentationIntent(prompt, tokens) &&
      !hasAny(tokens, ['implement', 'code', 'architecture', 'codebase', 'repo', 'map', 'trace']) &&
      (!hasAny(tokens, ['angular', 'portal']) || hasAny(tokens, ['design', 'wireframe', 'mockup', 'handoff']))
  },
  {
    skill: 'sdcorejs-angular',
    when: ({ prompt, tokens }) => hasAngularTableAdviceIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-test',
    when: ({ prompt, tokens }) =>
      (hasTestIntent(tokens) || /\btest[- ]only\b/u.test(prompt)) &&
      (!hasProductIntent(prompt, tokens) || (hasDirectTestWorkIntent(prompt, tokens) && !hasProductCoverageIntent(prompt, tokens))) &&
      !hasAny(tokens, ['debug', 'root-cause', 'failing', 'failure']) &&
      !hasAny(tokens, ['docs', 'doc', 'documentation', 'guide', 'user-guide', 'manual', 'screenshot'])
  },
  {
    skill: 'sdcorejs-explore',
    when: ({ prompt, tokens, formIntent, engineIntent }) =>
      !formIntent && !engineIntent &&
      (
        hasAny(tokens, ['summary', 'overview', 'explore', 'codebase', 'repo', 'architecture', 'env', 'environment', 'resume', 'recover', 'context', 'persona', 'memory', 'memories', 'remember']) ||
        /\b(set\s+up|setup)\b.*\b(project|repo|codebase|local|locally|environment|env)\b/.test(prompt) ||
        /\b(project|repo|codebase|local|locally|environment|env)\b.*\b(set\s+up|setup)\b/.test(prompt) ||
        /\bharvest\b.*\b(guide|documentation|docs|doc|gap|gaps|module)\b/.test(prompt) ||
        /\b(read|refresh|update)\b.*\b(project|repo|codebase)?\s*summary\b/.test(prompt) ||
        /\b(map|trace)\b.*\b(architecture|flow|codebase|repo|project)\b/.test(prompt) ||
        /\b(plain|technical)\b.*\b(explanation|persona|mode)\b/.test(prompt)
      ) &&
      !hasDependencyDeliveryIntent(prompt, tokens) &&
      !hasGitArtifactIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) =>
      /^(improve|change|implement)\b/.test(prompt) && tokens.has('scope') && tokens.has('unclear') &&
      !hasDirectTestWorkIntent(prompt, tokens) && !hasGitArtifactIntent(prompt, tokens) &&
      !hasDependencyDeliveryIntent(prompt, tokens) && !hasShipVerificationIntent(prompt, tokens) &&
      !hasDocumentationIntent(prompt, new Set([...tokens].filter(word => word !== 'improve')))
  },
  {
    skill: 'sdcorejs-documentation',
    when: ({ prompt, tokens }) =>
      hasDocumentationIntent(prompt, tokens) &&
      !hasGitArtifactIntent(prompt, tokens) &&
      !hasAny(tokens, ['prd', 'story', 'stories', 'acceptance', 'criteria', 'uat', 'traceability']) &&
      !hasAny(tokens, ['execute', 'approved'])
  },
  {
    skill: 'sdcorejs-explore',
    when: ({ prompt, tokens, formIntent, engineIntent }) =>
      !formIntent && !engineIntent &&
      (hasAny(tokens, ['explore', 'overview', 'codebase', 'repo', 'architecture', 'env', 'environment', 'resume', 'recover']) ||
        /\bsummarize\b.*\b(project|repo|codebase)\b/.test(prompt) ||
        /\bmap\b.*\b(architecture|flow|codebase)\b/.test(prompt)) &&
      !hasDependencyDeliveryIntent(prompt, tokens) &&
      !hasAny(tokens, ['docs', 'doc', 'documentation'])
  },
  {
    skill: 'sdcorejs-ship',
    when: ({ prompt, tokens }) =>
      hasDependencyDeliveryIntent(prompt, tokens) ||
      hasShipVerificationIntent(prompt, tokens) ||
      (
        !hasGitArtifactIntent(prompt, tokens) &&
        hasAny(tokens, ['ship', 'push', 'merge', 'release', 'tag'])
      ) ||
      /\bready\b.*\b(branch|merge|ship)\b/.test(prompt) ||
      /\bupdate\b.*\b(dependencies|packages)\b/.test(prompt)
  },
  {
    skill: 'sdcorejs-git',
    when: ({ prompt, tokens }) => hasGitArtifactIntent(prompt, tokens)
  },
  {
    skill: 'sdcorejs-brainstorming',
    when: ({ prompt, tokens }) =>
      /\b(build|create|make)\b.*\b(component)\b/.test(prompt) &&
      !hasAny(tokens, ['angular', 'portal', 'screen', 'screens', 'page'])
  },
  {
    skill: 'sdcorejs-angular',
    when: ({ tokens }) =>
      hasAny(tokens, ['angular', 'portal', 'screen', 'screens', 'list', 'detail', 'form', 'approval', 'bulk', 'export', 'drawer']) ||
      (hasAny(tokens, ['approve', 'approval', 'action', 'button']) && hasAny(tokens, ['order', 'purchase', 'submit', 'reject', 'bulk']))
  },
  {
    skill: 'sdcorejs-nestjs',
    when: ({ tokens }) =>
      hasAny(tokens, ['nestjs', 'backend', 'endpoint']) ||
      (hasAny(tokens, ['module', 'entity', 'crud', 'scaffold']) && !hasAny(tokens, ['screen', 'screens', 'portal', 'angular']))
  },
  {
    skill: 'sdcorejs-nextjs',
    when: ({ prompt, tokens }) => /\bnext\.js\b/.test(prompt) || hasAny(tokens, ['nextjs', 'website', 'landing', 'seo', 'sitemap', 'og'])
  }
];

export async function loadSkillPack(rootUrlOrPath) {
  const root = toPath(rootUrlOrPath);
  const [sourceSkills, claudeMirrorSkills, pluginMirrorSkills, codexMirrorSkills, referenceDocs, codexReferenceDocs] = await Promise.all([
    readSourceSkills(path.join(root, 'skills')),
    readMirrorSkills(path.join(root, '.claude', 'skills')),
    readMirrorSkills(path.join(root, 'plugin', 'skills')),
    readMirrorSkills(path.join(root, 'codex', 'skills')),
    listMarkdownFiles(path.join(root, '_refs')),
    listMarkdownFiles(path.join(root, 'codex', 'skills', '_refs'))
  ]);

  const diagnostics = [];
  diagnostics.push(...diagnoseSkills(sourceSkills, 'source'));
  diagnostics.push(...diagnoseMirror(sourceSkills, claudeMirrorSkills, '.claude/skills'));
  diagnostics.push(...diagnoseMirror(sourceSkills, pluginMirrorSkills, 'plugin/skills'));
  diagnostics.push(...diagnoseMirror(sourceSkills, codexMirrorSkills, 'codex/skills'));
  diagnostics.push(...diagnoseCodexMirror(codexMirrorSkills));

  return {
    root,
    sourceSkills,
    claudeMirrorSkills,
    pluginMirrorSkills,
    codexMirrorSkills,
    referenceDocs,
    codexReferenceDocs,
    diagnostics
  };
}

export function runPromptEval(pack, cases) {
  return cases.map((item) => {
    const actualSkill = dispatchPrompt(pack, item.prompt)?.name ?? null;
    return {
      id: item.id,
      prompt: item.prompt,
      expectedSkill: item.expectedSkill,
      actualSkill,
      pass: actualSkill === item.expectedSkill
    };
  });
}

// Offline routing and contract evaluation. Semantic inputs are evaluator facts,
// not NLP predictions or evidence of real worker dispatch.
export function runParallelOpportunityEval(pack, cases) {
  return cases.map(item => {
    const skill = dispatchPrompt(pack, item.prompt);
    const input = { ...item.opportunity_input, owner_skill: skill?.name };
    const opportunity = skill?.text.includes('assessReadOnlyOpportunity')
      ? assessReadOnlyOpportunity(input)
      : { decision: 'continue-in-owner', reason: 'owner has no opportunity hook', dispatch_authorized: false };
    return { id: item.id, actualSkill: skill?.name ?? null, opportunity };
  });
}

export function dispatchPrompt(pack, prompt) {
  const promptTokens = tokenizeWithAliases(prompt);
  const priorityMatch = matchPriorityRule(pack, prompt, promptTokens);
  if (priorityMatch !== undefined) return priorityMatch;

  const scored = pack.sourceSkills
    .map((skill) => ({
      skill,
      score:
        (
          skill.name === 'sdcorejs-ai-agent'
          && !hasConfirmedAiAgentImplementationIntent(prompt.toLowerCase(), promptTokens)
        ) ||
        (
          skill.name === 'sdcorejs-content' && !hasContentIntent(prompt)
        ) ||
        (
          skill.name === 'sdcorejs-cleanup'
          && !hasDirectCleanupIntent(prompt.toLowerCase(), promptTokens)
        ) ||
        (
          skill.name === 'sdcorejs-simplify'
          && !hasDirectSimplifyIntent(prompt.toLowerCase(), promptTokens)
        ) ||
        (
          skill.name === 'sdcorejs-architecture'
          && !hasArchitectureDesignIntent(prompt.toLowerCase(), promptTokens)
        )
          ? 0
          : scoreSkill(skill, promptTokens)
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.skill.name.localeCompare(b.skill.name));

  return scored[0]?.skill ?? null;
}

function matchPriorityRule(pack, prompt, tokens) {
  const normalizedPrompt = prompt.toLowerCase();
  const explicitName = normalizedPrompt.match(/\bsdcorejs-[a-z0-9-]+\b/)?.[0];
  if (explicitName) {
    if (explicitName === 'sdcorejs-review' && hasRepairLoopIntent(normalizedPrompt, tokens)) {
      const repairSkill = findSkill(pack, 'sdcorejs-repair-loop');
      if (repairSkill) return repairSkill;
    }

    const explicitSkill = findSkill(pack, explicitName);
    if (explicitSkill) return explicitSkill;
  }

  // Resolve the subject of ambiguous words like "between", "check" and "should" once.
  const context = {
    prompt: normalizedPrompt, tokens,
    formIntent: angularFormIntent(normalizedPrompt, tokens),
    engineIntent: nodeEngineIntent(normalizedPrompt)
  };
  for (const rule of PRIORITY_RULES) {
    if (!rule.when(context)) continue;
    if (rule.skill === null) return null;
    const skill = findSkill(pack, rule.skill);
    if (skill) return skill;
  }

  return undefined;
}

async function readSourceSkills(root) {
  const files = (await listMarkdownFiles(root)).filter((file) => !path.basename(file).startsWith('_'));
  const skills = await Promise.all(files.map(readSkillFile));
  return skills;
}

async function readMirrorSkills(root) {
  const files = await listMarkdownFiles(root);
  const skillFiles = files.filter((file) => path.basename(file) === 'SKILL.md');
  const skills = await Promise.all(skillFiles.map(readSkillFile));
  return skills.filter((skill) => skill.name);
}

async function readSkillFile(file) {
  const text = await readFile(file, 'utf8');
  const frontmatter = parseFrontmatter(text);
  return {
    path: file,
    name: frontmatter.name ?? '',
    description: frontmatter.description ?? '',
    frontmatterKeys: frontmatter.__keys ?? [],
    frontmatterErrors: frontmatter.__errors ?? [],
    text
  };
}

function parseFrontmatter(text) {
  const normalized = text.replace(/^\uFEFF/, '');
  if (!normalized.startsWith('---')) return { __errors: ["missing opening '---' frontmatter delimiter"] };

  const end = normalized.indexOf('\n---', 3);
  if (end === -1) return { __errors: ["missing closing '---' frontmatter delimiter"] };

  try {
    const fields = parseYaml(normalized.slice(3, end));
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
      return { __errors: ['frontmatter must be a mapping'] };
    }
    const errors = [];
    for (const [key, value] of Object.entries(fields)) {
      if (key === 'metadata') {
        if (!value || typeof value !== 'object' || Array.isArray(value) ||
            Object.values(value).some(item => typeof item !== 'string')) errors.push('metadata must map names to strings');
      } else if (typeof value !== 'string') errors.push(`frontmatter field ${key} must be a string`);
    }
    return { ...fields, __keys: Object.keys(fields), __errors: errors };
  } catch (error) {
    return { __errors: [error.message] };
  }
}

async function listMarkdownFiles(root) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(root, entry.name);
      if (entry.isDirectory()) return listMarkdownFiles(entryPath);
      return entry.isFile() && entry.name.endsWith('.md') ? [entryPath] : [];
    })
  );
  return nested.flat().sort();
}

function diagnoseSkills(skills, label) {
  const diagnostics = [];
  const seen = new Map();
  const allowedSourceKeys = new Set(['name', 'description', 'required-actions']);
  for (const skill of skills) {
    for (const error of skill.frontmatterErrors) diagnostics.push(`${label}:${skill.path}: ${error}`);
    for (const key of skill.frontmatterKeys) {
      if (!allowedSourceKeys.has(key)) diagnostics.push(`${label}:${skill.path}: unsupported frontmatter key ${key}`);
    }
    if (!skill.name) diagnostics.push(`${label}:${skill.path}: missing name`);
    if (!skill.description) diagnostics.push(`${label}:${skill.path}: missing description`);
    if (skill.name && !/^sdcorejs-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.name)) {
      diagnostics.push(`${label}:${skill.path}: non-sdcorejs kebab name ${skill.name}`);
    }
    if (seen.has(skill.name)) diagnostics.push(`${label}:${skill.path}: duplicate name ${skill.name}`);
    if (skill.name) seen.set(skill.name, skill.path);
  }
  return diagnostics;
}

function diagnoseMirror(sourceSkills, mirrorSkills, label) {
  const sourceNames = new Set(sourceSkills.map((skill) => skill.name));
  const mirrorNames = new Set(mirrorSkills.map((skill) => skill.name));
  const diagnostics = [];

  for (const name of sourceNames) {
    if (!mirrorNames.has(name)) diagnostics.push(`${label}: missing ${name}`);
  }
  for (const name of mirrorNames) {
    if (!sourceNames.has(name)) diagnostics.push(`${label}: extra ${name}`);
  }
  return diagnostics;
}

function diagnoseCodexMirror(skills) {
  const diagnostics = [];
  for (const skill of skills) {
    for (const error of skill.frontmatterErrors) diagnostics.push(`codex/skills:${skill.path}: ${error}`);
    const extraKeys = skill.frontmatterKeys.filter((key) => !['name', 'description', 'metadata'].includes(key));
    if (extraKeys.length > 0) diagnostics.push(`codex/skills:${skill.path}: unsupported frontmatter keys ${extraKeys.join(',')}`);
    if (rewritePackageRefs(skill.text, '../') !== skill.text) {
      diagnostics.push(`codex/skills:${skill.path}: incorrect _refs path for a package resource or repository scope`);
    }
  }
  return diagnostics;
}

function scoreSkill(skill, promptTokens) {
  const searchable = tokenize(`${skill.name} ${skill.description}`);
  let score = 0;
  for (const token of promptTokens) {
    if (searchable.has(token)) score += 1;
  }

  for (const hint of SKILL_HINTS) {
    if (hint.skill !== skill.name) continue;
    for (const word of hint.words) {
      if (promptTokens.has(word)) score += 3;
    }
  }

  return score;
}

function findSkill(pack, name) {
  return pack.sourceSkills.find((skill) => skill.name === name);
}

function hasAny(tokens, words) {
  return words.some((word) => tokens.has(word));
}

function hasUnresolvedStandaloneAuthIntent(prompt, tokens) {
  return (
    hasAny(tokens, ['keycloak', 'authentication', 'authorization', 'login']) &&
    hasAny(tokens, ['add', 'build', 'configure', 'create', 'implement', 'setup']) &&
    !hasAny(tokens, ['angular', 'nestjs', 'nextjs', 'backend', 'frontend', 'portal']) &&
    !hasAny(tokens, ['approved', 'plan', 'spec'])
  );
}

function hasUnsupportedChatGptAppBuildIntent(prompt, tokens) {
  return (
    /\bchatgpt\s+app\b/.test(prompt) &&
    hasAny(tokens, ['build', 'create', 'implement', 'scaffold'])
  );
}

function angularFormIntent(prompt, tokens) {
  if (!tokens.has('angular') || !hasAny(tokens, ['form', 'drawer', 'dialog', 'modal'])) return null;
  if (hasDirectTestWorkIntent(prompt, tokens) || hasDiagnosticRequest(prompt) ||
      hasAny(tokens, ['review', 'document', 'docs', 'explore', 'map', 'trace', 'overview'])) return null;
  // Choosing the UI is open design. Confirming fields on a chosen UI is intake.
  const alternatives = /\b(?:form|drawer|dialog|modal|page|screen|wizard|inline) or (?:\w+ ){0,4}(?:form|drawer|dialog|modal|page|screen|wizard|inline)\b/u;
  const openLayout = /\bwhether\b[^.?!]*\b(?:form|drawer|dialog|modal|page|screen|wizard|inline|layout)\b/u;
  if (alternatives.test(prompt) || openLayout.test(prompt)) return 'choice';
  if (!hasAny(tokens, ['add', 'build', 'create', 'make', 'implement', 'need', 'needs'])) return null;
  if (hasAny(tokens, ['brainstorm', 'between', 'compare', 'deciding'])) return null;
  const uncertain = /\b(?:not sure|unsure|clarify|should|choose)\b/u.test(prompt);
  return !uncertain || hasAny(tokens, ['field', 'fields']) ? 'intake' : null;
}

function hasUnderSpecifiedApplicationBuildIntent(prompt, tokens) {
  if (!hasAny(tokens, ['build', 'create', 'make'])) return false;
  if (!hasAny(tokens, ['app', 'application', 'software', 'system', 'solution'])) return false;
  if (hasAny(tokens, ['approved', 'plan', 'spec'])) return false;
  if (hasAny(tokens, ['debug', 'fix', 'repair', 'review', 'test', 'tests'])) return false;

  const hasAngular = tokens.has('angular');
  const hasNestJs = tokens.has('nestjs');
  const hasNextJs = tokens.has('nextjs');
  const explicitTrackCount = Number(hasAngular) + Number(hasNestJs) + Number(hasNextJs);

  return explicitTrackCount === 0 || explicitTrackCount > 1 || tokens.has('full');
}

function hasTestIntent(tokens) {
  return hasAny(tokens, [
    'test',
    'tests',
    'tested',
    'testing',
    'unit',
    'integration',
    'e2e',
    'playwright',
    'cypress',
    'uat',
    'tdd',
    'coverage'
  ]);
}

function hasAngularTableAdviceIntent(prompt, tokens) {
  if (!tokens.has('angular') || !/\bcore ui\b/.test(prompt) || !hasAny(tokens, ['table', 'grid'])) return false;
  const example = /\b(?:and|with) a (?:regression )?test\b/;
  const [question] = prompt.split(example);
  if (question === prompt || !/\b(?:explain|describe|specify)\b.*\b(?:dto mapping|model boundaries)\b/.test(question)) return false;

  // Only the example assertion is incidental. Preserve any separate test request.
  const remaining = prompt.replace(example, '');
  if (hasTestIntent(tokenizeWithAliases(remaining)) || /\btest[- ]only\b/.test(prompt)) return false;
  if (/\b(?:add|apply|implement|draft|write|run|generate|execute|create)\b/.test(positiveActionText(prompt))) return false;
  if (hasDirectTestWorkIntent(prompt, tokens) || hasGitArtifactIntent(prompt, tokens) ||
      hasAny(tokens, ['review', 'audit', 'explore', 'codebase', 'repo'])) return false;
  // API names the source of the row here, not a documentation deliverable.
  return !hasDocumentationIntent(prompt, new Set([...tokens].filter(word => word !== 'api')));
}

function hasNextJsGuidanceIntent(prompt, tokens) {
  if (!/\bnext\.?js\b/.test(prompt)) return false;
  // Preserve workflow owners when the user asks for action, even on a site.
  if (hasAny(tokens, ['angular', 'nestjs', 'compare', 'choose', 'decide', 'unsure', 'review', 'audit', 'debug', 'broken',
    'wireframe', 'mockup', 'design', 'explore', 'repo', 'codebase', 'resume', 'execute'])) return false;
  const choosing = /\bshould (?:we|i) (?:use|pick|adopt|select|switch)\b/.test(prompt);
  if (choosing && (/\b(?:or|instead|versus|vs)\b/.test(prompt) || !/\b(?:what|which)\b.*\bshould\b/.test(prompt))) return false;
  const actions = positiveActionText(prompt).replace(/\b(?:do not|don't|never) create\b/g, '');
  if (/\b(?:fix|repair|apply|write|add|create|generate|run|implement|implementation plan)\b/.test(actions)) return false;
  // A separate command can follow a question. Distinguish it from a verb
  // describing what the feature does, such as links continuing to appear.
  const commands = [...actions.matchAll(/(?:^|[,.!?]\s*|\b(?:and|then|please|you)\s+)(continue|resolve)\b/g)];
  for (const [, verb] of commands) {
    if (verb === 'continue' && hasAny(tokens, ['plan', 'snapshot', 'approved'])) return false;
    if (verb === 'resolve' && hasRepairLoopIntent(prompt, tokens)) return false;
  }
  if (hasGitArtifactIntent(prompt, tokens) || hasDocumentationIntent(prompt, tokens) ||
      hasArchitectureDesignIntent(prompt, tokens) || hasProductIntent(prompt, tokens) ||
      hasDiagnosticRequest(prompt) || hasFailingOutputTriageIntent(prompt, tokens)) return false;
  // "Expected response for tests" specifies the result, not a test suite.
  const question = prompt.replace(/\bfor (?:regression )?tests\b/g, '');
  if (hasDirectTestWorkIntent(question, tokenizeWithAliases(question)) || /\bhow to test\b/.test(question)) return false;
  if (question !== prompt && /\bexpected (?:http |response )?(?:status|response|behavior|output|results?)\b/.test(prompt)) return true;
  const metadata = /\b(?:metadata|sitemap|json-ld|open graph|social cards?|seo)\b/.test(prompt);
  if (metadata && /\b(?:plan local checks|should\b[^?]*\b(?:appear|include|contain|put in|say|omit)|(?:consistency|parity|agreement) between)\b/.test(prompt)) return true;
  if (/\b(?:social preview checks|contact form rate limit|contact (?:form|(?:post )?route) return)\b/.test(prompt)) return true;
  if (tokens.has('approved') && /\bwhat (?:to|should) (?:ship|wait|defer|include)\b/.test(prompt)) return true;
  return tokens.has('configuration') && /\btest locally\b/.test(prompt) && /\bdescribe\b/.test(prompt);
}

function hasDirectTestWorkIntent(prompt, tokens) {
  if (hasTestWorkExclusion(prompt)) return false;
  return (
    hasAny(tokens, ['tests', 'unit', 'integration', 'e2e', 'playwright', 'cypress', 'tdd']) ||
    (hasAny(tokens, ['run', 'execute']) && hasAny(tokens, ['test', 'tests'])) ||
    /\b(write|add|create)\b.*\btests?\b/.test(prompt) ||
    /\bviet\s+tests?\b/.test(prompt) ||
    (hasAny(tokens, ['test', 'tests']) && hasAny(tokens, ['teardown', 'test-data', 'dataset'])) ||
    /\b(test|testing)\s+(plan|case|cases|coverage)\b/.test(prompt) ||
    /\bcoverage\b.*\b(test|tests|gap|gaps)\b/.test(prompt) ||
    (tokens.has('coverage') && hasAny(tokens, ['audit', 'review', 'gap', 'gaps']) && !hasProductCoverageIntent(prompt, tokens)) ||
    /\bwhat\b.*\bshould\b.*\b(be\s+)?tested\b/.test(prompt) ||
    /\buat\b.*\b(test|case|cases|checklist|scenario|scenarios)\b/.test(prompt)
  );
}

function hasProductCoverageIntent(prompt, tokens) {
  return (
    tokens.has('coverage') &&
    hasProductIntent(prompt, tokens) &&
    (
      hasAny(tokens, ['product', 'po', 'prd', 'requirement', 'requirements', 'acceptance', 'criteria', 'traceability', 'ledger']) ||
      /\b(requirements?|acceptance|criteria|traceability|product)\b.*\bcoverage\b/.test(prompt) ||
      /\bcoverage\b.*\b(requirements?|acceptance|criteria|traceability|product)\b/.test(prompt)
    ) &&
    (
      !hasAny(tokens, ['tests', 'unit', 'integration', 'e2e', 'playwright', 'cypress', 'tdd']) ||
      hasTestWorkExclusion(prompt)
    )
  );
}

function hasTestWorkExclusion(prompt) {
  return /\bwithout\s+(writing|adding|creating|running|changing)\s+tests?\b/.test(prompt);
}

function hasFailingOutputTriageIntent(prompt, tokens) {
  if (hasDiagnosticRequest(prompt)) return false;
  return (
    hasAny(tokens, ['failing', 'failure', 'error']) &&
    hasAny(tokens, ['test', 'tests']) &&
    (
      hasAny(tokens, ['explain', 'triage', 'classify', 'summarize']) ||
      /\bwithout\s+changing\s+files\b/.test(prompt) ||
      /\bread[- ]?only\b/.test(prompt)
    )
  );
}

function hasRepairLoopIntent(prompt, tokens) {
  // A prohibition such as "do not fix" or "chua sua" is not repair intent.
  const actions = positiveActionText(prompt);
  const actionTokens = tokenizeWithAliases(actions);
  return (
    (
      hasAny(actionTokens, ['fix', 'apply', 'repair', 'resolve']) &&
      hasAny(tokens, ['finding', 'findings', 'review', 'issues', 'issue', 'critical', 'failed', 'failures', 'verify-before-done'])
    ) ||
    /\bapply\b.*\breview findings\b/.test(actions) ||
    /\brepair\b.*\bverify-before-done\b/.test(actions)
  );
}

function positiveActionText(prompt) {
  return normalizePromptText(prompt).replace(
    /\b(?:do not|don't|without|never|chua|khong)\s+(?:fix(?:ing)?|repair(?:ing)?|apply(?:ing)?|resolve|sua|edit(?:ing)?|writ(?:e|ing)|implement(?:ing)?)\b/gu,
    '',
  );
}

export function hasUnapprovedParallelWriteIntent(prompt, tokens = tokenizeWithAliases(prompt)) {
  if (!tokens.has('parallel') || declinesParallel(prompt) || hasAny(tokens, ['worktree', 'git'])) return false;
  // Operation names inside a report scope ("review the write path") are not writes.
  if ((hasReviewIntent(prompt, tokens) || hasDiagnosticRequest(prompt) || /\b(?:explore|map|trace)\b/u.test(prompt))
      && !hasRepairLoopIntent(prompt, tokens)) return false;
  const text = positiveActionText(prompt);
  const approved = /\b(?:approved|confirmed)\s+plan\b|\bplan\s+(?:da\s+)?(?:approve|approved|duyet)\b/u.test(text)
    && !/\b(?:no|without|unapproved)\s+(?:an?\s+)?(?:approved\s+)?plan\b/u.test(text);
  const write = /\b(?:implement|build|create|write|edit)\b/u.test(text)
    || (/\b(?:fix|repair|sua)\b/u.test(text) && /\bin parallel\b|\bparallel (?:agents?|workers?)\b|\bsong song\b/u.test(text));
  return write && !approved;
}

function hasDiagnosticRequest(prompt) {
  return /\b(?:investigate|debug|diagnose|root[- ]cause|dieu tra|tim nguyen nhan)\b/u.test(normalizePromptText(prompt));
}

export function declinesParallel(prompt) {
  return /\b(?:sequential(?:ly)?|no (?:parallel |sub)?agents?|(?:do not|don't|never) use (?:parallel|agents?|subagents?)|without using (?:any )?(?:agents?|subagents?|parallel workers?)|khong dung agent|tuan tu)\b/u.test(normalizePromptText(prompt));
}

function hasDirectCleanupIntent(prompt, tokens) {
  // Hygiene is distinct from source refinement, test authoring and prose edits.
  const normalized = normalizePromptText(prompt);
  const storagePressure = /\b(?:low (?:disk|storage)(?: space)?|disk (?:is )?(?:(?:nearly|almost) )?full)\b/u.test(prompt)
    || /\b(?:het cho|day o dia|o dia gan day)\b/u.test(normalized);
  const storageIntent = storagePressure || /\b(?:disk (?:space|usage)|storage[- ]audit)\b/u.test(prompt)
    || /\b(?:workspace storage|workspace inventory)\b/u.test(prompt)
    || /\bdisk\b[^.?!]*\b(?:full|space|usage|capacity)\b/u.test(prompt)
    || (/\b(?:docker|wsl|node_modules|npm cache|appdata|vhdx)\b/u.test(prompt) && /\b(?:space|size|storage|reclaim)\b/u.test(prompt))
    || /\b(?:dung luong|chiem bao nhieu)\b/u.test(normalized);
  const storageInspection = storagePressure || (storageIntent && (/\b(?:inventory|inspect|audit|analy[sz]e|check|scan|review|why|reclaim|free|clean|delete|remove|how)\b/u.test(prompt)
    || /\b(?:kiem ke|ra soat|kiem tra|don dep|xoa|xem|chiem bao nhieu)\b/u.test(normalized)));
  if (hasReviewIntent(prompt, tokens) && (hasAny(tokens, ['security', 'performance', 'accessibility', 'a11y', 'architecture', 'quality'])
    || (!storageInspection && !hasAny(tokens, ['unused', 'superseded', 'duplicates', 'deduplicate', 'dedup', 'quarantine', 'quarantined'])))) return false;
  if (hasBehaviorPreservationIntent(prompt, tokens)) return false;
  if (hasAny(tokens, ['teardown', 'test-data', 'dataset']) && hasAny(tokens, ['test', 'tests'])) return false;
  if (/\b(write|add|create|run)\b.*\b(?:unit|integration|e2e|test case|tests?)\b/u.test(prompt)) return false;
  if (hasAny(tokens, ['rewrite', 'restructure', 'grammar', 'docstring', 'jsdoc', 'tsdoc'])) return false;
  const ageFilteredCleanup = /\b(?:delete|remove|xoa)\b/u.test(normalized)
    && /\b(?:workspace|folders?|directories|items?|files?|muc|thu muc|tep)\b/u.test(normalized)
    && /\b(?:older than|over|more than|tren|qua)\s+\d+\s+(?:days?|ngay)\b/u.test(normalized);
  if (ageFilteredCleanup) return true;
  const postMergeResources = /\b(?:post[- ]merge|after (?:the task is )?merged?|merged task|sau khi[^.?!]*merge)\b/u.test(normalized)
    && /\b(?:worktrees?|branch(?:es)?|node_modules|docker|resources?)\b/u.test(normalized)
    && /\b(?:clean(?:up)?|clean-up|remove|delete|don dep|xoa)\b/u.test(normalized);
  if (postMergeResources) return true;
  const legacyResources = /\b(?:worktrees?|resources?)\b/u.test(normalized)
    && /\b(?:old|legacy|unused|leftover|stale)\b/u.test(normalized)
    && /\b(?:audit|inspect|check|review|clean(?:up)?)\b/u.test(normalized);
  if (legacyResources && !hasAny(tokens, ['security', 'implementation', 'correctness', 'code'])) return true;
  if (storageInspection && !hasAny(tokens, ['correctness', 'workflow', 'refactor', 'implementation'])) return true;
  const hygieneIntent = hasAny(tokens, ['cleanup', 'clean-up', 'quarantine', 'quarantined', 'deduplicate', 'dedup', 'duplicates', 'unused', 'superseded']) || /\bclean\s+up\b/u.test(prompt) || hasLocalizedCleanupIntent(prompt);
  const artifactScope = hasAny(tokens, [
    'workspace', 'folder', 'directory', 'temp', 'tmp', 'temporary', 'scratch',
    'cache', 'caches', 'preview', 'previews', 'screenshots', 'traces', 'diagnostics',
    'exports', 'test-results', 'assets', 'images', 'files', 'documentation', 'docs',
    'receipt', 'outputs',
  ]) || (hasAny(tokens, ['repo', 'repository']) && !hasAny(tokens, ['code', 'refactor', 'simplify']));
  return hygieneIntent && artifactScope;
}

function hasDirectSimplifyIntent(prompt, tokens) {
  if (!hasSimplifyIntent(prompt, tokens)) return false;
  if (hasCompetingSimplifyOwnerIntent(prompt, tokens)) return false;
  if (!hasBoundedSimplifyScope(prompt, tokens)) return false;
  return hasBehaviorPreservationIntent(prompt, tokens) || hasAnalyzeSimplifyIntent(prompt, tokens);
}

function hasSimplifyIntent(prompt, tokens) {
  return (
    hasAny(tokens, [
      'simplify',
      'simplification',
      'simpler',
      'refine',
      'refinement',
      'cleanup',
      'clean-up',
    ]) ||
    /\bclean\s+up\b/.test(prompt) ||
    hasLocalizedSimplifyIntent(prompt) || hasLocalizedCleanupIntent(prompt)
  );
}

function hasLocalizedSimplifyIntent(prompt) {
  return /\bdon\s+gian\s+hoa\b/.test(normalizePromptText(prompt));
}

function hasLocalizedCleanupIntent(prompt) {
  return /\bdon\s+(?:dep|rac)\b/u.test(normalizePromptText(prompt));
}

function hasLocalizedBehaviorPreservationIntent(prompt) {
  return /\bgiu\s+nguyen\s+hanh\s+vi\b/.test(normalizePromptText(prompt));
}

function hasLocalizedAnalyzeSimplifyIntent(prompt) {
  const normalized = normalizePromptText(prompt);
  return /\bphan\s+tich\b/.test(normalized) || /\bco\s+hoi\b/.test(normalized);
}

function hasLocalizedCompetingSimplifyIntent(prompt) {
  const normalized = normalizePromptText(prompt);
  return (
    /\btoi\s+uu(?:\s+hoa)?\b/.test(normalized) ||
    hasLocalizedModernizationIntent(prompt)
  );
}

function hasLocalizedModernizationIntent(prompt) {
  return /\bhien\s+dai\s+hoa\b/.test(normalizePromptText(prompt));
}

function hasBoundedSimplifyScope(prompt, tokens) {
  return (
    hasAny(tokens, [
      'current-diff',
      'diff',
      'hunk',
      'hunks',
      'recently',
      'modified',
      'changed',
      'function',
      'method',
      'file',
      'files',
      'path',
      'source',
      'typescript',
      'javascript',
    ]) ||
    /\bcurrent\s+(?:changed\s+)?(?:diff|source|code)\b/.test(prompt) ||
    /\brecently\s+(?:changed|modified)\b/.test(prompt) ||
    /\bthis\s+(?:modified|changed)\s+(?:function|method|file|code)\b/.test(prompt) ||
    /\bcode\s+vua\s+sua\b/.test(prompt) ||
    (
      tokens.has('code') &&
      tokens.has('previous') &&
      hasAny(tokens, ['fix', 'repair'])
    )
  );
}

function hasBehaviorPreservationIntent(prompt, tokens) {
  return (
    (hasAny(tokens, ['preserve', 'preserving', 'unchanged']) && hasAny(tokens, ['behavior', 'output', 'semantics'])) ||
    /\bwithout\s+chang(?:e|ing)\s+(?:observable\s+)?behaviou?r\b/.test(prompt) ||
    /\bno\s+(?:functional|behavioral)\s+change\b/.test(prompt) ||
    /\bpreserv(?:e|ing)\s+(?:its\s+)?(?:exact\s+)?(?:behavior|output|semantics)\b/.test(prompt) ||
    hasLocalizedBehaviorPreservationIntent(prompt)
  );
}

function hasAnalyzeSimplifyIntent(prompt, tokens) {
  return (
    hasAny(tokens, ['analyze', 'analyse', 'opportunities']) ||
    /\breport\s+(?:simplification|refinement)\s+opportunities\b/.test(prompt) ||
    /\bread[- ]only\b/.test(prompt) ||
    hasLocalizedAnalyzeSimplifyIntent(prompt)
  );
}

function hasBroadSimplifyPlanningIntent(prompt, tokens) {
  if (hasLocalizedModernizationIntent(prompt)) return true;
  if (!hasSimplifyIntent(prompt, tokens) && !tokens.has('refactor')) return false;
  if (
    hasAny(tokens, ['approved', 'snapshot']) &&
    hasAny(tokens, ['execute', 'run', 'continue', 'implement'])
  ) {
    return false;
  }

  return (
    /\b(?:whole|entire|all)\s+(?:the\s+)?(?:repository|repo|codebase|system)\b/.test(prompt) ||
    hasAny(tokens, ['architecture', 'schema', 'migration']) ||
    /\bpublic\s+(?:api|contract|type)\b/.test(prompt) ||
    /\b(module|framework)\s+boundar(?:y|ies)\b/.test(prompt)
  );
}

function hasCompetingSimplifyOwnerIntent(prompt, tokens) {
  return (
    hasDirectTestWorkIntent(prompt, tokens) ||
    hasDocumentationIntent(prompt, tokens) ||
    hasRepairLoopIntent(prompt, tokens) ||
    hasReviewIntent(prompt, tokens) ||
    hasDependencyDeliveryIntent(prompt, tokens) ||
    hasGitArtifactIntent(prompt, tokens) ||
    hasShipVerificationIntent(prompt, tokens) ||
    hasLocalizedCompetingSimplifyIntent(prompt) ||
    hasAny(tokens, [
      'bug',
      'debug',
      'failing',
      'failure',
      'error',
      'wrong',
      'flaky',
      'performance',
      'optimize',
      'optimization',
      'dependency',
      'dependencies',
      'package',
      'architecture',
      'schema',
      'migration',
    ]) ||
    (
      tokens.has('root-cause') &&
      !hasBehaviorPreservationIntent(prompt, tokens)
    ) ||
    /\bpublic\s+(?:api|contract|type)\b/.test(prompt) ||
    /\b(?:ai[- ]agent|llm)\b.*\b(?:prompt|instruction|tool schema|schema)\b/.test(prompt) ||
    /\b(?:prompt|instruction|tool schema)\b.*\b(?:ai[- ]agent|llm)\b/.test(prompt)
  );
}

function hasUnderSpecifiedAiAgentIntent(prompt, tokens) {
  if (!hasAiAgentSubject(prompt, tokens)) return false;
  if (hasDedicatedAiOwnerIntent(prompt, tokens)) return false;
  if (hasAny(tokens, ['approved', 'contract', 'snapshot'])) return false;

  return (
    hasAny(tokens, ['build', 'create', 'make', 'want', 'need', 'design']) ||
    /\bhelp\s+me\b/.test(prompt)
  );
}

function hasConfirmedAiAgentImplementationIntent(prompt, tokens) {
  if (!hasAiAgentSubject(prompt, tokens)) return false;
  if (hasDedicatedAiOwnerIntent(prompt, tokens)) return false;
  if (
    hasAny(tokens, ['plan', 'snapshot'])
    && hasAny(tokens, ['execute', 'run', 'continue', 'resume', 'implement', 'generate'])
  ) {
    return false;
  }

  const hasEngine = /\b(responses api|agents sdk)\b/.test(prompt)
    || (tokens.has('responses') && tokens.has('api'))
    || (tokens.has('agents') && tokens.has('sdk'));
  const hasCapability = hasAny(tokens, [
    'reporting',
    'analytics',
    'knowledge',
    'audit',
    'crm',
    'workflow',
    'support',
    'document',
    'provisioning',
    'tenant',
    'approval',
    'supervisor',
    'assistant'
  ]);
  const hasImplementation = hasAny(tokens, [
    'approved',
    'contract',
    'continue',
    'implement',
    'implementation'
  ]);

  return hasEngine && hasCapability && hasImplementation;
}

function hasAiAgentSubject(prompt, tokens) {
  return (
    /\bai[- ]agent\b|\bai assistant\b|\bagentic\b/.test(prompt) ||
    (tokens.has('ai') && hasAny(tokens, ['agent', 'agents', 'assistant'])) ||
    /\b(responses api|agents sdk)\b/.test(prompt)
  );
}

function hasDedicatedAiOwnerIntent(prompt, tokens) {
  return (
    hasDirectTestWorkIntent(prompt, tokens) ||
    hasReviewIntent(prompt, tokens) ||
    hasAny(tokens, ['debug', 'root-cause', 'failing', 'failure', 'failed', 'error', 'wrong', 'bug', 'repair']) ||
    (
      hasDocumentationIntent(prompt, tokens) &&
      hasAny(tokens, ['documentation', 'docs', 'doc', 'guide', 'manual', 'user-guide', 'screenshot'])
    ) ||
    hasGitArtifactIntent(prompt, tokens) ||
    hasShipVerificationIntent(prompt, tokens) ||
    /\bchatgpt app\b|\bmcp widget\b/.test(prompt)
  );
}

function hasReviewIntent(prompt, tokens) {
  if (hasProductIntent(prompt, tokens) || hasRepairLoopIntent(prompt, tokens)) return false;
  if (hasDependencyDeliveryIntent(prompt, tokens)) return false;
  if (hasDirectTestWorkIntent(prompt, tokens)) return false;
  if (nodeEngineIntent(prompt) === 'review') return true;
  if (hasAny(tokens, ['update', 'bump', 'dependency', 'dependencies', 'package', 'outdated'])) return false;

  const explicitReviewWord = /\b(review|audit)\b/.test(prompt);
  const reviewDimension = hasAny(tokens, ['security', 'performance', 'accessibility', 'a11y', 'architecture']);

  return (
    (explicitReviewWord && (hasAny(tokens, ['review', 'audit', 'code', 'module', 'screen', 'page']) || reviewDimension)) ||
    (
      reviewDimension &&
      hasAny(tokens, ['check', 'review', 'audit', 'module', 'screen', 'page', 'code'])
    ) ||
    /\b(full|comprehensive|scored)\b.*\b(review|audit)\b/.test(prompt) ||
    /\b(review|audit)\b.*\b(code|security|performance|accessibility|a11y|architecture)\b/.test(prompt)
  );
}

function hasArchitectureDesignIntent(prompt, tokens) {
  if (!hasAny(tokens, ['approved', 'confirmed']) || !tokens.has('spec')) return false;
  if (!hasAny(tokens, ['design', 'define', 'freeze', 'decide'])) return false;
  if (hasArchitectureBypassIntent(prompt, tokens)) return false;
  if (hasAny(tokens, ['map', 'review', 'audit', 'simplify', 'plan', 'execute', 'implement'])) {
    return false;
  }
  const hasArchitectureSignal = tokens.has('architecture') ||
    /\b(cross[- ](?:module|repository)|public api contract|event contract|queue(?:\/topic| topic)? contract|persisted data[- ]model contract|(?:state|data) ownership|security trust boundary|trust boundary|major dependency|architectural paradigm|dependency direction|independent implementation units?)\b/u.test(prompt);
  return (
    hasArchitectureSignal ||
    /\bthiet\s+ke\s+kien\s+truc\b/u.test(prompt)
  );
}

function hasArchitectureBypassIntent(prompt, tokens) {
  const documentationOnly = hasAny(tokens, ['documentation', 'docs', 'doc', 'guide', 'manual']) ||
    /\bdocs?[- ]only\b/u.test(prompt);
  const staticOnly = /\bstatic\b.*\b(copy|style)\b|\b(copy|style)[- ]only\b/u.test(prompt);
  const simpleDrawer = /\bsimple\b.*\bfour[- ]field\b.*\bdrawer\b/u.test(prompt);
  const boundedFix = /\bbounded\b.*\b(?:bug|fix)\b/u.test(prompt);
  const invariantCrud = tokens.has('crud') && hasAny(tokens, ['ordinary', 'invariant', 'existing']);
  const dependencyPatch = hasDependencyDeliveryIntent(prompt, tokens) &&
    /\b(?:patch|update|bump)\b/u.test(prompt) &&
    /\b(?:without|no)\b.*\barchitecture\b.*\bchange/u.test(prompt);
  return documentationOnly || /\btest[- ]only\b/u.test(prompt) || hasDirectTestWorkIntent(prompt, tokens) || staticOnly ||
    simpleDrawer || boundedFix || invariantCrud || dependencyPatch;
}

function hasDependencyDeliveryIntent(prompt, tokens) {
  return (
    hasAny(tokens, ['dependency', 'dependencies', 'outdated', 'bump']) ||
    /\bupdate\b.*\b(dependencies|packages)\b/.test(prompt) ||
    /\baudit\s+fix\b/.test(prompt)
  );
}

function nodeEngineIntent(prompt) {
  if (!/\b(?:engines\.node|node(?:\.js)? (?:engines?|requirements?|versions?|ranges?))\b/u.test(prompt) ||
      !/\b(?:lock[ -]?file|package-lock|manifest|package\.json)\b/u.test(prompt)) return null;
  const request = prompt.replace(/^(?:(?:can|could|would) you |please )+/u, '');
  if (/^(?:review|audit)\b/u.test(request)) return 'review';
  if (/^document\b/u.test(request)) return 'document';
  if (hasDiagnosticRequest(prompt) || /\b(?:why|caused?|failing|failed|fails?|failure|error)\b/u.test(request)) return 'diagnose';
  if (/\b(?:choose|decide|recommend)\b/u.test(request)) return null;
  if (/^(?:check|verify|compare|confirm|mind checking)\b/u.test(request) ||
      /\b(?:accept|acceptable|approve|sign off|ready to ship|block readiness)\b/u.test(request) ||
      /^(?:does|do|is|are)\b.*\b(?:match|consistent|aligned|same)\b/u.test(request)) return 'verify';
  return null;
}

function hasShipVerificationIntent(prompt, tokens) {
  const engineIntent = nodeEngineIntent(prompt);
  if (engineIntent) return engineIntent === 'verify';
  return (
    hasAny(tokens, ['verify', 'verification']) &&
    (
      hasAny(tokens, ['acceptance', 'criteria', 'done', 'ship', 'branch', 'ready', 'merge', 'release', 'commit', 'pr', 'docs', 'doc', 'documentation']) ||
      /\bverify\b.*\b(acceptance|criteria|done|branch|ready|merge|release|commit|pr|docs?|documentation)\b/.test(prompt)
    )
  );
}

function hasGitArtifactIntent(prompt, tokens) {
  return (
    hasAny(tokens, ['commit', 'worktree', 'changelog']) ||
    /^(?:please\s+)?(?:(?:create|push|publish) (?:an? |the )?(?:(?:local|annotated|lightweight|git) )*tag\b|tag (?:this|the) commit\b)/u.test(prompt) ||
    (hasAny(tokens, ['create', 'prepare', 'open', 'write', 'submit']) && (tokens.has('pr') || (tokens.has('pull') && tokens.has('request')))) ||
    /\b(create|prepare|open|write|submit)\b.*\b(pr|pull request)\b/.test(prompt) ||
    /\brelease notes\b/.test(prompt)
  );
}

function hasProductIntent(prompt, tokens) {
  if (hasAny(tokens, ['taskid', 'record', 'ticket', 'issue'])) return false;
  if (hasAny(tokens, ['ship', 'branch', 'merge', 'release', 'tag', 'ready', 'final', 'gate'])) return false;
  if (hasShipVerificationIntent(prompt, tokens)) return false;

  return (
    hasAny(tokens, ['po', 'prd', 'story', 'stories', 'acceptance', 'criteria', 'uat', 'traceability', 'requirement', 'requirements', 'ledger']) ||
    (tokens.has('product') &&
      hasAny(tokens, ['doc', 'docs', 'requirement', 'requirements', 'story', 'stories', 'acceptance', 'criteria', 'uat', 'traceability', 'ledger', 'gap', 'implementation', 'implement', 'coverage']) &&
      !hasAny(tokens, ['guide', 'manual', 'user-guide'])) ||
    /\b(requirements?|acceptance|uat)\b.*\b(implementation|implement|test|coverage|complete|gap)\b/.test(prompt) ||
    /\b(implementation|implement|test|coverage|complete|gap)\b.*\b(requirements?|acceptance|uat)\b/.test(prompt)
  );
}

function hasDocumentationIntent(prompt, tokens) {
  return (
    hasAny(tokens, [
      'documentation',
      'docs',
      'doc',
      'document',
      'readme',
      'prompt',
      'prompts',
      'prose',
      'instructions',
      'code-documentation',
      'docstring',
      'doc-comment',
      'comment',
      'comments',
      'jsdoc',
      'tsdoc',
      'api',
      'guide',
      'user-guide',
      'manual',
      'screenshot',
      'script',
      'technical',
      'taskid',
      'record',
      'rewrite',
      'improve',
      'structure',
      'convert',
      'standardize'
    ]) ||
    /\bsummarize\b.*\b(doc|docs|documentation|manual|guide)\b/.test(prompt) ||
    /\b(api|technical)\b.*\b(doc|docs|documentation)\b/.test(prompt)
  );
}

function tokenizeWithAliases(text) {
  const tokens = tokenize(text);
  for (const token of [...tokens]) {
    const aliases = LOCALIZED_ALIASES.get(token);
    if (!aliases) continue;
    for (const alias of aliases) tokens.add(alias);
  }
  return tokens;
}

function tokenize(text) {
  const tokens = new Set();
  const normalized = normalizePromptText(text);
  for (const token of normalized.match(/[a-z0-9-]+/g) ?? []) {
    if (!STOP_WORDS.has(token)) tokens.add(token);
  }
  return tokens;
}

function normalizePromptText(text) {
  return text
    .toLowerCase()
    .replaceAll('đ', 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function toPath(rootUrlOrPath) {
  if (rootUrlOrPath instanceof URL) return fileURLToPath(rootUrlOrPath);
  return path.resolve(String(rootUrlOrPath));
}

/** Explicit projection: oracle and author conversation never become reviewer input. */
export async function buildReviewScenarioInput(rootUrlOrPath, scenario) {
  const names = reviewSources(scenario);
  if (!names) throw new Error('invalid review fixture source');
  const root = await realpath(toPath(rootUrlOrPath));
  const [source, ...related_sources] = await Promise.all(names.map(async name => {
    const relative = 'test/e2e/fixtures/review-behavior/' + name;
    const file = path.join(root, relative);
    if (await realpath(file) !== file) throw new Error('invalid linked review fixture source');
    return { path: relative, content: await readFile(file, 'utf8') };
  }));
  if (!/^[A-Za-z_$][\w$]*$/u.test(scenario.symbol ?? '') || !source.content.includes(scenario.symbol)) throw new Error('review fixture symbol is missing');
  return { scenario_id: scenario.id, prompt: scenario.prompt, target_symbol: scenario.symbol, source,
    ...(related_sources.length ? { related_sources } : {}) };
}
