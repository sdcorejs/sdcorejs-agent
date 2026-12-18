# Git artifact closure and discovery

## SDCoreJS Artifact Closure

Before staging, commit, or push, discover:

```bash
git status --short -- .sdcorejs
git diff --name-status -- .sdcorejs
git diff --cached --name-status -- .sdcorejs
```

Do not print secret-bearing content. Classify every changed path as:

```text
required_with_change
shared_owned
conditional
local_only
unrelated
unknown
```

Closure rules:

1. Require all Git discovery commands to succeed. Any failed command makes
   discovery incomplete and blocks closure.
2. Consume runtime `artifact_context` when present, but validate shared
   buckets and documentation relationships against explicit ownership.
3. Otherwise reconstruct relationships from frontmatter, `source_spec`,
   `source_plan`, `change_ref`, current diff, and explicit user scope.
4. Automatically include `required_with_change`.
5. Include `shared_owned` only when current ownership is proven.
6. Include `conditional` only when its condition and owner are proven.
7. Exclude `local_only` and `unrelated`.
8. Block if a required artifact is missing.
9. Return `ambiguous` for unknown paths or conflicting documentation copies.
10. Screen included paths for secrets and PII without printing values.
11. Stage only an explicit validated path list.
12. Never use `git add .`, `git add -A`, or `git add .sdcorejs`.
13. After commit, confirm no task-owned required artifact remains outside it.

Use this ledger:

```yaml
sdcorejs_artifacts:
  change_ref:
  discovery_complete: true | false
  discovery_errors: []
  discovered_paths: []
  required_paths: []
  shared_owned_paths: []
  conditional_paths: []
  included_paths: []
  excluded_unrelated_paths: []
  local_only_paths: []
  unknown_paths: []
  missing_required_paths: []
  excluded_required_paths: []
  conflicting_context_paths: []
  unreadable_required_paths: []
  invalid_context_paths: []
  feature_ledger_conflicts: []
  documentation_layout_conflicts: []
  uncommitted_included_paths: []
  closure_result: complete | incomplete | ambiguous
```

When closure is complete, do not ask whether each required spec, architecture,
plan, or execution doc should be included. The user's request to commit the
change already includes valid required artifacts.

## Push Rule

Push only commits. Therefore:

- "commit and push" completes closure before commit;
- push is blocked with `artifact closure incomplete` when a required artifact
  remains uncommitted;
- clearly unrelated, unstaged changes from another thread do not block pushing
  the current commit when repository policy otherwise allows it;
- never force-push;
- never auto-commit local-only artifacts.

## Binary-Safe Discovery

`.sdcorejs/**` now contains binary durable artifacts, notably Design PNG exports
and screenshot references. Discovery treats them as opaque bytes.

Read every discovered artifact as bytes once, then derive three separate
decisions from it. Conflating them is how a credential escapes screening.

1. **Structural handling** is binary when the extension is a known binary type
   or the first 8000 bytes contain a NUL. Binary bytes are never parsed as
   Markdown frontmatter, so binary metadata is `{}`.
2. **Secret screening** is withheld only when the extension *and* the byte probe
   agree the file is genuinely opaque. A text extension carrying a stray NUL is
   still screened, and a binary extension holding decodable text is still
   screened. Neither shape may smuggle a private key past closure. Only truly
   opaque bytes fall back to path-only screening (`.env`-style names,
   credential/private-key/service-account file names).
3. **Integrity** is the `sha256:` content hash, reported for either shape.

Additional rules:

4. Never print, echo, diff, or inline binary content. Report only the path, the
   `sha256:` content hash, and the byte size.
5. Classify a durable binary artifact from its canonical path, runtime
   `artifact_context`, the Product/Design ledger relationship for the same
   feature, its content hash, and its declared provenance. Canonical-path
   membership requires the declared extension and the declared
   `<feature>/<screen>` depth, so a stray archive in an export directory fails
   closed to `unknown` instead of inheriting the feature's change relationship.
6. Keep real-screenshot classification and provenance validation in
   `_refs/shared/design-handoff.mjs`. Lifecycle discovery does not relax it.
7. Keep failure screenshots, traces, videos, auth state, storage state, caches,
   and temporary output `local_only`. Local-only classification is driven only
   by declared directories and diagnostic extensions, never by a filename
   heuristic: it is evaluated before the runtime `artifact_context` bucket, so a
   heuristic would silently override an explicit `required_with_change` entry,
   and `failure-state.png` or `checkout-failed.svg` are legitimate designed
   states. Renderer failure captures belong in `.sdcorejs/design/diagnostics/**`.
8. A required artifact that cannot be read has no integrity evidence and blocks
   closure through `unreadable_required_paths`, unless its Git status is a
   deletion.
9. A Product or Design ledger's feature identity is its path, not its
   frontmatter. A ledger declaring another feature's name, or two ledgers
   claiming one feature with different `change_ref` values, is reported in
   `feature_ledger_conflicts` and blocks closure instead of overwriting the real
   mapping.
10. PII and secret safety requirements are unchanged; an unresolved finding still
    blocks closure.

`_refs/shared/artifact-lifecycle.mjs` exports `isBinaryArtifactPath`,
`isLocalOnlyArtifactPath`, and `scanSensitiveArtifactPath` for callers that need
the same decision.

For project memories, require the exact current task's `ownedSharedPaths`
and verify the read-back hashes against the staged paths. A common Explore
owner never proves task ownership. Follow `git-commit-scope.md` across roots.
