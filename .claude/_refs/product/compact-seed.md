# Compact Product Seed

1. Choose compact for one identified story when the user chooses it, scope is confirmed, risk is low and conflicts are resolved. Ticket AC stay proposed until Spec accepts them. Use the observed semantic owner and execution host. For repository scope, supply the stable repository ID, observed availability and writability. Use the module or portal descriptor for its own scope. Keep an existing full, legacy or partial bundle in its resolved layout.
2. Adapt the PRD below. Keep the lifecycle header, marker, four anchors and actual story, AC, UAT and decision IDs. Start the story line with its ID followed by a period, or put the ID in the first table cell. Start each criterion with its ID in visible text. Use `none` only for an absent Spec or Plan.

```markdown
---
artifact_id: product-doc:prd:orders
artifact_kind: product-doc
change_ref: orders-search
source_spec: none
source_plan: none
commit_policy: with-change
owner: sdcorejs-product
---
<!-- sdcorejs-product:compact-v1 -->
# Orders
Search visible orders by display code.

## Story <a id="product-user-stories"></a>
US1. Find a visible order by its display code.

## Acceptance criteria <a id="product-acceptance-criteria"></a>
AC-001. Proposed from the ticket. Enter the displayed order code and see the matching visible order.

## UAT <a id="product-uat-checklist"></a>
UAT-1. Search for the code of an existing visible order and verify the row.

## Decisions <a id="product-decisions"></a>
No decisions recorded.
```

3. From the installed pack root run the worked standalone example:

```sh
node _refs/product/task-breakdown/check.mjs compact-preview - < _refs/product/compact-preview-example.json
```

For your draft send the same [request shape](compact-preview-example.json) on stdin. Supply the owner's observed Product/legacy files as `[{"path":"...","content":"..."}]`; use `[]` only for a confirmed empty inventory. Keep `draft` separate. Compare `change_ref`, `source_spec` and `source_plan` with independently agreed values in `expected`. The command runs `resolveProductLedgerTarget` then `resolveProductDocumentSources` on an in-memory copy. Require a valid compact result and four anchors at the target PRD. Show the draft and two proposed paths; stop here for a preview. Correct rejected input and retry. With no reader, mark the preview unverified.

When saving or expanding, follow [Save or expand a compact feature](compact-seed-write.md). Design and reports use each source's physical `readPath` and verified anchor. Report missing or ambiguous sources.
