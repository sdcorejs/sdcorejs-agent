# Spec self-review and approval

Read at steps 3 and 4 of `sdcorejs-spec` before presenting the draft or
persisting a decision. Apply the existing draft and approved snapshot rules
in the skill.

## Self-review
Fix the spec before presenting if any checklist item fails:

- No `TBD`, `TODO`, `???`, or placeholder text.
- Every template section is present and populated.
- At least one explicit non-goal.
- At least one acceptance criterion per user-visible behavior.
- Acceptance criteria have stable IDs such as `AC-001`, `AC-002`; mark manual
  or deferred criteria clearly.
- Requirements, acceptance criteria, assumptions, and decisions contain the
  complete type-specific fields from `_refs/shared/decision-coverage.md`.
- Spec-stage decision coverage has no unresolved blocking decision or
  assumption, duplicate ID, invalid enum, or dangling reference.
- Architecture matches the confirmed requirement contract.
- `classifyArchitectureGate` returns a valid required classification or a
  concrete not-applicable bypass. Ambiguous or conflicting classification
  blocks spec approval.
- File paths match the detected context or are clearly marked generic harness paths.
- Language is consistent with the user.
- Scope is not too large; suggest splitting if the spec is over 2 pages.
- Plain profiles stay plain: do not force SDCoreJS/Core UI/build-website
  assumptions for `plain-angular`, `plain-nestjs`, `plain-nextjs`,
  `react-vite`, `react-cra`, `react-next-generic`, `node-general`, or
  `general`.
- Redact secrets and PII; use `[REDACTED]` placeholders and record
  `redaction_applied: true` if sensitive input appeared.
- For `ai-agent`, verify the selected IDs exist in the manifest, provider state
  remains disabled unless governance approval is explicit, generic raw tools
  are absent, and acceptance criteria cover server denial plus the offline/live
  evidence boundary.

## Approval gate
After self-review, resolve authority from `_refs/shared/session-authority.md`.
With current scoped delegation, summarize the concrete spec and continue to
step 5 without asking again. Record `approval_source: delegated-session-scope`,
the real `instruction_reference`, and `document_review_performed: false`.
Scope growth or unresolved material decisions still block affected work.
Without that authority, show this summary and wait for an explicit decision:

```text
Spec written: <relative path>

Summary:
- Goal: <1 line>
- Scope: <module/entity/page/test/harness area>
- Files: <N> create, <M> edit
- Acceptance: <N> criteria
- Non-goals: <short list>
- Risks: <short list>

Do you approve this spec?

Options:
1. Approve - snapshot the spec, then route through the conditional architecture gate.
2. Change - tell me what to update, then I will revise the spec.
3. Cancel - stop here.

Reply with `1`, `2`, or `3`. If you choose `2`, describe the change.
```

Translate the prompt at runtime.
Silence is not approval. A thank-you, question, or unrelated follow-up also
does not cross this gate.
