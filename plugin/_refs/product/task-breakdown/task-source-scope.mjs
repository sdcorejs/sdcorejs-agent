// The G2 inventory is supplied separately from the candidate artifact.
const ids = values => Array.isArray(values) ? values.filter(value => typeof value === 'string' && value.trim()) : [];
const withheld = new Set(['draft', 'proposed', 'stale', 'pending', 'unknown', 'unverified', 'withheld', 'rejected', 'superseded']);
const current = row => row && row.verified !== false &&
  ![row.status, row.authority].some(value => typeof value === 'string' && withheld.has(value.trim().toLowerCase()));

export function acceptedTaskCriteria(task, inventory) {
  if (!inventory) return {};
  const record = inventory.task_sources?.[task?.meta?.task_id];
  const source = current(record) && typeof record.source_ref === 'string' && record.source_ref.trim() ? record : undefined;
  // Even an empty task assignment is authoritative. An absent assignment inherits only covered requirements.
  if (Array.isArray(source?.criteria)) return { source, criterionIds: [...new Set(ids(source.criteria))] };
  const covered = new Set(ids(task?.covers));
  const requirements = Array.isArray(inventory.requirements) ? inventory.requirements : [];
  const linked = requirements.filter(item => current(item) && covered.has(item.id)).flatMap(item =>
    item.type === 'acceptance-criterion' ? [item.id] : ids(item.criteria));
  return { source, criterionIds: [...new Set(linked)] };
}
