#!/usr/bin/env node
// Read-only check CLI for the sdcorejs-product task-breakdown mode.
// It reads only files under <root>/.sdcorejs/projects/<slug>/ or stdin, calls the
// pure helpers and prints exactly one JSON verdict. It never writes a file, spawns a
// process or opens a network connection; the skill writes what this CLI returns.
// Exit codes: 0 valid, 1 invalid, 2 usage or I/O error.
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';

import { checkCompactPreview } from '../compact-preview.mjs';
import { checkGuideProcedure } from '../../documentation/guide-procedure.mjs';
import { isSafeProjectSegment } from '../../shared/artifact-paths.mjs';
import { selectPresentation, taskPresentationData } from '../../shared/output-presentation.mjs';
import { compareMergedTickets, detectTicketDrift, mergeTicketContent, parseOwnedRegions, parseOwnedRichRegions, richPlainText, ticketFingerprints, ticketPreimageProof } from './identity.mjs';
import { approveWritePlan, buildWritePlan, redactValue, scanSecrets, stableJson, verifyWritePlan } from './safety.mjs';
import { balanceLoad, effectiveRubricWeights, suggestAssignees } from './sizing.mjs';
import { sourceGuidance } from './sources.mjs';
import { acceptedTaskCriteria } from './task-source-scope.mjs';
import { sourcedCriteriaTable } from './task-render-v1.mjs';
import { isUnassigned, renderReport, renderTask, renderTasksDocument, reportRows, taskPresentationInput, taskRenderOptions, validateTask, validateTasksDocument } from './task-format.mjs';
import { checkIntentPin, nativeCapture, nativeContext, nativeOperation, nativeVerdict } from './tracker-write.mjs';
import { validateProjectFileText } from './workspace.mjs';

const USAGE = 'node <pack-root>/_refs/product/task-breakdown/check.mjs <command> --root <target-root> [args], or compact-preview - on stdin';
const ROOT = '--root <target-root>';
// One entry per command, in the order the refs list them; `--help` prints this table.
const COMMAND_HELP = Object.freeze([
  { name: 'project', synopsis: `project <file> ${ROOT} or project - --kind project|task-breakdown-config ${ROOT}`, stdin: 'file text when the target is -', summary: 'Validate project.md or task-breakdown.config.md.' },
  { name: 'tasks', synopsis: `tasks <file> [--stage draft|proposal] [--rubric-proof <G4-proof>] ${ROOT} or tasks - --slug <slug> --scope <scope> [--stage draft|proposal] [--rubric-proof <G4-proof>] ${ROOT}`, stdin: 'With - use document text or {data, write_plans}. For a stage use {data, inventory, write_plans?} with - and {inventory} with a file. Keep the accepted G2 inventory and the G4 result.rubric_proof independently of the candidate.', summary: 'Validate a schema-v1 document. A new draft captures the project weights. A proposal uses the draft rubric.' },
  { name: 'presentation', synopsis: `presentation - ${ROOT}`, stdin: '{kind, data, rendering?, thresholds?} JSON. For a task, supply task, siblings and ticket_key in place of data. A user-guide procedure can add guide:{stage, actions, template, language?, markdown?}.', summary: 'Select presentation blocks or render and verify a source-backed guide procedure.' },
  { name: 'scan', synopsis: `scan - [--source <name>] ${ROOT}`, stdin: 'source text', summary: 'Report secret-shaped values by location and return the redacted text.' },
  { name: 'sources', synopsis: `sources - ${ROOT}`, stdin: '{language, sources: [{ref, kind, reason}]} JSON', summary: 'Group unreadable sources by domain and kind and return per-source guidance.' },
  { name: 'balance', synopsis: `balance - ${ROOT}`, stdin: '{members, tasks or assignments, velocity_per_member, rules} JSON', summary: 'Suggest assignees and compute the load table.' },
  { name: 'plan-approve', synopsis: `plan-approve <tasks-file> --run-id <id> --source-revision <sha> --owner-repository-id <id> --owner-repository-role <role> --owner-module-id <id|null> [--rubric-proof <G4-proof>] (--stage preview | [--stage approve --approved-intent <digest>] --approved-by <name> --approved-at <iso>) ${ROOT}`, stdin: '{ops, current, ignore_attrs} JSON. For native preview and approval also supply targets and complete update observations.', summary: 'Preview the exact native write intent or return the approved v1 document.' },
  { name: 'plan-verify', synopsis: `plan-verify <tasks-file> --run-id <id> [--stage pre-write|post-write --task-id <id> --approved-intent <digest>] ${ROOT}`, stdin: 'Historical membership uses {ops}. A native stage uses {capture, capabilities, ticket, inventory, ack} as applicable to the operation.', summary: 'Check operation membership, prepare a conditional request, or verify its acknowledged read-back.' },
  { name: 'drift', synopsis: `drift <tasks-file> --run-id <id> --task-id <id> [--after-write --preimage-proof <approval-session-proof>] ${ROOT}`, stdin: '{format, content} JSON, also preimage (the approved ticket content) for --after-write', summary: 'Detect ticket changes since approval, or verify the read-back against the exact approved merge.' },
  { name: 'merge', synopsis: `merge <tasks-file> --run-id <id> --task-id <id> --format text|rich-json ${ROOT}`, stdin: '{content} JSON', summary: 'Merge the approved task into the owned region of the ticket.' },
  { name: 'report', synopsis: `report <tasks-file> ${ROOT}`, stdin: 'none', summary: 'Render the run report table.' },
  { name: 'compact-preview', synopsis: 'compact-preview -', stdin: 'JSON with the resolved owner, feature, compact facts, files [{path, content}], expected context and draft.', summary: 'Verify a proposed compact Product PRD in memory.' },
]);
const COMMANDS = Object.freeze(COMMAND_HELP.map(({ name }) => name));
const HELP_FLAGS = Object.freeze(['--help', '-h', 'help']);
const VALUE_FLAGS = Object.freeze(['root', 'kind', 'slug', 'scope', 'stage', 'rubric-proof', 'approved-intent', 'source', 'run-id', 'task-id', 'format', 'preimage-proof', 'source-revision',
  'owner-repository-id', 'owner-repository-role', 'owner-module-id', 'approved-by', 'approved-at']);
