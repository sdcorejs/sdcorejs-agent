// Deterministic design review benchmark (architecture PC-010, AC-019).
//
// `runBenchmark(corpus, detectors)` turns each case into finding contract v2
// objects with the supplied detectors, applies the PC-010 match rule and
// returns per-class recall, misses, false positives and insufficient-evidence
// accuracy. Its output depends only on the corpus and the detectors: it does no
// I/O of its own, reads no clock and draws no random value. It opens no
// browser, sends no request and calls no model (B-004). File reads happen in
// `loadCorpus` and inside the detectors, which read the visual library under
// test.
//
// Usage: node authoring/evals/design-review-benchmark/run.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DESIGN_REVIEW_DIMENSIONS, DESIGN_REVIEW_PROFILES, DESIGN_REVIEW_STATES, DESIGN_REVIEW_VIEWPORTS,
  isObjectiveFinding, parseDesignReviewTarget, scoreDesignReview,
} from '../../../_refs/shared/design-review.mjs';
import { validateFindingV2 } from '../../../_refs/shared/review-contract.mjs';

export const BENCHMARK_DIR = fileURLToPath(new URL('./', import.meta.url));
export const CASES_DIR = path.join(BENCHMARK_DIR, 'cases');
export const CASE_CLASSES = Object.freeze(['clean', 'defect', 'insufficient']);
export const CASE_PROFILES = Object.freeze(['ops', 'dashboard', 'web']);
export const INPUT_KINDS = Object.freeze(['design-json', 'html', 'frame-note', 'none']);
export const LABEL_DETECTABILITY = Object.freeze(['deterministic', 'judgement']);
/** Name of the craft capture fixture that sits beside an `html` input. */
export const CAPTURE_FILE = 'capture.json';
/** A design.json may carry this value; the runner binds it to the library under test. */
export const CURRENT_LIBRARY = 'current';

const CASE_KEYS = Object.freeze(['id', 'class', 'profile', 'input', 'viewports', 'states', 'labels']);
const LABEL_KEYS = Object.freeze(['rubric_dimension', 'rule_id', 'target', 'detectable']);
const CASE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RULE_ID = /^UX-[A-Z0-9]+(?:-[A-Z0-9]+)+$/;
const ALL_STATES = Object.freeze([...DESIGN_REVIEW_STATES.base, ...DESIGN_REVIEW_STATES.modifiers]);

// Renderer guard and slot validator messages that carry a review rule. Any
// other message is reported as an unmapped error, never as a finding with an
// invented rule.
const RENDER_GUARDS = Object.freeze([
  { message: 'Media needs alt text', rubric_dimension: 'accessibility', rule_id: 'UX-A11Y-NAME', severity: 'High',
    impact: 'An image renders without a text alternative, so screen reader users miss what it shows.',
    required_fix: 'Give the media slot alt text that states what the image shows.' },
  { message: 'Button needs a label', rubric_dimension: 'accessibility', rule_id: 'UX-A11Y-NAME', severity: 'High',
    impact: 'An action renders without a name, so users cannot tell what it does.',
    required_fix: 'Give every action a visible label.' },
  { message: 'Data table needs a caption', rubric_dimension: 'accessibility', rule_id: 'UX-A11Y-NAME', severity: 'High',
    impact: 'A data table lacks a caption, so the renderer drops it or the table has no accessible name.',
    required_fix: 'Give the table a caption that names the records it lists.' },
  { message: 'Chart title, description, unit and period are required text', rubric_dimension: 'dataviz-ia',
    rule_id: 'UX-CHART-INTEGRITY', severity: 'Important',
    impact: 'A chart lacks its title, description, unit or period, so the renderer drops it or readers cannot tell what the values measure.',
    required_fix: 'Give the chart a title, a description, a unit and a period.' },
  { message: 'pricing highlights at most one plan', rubric_dimension: 'conversion', rule_id: 'UX-WEB-ACTION',
    severity: 'Important',
    impact: 'Two pricing plans are highlighted, so the page offers two competing primary calls to action.',
    required_fix: 'Highlight one recommended plan and render the other plan actions as secondary.' },
]);

