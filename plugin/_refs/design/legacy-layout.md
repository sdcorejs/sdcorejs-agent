# Design Legacy Layout Compatibility


Root-level `design/**` is a read-only compatibility input for target projects
created before this layout.

| Situation | Read | Write |
| --- | --- | --- |
| canonical only | canonical | canonical |
| legacy only | legacy fallback | canonical, after migrating the requested feature bundle |
| canonical plus equivalent legacy copy | canonical | canonical; retire the legacy copy in the same change |
| canonical plus conflicting legacy copy | blocked | blocked with `CANONICAL_LEGACY_CONFLICT` |
| neither | none | canonical |

`resolveDesignArtifactSources` reports `canonical`, `legacy-fallback`, `missing`,
or `blocked` per artifact. `planDesignArtifactMigration` returns `not-required`,
`migration-required`, or `blocked` with the exact moves. Only the requested
feature bundle migrates; unrelated historical artifacts are never bulk rewritten.
Portal fallback stays forbidden, and repository ownership, artifact identity,
source revisions, approval hashes, artifact hashes, image provenance, and
`supersedes` semantics are preserved across the move. A legacy path is never valid
in newly generated metadata.

Use the returned `migrations`, `retirements`, `conflicts` and blockers to update
internal references in the same authorized change. Report the compatibility
read and canonical outputs in the ledger. Preserve the semantic owner and the
[Design handoff contract](../shared/design-handoff.md) through migration.