const BOOLEAN_FLAGS = Object.freeze(['after-write']);
const PROJECT_FILES = Object.freeze({ 'project.md': 'project', 'task-breakdown.config.md': 'task-breakdown-config' });

class CheckError extends Error {
  constructor(exitCode, code, message, path = '(cli)') {
    super(message);
    this.exitCode = exitCode;
    this.issue = { code, path, message };
  }
}

const usage = (code, message) => new CheckError(2, code, message);
const invalid = (code, message, at) => new CheckError(1, code, message, at);

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  const positional = [];
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token.startsWith('--')) {
      const name = token.slice(2);
      if (BOOLEAN_FLAGS.includes(name)) { flags[name] = true; continue; }
      if (!VALUE_FLAGS.includes(name)) throw usage('ARGUMENT_UNKNOWN', `unknown option --${name}`);
      if (name === 'stage' && !['tasks', 'plan-approve', 'plan-verify'].includes(command)) throw usage('ARGUMENT_INVALID', '--stage applies to tasks, plan-approve and plan-verify');
      if (name === 'rubric-proof' && !['tasks', 'plan-approve'].includes(command)) throw usage('ARGUMENT_INVALID', '--rubric-proof applies to tasks and plan-approve');
      if (index + 1 >= rest.length) throw usage('ARGUMENT_REQUIRED', `--${name} needs a value`);
      flags[name] = rest[index + 1];
      index += 1;
    } else positional.push(token);
  }
  return { command, flags, positional };
}

function requireFlag(flags, name) {
  if (typeof flags[name] !== 'string' || flags[name].trim() === '') throw usage('ARGUMENT_REQUIRED', `--${name} is required`);
  return flags[name];
}

function resolveRoot(flags) {
  if (typeof flags.root !== 'string' || flags.root.trim() === '') throw usage('ROOT_REQUIRED', '--root is required; the CLI never infers the target root from the working directory');
  let root;
  try { root = realpathSync(flags.root); } catch { throw usage('ROOT_INVALID', '--root does not exist'); }
  if (!lstatSync(root).isDirectory()) throw usage('ROOT_INVALID', '--root must be a directory');
  return root;
}

/** Resolve a file under <root>/.sdcorejs/projects/<slug>/ and refuse links on every path segment. */
function workspaceFile(root, target, { optional = false } = {}) {
  const full = path.resolve(root, target);
  const relative = path.relative(root, full);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) throw usage('PATH_OUTSIDE_WORKSPACE', 'only files under .sdcorejs/projects/<slug>/ can be read');
  const segments = relative.split(path.sep);
  const [first, second, slug, ...rest] = segments;
  if (first !== '.sdcorejs' || second !== 'projects' || slug === undefined || rest.length === 0) {
    throw usage('PATH_OUTSIDE_WORKSPACE', 'only files under .sdcorejs/projects/<slug>/ can be read');
  }
  if (!isSafeProjectSegment(slug)) throw usage('SLUG_INVALID', 'the project slug must be a safe project segment');
  const isProjectFile = rest.length === 1 && Object.hasOwn(PROJECT_FILES, rest[0]);
  const scope = rest.length === 2 && rest[0] === 'tasks' && rest[1].endsWith('.md') ? rest[1].slice(0, -3) : null;
  if (!isProjectFile && !(scope && isSafeProjectSegment(scope))) throw usage('PATH_OUTSIDE_WORKSPACE', 'only project.md, task-breakdown.config.md and tasks/<scope>.md can be read');
  let current = root;
  for (const segment of segments) {
    current = path.join(current, segment);
    let stat;
    try { stat = lstatSync(current); } catch (error) {
      if (optional && error.code === 'ENOENT') return null;
      throw usage('FILE_NOT_FOUND', `${segments.join('/')} cannot be read`);
    }
    if (stat.isSymbolicLink()) throw usage('SYMLINK_FORBIDDEN', 'links inside the project workspace are refused');
  }
  return { full, relative: segments.join('/'), slug, scope, kind: isProjectFile ? PROJECT_FILES[rest[0]] : null };
}

