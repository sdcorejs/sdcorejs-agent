# Independent read-only audit of tickets 166–168

All four initial functional findings were resolved in the tested revision. **Angular and Next.js failed the offline Tier 1 gate.** The source stayed clean throughout this audit.

Base `305cd5295c834397c012d35ebaaeb8681075b4ac` → HEAD `5fabd6aa90903418bc285af425d9ce235fb73dd5`, tree `9e8e626e6bceb9b1a77f5d90ec2a5e9e81fc0dc5`. All 103 changed paths matched `../tickets-final.sha`, SHA-256 `043178c96f7807f2bf46e35f61381d1671e54b8837d40534f52e4e3e4160207e`. Scope manifest SHA-256 `ef9b9f8625a6f1655ee1cbb82d38d8d45b7b250b239a7fc78d3d1c9d7e51703b`.

## Findings

- **High, scanner coverage.** Skillspector 2.13.3 reported partial inspection for Angular. AE1 at `SKILL.md:172` points to the admin guide. The ledger reports `reference_missing` at line 64, which names the context handoff action, `static_parse_limit` for both `admin-screens.md` and `admin-enterprise.md`, and `obfuscated_instruction_text` for `form-sections.md`. This establishes incomplete coverage. It does not establish malicious behavior.
- The Angular guides require approved capabilities and an approved profile. Tenant and department screens are enterprise-only. Destructive operations require the matching permission, named confirmation, server authorization, cancellation without a request and a denial check against isolated disposable records.
- **Advisory resolved in follow-up.** In `_refs/angular/write-code/admin-enterprise.md:243–247`, clearing the tenant could leave a stale department code. A late response could also replace current options. This example was carried over from the earlier guide. See the follow-up verification below.

## Checks

The following commands exited 0 unless stated otherwise. Node v24.22.1 and NVIDIA SkillEvaluator 0.9.0 were used.

- `git rev-parse HEAD HEAD^{tree}`, `git status --short`, `git diff --check 305cd5295c834397c012d35ebaaeb8681075b4ac HEAD`, `sha256sum ../tickets-final.sha`, `sha256sum -c --quiet ../tickets-final.sha` and `(cd ../ticket-scope && sha256sum -c SHA256SUMS)` matched. The paths from `git diff --name-only 305cd5295c834397c012d35ebaaeb8681075b4ac HEAD` matched the ledger exactly.
- `env -u SKILLEVALUATOR_SKILLSPECTOR_PATH skillevaluator --version` and `env -u SKILLEVALUATOR_SKILLSPECTOR_PATH node authoring/tools/check-prerequisites.mjs --skill-root <skill-root>` reported version and readiness. All scans retained the local scanner override.
- `node ../auditTickets/probes.mjs`, SHA-256 `49eca9039f59b672e0be4afcfeace46ca93f2215541284e505d5d4ec1f92bdc2`. A removed attachment stayed pending with only the comment receipt. Empty review blocked. An unresolved ticket retained a safe draft. The interrupted test appeared as partial even when implementation was complete.
- `node ../auditTFinal/extra.mjs` exited 1 because my control lacked required schema version 2. `node ../auditTFinal/extra-v2.mjs` exited 0 with corrected input. Duplicate, amended, absent or incompletely read comments stayed pending. A verified control was confirmed. A confirmed interrupted-run summary still reported partial verification.
- `node --test test/e2e/{angular-production-contract,parallel-dispatch-protocol,ticket-intake-contract,communication-economy,convention-review,review-behavior-fixtures}.test.mjs` passed 202/202. `npm run test:e2e:uiux` passed 95/95 offline. `node --test test/e2e/skill-authoring-contract.test.mjs` passed 7/7. `node authoring/evals/run-deterministic.mjs` passed all 10 scenarios.
- `node scripts/sync-skills.mjs --check` confirmed mirror parity. `node scripts/check-executable-references.mjs` passed for 17 files including Python syntax only.

## Offline distribution checks

