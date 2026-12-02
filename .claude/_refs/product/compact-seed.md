# Compact Product Seed

Use compact Seed when the user chooses it for one identified story, a known scope, low risk and no unresolved conflict. Take these facts from the agreed project context. An ambiguous ticket alone leaves scope unconfirmed. Ticket criteria stay proposed until Spec accepts the behavior.

Pass the owner inventory and `compact: {story_ids: ['US1'], scope_confirmed: true, risk: 'low', conflicts: []}` to `resolveProductLedgerTarget`. Inspect `status` and `layout`. A fresh eligible feature needs one PRD and its ordinary v1 ledger. Existing full, legacy or partial bundles retain their sources. Tracked Intake also owns the actual immutable ticket snapshot and any assets it observed.

For a draft or save, adapt this complete Markdown document to the selected feature and change. Keep the lifecycle frontmatter, marker and four anchored headings together. Write the agreed goal and scope, retain the original story, AC, UAT and decision IDs, and show any pending approval. Put absent decisions in visible prose. Localize headings and prose.

Put each criterion's ID first in its own Markdown paragraph, list item, table row or subheading under Acceptance criteria. Mention related ACs in its description. Seed closure compares the declared IDs with the persisted ledger rows, including historical v1 ID spellings. Raw HTML and fenced examples do not supply Markdown section headings or criterion declarations.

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

**In-chat preview.** Place the exact draft Markdown at the resolved `prd_path` in an in-memory copy of the owner inventory. Run `resolveProductDocumentSources({feature, files})` and require `status: resolved`, `layout: compact` and all four `compact-section` sources at that PRD. Repair any missing header, marker, anchor or visible text and check the revised bytes. If the reader is unavailable, check against the complete template and identify the unverified preview. Show that one PRD and the two proposed physical paths from `target.document_paths` and `target.ledger_relative_path`. A preview performs no writes or Seed closure.

In ledger metadata use the resolved `prd_path` and omit the four split-document fields. Put real PRD section links in the relationship view. Persist the v1 graph in one visible JSON fence outside HTML comments and raw HTML blocks with its traceability rows, source artifacts, view kind and editability. The header contains its original artifact hash. Closure rereads these bytes and checks the graph with `validateProductLedger`. Historical ledgers retain their v1 module defaults when `Traceability and evidence` starts a new Markdown paragraph followed by the inline JSON rows. For Seed closure, call `buildProductArtifactContext` with `mode: 'seed'`, the same `compact` facts, the reread file inventory, `written_documents: ['prd']` and `ledger_written: true` only after both writes succeed. Update still reports only observed writes. Intake validates the snapshot bytes through `readTicketSnapshot`.

Design and reports use `resolveProductDocumentSources`. Open the physical `readPath` and append `#` plus `anchor` to the displayed reference where present. Retain missing or ambiguous source gaps. Older consumers that expect separate files need a full bundle for handoff.

## Expanding the feature

When the scope grows, a conflict needs an owner decision file, or a consumer needs split sources, expand within Product write authority. Use `planProductCompactExpansion({feature, files})` on current owner bytes. A ready plan carries four split document payloads and a final PRD update with links under the original anchors. Moved inline Markdown links and images keep their targets. A link to one of the four section anchors opens its split document. A unique retained heading anchor reopens the original PRD. Resolve document-wide reference definitions, uncertain fragments, ambiguous code or indentation, and unsupported link syntax before writing any files. Unavailable sections or conflicting existing files require reconciliation with the owner first. Preserve unique historical material.

Check the PRD's expected digest before creating any split file. Use exclusive creation for `expected_sha256: null`. Recheck the PRD digest and the split files' actual bytes before replacing the section bodies. After interruption, reload and replan. Matching completed files are reused. Reopen the split documents before Design handoff, update the v1 ledger's real path fields and hash for this revision and close only actual writes. Keep historical ledger references and the original ticket snapshot.