// Collection and state rules for a state the brief requires but the template cannot draw.
const STATE_RULES = Object.freeze({
  empty: 'UX-CRAFT-10', 'no-results': 'UX-CRAFT-10', error: 'UX-CRAFT-10',
  loading: 'UX-STATE-DATA', 'permission-denied': 'UX-STATE-DATA', stale: 'UX-STATE-DATA',
  saving: 'UX-STATE-FEEDBACK', 'read-only': 'UX-STATE-FEEDBACK',
  validation: 'UX-STATE-RECOVERY', conflict: 'UX-STATE-RECOVERY',
  'bulk-select': 'UX-TABLE-SELECTION',
});

// Measured craft rules and the rubric dimension each one serves.
const CRAFT_RULES = Object.freeze({
  'UX-CRAFT-01': { rubric_dimension: 'consistency', severity: 'Medium',
    impact: 'A second accent hue competes with the action accent, so color no longer marks what to act on.',
    required_fix: 'Render non-action emphasis in the text or status roles and keep one accent hue.' },
  'UX-CRAFT-02': { rubric_dimension: 'hierarchy', severity: 'Medium',
    impact: 'Text sizes or weights fall outside the type scale, so the reading order is unclear.',
    required_fix: 'Use the type scale sizes and weights for every text role.' },
  'UX-CRAFT-03': { rubric_dimension: 'consistency', severity: 'Minor',
    impact: 'Content edges do not share alignment lines, so the layout reads as unordered.',
    required_fix: 'Align sibling content to shared edges.' },
  'UX-CRAFT-04': { rubric_dimension: 'consistency', severity: 'Minor',
    impact: 'Spacing falls off the spacing scale, so grouping is uneven.',
    required_fix: 'Use spacing scale values for padding, margins and gaps.' },
  'UX-CRAFT-07': { rubric_dimension: 'hierarchy', severity: 'Medium',
    impact: 'One region shows more than one primary action, so users cannot tell which action comes first.',
    required_fix: 'Keep one primary action per region and render the others as secondary.' },
  'UX-CRAFT-08': { rubric_dimension: 'consistency', severity: 'Minor',
    impact: 'Container radius or nesting departs from the tokens, so surfaces look inconsistent.',
    required_fix: 'Use one container level per region with the token radius.' },
  'UX-CRAFT-09': { rubric_dimension: 'consistency', severity: 'Minor',
    impact: 'Icons or toolbar controls mix sizes, so the toolbar reads as uneven.',
    required_fix: 'Use one icon size per control size and equal toolbar control heights.' },
});

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
/** Text is hashed with LF line ends so a CRLF checkout yields the same digest. */
export const normalizeText = (text) => text.replace(/\r\n/g, '\n');
export const textSha256 = (text) => sha256(normalizeText(text));

/**
 * Checks one case.json against the PC-010 shape. `files` lists the names that
 * sit beside it. Returns error strings.
 */