function readText(file) {
  try { return readFileSync(file, 'utf8'); } catch { throw usage('FILE_UNREADABLE', 'the file cannot be read'); }
}

function readStdin() {
  try { return readFileSync(0, 'utf8'); } catch { return ''; }
}

function readJsonStdin({ optional = false } = {}) {
  const text = readStdin();
  if (optional && !text.trim()) return {};
  try { return JSON.parse(text); } catch { throw usage('STDIN_INVALID', 'stdin must be one JSON object'); }
}

function siblingsOf(root, slug, scope) {
  const directory = path.join(root, '.sdcorejs', 'projects', slug, 'tasks');
  let names = [];
  try { names = readdirSync(directory); } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw usage('SIBLING_INVENTORY_UNAVAILABLE', 'the project task directory could not be enumerated');
  }
  return names.filter((name) => name.endsWith('.md') && name !== `${scope}.md`).sort().map((name) => {
    const file = workspaceFile(root, path.join('.sdcorejs', 'projects', slug, 'tasks', name));
    return { path: file.relative, text: readText(file.full) };
  });
}

function hasSecretError(errors) {
  return errors.some(({ code }) => code === 'SECRET_VALUE_FORBIDDEN' || code === 'PREREQ_SECRET');
}

function loadTasks(root, target, stageOptions = {}) {
  const file = workspaceFile(root, target);
  if (!file.scope) throw usage('PATH_OUTSIDE_WORKSPACE', 'expected tasks/<scope>.md');
  const text = readText(file.full);
  const rendering = loadRendering(root, file.slug);
  const result = validateTasksDocument(text, { project_slug: file.slug, scope: file.scope, siblings: siblingsOf(root, file.slug, file.scope), rendering, ...stageOptions });
  return { file, text, rendering, ...result };
}

function requireValidTasks(tasks) {
  if (!tasks.valid) {
    const error = invalid('TASKS_INVALID', 'the tasks document must be valid first; run check tasks', tasks.file.relative);
    error.extra = tasks.errors;
    throw error;
  }
}

function blockFor(tasks, runId) {
  const block = tasks.write_plans.find((entry) => entry?.run_id === runId);
  if (!block) throw invalid('RUN_NOT_APPROVED', `no approved write plan for run ${runId}`);
  const verdict = verifyWritePlan({ approval: block.approval, plan: block.plan, run_id: runId });
  if (!verdict.valid) throw invalid('APPROVAL_INVALID', verdict.reason);
  return block;
}

function approvedOp(block, taskId) {
  const op = block.plan.ops.find((entry) => entry.task_id === taskId);
  if (!op) throw invalid('OP_NOT_APPROVED', `no approved operation for ${taskId}`);
  return op;
}

function taskBreakdownConfig(root, slug, validation = 'all') {
  const file = workspaceFile(root, path.join('.sdcorejs', 'projects', slug, 'task-breakdown.config.md'), { optional: true });
  if (!file) return {};
  const config = validateProjectFileText(readText(file.full), { kind: file.kind });
  // Ordinary document reads use only the presentation settings. G7 also validates
  // the approved marker style but still uses the saved run rubric.
  let errors = config.errors;
  if (validation === 'presentation') errors = errors.filter(({ code }) => code === 'RENDERING_INVALID');
  if (validation === 'approval') errors = errors.filter(({ code }) => code !== 'RUBRIC_WEIGHTS_INVALID');
  if (errors.length) {
    const error = invalid(validation === 'presentation' ? 'RENDERING_INVALID' : 'CONFIG_INVALID', 'check the task breakdown configuration for this project', file.relative);
    error.extra = errors;
    throw error;
  }
  return config.frontmatter ?? {};
}

function loadRendering(root, slug) {
  return taskBreakdownConfig(root, slug, 'presentation').rendering ?? {};
}

