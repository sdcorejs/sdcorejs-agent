/**
 * Design review rubric v2 (architecture PC-007).
 *
 * Pure leaf module: it imports nothing and reads no clock, randomness,
 * environment or files. The rubric prose (criteria, evidence, 0-2 anchors,
 * objective versus aesthetic split, finding template) lives in
 * `review-design-rubric.md`; the finding contract v2 (PC-008) lives in
 * `review-contract.mjs` and reuses the ids exported here.
 *
 * - `scoreDesignReview` turns per-dimension results into a verdict with the
 *   precedence not-verified > rework > polish > pass. A required dimension
 *   that is absent or `not-run` always yields `not-verified`; aesthetic notes
 *   never change the verdict.
 * - `parseDesignReviewTarget` reads the `target` grammar that the benchmark
 *   matches on.
 *
 * Same input always yields the same output. Malformed input throws TypeError.
 */

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

/** The nine rubric dimensions in report order. */
export const DESIGN_REVIEW_DIMENSIONS = deepFreeze([
  'task', 'hierarchy', 'consistency', 'dataviz-ia', 'accessibility', 'responsive', 'interaction', 'conversion',
  'feasibility',
]);

const allBut = (id) => DESIGN_REVIEW_DIMENSIONS.filter((dimension) => dimension !== id);

/**
 * Surface profiles. `required` dimensions must be verified for any verdict but
 * `not-verified`; `not_applicable` ones are ignored; a `with_charts` dimension
 * applies only when the input declares `has_charts: true`, and is otherwise
 * ignored like any not-applicable dimension.
 */
export const DESIGN_REVIEW_PROFILES = deepFreeze({
  ops: { required: allBut('conversion'), not_applicable: ['conversion'], with_charts: [] },
  dashboard: { required: allBut('conversion'), not_applicable: ['conversion'], with_charts: [] },
  web: { required: allBut('dataviz-ia'), not_applicable: ['dataviz-ia'], with_charts: ['dataviz-ia'] },
});

/** Verdicts in precedence order: the first that applies wins. */
export const DESIGN_REVIEW_VERDICTS = deepFreeze(['not-verified', 'rework', 'polish', 'pass']);

/** Named review viewports and their CSS pixel widths. */
export const DESIGN_REVIEW_VIEWPORTS = deepFreeze({ desktop: 1440, tablet: 768, mobile: 390 });

/** Frozen state ids (PC-011): base states replace data regions; modifiers overlay `data`. */
export const DESIGN_REVIEW_STATES = deepFreeze({
  base: ['data', 'loading', 'empty', 'no-results', 'error', 'permission-denied'],
  modifiers: ['validation', 'saving', 'read-only', 'conflict', 'stale', 'bulk-select'],
});

/** Whether a dimension check ran. */
export const DESIGN_REVIEW_DIMENSION_STATUSES = deepFreeze(['verified', 'not-run']);

/** Whether a finding's defect was reproduced (finding contract v2). */
export const DESIGN_REVIEW_FINDING_STATUSES = deepFreeze(['verified', 'unverified', 'not-run']);

/** Target kinds of the finding `target` grammar. */
export const DESIGN_REVIEW_TARGET_KINDS = deepFreeze(['block', 'region', 'selector', 'frame']);

/**
 * Shared text bounds in UTF-16 code units. `identifier`: finding ids,
 * repository ids, external refs, target ids and selectors. `reference`:
 * evidence refs, locators (an external locator holds an external ref and a
 * target) and not-run reasons.
 */
export const DESIGN_REVIEW_TEXT_LIMITS = deepFreeze({ identifier: 200, reference: 500 });

/** SHA-256 of a capture: 64 lowercase hex characters. visual-craft.mjs keeps an equal copy. */
export const DESIGN_REVIEW_CAPTURE_SHA256 = Object.freeze(/^[0-9a-f]{64}$/);