export function validateCase(value, files = []) {
  if (!isObject(value)) return ['case must be an object'];
  const errors = [];
  for (const key of Object.keys(value)) if (!CASE_KEYS.includes(key)) errors.push(`unknown case field ${key}`);
  for (const key of CASE_KEYS) if (!Object.hasOwn(value, key)) errors.push(`case lacks ${key}`);
  if (typeof value.id !== 'string' || !CASE_ID.test(value.id)) errors.push('id must be kebab-case');
  if (!CASE_CLASSES.includes(value.class)) errors.push(`class must be one of ${CASE_CLASSES.join(', ')}`);
  if (!CASE_PROFILES.includes(value.profile)) errors.push(`profile must be one of ${CASE_PROFILES.join(', ')}`);
  const input = value.input;
  if (!isObject(input) || Object.keys(input).some((key) => !['kind', 'path'].includes(key)) || !INPUT_KINDS.includes(input.kind)) {
    errors.push(`input must be {kind, path?} with kind ${INPUT_KINDS.join(', ')}`);
  } else if (input.kind === 'none') {
    if (input.path !== undefined) errors.push('input of kind none has no path');
  } else if (typeof input.path !== 'string' || !/^[a-z0-9][a-z0-9.-]*$/.test(input.path) || !files.includes(input.path)) {
    errors.push('input.path must name a file beside case.json');
  } else if (input.kind === 'html' && !files.includes(CAPTURE_FILE)) {
    errors.push(`an html input needs ${CAPTURE_FILE} beside it`);
  }
  const viewports = Object.keys(DESIGN_REVIEW_VIEWPORTS);
  if (!Array.isArray(value.viewports) || value.viewports.length === 0 || new Set(value.viewports).size !== value.viewports.length ||
    !value.viewports.every((name) => viewports.includes(name))) {
    errors.push(`viewports must list unique names of ${viewports.join(', ')}`);
  }
  if (!Array.isArray(value.states) || !value.states.includes('data') || new Set(value.states).size !== value.states.length ||
    !value.states.every((state) => ALL_STATES.includes(state))) {
    errors.push('states must list unique state ids and include data');
  }
  if (!Array.isArray(value.labels)) errors.push('labels must be a list');
  else {
    value.labels.forEach((label, index) => {
      const where = `labels[${index}]`;
      if (!isObject(label) || Object.keys(label).length !== LABEL_KEYS.length || !LABEL_KEYS.every((key) => Object.hasOwn(label, key))) {
        errors.push(`${where} must be {${LABEL_KEYS.join(', ')}}`);
        return;
      }
      if (!DESIGN_REVIEW_DIMENSIONS.includes(label.rubric_dimension)) errors.push(`${where} rubric_dimension is unknown`);
      if (typeof label.rule_id !== 'string' || !RULE_ID.test(label.rule_id)) errors.push(`${where} rule_id must be a UX rule id`);
      if (parseDesignReviewTarget(label.target) === null) errors.push(`${where} target does not follow the target grammar`);
      if (!LABEL_DETECTABILITY.includes(label.detectable)) errors.push(`${where} detectable must be deterministic or judgement`);
    });
    if (value.class === 'clean' && value.labels.length > 0) errors.push('a clean case has no labels');
    if (value.class === 'defect' && !value.labels.some((label) => label?.detectable === 'deterministic')) {
      errors.push('a defect case needs at least one deterministic label');
    }
  }
  return errors;
}

/** Reads every case folder in id order. Throws when a case does not follow the shape. */
export function loadCorpus(dir = CASES_DIR) {
  const corpus = [];
  for (const id of readdirSync(dir).sort()) {
    const caseDir = path.join(dir, id);
    if (!statSync(caseDir).isDirectory()) continue;
    const names = readdirSync(caseDir).sort();
    const files = Object.fromEntries(names.map((name) => [name, normalizeText(readFileSync(path.join(caseDir, name), 'utf8'))]));
    if (!Object.hasOwn(files, 'case.json')) throw new TypeError(`cases/${id} has no case.json`);
    const value = JSON.parse(files['case.json']);
    const errors = validateCase(value, names.filter((name) => name !== 'case.json'));
    if (value?.id !== id) errors.push('id must equal the folder name');
    if (errors.length) throw new TypeError(`cases/${id}: ${errors.join('; ')}`);
    corpus.push({ id, case: value, files });
  }
  return corpus;
}

/**
 * SHA-256 of the corpus: every file under `dir` in sorted POSIX path order,
 * each as `<path>\0<content with LF line ends>\0`.
 */
export function corpusSha256(dir = CASES_DIR) {
  const hash = createHash('sha256');
  const visit = (current, prefix) => {
    for (const name of readdirSync(current).sort()) {
      const full = path.join(current, name);
      const relative = prefix ? `${prefix}/${name}` : name;
      if (statSync(full).isDirectory()) visit(full, relative);
      else hash.update(`${relative}\0`).update(normalizeText(readFileSync(full, 'utf8'))).update('\0');
    }
  };
  visit(dir, '');
  return hash.digest('hex');
}

/** SHA-256 of one text file with LF line ends. */
export const fileSha256 = (file) => textSha256(readFileSync(file, 'utf8'));

// ---------------------------------------------------------------------------
// Findings
// ---------------------------------------------------------------------------

