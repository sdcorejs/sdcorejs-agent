import { isDeepStrictEqual } from 'node:util';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 480 &&
  value.trim() === value;

// Selective visibility needs at least one checkpoint that distinguishes the observers.
export function checkViews(expected, observed) {
  if (!record(expected)) return false;
  let contrast = false;
  for (const [step, views] of Object.entries(expected)) {
    if (!label(step) || !record(views) || Object.keys(views).length < 2) return false;
    if (!Object.entries(views).every(([actor, value]) => label(actor) && label(value))) return false;
    if (new Set(Object.values(views)).size > 1) contrast = true;
  }
  return contrast && isDeepStrictEqual(expected, observed);
}

// Undefined means ordinary work with no selective visibility contract.
// Once declared, empty evidence or a caller's own verdict cannot waive it.
export function checkViewCases(current, observed, approved = []) {
  const { expected_views: expected, visibility_required: required } = current ?? {};
  if (Object.hasOwn(current ?? {}, 'views_match') ||
      (required !== undefined && typeof required !== 'boolean')) return false;
  if (!required && expected === undefined && observed === undefined) return undefined;
  if (!record(expected) || !record(observed)) return false;
  const cases = Object.entries(expected);
  const declared = approved.filter(row => Object.hasOwn(row, 'case_ids'));
  if (declared.length) {
    const ids = new Set(declared.filter(row => !['not-applicable', 'deferred'].includes(row.automation) &&
      !['not-applicable', 'deferred'].includes(row.status))
      .flatMap(row => Array.isArray(row.case_ids) ? row.case_ids : []));
    if (cases.some(([id]) => !ids.has(id))) return false;
  }
  return cases.length > 0 && cases.length === Object.keys(observed).length &&
    cases.every(([id, steps]) => label(id) && Object.hasOwn(observed, id) && checkViews(steps, observed[id]));
}
