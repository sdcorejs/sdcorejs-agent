# Runtime Protocol Router

Load only the references required by the selected task:

- Any executor editing production source: first apply `_refs/simplify/before-writing-code.md`.
- Non-trivial progress stays in runtime via `_refs/shared/tasklist.md`.
- For response profiles, progress, handoffs or artifact selection use
  `_refs/harness/communication-economy.md`. Preserve typed context. Keep prose
  compact except for approvals, security, destructive actions, ambiguity,
  conflicts, blockers and failures.
- UI controls, including fast fixes: [discover and carry UI capabilities](ui-reuse.md).
- Project evidence: `_refs/shared/project-context.md`. Prefer explicit/current
  evidence, valid summary sections, then targeted reads.
- Relevant project persona: `_refs/shared/persona.md`.
- User decisions and approvals: `_refs/shared/user-choice-prompt.md`.
- Any `.sdcorejs/**` write, verification, staging, commit, or push:
  `_refs/shared/artifact-lifecycle.md`; propagate `artifact_context`.
- All operations below `.sdcorejs/documentation/**`:
  `_refs/shared/documentation-layout.md` (JIT only).
- Delegation after runtime capability checks:
  `_refs/harness/delegation-policy.json` and `_refs/harness/task-brief.md`.
- Open choices: `_refs/sdlc/visual-offer-policy.md` before deciding, including
  direct Design; skip visual loading for fixed work.
- Requested/accepted preview or missing runtime consent:
  `_refs/sdlc/visual-companion.md` for surfaces and lifecycle.
- Significant hygiene observations from explore/test/review/design/docs, an
  accepted cleanup offer, or current-task tail cleanup:
  `_refs/cleanup/workflow.md`. One sequential/fan-in coordinator consumes
  runtime signals and carries offer suppression across workflows. Analysis
  acceptance never grants mutation authority; workers emit findings only.

Current user instructions, files, diffs, logs, failing tests, and current
command output override stored context. Match the user's language at runtime;
keep reusable sources, identifiers, paths, and contract keys in English.