function buildFinding(caseValue, sequence, fields) {
  const externalRef = `benchmark:${caseValue.id}`;
  const finding = {
    finding_version: 2,
    id: `BM-${caseValue.id}-${sequence}`,
    kind: 'uiux',
    rubric_dimension: fields.rubric_dimension,
    target: fields.target,
    evidence: fields.evidence,
    severity: fields.severity,
    dimension: fields.classification === 'accessibility' ? 'accessibility' : 'code',
    impact: fields.impact,
    required_fix: fields.required_fix,
    verification_status: 'verified',
    subject: { kind: 'external', external_ref: externalRef },
    repairable: false,
    locator: `${externalRef}#${fields.target}`,
    uiux: {
      classification: fields.classification,
      evidence_kind: fields.evidence_kind,
      rule_id: fields.rule_id,
      verification: fields.verification,
      ...(fields.limitation ? { limitation: fields.limitation } : {}),
    },
  };
  const verdict = validateFindingV2(finding);
  if (!verdict.ok) throw new TypeError(`runner built an invalid finding for ${caseValue.id}: ${verdict.errors.join('; ')}`);
  return finding;
}

const viewportOf = (name) => ({ name, width_px: DESIGN_REVIEW_VIEWPORTS[name] });
const stateOf = (state) => (DESIGN_REVIEW_STATES.base.includes(state)
  ? { base: state, modifiers: [] } : { base: 'data', modifiers: [state] });
const SOURCE_LIMITATION = 'Deterministic check of design.json tokens, template states and renderer guards; '
  + 'no browser capture, so layout, keyboard and reflow stay NOT RUN.';

function designFindings(entry, design) {
  const caseValue = entry.case;
  const out = { findings: [], unmapped_errors: [], design_errors: [], capture_errors: [], dimensions: {} };
  const errors = design.validate(entry.design);
  if (errors.length) {
    out.design_errors = errors;
    return out;
  }
  const evidence = (state = 'data') => ({ ref: `case:${caseValue.id}/${caseValue.input.path}`,
    viewport: viewportOf(caseValue.viewports[0]), state: stateOf(state) });
  const add = (fields) => out.findings.push(buildFinding(caseValue, out.findings.length + 1, {
    classification: fields.rubric_dimension === 'accessibility' ? 'accessibility' : 'functional',
    evidence_kind: 'source', limitation: SOURCE_LIMITATION, evidence: evidence(fields.state), ...fields,
  }));

  const failures = design.contrast(design.theme(entry.design));
  if (failures.length) {
    const pairs = failures.map((f) => `${f.mode} ${f.pair} ${f.ratio}:1 under ${f.min}:1`).join(', ');
    add({ rubric_dimension: 'accessibility', rule_id: 'UX-A11Y-CONTRAST', target: 'selector:.pp-frame', severity: 'High',
      impact: `Theme color pairs miss their contrast floor (${pairs}), so text or controls are hard to read.`,
      required_fix: 'Restore token values that meet 4.5:1 for text and 3:1 for non-text pairs.',
      verification: 'Run checkThemeContrast on the theme after overrides and confirm no failure.' });
  }

  const regions = design.regions(entry.design);
  if (regions.length === 0) {
    out.unmapped_errors.push(`template ${entry.design.template?.id} declares no regions, so region and state checks did not run`);
  }
  for (const region of regions) {
    // A block may drop invalid slot content without an error, so each slot is
    // also checked with the validator its renderer uses.
    const messages = new Set(design.slotErrors(entry.design, region.id));
    try {
      design.renderRegion(entry.design, region.id);
    } catch (error) {
      // Strict blocks annotate a slot error with its name or index. Count the
      // same guard once, but keep unrelated rejections as unmapped errors.
      if (![...messages].some(text => error.message.endsWith(`: ${text}`))) messages.add(error.message);
    }
    const guards = new Map();
    for (const message of messages) {
      const guard = RENDER_GUARDS.find((item) => item.message === message);
      if (!guard) out.unmapped_errors.push(`region ${region.id}: ${message}`);
      else if (!guards.has(guard.rule_id)) guards.set(guard.rule_id, guard);
    }
    for (const guard of guards.values()) {
      add({ rubric_dimension: guard.rubric_dimension, rule_id: guard.rule_id, target: `region:${region.id}`,
        severity: guard.severity, impact: guard.impact, required_fix: guard.required_fix,
        verification: `Render region ${region.id} again and confirm the renderer guard passes.` });
    }
  }

  const missing = regions.length === 0 ? []
    : caseValue.states.filter((state) => state !== 'data' && !design.drawsState(entry.design, state));
  if (missing.length) {
    const dataRegion = regions.find((region) => region.data_region) ?? regions[0];
    const byRule = new Map();
    for (const state of missing) byRule.set(STATE_RULES[state], [...(byRule.get(STATE_RULES[state]) ?? []), state]);
    for (const [ruleId, states] of byRule) {
      add({ rubric_dimension: 'interaction', rule_id: ruleId, target: `region:${dataRegion.id}`, severity: 'Important',
        state: states[0],
        impact: `The template cannot draw the required ${states.join(', ')} state, so users meet a blank or misleading region.`,
        required_fix: `Use a template that declares the ${states.join(', ')} state with its next action, or add it to the template.`,
        verification: `Validate the design in the ${states.join(', ')} state and confirm the template accepts it.` });
    }
  }
  out.dimensions.feasibility = { status: 'verified', score: out.unmapped_errors.length ? 0 : 2,
    evidence_refs: [`case:${caseValue.id}/${caseValue.input.path}`] };
  out.has_charts = regions.some((region) => region.has_chart);
  return out;
}

