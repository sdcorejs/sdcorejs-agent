/** Product v1 stores positive criterion numbers with at least three digits. */
export function normalizeAcceptanceCriterionId(value) {
  if (typeof value !== 'string') return null;
  const match = /^AC-0*([1-9]\d*)$/u.exec(value);
  return match ? 'AC-' + match[1].padStart(3, '0') : null;
}
