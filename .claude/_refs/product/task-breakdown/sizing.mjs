// Deterministic sizing and capacity helpers for the task-breakdown mode.
// Size is measured in Fibonacci story points from a fixed rubric; load is balanced
// by total points against each member's availability, never by task count.

export const RUBRIC_FACTORS = Object.freeze([
  'ui_surface',
  'logic_complexity',
  'integration',
  'unknowns',
  'test_effort',
  'regression_risk',
]);
export const RUBRIC_SCORE_MAX = 3;
export const FIBONACCI_POINTS = Object.freeze([1, 2, 3, 5, 8, 13]);
export const SPLIT_THRESHOLD_POINTS = 13;
export const AVAILABILITY_LEVELS = Object.freeze([0, 25, 50, 75, 100]);

// Raw rubric sum (0..18 with default weights) -> Fibonacci point.
const POINT_THRESHOLDS = Object.freeze([
  { max_raw: 1, points: 1 },
  { max_raw: 3, points: 2 },
  { max_raw: 5, points: 3 },
  { max_raw: 8, points: 5 },
  { max_raw: 11, points: 8 },
]);

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Complete a project override, or check that a persisted run already records every factor. */
export function effectiveRubricWeights(weights = {}, { complete = false } = {}) {
  if (!weights || typeof weights !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(weights))) {
    throw new TypeError('rubric weights must be an object');
  }
  if (Object.keys(weights).some((factor) => !RUBRIC_FACTORS.includes(factor))) {
    throw new TypeError(`rubric weights support only these factors: ${RUBRIC_FACTORS.join(', ')}`);
  }
  return Object.fromEntries(RUBRIC_FACTORS.map((factor) => {
    const supplied = Object.hasOwn(weights, factor);
    if (complete && !supplied) throw new TypeError(`the stored rubric is missing the ${factor} weight`);
    const weight = supplied ? weights[factor] : 1;
    if (!Number.isFinite(weight) || weight < 0) throw new TypeError(`${factor} weight must be a finite non-negative number`);
    return [factor, weight];
  }));
}

/**
 * Score one task. Each factor is an integer 0..3; optional weights come from the
 * project config (rubric_overrides.weights). Days are derived only when the team
 * velocity per member and the sprint length are configured.
 */
export function scoreTask(factors, { weights = {}, velocity_per_member: velocity, sprint_length_days: sprintDays } = {}) {
  if (!factors || typeof factors !== 'object') throw new TypeError('factors must be an object');
  const effective = effectiveRubricWeights(weights);
  const breakdown = RUBRIC_FACTORS.map((factor) => {
    const score = factors[factor];
    if (!Number.isInteger(score) || score < 0 || score > RUBRIC_SCORE_MAX) {
      throw new TypeError(`${factor} must be an integer between 0 and ${RUBRIC_SCORE_MAX}`);
    }
    return { factor, score, weight: effective[factor] };
  });
  const raw = breakdown.reduce((sum, { score, weight }) => sum + score * weight, 0);
  const points = POINT_THRESHOLDS.find(({ max_raw: max }) => raw <= max)?.points ?? SPLIT_THRESHOLD_POINTS;
  const days = typeof velocity === 'number' && velocity > 0 && typeof sprintDays === 'number' && sprintDays > 0
    ? round((points * sprintDays) / velocity, 1)
    : null;
  return { points, raw, breakdown, split_recommended: points >= SPLIT_THRESHOLD_POINTS, days };
}

function assertMembers(members) {
  if (!Array.isArray(members)) throw new TypeError('members must be an array');
  for (const member of members) {
    if (!AVAILABILITY_LEVELS.includes(member?.availability)) {
      throw new TypeError(`availability of ${member?.name ?? '<unknown>'} must be one of ${AVAILABILITY_LEVELS.join(', ')}`);
    }
  }
}

/**
 * Load table per member. With velocity the mode is absolute (capacity = velocity x
 * availability); without it the mode is relative (share of points vs share of availability).
 */