const DIMENSION_KEYS = Object.freeze(['score', 'status', 'evidence_refs', 'aesthetic_notes', 'reason']);
const INPUT_KEYS = Object.freeze(['profile', 'dimensions', 'has_charts']);
const TARGET_ID = /^(block|region):([A-Za-z0-9][A-Za-z0-9._-]{0,199})$/;
const TARGET_FRAME = /^frame:([A-Za-z0-9][A-Za-z0-9._-]{0,199})@(0|[1-9]\d{0,5}),(0|[1-9]\d{0,5}),([1-9]\d{0,5}),([1-9]\d{0,5})$/;
// C0 and C1 controls, DEL, and the line and paragraph separators.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim().length > 0;

/**
 * Bounded single-line text: a string with visible content, at most `limit`
 * code units and no control or line separator characters.
 *
 * @param {unknown} value
 * @param {number} limit one of DESIGN_REVIEW_TEXT_LIMITS
 * @returns {boolean}
 */
export function isDesignReviewText(value, limit) {
  return isText(value) && value.length <= limit && !CONTROL_CHARACTERS.test(value);
}

/**
 * Parse a finding target: `block:<blockId>`, `region:<regionId>`,
 * `selector:<css>` or `frame:<frameId>@<x>,<y>,<w>,<h>` (integer CSS pixels,
 * width and height at least 1). Ids and selectors hold at most
 * `DESIGN_REVIEW_TEXT_LIMITS.identifier` characters; a selector has no
 * surrounding space or control characters. Returns a plain object, or null
 * when the value does not follow the grammar.
 *
 * @param {unknown} target
 * @returns {{kind: string, id?: string, selector?: string, x?: number, y?: number, width?: number, height?: number} | null}
 */
export function parseDesignReviewTarget(target) {
  if (typeof target !== 'string') return null;
  const id = target.match(TARGET_ID);
  if (id) return { kind: id[1], id: id[2] };
  const frame = target.match(TARGET_FRAME);
  if (frame) {
    return { kind: 'frame', id: frame[1], x: Number(frame[2]), y: Number(frame[3]), width: Number(frame[4]), height: Number(frame[5]) };
  }
  if (target.startsWith('selector:')) {
    const selector = target.slice('selector:'.length);
    if (!isDesignReviewText(selector, DESIGN_REVIEW_TEXT_LIMITS.identifier) || selector !== selector.trim()) return null;
    return { kind: 'selector', selector };
  }
  return null;
}

/**
 * Objective means any UI/UX classification other than `aesthetic`. The
 * benchmark counts false positives over objective findings only, and an
 * aesthetic finding never blocks.
 *
 * @param {unknown} finding
 * @returns {boolean}
 */
export function isObjectiveFinding(finding) {
  const classification = finding?.uiux?.classification;
  return isText(classification) && classification !== 'aesthetic';
}

function validateDimension(id, entry) {
  const where = `dimension ${id}`;
  if (!isPlainObject(entry)) throw new TypeError(`${where} must be an object`);
  for (const key of Object.keys(entry)) {
    if (!DIMENSION_KEYS.includes(key)) throw new TypeError(`${where} has unknown field ${key}`);
  }
  if (!DESIGN_REVIEW_DIMENSION_STATUSES.includes(entry.status)) {
    throw new TypeError(`${where} status must be verified or not-run`);
  }
  const { reference } = DESIGN_REVIEW_TEXT_LIMITS;
  const refs = entry.evidence_refs ?? [];
  const notes = entry.aesthetic_notes ?? [];
  if (!Array.isArray(refs) || !refs.every((ref) => isDesignReviewText(ref, reference))) {
    throw new TypeError(`${where} evidence_refs must list single-line strings of at most ${reference} characters`);
  }
  if (!Array.isArray(notes) || !notes.every(isText)) throw new TypeError(`${where} aesthetic_notes must list non-empty strings`);
  if (entry.reason !== undefined && !isDesignReviewText(entry.reason, reference)) {
    throw new TypeError(`${where} reason must be a single-line string of at most ${reference} characters`);
  }
  if (entry.status === 'verified') {
    if (![0, 1, 2].includes(entry.score)) throw new TypeError(`${where} is verified, so score must be 0, 1 or 2`);
    if (refs.length === 0) throw new TypeError(`${where} is verified but cites no evidence_refs`);
  } else {
    if (entry.score !== null && entry.score !== undefined) throw new TypeError(`${where} is not-run, so score must be null`);
    if (entry.reason === undefined) throw new TypeError(`${where} is not-run, so it needs a reason`);
  }
  return { status: entry.status, score: entry.status === 'verified' ? entry.score : null, notes };
}

