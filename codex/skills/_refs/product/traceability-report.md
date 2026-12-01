# Product Traceability Report

Use `assessProductLedger` with observed repository revisions for the verdict. Report each affected AC and the reason for any missing or stale proof.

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