function outsideContent(format, current, taskId) {
  if (format === 'text') {
    const text = String(current ?? '');
    const region = parseOwnedRegions(text).find((entry) => entry.task_id === taskId);
    return region ? `${text.slice(0, region.start)}${text.slice(region.end)}` : text;
  }
  const region = parseOwnedRichRegions(current).find((entry) => entry.task_id === taskId);
  const nodes = region ? [...current.content.slice(0, region.start), ...current.content.slice(region.end + 1)] : current.content;
  return JSON.stringify(nodes);
}

function taskRegion(tasks, taskId, format) {
  const task = tasks.data.tasks.find((entry) => entry.meta.task_id === taskId);
  if (!task) throw invalid('OP_UNKNOWN_TASK', 'the operation has no current task in this document');
  const rendered = renderTask(task, { ...taskRenderOptions(tasks.data, task, tasks.rendering), format });
  return format === 'text' ? scanSecrets(rendered, { source: 'task' }).redacted : redactValue(rendered, { source: 'task' }).value;
}

function mergeApprovedTask(tasks, op, format, current, region = taskRegion(tasks, op.task_id, format)) {
  const taskId = op.task_id;
  let outside;
  try { outside = outsideContent(format, current, taskId); } catch (error) { throw invalid('CURRENT_INVALID', error.message); }
  if (scanSecrets(outside, { source: 'ticket' }).findings.length > 0) {
    throw invalid('SECRET_OUTSIDE_REGION', 'the ticket holds a secret-shaped value outside the owned region; do not write, render a copy-paste draft and warn the user', 'outside');
  }
  let merged;
  try {
    merged = mergeTicketContent({ format, current, task_id: taskId, content: region, style: op.marker_style,
      language: tasks.data.language, migrate_markers: op.migrate_markers });
  } catch (error) { throw invalid('CURRENT_INVALID', error.message); }
  return { mode: merged.mode, content: merged.current, region_text: format === 'text' ? region.trim() : richPlainText(region).trim() };
}