function craftFindings(entry, craft) {
  const caseValue = entry.case;
  const out = { findings: [], unmapped_errors: [], design_errors: [], capture_errors: [], dimensions: {} };
  const capture = JSON.parse(entry.files[CAPTURE_FILE]);
  const page = entry.files[caseValue.input.path];
  const provenance = isObject(capture.provenance) ? { ...capture.provenance } : undefined;
  // A capture binds to the page it was taken from; any other hash is no provenance.
  if (provenance && provenance.capture_sha256 !== textSha256(page)) delete provenance.capture_sha256;
  const result = craft.score({ records: capture.records, profile: caseValue.profile, theme_id: capture.theme_id,
    provenance, tropes: capture.tropes ?? [] });
  if (result.status !== 'verified') {
    out.capture_errors.push(`craft scoring returned ${result.status}`);
    return out;
  }
  out.scored = true;
  const declared = typeof provenance?.viewport === 'string' ? provenance.viewport : provenance?.viewport?.name;
  const viewport = Object.hasOwn(DESIGN_REVIEW_VIEWPORTS, declared ?? '') ? declared : caseValue.viewports[0];
  const groups = new Map();
  for (const issue of result.issues) {
    const key = `${issue.rule_id}\0${issue.path}`;
    groups.set(key, [...(groups.get(key) ?? []), issue]);
  }
  for (const issues of groups.values()) {
    const { rule_id: ruleId, path: issuePath } = issues[0];
    const rule = CRAFT_RULES[ruleId];
    const target = `selector:${issuePath}`;
    if (!rule || parseDesignReviewTarget(target) === null) {
      out.unmapped_errors.push(`craft issue ${ruleId} at ${issuePath}`);
      continue;
    }
    const observed = issues.map((issue) => `${issue.metric} ${issue.observed} (expected ${issue.expected})`).join(', ');
    out.findings.push(buildFinding(caseValue, out.findings.length + 1, {
      rubric_dimension: rule.rubric_dimension, rule_id: ruleId, target, severity: rule.severity,
      classification: 'functional', evidence_kind: 'rendered',
      evidence: { ref: `capture:${caseValue.id}-${viewport}-data`, viewport: viewportOf(viewport), state: stateOf('data'),
        ...(provenance?.capture_sha256 ? { capture_sha256: provenance.capture_sha256 } : {}) },
      impact: `${rule.impact} Measured: ${observed}.`,
      required_fix: rule.required_fix,
      verification: 'Capture the page again at the same viewport and re-score the craft records.',
    }));
  }
  return out;
}