export function balanceLoad({ members, assignments = [], velocity_per_member: velocity } = {}) {
  assertMembers(members);
  const assigned = new Map(members.map(({ name }) => [name, 0]));
  for (const { assignee, points } of assignments) {
    if (assigned.has(assignee)) assigned.set(assignee, assigned.get(assignee) + points);
  }
  const totalPoints = [...assigned.values()].reduce((sum, value) => sum + value, 0);
  const totalAvailability = members.reduce((sum, { availability }) => sum + availability, 0);
  const absolute = typeof velocity === 'number' && velocity > 0;
  const rows = members.map(({ name, availability }) => {
    const points = assigned.get(name);
    if (absolute) {
      const capacity = round((velocity * availability) / 100, 2);
      if (capacity === 0) return { name, availability, capacity, assigned_points: points, load_percent: points > 0 ? null : 0, overloaded: points > 0 };
      const load = Math.round((points / capacity) * 100);
      return { name, availability, capacity, assigned_points: points, load_percent: load, overloaded: load > 100 };
    }
    if (totalPoints === 0) return { name, availability, capacity: null, assigned_points: points, load_percent: 0, overloaded: false };
    if (availability === 0) return { name, availability, capacity: null, assigned_points: points, load_percent: points > 0 ? null : 0, overloaded: points > 0 };
    const load = Math.round(((points / totalPoints) / (availability / totalAvailability)) * 100);
    return { name, availability, capacity: null, assigned_points: points, load_percent: load, overloaded: load > 100 };
  });
  return { mode: absolute ? 'absolute' : 'relative', rows };
}

/**
 * Suggest an assignee per task: matching role, availability above zero, run rules
 * (for example max_load_percent) and capacity; a preferred assignee from code
 * ownership evidence wins when it still fits. Inputs are never mutated and run
 * rules are only read, never returned for persistence.
 */
export function suggestAssignees({ tasks = [], members = [], rules = {}, velocity_per_member: velocity } = {}) {
  assertMembers(members);
  const absolute = typeof velocity === 'number' && velocity > 0;
  const state = members.map((member) => ({
    name: member.name,
    roles: Array.isArray(member.roles) ? member.roles : [],
    availability: member.availability,
    capacity: absolute ? (velocity * member.availability) / 100 : member.availability,
    limit: rules?.[member.name]?.max_load_percent,
    assigned: 0,
  }));
  const order = new Map(tasks.map((task, index) => [task.task_id, index]));
  const ordered = [...tasks].sort((left, right) => right.points - left.points);
  const totalAvailability = state.reduce((sum, member) => sum + member.availability, 0);
  const hasRelativeLimit = !absolute && state.some(member => typeof member.limit === 'number');
  let pointBudget = hasRelativeLimit ? ordered.reduce((sum, task) => sum + task.points, 0) : 0;

  // Start with all proposed points so capped peers can each take their share.
  // Unassigned work does not count in the load table. Tighten the denominator
  // until the actual assigned total supports every suggested share.
  for (;;) {
    const result = assignInOrder(ordered, state, absolute, pointBudget, totalAvailability);
    const assigned = state.reduce((sum, member) => sum + member.assigned, 0);
    if (assigned > 0 && assigned < pointBudget) {
      pointBudget = assigned;
      for (const member of state) member.assigned = 0;
      continue;
    }
    result.assignments.sort((left, right) => order.get(left.task_id) - order.get(right.task_id));
    return result;
  }
}

function assignInOrder(ordered, state, absolute, pointBudget, totalAvailability) {
  const projected = (member, points) => ((member.assigned + points) / member.capacity) * 100;
  const assignments = [];
  const unassigned = [];
  for (const task of ordered) {
    const candidates = state.filter((member) => member.roles.includes(task.role) && member.availability > 0);
    if (candidates.length === 0) {
      unassigned.push({ task_id: task.task_id, reason: `no available member has role ${task.role}` });
      continue;
    }
    const withinRule = member => {
      if (typeof member.limit !== 'number') return true;
      if (pointBudget > 0) {
        // Compare the load table's point and availability shares before rounding.
        return (member.assigned + task.points) * totalAvailability * 100 <= member.limit * member.availability * pointBudget;
      }
      return projected(member, task.points) <= member.limit;
    };
    const fits = candidates.filter((member) => withinRule(member) && (!absolute || projected(member, task.points) <= 100));
    const preferred = fits.find((member) => member.name === task.preferred_assignee);
    let chosen;
    let reason;
    if (preferred) {
      chosen = preferred;
      reason = 'preferred assignee from code ownership evidence and still within capacity';
    } else if (fits.length > 0) {
      chosen = fits.reduce((best, member) => (projected(member, task.points) < projected(best, task.points) ? member : best));
      reason = 'lowest projected load among members with the role';
    } else {
      chosen = candidates.filter(withinRule).reduce((best, member) => (best === null || projected(member, task.points) < projected(best, task.points) ? member : best), null);
      if (!chosen) {
        unassigned.push({ task_id: task.task_id, reason: 'every member with the role would break a run rule' });
        continue;
      }
      reason = 'every member with the role is over capacity; lowest projected load chosen and flagged';
    }
    chosen.assigned += task.points;
    assignments.push({ task_id: task.task_id, assignee: chosen.name, reason });
  }
  return { assignments, unassigned };
}