const handlers = {
  'compact-preview'(root, { positional, flags }) {
    if (positional.length !== 1 || positional[0] !== '-' || Object.keys(flags).length) {
      throw usage('ARGUMENT_INVALID', 'compact-preview expects only - and a JSON request on stdin');
    }
    return checkCompactPreview(readJsonStdin());
  },

  project(root, { flags, positional }) {
    const target = positional[0];
    if (!target) throw usage('ARGUMENT_REQUIRED', 'project needs a file or -');
    let kind; let text;
    if (target === '-') {
      kind = requireFlag(flags, 'kind');
      if (!Object.values(PROJECT_FILES).includes(kind)) throw usage('ARGUMENT_INVALID', '--kind must be project or task-breakdown-config');
      text = readStdin();
    } else {
      const file = workspaceFile(root, target);
      if (!file.kind) throw usage('PATH_OUTSIDE_WORKSPACE', 'expected project.md or task-breakdown.config.md');
      kind = file.kind;
      text = readText(file.full);
    }
    const result = validateProjectFileText(text, { kind });
    return { valid: result.valid, errors: result.errors, result: { kind } };
  },

  tasks(root, { flags, positional }) {
    const target = positional[0];
    if (!target) throw usage('ARGUMENT_REQUIRED', 'tasks needs a file or -');
    const stage = flags.stage;
    if (stage !== undefined && !['draft', 'proposal'].includes(stage)) throw usage('ARGUMENT_INVALID', '--stage must be draft or proposal');
    if (target !== '-') {
      const inventory = stage ? readJsonStdin({ optional: true })?.inventory : undefined;
      const tasks = loadTasks(root, target, { stage, inventory, rubric_proof: flags['rubric-proof'], require_rubric_proof: stage === 'proposal' });
      const secret = hasSecretError(tasks.errors);
      return { valid: tasks.valid, errors: tasks.errors, result: { data: secret ? null : tasks.data, write_plans: secret ? [] : tasks.write_plans,
        ...(stage ? { warnings: secret ? [] : tasks.warnings ?? [] } : {}) } };
    }
    const slug = requireFlag(flags, 'slug');
    const scope = requireFlag(flags, 'scope');
    if (!isSafeProjectSegment(slug) || !isSafeProjectSegment(scope)) throw usage('ARGUMENT_INVALID', '--slug and --scope must be safe project segments');
    const input = readStdin();
    const rendering = loadRendering(root, slug);
    let document = input;
    let inventory;
    if (input.trimStart().startsWith('{')) {
      let parsed;
      try { parsed = JSON.parse(input); } catch { throw usage('STDIN_INVALID', 'stdin JSON is invalid'); }
      inventory = parsed.inventory;
      if (stage && !flags['rubric-proof'] && parsed.data && typeof parsed.data === 'object') {
        const weights = effectiveRubricWeights(taskBreakdownConfig(root, slug).rubric_overrides?.weights);
        if (stage === 'proposal' && (parsed.data.rubric_weights !== undefined || Object.values(weights).some((weight) => weight !== 1))) {
          throw invalid('RUBRIC_PROOF_REQUIRED', 'supply the original G4 result with --rubric-proof for this proposal', 'data.rubric_weights');
        }
        if (parsed.data.rubric_weights !== undefined && stableJson(parsed.data.rubric_weights) !== stableJson(weights)) {
          throw invalid('RUBRIC_WEIGHTS_MISMATCH', 'the draft weights differ from the validated project configuration', 'data.rubric_weights');
        }
        parsed.data.rubric_weights = weights;
      }
      if (Array.isArray(parsed.data?.tasks)) {
        const savedOperations = Array.isArray(parsed.write_plans) ? parsed.write_plans.flatMap(block => Array.isArray(block?.plan?.ops) ? block.plan.ops : []) : [];
        const pinned = new Set(savedOperations.map(op => op?.task_id));
        for (const [index, task] of parsed.data.tasks.entries()) {
          if (!task || typeof task !== 'object') continue;
          if (Object.hasOwn(task, 'test_prerequisites')) {
            const problems = validateTask(task).errors;
            const issue = problems.find(item => item.code === 'PREREQ_SECRET') ?? problems.find(item => item.code === 'PREREQ_INVALID');
            if (issue) throw invalid(issue.code, issue.message, 'tasks[' + index + '].' + issue.path);
          }
          if (rendering.presentation !== 1) {
            delete task.presentation;
            continue;
          }
          if (!stage && rendering.task_layout === 'work-first' && !Object.hasOwn(task, 'presentation')) continue;
          try {
            task.presentation = selectPresentation(taskPresentationInput(parsed.data, task, rendering));
            const id = task.meta?.task_id;
            if (stage && task.presentation.layout === 'work-first' && !pinned.has(id) && !parsed.data.tickets?.[id]) {
              const done = task.sections.find(section => section.key === 'done_criteria');
              if (done) done.content = sourcedCriteriaTable(done.content, parsed.data.language, acceptedTaskCriteria(task, inventory).criterionIds);
            }
          } catch (error) {
            const problem = validateTask(task).errors.find(({ code }) => code === 'TASK_STATES_INVALID');
            if (problem) throw invalid(problem.code, problem.message, `tasks[${index}].${problem.path}`);
            throw invalid('PRESENTATION_INPUT_INVALID', error.message, `tasks[${index}]`);
          }
        }
      }
      try { document = renderTasksDocument({ data: parsed.data, write_plans: parsed.write_plans ?? [], rendering }); } catch (error) { throw invalid('DATA_BLOCK_INVALID', error.message); }
    }
    const result = validateTasksDocument(document, { project_slug: slug, scope, siblings: siblingsOf(root, slug, scope), stage, inventory, rendering, rubric_proof: flags['rubric-proof'] });
    const secret = hasSecretError(result.errors);
    return { valid: result.valid, errors: result.errors, result: { document: secret ? null : document, data: secret ? null : result.data, write_plans: secret ? [] : result.write_plans,
      ...(stage ? { warnings: secret ? [] : result.warnings ?? [] } : {}),
      ...(stage && result.valid ? { rubric_proof: result.rubric_proof } : {}) } };
  },

  presentation(root, { positional }) {
    if (positional.length !== 1 || positional[0] !== '-') throw usage('ARGUMENT_INVALID', 'presentation expects - and a JSON input on stdin');
    try {
      const input = JSON.parse(readStdin());
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('stdin must be one JSON object');
      const { kind, rendering, thresholds } = input;
      let data = input.data;
      if (kind === 'task' && Object.hasOwn(input, 'task')) {
        if (input.ticket_key != null && typeof input.ticket_key !== 'string') throw new TypeError('ticket_key must be a string or null');
        data = taskPresentationData(input.task, { siblings: input.siblings, ticket_key: input.ticket_key });
      }
      const selection = selectPresentation({ kind, data, rendering, thresholds });
      if (!Object.hasOwn(input, 'guide')) return { valid: true, errors: [], result: selection };
      if (kind !== 'user-guide') throw new TypeError('guide applies only to user-guide');
      const { valid, errors, result: guide } = checkGuideProcedure(input.guide, data, selection);
      return { valid, errors, result: { ...selection, guide } };
    } catch (error) {
      if (error instanceof TypeError || error instanceof SyntaxError) throw invalid('PRESENTATION_INPUT_INVALID', error.message);
      throw error;
    }
  },

  scan(root, { flags }) {
    const result = scanSecrets(readStdin(), { source: flags.source ?? 'stdin' });
    const errors = result.findings.map((finding) => ({ code: 'SECRET_FOUND', path: `line ${finding.line}`, message: `a ${finding.kind} value was found; use the redacted text` }));
    return { valid: errors.length === 0, errors, result };
  },

  balance() {
    const input = readJsonStdin();
    try {
      const members = input.members ?? [];
      const velocity = input.velocity_per_member;
      let assignments = input.assignments ?? [];
      let unassigned = [];
      if (Array.isArray(input.tasks)) {
        const suggested = suggestAssignees({ tasks: input.tasks, members, rules: input.rules ?? {}, velocity_per_member: velocity });
        unassigned = suggested.unassigned;
        assignments = suggested.assignments.map((entry) => ({ ...entry, points: input.tasks.find((task) => task.task_id === entry.task_id)?.points ?? 0 }));
      }
      const balance = balanceLoad({ members, assignments, velocity_per_member: velocity });
      return { valid: true, errors: [], result: { assignments, unassigned, balance } };
    } catch (error) {
      throw invalid('BALANCE_INVALID', error.message);
    }
  },

  'plan-approve'(root, { flags, positional }) {
    const stage = flags.stage;
    if (stage !== undefined && !['preview', 'approve'].includes(stage)) throw usage('ARGUMENT_INVALID', '--stage must be preview or approve');
    const runId = requireFlag(flags, 'run-id');
    const sourceRevision = requireFlag(flags, 'source-revision');
    const owner = requireFlag(flags, 'owner-repository-id');
    const role = requireFlag(flags, 'owner-repository-role');
    const moduleFlag = requireFlag(flags, 'owner-module-id');
    const approvedBy = stage === 'preview' ? undefined : requireFlag(flags, 'approved-by');
    const approvedAt = stage === 'preview' ? undefined : requireFlag(flags, 'approved-at');
    if (stage !== 'preview' && Number.isNaN(Date.parse(approvedAt))) throw usage('ARGUMENT_INVALID', '--approved-at must be an ISO-8601 timestamp');
    if (!positional[0]) throw usage('ARGUMENT_REQUIRED', 'plan-approve needs the tasks file');
    const tasks = loadTasks(root, positional[0], { rubric_proof: flags['rubric-proof'], require_rubric_proof: true });
    requireValidTasks(tasks);
    if (tasks.write_plans.some((entry) => entry?.run_id === runId)) throw invalid('WRITE_PLAN_DUPLICATE_RUN', `run ${runId} already has a write plan`);
    const input = readJsonStdin();
    const ignoreAttrs = Array.isArray(input.ignore_attrs) ? input.ignore_attrs.map(String) : [];
    const known = new Map(tasks.data.tasks.map((task) => [task.meta.task_id, task]));
    let configuredStyle;
    const ops = (Array.isArray(input.ops) ? input.ops : []).map((op, index) => {
      const task = known.get(op?.task_id);
      if (!task) throw invalid('OP_UNKNOWN_TASK', `${op?.task_id} is not a task of this document`, `ops[${index}]`);
      if (isUnassigned(task.meta.suggested_assignee) && [op, op.fields].some((fields) =>
        Object.keys(fields ?? {}).some((key) => /^assignees?(?:_?(?:account_?)?ids?)?$/iu.test(key)))) {
        throw invalid('UNASSIGNED_TRACKER_FIELD', 'omit the tracker assignee field for a task approved as unassigned', `ops[${index}]`);
      }
      const operation = { ...op };
      if (stage && op.op === 'create' && op.format === undefined && tasks.rendering.format !== undefined) {
        operation.format = tasks.rendering.format;
      }
      if (op.op === 'update') {
        const current = input.current?.[op.task_id];
        if (!current || current.content == null) throw invalid('CURRENT_REQUIRED', `the current ticket content for ${op.task_id} is required to take fingerprints`, `ops[${index}]`);
        operation.format = current.format;
        try {
          if (current.format === 'text' && typeof current.content !== 'string') throw new TypeError('text content must be a string');
          operation.fingerprints = ticketFingerprints({ format: current.format, current: current.content, task_id: op.task_id, ignore_attrs: ignoreAttrs });
        } catch (error) { throw invalid('CURRENT_INVALID', error.message, `ops[${index}]`); }
      }
      if (operation.migrate_markers !== undefined && !stage) throw invalid('MIGRATION_PREVIEW_REQUIRED', 'preview the marker migration at G7 and approve its exact digest', `ops[${index}]`);
      if (operation.marker_style === undefined) {
        configuredStyle ??= taskBreakdownConfig(root, tasks.file.slug, 'approval').rendering?.marker_style ?? 'html-comment';
        if (operation.format !== 'rich-json' || configuredStyle === 'readable') operation.marker_style = configuredStyle;
      }
      return operation;
    });
    let plan;
    try { plan = buildWritePlan({ project_slug: tasks.file.slug, scope: tasks.file.scope, run_id: runId, ops }); } catch (error) { throw invalid('OP_INVALID', error.message); }
    if (plan.secret_findings.length > 0) throw invalid('SECRET_VALUE_FORBIDDEN', 'an operation contains a secret-shaped value');
    const metadata = {
      ...(tasks.rubric_proof === undefined ? {} : { rubric_proof: tasks.rubric_proof }),
      owner_repository_id: owner,
      owner_repository_role: role,
      owner_module_id: moduleFlag === 'null' ? null : moduleFlag,
      source_revision: sourceRevision,
      repository_relative_path: tasks.file.relative,
      approved_by: approvedBy,
      approved_at: approvedAt,
    };
    if (stage) {
      const captured = nativeVerdict(stage, () => {
        const result = nativeCapture({ context: nativeContext(root, tasks.file, runId, metadata), plan, targets: input.targets,
          current: input.current, ignored: input.ignore_attrs ?? [], render(op, format, current) {
            const region = taskRegion(tasks, op.task_id, format);
            return { region, content: mergeApprovedTask(tasks, op, format, current, region).content };
          } });
        if (stage === 'approve') checkIntentPin(result.capture, flags['approved-intent']);
        return result;
      });
      if (!captured.valid || stage === 'preview') return captured;
    }
    const approval = approveWritePlan({ plan, ...metadata });
    if (approval.status !== 'approved') {
      return { valid: false, errors: [{ code: 'APPROVAL_FALLBACK', path: 'approval', message: approval.reason }], result: { fallback: approval.fallback } };
    }
    const block = { run_id: runId, ignore_attrs: ignoreAttrs, plan, approval };
    const document = renderTasksDocument({ data: tasks.data, write_plans: [...tasks.write_plans, block], rendering: tasks.rendering });
    const preimageProofs = Object.fromEntries(plan.ops.filter((op) => op.op === 'update').map(({ task_id }) =>
      [task_id, ticketPreimageProof(block, task_id, input.current[task_id].content)]));
    return { valid: true, errors: [], result: { block, document, preimage_proofs: preimageProofs } };
  },

  'plan-verify'(root, { flags, positional }) {
    const stage = flags.stage;
    if (stage !== undefined && !['pre-write', 'post-write'].includes(stage)) throw usage('ARGUMENT_INVALID', '--stage must be pre-write or post-write');
    const runId = requireFlag(flags, 'run-id');
    if (!positional[0]) throw usage('ARGUMENT_REQUIRED', 'plan-verify needs the tasks file');
    const tasks = loadTasks(root, positional[0]);
    requireValidTasks(tasks);
    const block = blockFor(tasks, runId);
    if (stage) {
      const taskId = requireFlag(flags, 'task-id');
      const input = readJsonStdin();
      return nativeVerdict(stage, () => nativeOperation({ stage, pin: flags['approved-intent'], input, block, taskId,
        context: nativeContext(root, tasks.file, runId, block.approval.artifact.metadata), mappings: tasks.data.tickets ?? {},
        siblingTicketKeys: tasks.sibling_ticket_keys,
        renderRegion: (id, format) => taskRegion(tasks, id, format) }));
    }
    const approved = new Set(block.plan.ops.map((op) => stableJson(op)));
    const ops = readJsonStdin().ops ?? [];
    if (!Array.isArray(ops) || ops.length === 0) throw usage('STDIN_INVALID', 'stdin must list the operations about to run');
    const errors = ops.flatMap((op, index) => (approved.has(stableJson(op)) ? [] : [{ code: 'OP_NOT_APPROVED', path: `ops[${index}]`, message: 'this operation differs from the approved write plan' }]));
    return { valid: errors.length === 0, errors, result: { run_id: runId, checked: ops.length } };
  },

  drift(root, { flags, positional }) {
    const runId = requireFlag(flags, 'run-id');
    const taskId = requireFlag(flags, 'task-id');
    if (!positional[0]) throw usage('ARGUMENT_REQUIRED', 'drift needs the tasks file');
    const tasks = loadTasks(root, positional[0]);
    requireValidTasks(tasks);
    const block = blockFor(tasks, runId);
    const op = approvedOp(block, taskId);
    if (op.op !== 'update') throw invalid('OP_NOT_APPROVED', `${taskId} is not an approved update`);
    const input = readJsonStdin();
    if (input.format !== op.format) throw invalid('FORMAT_MISMATCH', `the ticket was approved as ${op.format}`);
    const afterWrite = flags['after-write'];
    if (afterWrite && input.preimage == null) {
      throw invalid('PREIMAGE_REQUIRED', 'supply the ticket content used at approval to verify the read-back', 'preimage');
    }
    if (afterWrite && !flags['preimage-proof']) {
      throw invalid('PREIMAGE_PROOF_REQUIRED', 'supply --preimage-proof from the original plan-approve result', '--preimage-proof');
    }
    const ticket = { task_id: taskId, format: op.format, ignore_attrs: block.ignore_attrs ?? [] };
    const current = afterWrite ? input.preimage : input.content;
    let verdict;
    try {
      if (op.format === 'text' && typeof current !== 'string') throw new TypeError('text content must be a string');
      verdict = detectTicketDrift({ ...ticket, approved: op.fingerprints, current });
    } catch (error) { throw invalid('CURRENT_INVALID', error.message); }
    if (afterWrite) {
      if (verdict.changed || ticketPreimageProof(block, taskId, current) !== flags['preimage-proof']) {
        throw invalid('PREIMAGE_MISMATCH', 'the preimage does not match this operation in the approval session', 'preimage');
      }
      const merged = mergeApprovedTask(tasks, op, op.format, current);
      try {
        verdict = compareMergedTickets({ ...ticket, expected: merged.content, current: input.content });
      } catch (error) { throw invalid('CURRENT_INVALID', error.message); }
      const errors = [];
      if (verdict.regions.includes('outside')) errors.push({ code: 'OUTSIDE_CHANGED', path: 'outside', message: 'content outside the owned region changed during the write' });
      if (verdict.regions.includes('inside')) errors.push({ code: 'REGION_MISMATCH', path: 'inside', message: 'the owned region does not match the approved merge' });
      return { valid: errors.length === 0, errors, result: { ...verdict, after_write: true } };
    }
    const errors = verdict.changed ? [{ code: 'TICKET_CHANGED', path: verdict.regions.join(','), message: 'the ticket changed after approval; ask again before writing' }] : [];
    return { valid: !verdict.changed, errors, result: verdict };
  },

  merge(root, { flags, positional }) {
    const runId = requireFlag(flags, 'run-id');
    const taskId = requireFlag(flags, 'task-id');
    const format = requireFlag(flags, 'format');
    if (!['text', 'rich-json'].includes(format)) throw usage('ARGUMENT_INVALID', '--format must be text or rich-json');
    if (!positional[0]) throw usage('ARGUMENT_REQUIRED', 'merge needs the tasks file');
    const tasks = loadTasks(root, positional[0]);
    requireValidTasks(tasks);
    const block = blockFor(tasks, runId);
    const op = approvedOp(block, taskId);
    if (op.format !== undefined && op.format !== format) throw invalid('FORMAT_MISMATCH', `the ticket was approved as ${op.format}`);
    const input = readJsonStdin();
    const current = input.content ?? (format === 'text' ? '' : { type: 'doc', version: 1, content: [] });
    return { valid: true, errors: [], result: mergeApprovedTask(tasks, op, format, current) };
  },

  sources() {
    const input = readJsonStdin();
    const outcome = sourceGuidance({ sources: input?.sources, language: input?.language ?? 'en' });
    if (!outcome.valid) return { valid: false, errors: outcome.errors, result: null };
    return { valid: true, errors: [], result: { groups: outcome.groups, table: outcome.table, redactions: outcome.redactions } };
  },

  report(root, { positional }) {
    if (!positional[0]) throw usage('ARGUMENT_REQUIRED', 'report needs the tasks file');
    const tasks = loadTasks(root, positional[0]);
    if (!tasks.valid) return { valid: false, errors: tasks.errors, result: { table: null } };
    return { valid: true, errors: [], result: { table: renderReport(reportRows(tasks.data), { language: tasks.data.language ?? 'en' }) } };
  },
};

