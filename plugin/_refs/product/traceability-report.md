# Product Traceability Report

Use `assessProductLedger` with observed repository revisions for the verdict. For ticket-derived delivery, supply the reopened `approved_spec` and the host YAML decoder for embedded Spec records as described in `_refs/shared/product-ledger.md`. Report each affected AC and the reason for any missing or stale proof. A v2 ticket receipt with `purpose: qc-handoff` records the delivered comment. Keep its pending ACs open in the audit. Read current canonical AC evidence for a verified status.

```markdown
Product traceability - <feature>

| AC | Requirement | Implementation | Test | Status |
|---|---|---|---|---|
| AC-001 | agreed | linked | PASSED | verified |
| AC-002 | agreed | partial | missing | blocker |

Verdict: done | partial | blocked
Ledger: `.sdcorejs/docs/product/<file>.md`
Product docs: <resolved canonical paths with verified section anchors where applicable>
Legacy compatibility reads: `<legacy path | none>`

Next actions:
- <only real gaps>
```

Every generated report and final response displays canonical paths.

## Cross-repository report

Await `buildCrossRepositoryProductReport({metadata, module_ledgers, read_ledger})` from `_refs/shared/product-ledger.mjs`. Pass the resolved portal owner and one immutable source reference per selected local AC, using the fields in the Product ledger contract. The host's `read_ledger` reads the named repository at the exact Git commit and returns the observed `{repository_id, repository_relative_path, revision, ledger}`. Use canonical IDs from `validateProductLedger` for selection (a stored `AC-1` is selected as `AC-001`). Pin the original stored `artifact_hash`. The Git revision identifies the file being read. Its embedded `source_revision` can predate that commit.

Display each returned source's repository, module, artifact ID, path, revision, hashes and ordered AC IDs. Two modules can both own `AC-001`. An unreadable source, conflicting pin, repeated AC within a source, or AC absent from that ledger is a gap. These references supply no delivery verdict. Use the module's current assessment for readiness. Keep this report transient. Existing persisted flat views use `buildCrossRepositoryProductView`.

## Audit Rules

For each acceptance criterion:

1. It must map to at least one implementation artifact or a deliberate "not implemented" decision.
2. It must map to at least one verification artifact: unit, integration, e2e, UAT, or explicit manual check.
3. Preserve applicable Design and approved Plan references without copying
   their bodies or taking ownership of them.
4. Compare evidence revision with the current owner repository revision.
   Mismatches are `STALE`/`stale`, never pass.
5. If implementation exists with no requirement, mark it as scope creep.
6. If test exists with no requirement, mark it as orphan coverage.
7. If requirement exists with no implementation, current test, or current
   evidence, mark it as a blocker before `verified` unless the user explicitly
   defers it. Missing test/evidence is not pass.

For Audit, closure and readiness, run `assessProductLedger` with observed repository revisions. Use its per-AC gaps and verdict. The ledger contract defines header, delivery and report terms.