/** Turns one case into findings and a design review verdict. */
export function runCase(entry, detectors) {
  const caseValue = entry.case;
  let out = { findings: [], unmapped_errors: [], design_errors: [], capture_errors: [], dimensions: {}, has_charts: false };
  let reason = 'No input was supplied, so no check could run.';
  if (caseValue.input.kind === 'design-json') {
    if (!detectors.design) reason = 'No design.json detector exists at this revision.';
    else {
      const design = JSON.parse(entry.files[caseValue.input.path]);
      if (design.library_revision === CURRENT_LIBRARY) design.library_revision = detectors.design.libraryRevision();
      out = { ...out, ...designFindings({ ...entry, design }, detectors.design) };
      reason = out.design_errors.length
        ? 'The design does not validate, so it cannot be rendered or checked.'
        : 'A rendered capture at each required viewport and state is needed; the deterministic runner has none.';
    }
  } else if (caseValue.input.kind === 'html') {
    if (!detectors.craft) reason = 'No craft detector exists at this revision.';
    else {
      out = { ...out, ...craftFindings(entry, detectors.craft) };
      reason = out.scored
        ? 'The craft records cover craft metrics only; the other checks need a reviewer or a browser.'
        : 'The capture has no matching provenance, so craft scoring is NOT RUN.';
    }
  } else if (caseValue.input.kind === 'frame-note') {
    reason = 'A frame note is prose; no deterministic check reads it.';
  }
  const profile = DESIGN_REVIEW_PROFILES[caseValue.profile];
  const dimensions = {};
  for (const id of [...profile.required, ...profile.with_charts]) {
    dimensions[id] = out.dimensions[id] ?? { score: null, status: 'not-run', evidence_refs: [], reason };
  }
  const review = scoreDesignReview({ profile: caseValue.profile, dimensions, has_charts: out.has_charts === true });
  return {
    id: caseValue.id,
    class: caseValue.class,
    profile: caseValue.profile,
    verdict: review.verdict,
    verified_dimensions: Object.entries(dimensions).filter(([, value]) => value.status === 'verified').map(([id]) => id),
    findings: out.findings,
    unmapped_errors: out.unmapped_errors,
    design_errors: out.design_errors,
    capture_errors: out.capture_errors,
  };
}

const sameLabel = (finding, label) => finding.rubric_dimension === label.rubric_dimension &&
  finding.uiux.rule_id === label.rule_id && finding.target === label.target;
const labelKey = (label) => `${label.rubric_dimension} ${label.rule_id} ${label.target}`;
const ratio = (part, whole) => (whole === 0 ? null : Math.round((part / whole) * 10000) / 10000);

/** Applies the PC-010 match rule and expected outcome to one case result. */
export function gradeCase(entry, result) {
  const labels = entry.case.labels;
  const objective = result.findings.filter(isObjectiveFinding);
  const deterministic = labels.filter((label) => label.detectable === 'deterministic');
  const detected = deterministic.filter((label) => result.findings.some((finding) => sameLabel(finding, label)));
  const missed = deterministic.filter((label) => !detected.includes(label));
  const falsePositives = entry.case.class === 'insufficient' ? []
    : objective.filter((finding) => entry.case.class === 'clean' || !labels.some((label) => sameLabel(finding, label)));
  const verifiedFindings = result.findings.filter((finding) => finding.verification_status === 'verified');
  // Keep PC-010 raw matches for historical comparison. Require a verified
  // objective finding for credit and distinguish unchecked controls from passes.
  const verifiedDetected = deterministic.filter((label) =>
    verifiedFindings.some((finding) => isObjectiveFinding(finding) && sameLabel(finding, label)));
  const checked = result.verified_dimensions.length > 0 || verifiedFindings.length > 0;
  // A clean or defect input that the detector cannot check has drifted from the
  // library; it is a fixture error, never a silent pass or miss. Insufficient
  // cases exist to carry such inputs.
  const fixtureErrors = entry.case.class === 'insufficient' ? [] : [
    ...result.design_errors.map((error) => `design: ${error}`),
    ...result.capture_errors.map((error) => `capture: ${error}`),
    ...result.unmapped_errors.map((error) => `unmapped: ${error}`),
  ];
  let correct;
  if (entry.case.class === 'clean') correct = checked && objective.length === 0;
  else if (entry.case.class === 'defect') correct = checked && verifiedDetected.length === deterministic.length;
  else correct = result.verdict === 'not-verified' && verifiedFindings.length === 0;
  correct = correct && fixtureErrors.length === 0;
  return {
    id: result.id,
    class: entry.case.class,
    profile: entry.case.profile,
    correct,
    verdict: result.verdict,
    verified_dimensions: result.verified_dimensions,
    deterministic_labels: deterministic.length,
    checked,
    verified_detected: verifiedDetected.map(labelKey),
    detected: detected.map(labelKey),
    missed: missed.map(labelKey),
    false_positives: falsePositives.map((finding) => `${finding.rubric_dimension} ${finding.uiux.rule_id} ${finding.target}`),
    judgement_labels: labels.length - deterministic.length,
    verified_findings: verifiedFindings.length,
    unmapped_errors: result.unmapped_errors,
    design_errors: result.design_errors,
    capture_errors: result.capture_errors,
    fixture_errors: fixtureErrors,
  };
}

