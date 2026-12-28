# Review product requirements

Use this guide when Seed or Update changes behavior, Audit evaluates content, or the user requests a product review. A wording-only correction needs a check that meaning was preserved.

## Write and challenge the proposal

- Name the actor, the problem and the observable user outcome. State what is out of scope. Split a large story into a vertical slice that the user can exercise end to end. Put API and client work under that slice as tasks.
- Give each criterion a stable ID, source, starting conditions, action and observable result. Pair a passing example with a failure or boundary that would distinguish two implementations. For performance claims, record the measurement, workload and agreed limit. Record an open question when the limit is unknown.
- Resolve terms against the approved Spec and the selected project's glossary in `.sdcorejs/projects/<slug>/project.md`. Look up only terms that change behavior. Check project ownership, scoped approval and current source evidence for accepted conventions. A similarly named term in another project grants no authority.
- When a decision depends on a project blueprint, examine the matching area of a candidate in `project_context.related_artifacts.blueprints`. Use `selectConfirmedBlueprintDecision` in `_refs/shared/project-blueprint.mjs` with the resolved owner and the exact evidence bytes read from that repository. Keep observations, stale references and conflicts as questions for the decision owner. Spec owns approval of behavior.

For example, “find an order quickly” leaves the search trigger and time budget open. If the accepted glossary names a display code, test a visible order with that code and a value that matches only an internal ID. Preserve existing visibility rules. Ask about trigger timing if it changes the result or the performance test. Keep ticket-derived AC proposed.

## Review and handoff

For a significant change or a requested independent review, give a separate reviewer the brief, draft and governing evidence. Ask which alternative implementation could satisfy the wording while failing the user outcome. Return findings by story or AC, supporting source, impact and open decision. Identify who reviewed which revision. Label a self-review when a separate reviewer is unavailable. A content review grants no Spec approval or tracker write.
