# Save or expand a compact feature

## Save the PRD and ledger

1. Resolve the target in the semantic owner repository and check the draft with the [compact PRD example and reader](compact-seed.md). Apply the shared artifact lifecycle before writing. For a tracked ticket, Intake owns the actual immutable snapshot and observed assets. Reopen snapshot bytes with `readTicketSnapshot`.
2. Save the checked PRD and the ordinary v1 ledger. Use the resolved `prd_path`, omit the four split-document fields and link the actual sections. Put the signed graph in one visible JSON fence outside HTML comments and raw HTML blocks. Include its traceability rows, source artifacts, view kind and editability. The header carries its original artifact hash.
3. Reread both files. The declared PRD criteria must match the ledger rows, including historical v1 ID spellings. Raw HTML and fenced examples cannot establish a section or criterion. Check the graph with `validateProductLedger`. A historical module ledger may introduce its inline JSON rows with a new Markdown paragraph starting `Traceability and evidence`.
4. After both writes succeed, call `buildProductArtifactContext` with `mode: 'seed'`, the same `compact` facts, the reread files, `written_documents: ['prd']` and `ledger_written: true`. Report interrupted writes. Update reports only files actually written.

## Expand into separate documents

Expand with Product write authority when scope grows, a conflict needs a decisions file or a consumer requires split documents.

1. Run `planProductCompactExpansion({feature, files})` on the current owner bytes. A ready plan carries four split documents and a final PRD edit with links at the original anchors. Resolve missing sections, conflicting files, ambiguous syntax and document-wide reference definitions before writing. Preserve unique historical material.
2. Check the PRD's expected digest before creating a split file. Use exclusive creation for `expected_sha256: null`. Recheck the PRD digest and the split files' actual bytes before replacing the original section bodies. After interruption, reload the inventory and replan. Reuse matching completed files.
3. Reopen the split documents before handoff. Verify that moved Markdown links and images retain their targets, section links reach their split documents and unique retained heading anchors still open the PRD. Update the v1 ledger's path fields and hash. Close only observed writes and preserve the historical ledger references and ticket snapshot.
