# Debug Context Schema

> Loaded by `sdcorejs-debug` to make bug investigations reproducible and safe to
> hand off to `sdcorejs-ship`, `sdcorejs-review`, `sdcorejs-repair-loop`, and
> `sdcorejs-git`.

## Required Runtime Context

This example illustrates a planned fix in a fictional orders service. For a direct fix, set
`approved_plan_step: null` and supply the host-derived `direct_authorization`
(source `explicit-user-request`, request ID, owner repository ID, allowed paths,
source revision and fingerprint, and `bounded_low_risk: true`). At completion
pass the exact `attempt_context` returned for that request plus the observed
`post_fix_changed_paths` and current passing evidence. For a flaky fix,
`retry_evidence.consecutive_post_fix_passes` must be at least three. For
diagnosis use `intent: diagnose-only` and keep writes disabled.

Every debug session builds a redacted `debug_context` for its exact consumer.
Pass it through `context.pass`; do not echo the full block in the user-facing
result by default. The projection keeps outcome, root cause, touched paths,
verification, blockers, skipped checks, risk, and next action. If
`runtime_context_channel` is unsupported or unknown, send the validated
portable handoff from `_refs/harness/communication-economy.md`.

```yaml
debug_context:
  source: sdcorejs-debug
  schema_version: 1
  registry_version: "1.2.0"
  subject_track: nestjs
  intent: fix
  owner_repository_id: repo-orders
  owner_module_id: orders
  execution_host_repository_id: repo-portal
  failing_implementation:
    repository_id: repo-orders
    path: src/orders.ts
    source_revision: &revision "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  source_fingerprint: &fingerprint "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  source_revision_map: {repo-orders: *revision}
  environment_fingerprint: "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
  approved_plan_step:
    step_id: fix-orders
    approval_hash: "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
    owner_repository_id: repo-orders
    allowed_paths: [src/orders.ts]
  hypotheses:
    - {id: H1, status: root, verified: true}
  test_evidence:
    repository_id: repo-orders
    source_revision: *revision
    source_fingerprint: *fingerprint
    status: current
    result: PASSED
  debug_mode: failing-test
  bug_class: null-or-undefined
  stack_profile: plain-nestjs
  repro_status: local-confirmed
  observed: Listing orders for a new account raised a TypeError.
  expected: An account with no orders returns an empty list.
  root_cause: The service mapped an undefined repository result before applying the empty-list default.
  root_hypothesis_id: H1
  confidence: high
  files_touched: [src/orders.ts]
  diagnostic_instrumentation:
    added: []
    removed: []
    remaining: []
  regression_tests:
    added: []
    updated: []
    delegated_to_sdcorejs_test: false
  commands_run:
    - command: npm test -- --runInBand test/orders.spec.ts
      result: FAILED
      exit: 1
      notes: The existing new-account regression reproduced the TypeError before the fix.
    - command: npm test -- --runInBand test/orders.spec.ts
      result: PASSED
      exit: 0
      notes: The same case returned an empty list after the fix.
  commands_skipped:
    - command_or_probe: npm run test:e2e
      reason: The integration database was unavailable locally.
  package_manager: npm
  environment: Local Node.js 22 on Linux with a stubbed orders repository.
  secret_redaction:
    applied: false
    notes: The fixture used synthetic account and order data.
  verification:
    original_repro: The new-account case now returns an empty list.
    focused_regression: The existing orders service suite passed.
    broader_checks: Integration suite skipped pending database access.
    flaky_retry_summary: Not applicable to this deterministic failure.
  ship_handoff:
    needed: true
    reason: Review the integration-suite gap before claiming delivery readiness.
```

## Rules

- Use the classification values in Step 1 of `sdcorejs-debug` for `debug_mode`, `bug_class`, `stack_profile` and `repro_status`. Record `confidence` as `high`, `medium` or `low`.
- Do not include secrets, PII, raw production payloads, or full secret-bearing
  lines.
- `commands_run` must contain only commands that actually ran.
- Missing scripts, unsafe probes, and blocked environments belong in
  `commands_skipped` with evidence.
- Do not claim tests, build, lint, repro, CI, staging, or production passed
  unless the command or environment verification actually passed in the current
  session.
- If `repro_status` is `evidence-confirmed`, record what evidence replaces
  local reproduction and what original environment verification remains.
- If `repro_status` is `flaky-confirmed`, record pass/fail counts and sample
  size.
- Validate identity, freshness, plan authority, and write scope through
  `_refs/shared/debug-contract.mjs`. `diagnose-only` is always read-only.
- A single successful retry is not fix evidence. Retried flaky verification
  remains bounded and records its sample; no infinite retry loop is allowed.
- Do not mutate an approved spec, plan, approval hash, or acceptance criterion
  to make a failure disappear.
- If `repro_status` is `blocked`, record the missing evidence and do not report
  the bug as fixed.

## Handoff Use

- `sdcorejs-ship` consumes `debug_context.verification`, changed files,
  regression test evidence, and `ship_handoff`.
- `sdcorejs-review` can use `debug_context` for a follow-up security,
  performance, architecture, accessibility, or code review.
- `sdcorejs-repair-loop` preserves original finding IDs and may include
  `debug_context` when a repair item became a single-bug investigation.
- `sdcorejs-git` may summarize current redacted `debug_context` in commit or PR
  artifacts only after ship gates pass and the user asks for those artifacts.