/**
 * Pure benchmark run. `corpus` comes from loadCorpus; `detectors` from
 * loadCurrentDetectors or the baseline adapter. Returns plain JSON.
 */
export function runBenchmark(corpus, detectors) {
  const cases = corpus.map((entry) => gradeCase(entry, runCase(entry, detectors)));
  const byClass = (name) => cases.filter((item) => item.class === name);
  const clean = byClass('clean');
  const defect = byClass('defect');
  const insufficient = byClass('insufficient');
  const labels = defect.reduce((sum, item) => sum + item.deterministic_labels, 0);
  const verified = defect.reduce((sum, item) => sum + item.verified_detected.length, 0);
  const detected = defect.reduce((sum, item) => sum + item.detected.length, 0);
  return {
    detectors: detectors.id,
    classes: {
      clean: {
        cases: clean.length,
        unchecked: clean.filter((item) => !item.checked).map((item) => item.id),
        correct: clean.filter((item) => item.correct).length,
        false_positives: clean.reduce((sum, item) => sum + item.false_positives.length, 0),
      },
      defect: {
        cases: defect.length,
        correct: defect.filter((item) => item.correct).length,
        deterministic_labels: labels,
        detected,
        recall: ratio(detected, labels),
        verified_detected: verified,
        verified_recall: ratio(verified, labels),
        misses: defect.flatMap((item) => item.missed.map((label) => `${item.id}: ${label}`)),
        false_positives: defect.reduce((sum, item) => sum + item.false_positives.length, 0),
        judgement_labels_not_scored: defect.reduce((sum, item) => sum + item.judgement_labels, 0),
      },
      insufficient: {
        cases: insufficient.length,
        correct: insufficient.filter((item) => item.correct).length,
        accuracy: ratio(insufficient.filter((item) => item.correct).length, insufficient.length),
      },
    },
    fixture_errors: cases.flatMap((item) => item.fixture_errors.map((error) => `${item.id}: ${error}`)),
    cases,
  };
}

// ---------------------------------------------------------------------------
// Current detectors
// ---------------------------------------------------------------------------

/**
 * Loads the detectors of this checkout: design.json validation, theme contrast,
 * template state support, renderer guards and slot validators from the visual
 * library, and craft scoring with surface profiles and capture provenance.
 */