With `a` set to the external audit directory and `x` set to each name below, I ran `skillevaluator quality-check "codex/skills/sdcorejs-$x" -r cli,json -o "$a/q-$x"` and `skillevaluator tier1 "codex/skills/sdcorejs-$x" --no-llm -r cli,json -o "$a/t-$x"`. Every Tier 1 run had four N/A checks. Publication eligibility remained incomplete.

| Skill | Git tree at 5fabd6aa | Quality / exit | Tier 1 / exit |
|---|---|---|---|
| angular | `7d8c3f7c0fbac5e16c2fe12cbaa8a43d6ea83848` | 91.0 / 0 | 7 of 8 / 1 |
| design | `4c8d80c11439e9e28abf27fe91cc54e1bcb3d97e` | 91.0 / 0 | 8 of 8 / 0 |
| nextjs | `74111a00f7507392ddd27885e2247925b295a2e7` | 91.8 / 0 | 7 of 8 / 1 |
| simplify | `e3ae18fb2172a0e78b34d79b0fa1f305f09d9694` | 97.0 / 0 | 8 of 8 / 0 |

**High, Next.js scanner.** Partial coverage and scanner flags for credential-file references in `contact-form.md:212` and `init-site.md:135` and HTML output in `seo.md:215` remain open. Only the shared lifecycle guide changed in this distribution since the earlier audit.

`git diff --quiet eda6a40e HEAD -- codex/skills/sdcorejs-{review,product,test,parallel-dispatch,subagent-driven-development,ship}` exited 0. Matching `git rev-parse` subtree IDs at `eda6a40e8d52973b7eccff4e07e7e9590835950c` and `5fabd6aa`, in order, were `9186c19ad6790e07e7ae4d93ce7404b084a010fc`, `a837ae3bf1ca2180839be83beabd5bdb39d239e4`, `fa8676c6d043c00800bc72a3be5e5facffb0ea68`, `77f4a1eaf733fd2de80ef635325675ac02acbfe3`, `f9d4eca317dcae3cf83a19ee7da54774de33b7c8` and `fa6e7f2eaaeaccd1d7f011c47e49ba207c01f65e`. Those individual guides were not rescanned. The updated shared code was exercised above.

## Follow-up verification

Commit `7808372dfe584333c950c49544afd121baecf270`, tree `251575e5668b7f29a419ef74883673c54c310729`, Angular distribution tree `d52d9799e5c4251bb6dee8377edbdb0a150686d8`. `git rev-parse HEAD HEAD^{tree}`, `git status --short`, `git diff --check 5fabd6aa HEAD`, `git diff --name-only 5fabd6aa HEAD`, `sha256sum ../ship-source.sha` and `sha256sum -c --quiet ../ship-source.sha` exited 0. Ledger `9369d7d3bd29854d8029a6377a59faaa2748b1cf9e6c8951c39e1c4a222c1c5d` matched all 103 changed paths from the original base. The delta comprised the enterprise guide, six mirrors and one test.

**Stale selection resolved.** `node --test test/e2e/angular-production-contract.test.mjs` passed 13/13. `node ../auditTFinal/tenant.mjs` passed direct clearing and A → B → A with stale success and rejection against both source and distributed examples. The handler clears the selection and options immediately and accepts only the latest result. Mirror and executable-reference commands above also exited 0.

`skillevaluator quality-check codex/skills/sdcorejs-angular -r cli,json -o "$a/q-delta-angular"` scored 91.0, exit 0. `skillevaluator tier1 codex/skills/sdcorejs-angular --no-llm -r cli,json -o "$a/t-delta-angular"` passed 7/8, four N/A, exit 1. The same four scanner exceptions remained. The other nine evaluated skill directories were unchanged between revisions.

This audit used offline fixtures. Live providers, real trackers, deployed UI, Tier 2/3, full project E2E and cross-platform CI were outside the audit. No scanner result was altered. Readiness remains limited by the two Tier 1 failures.
