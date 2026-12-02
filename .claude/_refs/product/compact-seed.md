# Compact Product Seed

1. **Choose the layout.** Use compact Seed for one identified story when the user chooses it, scope is confirmed, risk is low and conflicts are resolved. Ticket criteria stay proposed until Spec accepts them. Give the owner inventory and `compact: {story_ids: ['US1'], scope_confirmed: true, risk: 'low', conflicts: []}` to `resolveProductLedgerTarget`. Check its status and layout. Keep existing full, legacy or partial bundles in their resolved layout.
2. **Draft one PRD.** Adapt the example to the agreed goal, scope and feature. Keep the header fields, marker and four anchors. Use the actual feature ID, change and source links. Use `none` only for an absent Spec or Plan. Localize the headings and preserve the real story, AC, UAT and decision IDs. Start each criterion with its ID in a visible paragraph, list item, table row or subheading. Mark pending approvals and explain absent decisions.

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

3. **Check the in-chat preview.** Put the exact draft at the resolved `prd_path` in an in-memory copy of the owner's files. Run `resolveProductDocumentSources({feature, files})`. Require `status: resolved`, `layout: compact` and four `compact-section` sources at that PRD. Compare the draft’s `change_ref`, `source_spec` and `source_plan` with the agreed context before showing it. Repair mismatches, missing headers, anchors or visible text and retry. With no reader, check the template and label the preview unverified. Show the draft and its two proposed paths from `target.document_paths` and `target.ledger_relative_path`. Stop here for a preview.

When saving or expanding, follow [Save or expand a compact feature](compact-seed-write.md). For a read-only Design handoff or report, open each source's physical `readPath` and append its verified `anchor` after `#`. Report missing or ambiguous sources.