export async function loadCurrentDetectors() {
  const library = await import('../../../_refs/design/visual-library/library.mjs');
  const template = await import('../../../_refs/design/visual-library/render-template.mjs');
  const tokens = await import('../../../_refs/design/visual-library/tokens.mjs');
  const shared = await import('../../../_refs/design/visual-library/render-shared.mjs');
  const charts = await import('../../../_refs/design/visual-library/charts.mjs');
  const blocks = await import('../../../_refs/design/visual-library/blocks.mjs');
  const craft = await import('../../../_refs/shared/visual-craft.mjs');
  const catalog = library.loadCatalogV2();
  const blockById = new Map(catalog.blocks.map((block) => [block.id, block]));
  const templateOf = (design) => catalog.templates.find((t) => t.id === design.template.id);
  // A legacy pattern template has no regions; its designs get no region checks.
  const regionsOf = (design) => templateOf(design).variants.find((v) => v.id === design.template.variant).regions ?? [];
  const pointer = (doc, at) => at.slice(1).split('/').reduce((node, key) => (isObject(node) && Object.hasOwn(node, key) ? node[key] : undefined), doc);
  // Mirrors the region step of renderDesignDocument so a guard names its region.
  const regionContext = (design, regionId) => {
    const tpl = templateOf(design);
    const region = regionsOf(design).find((r) => r.id === regionId);
    const english = /^en(?:-|$)/i.test(design.locale);
    const labels = english
      ? { ...library.PREVIEW_LABELS, ...shared.SHARED_LABELS, ...catalog.labels[tpl.profile], ...design.labels }
      : { ...design.labels };
    const slots = pointer(design.content, region.bind ?? `/regions/${region.id}`) ?? {};
    const ctx = Object.freeze({ labels, locale: design.locale, profile: tpl.profile, viewport: design.viewport,
      state: design.state.base, strict: true, ids: (name) => `${region.id}-${name}`, regionId: id => id });
    return { block: blockById.get(region.block), slots, ctx };
  };
  const rejection = (render) => {
    try {
      render();
      return [];
    } catch (error) {
      if (error instanceof TypeError) return [error.message];
      throw error;
    }
  };
  return {
    id: 'current',
    design: {
      libraryRevision: () => library.libraryRevision(),
      // Keep slot failures attributable to their region. A selected panel or modifier
      // needs a real frame since the catalog alone cannot verify its availability.
      validate: (design) => design?.state?.base !== 'data' || design?.state?.modifiers?.length
        ? template.validateDesignForPreview(design, { catalog })
        : library.validateDesign(design, { catalog }),
      theme: (design) => template.designTheme(design, { catalog }),
      contrast: (theme) => tokens.checkThemeContrast(theme).failures,
      regions: (design) => regionsOf(design).map((region) => ({
        id: region.id,
        data_region: !template.CHROME_REGION_IDS.includes(region.id) && !template.PERSISTENT_REGION_IDS.includes(region.id),
        has_chart: Object.values(blockById.get(region.block).slots).includes('chart'),
      })),
      renderRegion: (design, regionId) => {
        const { block, slots, ctx } = regionContext(design, regionId);
        return blocks.renderBlock(block, slots, ctx);
      },
      // Chart, KPI and table slots run through the validator their renderer
      // uses, because a block may omit rejected content without an error.
      slotErrors: (design, regionId) => {
        const { block, slots, ctx } = regionContext(design, regionId);
        const errors = [];
        for (const [name, type] of Object.entries(block.slots)) {
          const value = isObject(slots) ? slots[name] : undefined;
          if (value === undefined || value === null) continue;
          if (type === 'chart') errors.push(...rejection(() => charts.renderChart({ ...value, id: ctx.ids('chart') })));
          else if (type === 'table') errors.push(...rejection(() => shared.dataTable(value, ctx.labels)));
          else if (type === 'list' && Array.isArray(value)) {
            value.forEach((item, index) => {
              if (isObject(item) && item.type === 'kpi') errors.push(...rejection(() => shared.kpiTile({ ...item, id: ctx.ids(`k${index + 1}`) })));
            });
          }
        }
        return errors;
      },
      drawsState: (design, state) => rejection(() => template.renderDesignFragment(
        { ...design, state: stateOf(state) }, { catalog, scope: 'benchmark' }
      )).length === 0,
    },
    craft: {
      score: ({ records, profile, theme_id: themeId, provenance, tropes }) => {
        const theme = library.loadThemeV2(themeId ?? library.DEFAULT_THEME_BY_PROFILE[profile], { catalog });
        const result = craft.scoreCraftEvidence({ records, profile, scale: tokens.themeCraftScale(theme),
          expressiveness: theme.expressiveness, provenance, tropes });
        return { status: result.status, issues: result.issues ?? [] };
      },
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runBenchmark(loadCorpus(), await loadCurrentDetectors());
  console.log(JSON.stringify(result, null, 2));
  if (result.fixture_errors.length) {
    console.error(`Fixture errors (regenerate these cases from the current library):\n${result.fixture_errors.join('\n')}`);
    process.exitCode = 1;
  }
}
