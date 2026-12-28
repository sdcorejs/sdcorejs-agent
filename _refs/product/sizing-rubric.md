# Sizing rubric, capacity, and assignment

Size is a Fibonacci story point (1, 2, 3, 5, 8, 13) computed from a fixed
rubric by `scoreTask` in `_refs/product/task-breakdown/sizing.mjs`. Load is
balanced by total points against availability, never by the number of tasks:
one task can outweigh two others.

## Rubric factors

Score each factor from 0 to 3 and keep the breakdown in the task's `estimate`
section.

| Factor | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| `ui_surface` | none | small change to one existing screen or component | new section or several existing screens | new screen, module, or complex interaction |
| `logic_complexity` | none | simple mapping or display rule | validation, state transitions, or calculations | multi-step workflow or many interacting rules |
| `integration` | none | one existing API | several APIs or one API still waiting on the backend | new contracts across services or external systems |
| `unknowns` | fully specified | one open question | several open questions | missing PRD section or contradictory sources |
| `test_effort` | none | a few unit cases | unit plus integration or several branches | broad regression or manual end-to-end evidence |
| `regression_risk` | isolated | touches a shared helper | touches a shared component used by many screens | changes a shared contract or cross-cutting behavior |

Multiply each factor by its project weight in `rubric_overrides.weights` and
add the products. Omitted weights are one and zero removes that factor from
the sum. Use the first inclusive upper bound of 1, 3, 5, 8 or 11 to award
1, 2, 3, 5 or 8 points respectively. A larger sum earns 13 points and flags
the task for splitting before proposal. For example, scores of two each for
UI, logic and integration total six with unit weights (five points). Giving
integration a weight of four raises the total to twelve (thirteen points).

G4 captures all six effective weights in `data.rubric_weights`. Recompute
estimates from that snapshot through G6 and when reopening the file. Schema-v1
files without the field use one for every factor.

Days are shown only when `velocity_per_member` (points one person completes in
one sprint at 100 % availability) and `sprint_length_days` are configured:
`days = points x sprint_length_days / velocity_per_member`.

## Availability

Ask each roster member's availability for this run: 0 (away), 25, 50, 75, or
100 %. Use structured choice, at most four members per prompt; the fallback is
numbered Markdown. Availability is a run input and is not stored in the config.

## Load table

`balanceLoad` returns one row per member:

- **Absolute mode** (velocity configured): capacity = velocity_per_member x
  availability; load % = assigned points / capacity x 100.
- **Relative mode** (no velocity): load % = (member points / total points) /
  (member availability / total availability) x 100.
- Over 100 % is an overload warning. A member at 0 % who still receives points
  is always overloaded. With no points assigned every load is 0 %.

Show the mode in the table so readers know whether 100 % means a sprint's
capacity or a fair share. In relative mode a run limit applies to the member's
share of the final assigned points, before display rounding. Unassigned tasks
do not increase anyone's allowance.

Run `check balance -` with the roster, the availability answers, the tasks with
their points and the run rules on stdin. It returns the suggestions with their
reasons and the load table; cite it at G5. Points in a draft are checked against
the stored rubric breakdown by `check tasks`, so never edit `size_points` alone.

## Assignee suggestion

`suggestAssignees` picks, per task in descending size:

1. members whose roles include the task role and whose availability is above 0;
2. minus members whose run rule would be broken (for example
   `max_load_percent`);
3. the preferred assignee when code ownership evidence names one and the task
   still fits;
4. otherwise the member with the lowest projected load.

When the only eligible members are over capacity, the lowest projected load
is chosen and flagged. When no available member has the role or all would
break a run rule, `check balance -` lists the task and its reason in
`result.unassigned`. Every suggestion carries a reason. Run rules are read,
never written back to the config unless the user said "always".
