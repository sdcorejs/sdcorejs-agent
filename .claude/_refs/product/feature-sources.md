# Product feature sources and updates

Resolve each track from the shared registry, including AI-agent, Design, Documentation, Workflow and General.

## Step 0 - Context preflight

Before reading product docs or writing ledgers, assemble `project_context`.

- For an existing target project, use valid summary sections when present. If
  summary is missing or stale, use targeted source/config/test reads and a
  scoped code map only when relationships remain unresolved. Do not create or
  refresh summary merely because product work is write-approved.
- For an early product-only phase where no app root exists yet, do not invent
  architecture. Continue from the approved spec/product inputs and mark
  implementation paths as `unknown` until current source evidence exists.
- If stored summary context conflicts with the current approved spec, plan, diff,
  test output, or user correction, prefer current evidence and record the gap.

## Inputs

For behavioral Seed/Update and content Audit, use `_refs/product/requirements-quality.md` to draft and review the affected stories and criteria.

Load what exists, in this order:

1. Approved product or app spec from `.sdcorejs/specs/<track>/`.
2. Approved plan from `.sdcorejs/plans/<track>/`.
3. Existing PO docs under `.sdcorejs/product/` for the same feature.
4. Existing design handoff under `.sdcorejs/design/` for the same feature.
5. Change-scoped execution docs related through `change_ref`, `source_spec`, or
   `source_plan`.
6. Relevant git diff or changed file list.
7. Test output supplied by `sdcorejs-test` or verification commands.
8. Existing product ledger under `.sdcorejs/docs/product/` for the same feature.
9. Legacy root-level `product/` or `design/` documents only as a read-only
   compatibility fallback when no canonical `.sdcorejs` equivalent exists. See
   [Legacy Layout Compatibility](#legacy-layout-compatibility).

Use `resolveProductDocumentSources` for the five PO document categories. Read the ledger at the path from `resolveProductLedgerTarget` and validate it with `validateProductLedger`. For a ticket, call `readTicketSnapshot` on the immutable file bytes and path. For a project workspace, use `resolveProjectWorkspacePaths`. Specs, plans and evidence retain their own readers.

If a required input is missing, write the known facts and mark the missing item as a gap instead of inventing it.
Every cross-repository input is an immutable reference containing repository
ID, repository-relative path or artifact ID, exact revision, and applicable
approval/artifact hash. Do not copy an editable requirement into another
repository.

## Output Path

Resolve the owner before selecting output paths. Module-specific product
artifacts belong in the module repository. A missing, ambiguous, unavailable,
or unwritable module owner blocks the write; portal fallback is forbidden.

Obtain the complete path bundle from `resolveProductLedgerTarget` in
`_refs/shared/product-ledger.mjs`. Do not reconstruct these strings by hand.
Full Seed is the default. For an explicitly chosen compact story, including an in-chat preview, follow the complete PRD template and reader check in `_refs/product/compact-seed.md`. The split documents below use the [full Seed templates](full-seed.md).

```text
<semantic-owner-repository>/.sdcorejs/product/prds/<kebab-feature>.md
<semantic-owner-repository>/.sdcorejs/product/user-stories/<kebab-feature>.md
<semantic-owner-repository>/.sdcorejs/product/acceptance-criteria/<kebab-feature>.md
<semantic-owner-repository>/.sdcorejs/product/uat-checklists/<kebab-feature>.md
<semantic-owner-repository>/.sdcorejs/product/decisions/<kebab-feature>.md
```

Also create or update the agent traceability ledger:

```text
<semantic-owner-repository>/.sdcorejs/docs/product/<kebab-feature>.md
```

Root-level `product/**` is never a write target. It is a read-only compatibility
input only.

For updates, edit the existing uniquely identified product docs and ledger for
that feature. Ambiguous or duplicate editable sources block; do not create
another dated ledger to hide ambiguity. Use `supersedes` only for an explicit
identity migration.

Use the [ledger template](full-seed.md#ledger-template) and the field definitions in `_refs/shared/product-ledger.md#lifecycle-metadata`. `validateProductLedger` checks document paths and artifact identity. Pass the observed writes to `buildProductArtifactContext`. Full Seed requires the five documents and ledger. Update includes each document or ledger actually written. Report interrupted writes and their paths for recovery.

A cross-module Product view persisted in schema v1 belongs to the portal integration owner as
`view_kind: cross-module-view` with `editable_requirements: false`. It must
reference module artifacts with repository/module/path/revision/artifact-hash
provenance and a source-owned `acceptance_criterion_id: AC-001` in canonical
zero-padded positive-integer form, and never duplicate their editable
requirements. Preserve that identity verbatim: reordering or inserting module
references must not reassign existing criteria. Missing, noncanonical, or
duplicate `acceptance_criterion_id` values fail closed and block generation.

## Legacy Layout Compatibility

Older target projects keep Product documents in a root-level `product/**`
directory. That layout is a read-only compatibility input; it is never a write
target.

1. New writes always use `.sdcorejs/product/**`.
2. Canonical paths are always preferred for reads.
3. A legacy path is read only when no canonical equivalent exists.
4. Never create a second canonical copy silently.
5. When the user asks to update a legacy-only Product artifact, migrate that
   feature bundle to `.sdcorejs/product/**` inside the same approved change and
   update every internal reference, including ledger metadata.
6. Never bulk-migrate unrelated historical artifacts. Migration scope is the
   requested feature bundle.
7. When canonical and legacy copies both exist for the same logical identity:
   equivalent copies must not both remain editable, so retire the legacy copy in
   the same change; conflicting copies block with an explicit ambiguity, and
   competing requirement sources are never silently merged.
8. Portal fallback remains forbidden during migration. The module owner still
   owns module-specific Product artifacts.
9. Preserve repository ownership, artifact identity, source revisions, approval
   hashes, artifact hashes, and `supersedes` semantics across the move.
10. Never write a legacy path into newly generated metadata.

Use `planProductArtifactMigration` in `_refs/shared/product-ledger.mjs`. It
returns `not-required`, `migration-required`, or `blocked` plus the exact
`migrations`, `retirements`, `conflicts`, and blockers.

Write only the feature's Product documents and ledger in their resolved roots. Preserve provenance and leave competing sources with their owners. A requirement change updates both the owning document and its ledger links. Report inferred requirements as "inferred - needs confirmation".
