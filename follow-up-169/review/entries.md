# Independent audit of the Product, Test and Review entries

**Changes required at 7dab8ada.** The compact entries address the handoff and excerpt feedback. Three repository tests failed on two Product wording changes.

From `7808372dfe584333c950c49544afd121baecf270` to `7dab8adad53eb77eebde2b672194111033f3690e`, tree `6bab1166ad738ec940b58369ac7bbc06e509afb3`, 15 paths changed. These cover the three entries, nine mirrors, two tests and communication totals in `VALIDATION.md`. `git rev-parse HEAD HEAD^{tree}`, `git status --short`, `git diff --check 7808372d HEAD`, `sha256sum ../release-source.sha` and `sha256sum -c --quiet ../release-source.sha` exited 0. The ledger `1a2891ecdc9c3e27b8a022b22af74946bf3580db4a01b2717340a8a4e5ff9780` matched all 112 paths from `git diff --name-only 305cd5295c834397c012d35ebaaeb8681075b4ac HEAD`.

- **Blocking.** Product line 64 shortened the pack-root definition. Restore “nearest ancestor directory of the skill file that contains the `_refs` directory” and regenerate mirrors. The canonical flow test and the mirror header test both require this text. Product line 27 also shortened the ownership rule. Restore “does not write application code” to satisfy the ledger contract.
- Product reconciles each attachment by ID and digest, checks marker and comment body, preserves edits, appends only missing items and confirms the complete set together. Test hands current sanitized observations and gaps to Product even for open tickets. Neither a design reference nor an empty screen proves a business action.
- Review conditions visible effects on renderer and handler behavior and ends excerpt reviews without a menu. **Advisory.** Line 29 presupposes a mismatch for metadata alone. Qualify this statement so matching or single declarations cannot imply conflicting permissions.

## Offline checks

- `node --test test/e2e/{product-ledger-contract,product-task-breakdown-contract,review-agent-evaluation}.test.mjs` exited 1 with 102/103 passing. Failure at `product-ledger-contract.test.mjs:738`.
- `node --test --test-name-pattern='the Product entry example' test/e2e/product-task-breakdown-cli.test.mjs` exited 0 with the example passing in every pack.
- `node --test test/e2e/{product-mode-guides,product-prerequisites,product-compact-preview,product-task-breakdown-flow-contract,review-behavior-fixtures,review-contract,review-risk-contract,review-test-adequacy,test-track-contract,ticket-intake-contract,communication-economy,governed-delivery-integration,convention-review}.test.mjs` exited 1 with 267/268 passing. Failure at `product-task-breakdown-flow-contract.test.mjs:81`.
- `node --test test/e2e/mirror-refs-resolution.test.mjs` exited 1 with 43/44 passing. Failure at line 81.
- Each exited 0 under Node v24.22.1 — `node scripts/sync-skills.mjs --check`, `node scripts/check-executable-references.mjs`, `node authoring/evals/run-deterministic.mjs` (10/10), `node --test test/e2e/skill-authoring-contract.test.mjs` (7/7), `node ../auditTickets/probes.mjs`, `node ../auditTFinal/extra-v2.mjs` and `node scripts/measure-communication-economy.mjs` (751,790 and 801,741 bytes matched).
- `env -u SKILLEVALUATOR_SKILLSPECTOR_PATH node authoring/tools/check-prerequisites.mjs --skill-root <skill-root>` exited 0. NVIDIA SkillEvaluator 0.9.0 ran `skillevaluator quality-check "codex/skills/sdcorejs-$x" -r cli,json -o "$a/q-entries-$x"` and `skillevaluator tier1 "codex/skills/sdcorejs-$x" --no-llm -r cli,json -o "$a/t-entries-$x"` for `product`, `test` and `review`, with `a` the external audit directory. All six exited 0. Scores were 94.0, 91.0 and 91.5 respectively. Each Tier 1 passed 8/8 with four N/A. Publication eligibility stayed incomplete.

This delta audit used offline fixtures, including an isolated local HTTP server. No provider, live tracker, deployed UI or cross-platform CI was exercised. Earlier Angular and Next.js scanner limitations remain outside this delta.