function main(argv) {
  let command = argv[0] ?? null;
  let root = null;
  if (HELP_FLAGS.includes(command)) {
    return { exitCode: 0, output: { command: 'help', root: null, valid: true, errors: [], result: { usage: USAGE, exit_codes: { 0: 'valid', 1: 'invalid', 2: 'usage or I/O error' }, commands: COMMAND_HELP } } };
  }
  try {
    const parsed = parseArgs(argv);
    command = parsed.command ?? null;
    if (!COMMANDS.includes(command)) throw usage('COMMAND_UNKNOWN', `command must be one of ${COMMANDS.join(', ')}; run check.mjs --help for usage`);
    if (command !== 'compact-preview') root = resolveRoot(parsed.flags);
    const outcome = handlers[command](root, parsed);
    return { exitCode: outcome.valid ? 0 : 1, output: { command, root, valid: outcome.valid, errors: outcome.errors, result: outcome.result ?? null } };
  } catch (error) {
    if (error instanceof CheckError) {
      return { exitCode: error.exitCode, output: { command, root, valid: false, errors: [error.issue, ...(error.extra ?? [])], result: null } };
    }
    return { exitCode: 2, output: { command, root, valid: false, errors: [{ code: 'INTERNAL_ERROR', path: '(cli)', message: error?.message ?? String(error) }], result: null } };
  }
}

const { exitCode, output } = main(process.argv.slice(2));
process.stdout.write(`${JSON.stringify(output)}\n`);
process.exitCode = exitCode;
