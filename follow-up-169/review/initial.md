# Independent functional audit of tickets 166–168

**Changes required.** Read-only review of baseline `305cd5295c834397c012d35ebaaeb8681075b4ac` through `eda6a40e8d52973b7eccff4e07e7e9590835950c`, tree `9b47c6d4b33ea12fec10030888e1ff06f14d650d`. All 61 changed paths matched the ledger `../tickets.sha`, SHA-256 `6031e501389525fb80a84e63d8ea99af88c02ba799635ed8933b60c53d9ca2b8`, including the final recheck.

## Findings

1. **High · #166.** In `_refs/shared/ticket-evidence.mjs`, `ticketEvidence` treats an interrupted API test as verified. Request complete work for `server/api.ts` with no aggregate status, one current redacted run, `interrupted: true`, `stale: false` and exit 0. The draft says “Evidence (verified)” and omits the interruption. Preserve that limitation and require evidence of a finished run for verification.
2. **High · #167.** In `_refs/product/ticket-evidence.mjs`, `append` validates each receipt separately. Remove attachment F1 after its readback and before comment C1's readback. The last snapshot has zero attachments, yet delivery returns confirmed with F1 and C1. Reconcile all receipts against the final complete snapshot and keep absent or conflicting items pending.
3. **Medium · #167.** Removing `current.ticket.identity_hash` and the target identity while keeping a safe current API result returns an empty draft and `NO_SAFE_EVIDENCE`. Keep the sanitized local draft, identify the unresolved target and block publication.
4. **Medium · #168.** In `_refs/orchestration/parallel-protocol.mjs`, `integrateResults` with empty units and merge order, mandatory independence, unused review callbacks and a passing global verifier returns `GLOBAL_VERIFIED` and `independent`. Require a nonempty review set before certifying independence.

The convention tests accepted equivalent rules in both catalog orders and rejected conflicts and superseded rules. The review guide limits permission metadata claims to supported mismatches and leaves unobserved renderer and handler behavior unverified. It requires evidence for caller-specific input handling.

## Verification

Commands ran in the target checkout with Node v24.22.1. All exited 0 except the first prerequisite check.

- `git rev-parse HEAD HEAD^{tree}`, `git diff --check 305cd52 HEAD`, `git status --short`, `sha256sum ../tickets.sha`, `sha256sum -c --quiet ../tickets.sha` and comparison of ledger paths to `git diff --name-only 305cd5295c834397c012d35ebaaeb8681075b4ac HEAD`. Clean checkout.
- `node authoring/tools/check-prerequisites.mjs --skill-root <skill-root>` exited 1 because the scanner override prepended a warning to the CLI version. The same check prefixed with `env -u SKILLEVALUATOR_SKILLSPECTOR_PATH` exited 0 and reported ready. Scanner runs retained the configured override.
- `node --test test/e2e/{communication-economy,parallel-dispatch-protocol,convention-review,review-behavior-fixtures,ticket-intake-contract}.test.mjs` passed 186/186. `node --test test/e2e/skill-authoring-contract.test.mjs` passed 7/7.
- `node scripts/sync-skills.mjs --check`, `node scripts/check-executable-references.mjs` and `node authoring/evals/run-deterministic.mjs` passed.
- `node ../auditTickets/probes.mjs` reproduced the four findings using an in-memory tracker. Exit 0 means the observations were collected. Probe SHA-256 `49eca9039f59b672e0be4afcfeace46ca93f2215541284e505d5d4ec1f92bdc2`.
- `skillevaluator --version` returned NVIDIA 0.9.0. For x in review, product, test, parallel-dispatch, subagent-driven-development and ship, ran `skillevaluator quality-check "codex/skills/sdcorejs-$x" -r cli,json -o "$a/q-$x"` and `skillevaluator tier1 "codex/skills/sdcorejs-$x" --no-llm -r cli,json -o "$a/t-$x"` with `a` set to the external audit directory. All 12 exits were 0. Quality scores were 91.5, 94.0, 91.0, 91.8, 92.8 and 90.5 respectively. Each Tier 1 run passed 8/8 applicable checks with 4 N/A. Publication eligibility remained incomplete.

No live provider, real tracker, deployed UI, Tier 2/3, full-stack E2E or cross-platform CI run was performed in this audit. Revised source requires fresh verification.