/**
 * Score a design review against the rubric v2.
 *
 * Input: `{profile, dimensions, has_charts?}` where `profile` is `ops`,
 * `dashboard` or `web` and `dimensions` maps dimension ids to
 * `{score: 0|1|2|null, status: 'verified'|'not-run', evidence_refs[], aesthetic_notes[], reason?}`.
 * A verified dimension needs a 0-2 score and at least one evidence ref; a
 * not-run dimension has a null score and a `reason` (bounded single-line
 * text, optional on a verified one). An absent required dimension counts as
 * not-run. Results for not-applicable dimensions are validated and ignored;
 * on `web`, `dataviz-ia` applies only with `has_charts: true`.
 *
 * Verdict, first match wins: `not-verified` when a required dimension is not
 * verified; `rework` when an applicable dimension scores 0; `pass` when every
 * applicable dimension scores 2; otherwise `polish`. Aesthetic notes are
 * returned separately and never change the verdict or the total.
 *
 * @param {{profile: string, dimensions: object, has_charts?: boolean}} input
 * @returns {{profile: string, verdict: string, objective_total: number, max_total: number,
 *   applicable: string[], not_applicable: string[], missing: string[], zero: string[],
 *   aesthetic: {dimension: string, note: string}[]}}
 */
export function scoreDesignReview(input) {
  if (!isPlainObject(input)) throw new TypeError('input must be an object with profile and dimensions');
  for (const key of Object.keys(input)) {
    if (!INPUT_KEYS.includes(key)) throw new TypeError(`input has unknown field ${key}`);
  }
  if (typeof input.profile !== 'string' || !Object.hasOwn(DESIGN_REVIEW_PROFILES, input.profile)) {
    throw new TypeError('profile must be ops, dashboard or web');
  }
  const profile = DESIGN_REVIEW_PROFILES[input.profile];
  if (!isPlainObject(input.dimensions)) throw new TypeError('dimensions must be an object keyed by dimension id');
  if (input.has_charts !== undefined && typeof input.has_charts !== 'boolean') {
    throw new TypeError('has_charts must be a boolean');
  }
  const results = new Map();
  for (const [id, entry] of Object.entries(input.dimensions)) {
    if (!DESIGN_REVIEW_DIMENSIONS.includes(id)) throw new TypeError(`unknown dimension ${id}`);
    results.set(id, validateDimension(id, entry));
  }

  const applies = (id) => profile.required.includes(id) ||
    (profile.with_charts.includes(id) && input.has_charts === true);
  const applicable = DESIGN_REVIEW_DIMENSIONS.filter(applies);
  const notApplicable = DESIGN_REVIEW_DIMENSIONS.filter((id) => !applies(id));
  const missing = applicable.filter((id) => results.get(id)?.status !== 'verified');
  const scored = applicable.filter((id) => results.get(id)?.status === 'verified');
  const zero = scored.filter((id) => results.get(id).score === 0);
  const objectiveTotal = scored.reduce((sum, id) => sum + results.get(id).score, 0);
  const aesthetic = [];
  for (const id of applicable) {
    for (const note of results.get(id)?.notes ?? []) aesthetic.push({ dimension: id, note });
  }

  let verdict;
  if (missing.length > 0) verdict = 'not-verified';
  else if (zero.length > 0) verdict = 'rework';
  else if (scored.every((id) => results.get(id).score === 2)) verdict = 'pass';
  else verdict = 'polish';

  return {
    profile: input.profile,
    verdict,
    objective_total: objectiveTotal,
    max_total: applicable.length * 2,
    applicable,
    not_applicable: notApplicable,
    missing,
    zero,
    aesthetic,
  };
}
