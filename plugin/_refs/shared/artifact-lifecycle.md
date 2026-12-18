# SDCoreJS Artifact Lifecycle

This reference defines ownership, metadata, runtime propagation, Git closure,
and redaction rules for `.sdcorejs/**` artifacts. Read it before any workflow
writes, verifies, stages, commits, or pushes those artifacts.

`_refs/shared/artifact-lifecycle.mjs` provides a deterministic, read-only
discovery and classification helper. It never stages or commits files.

Blueprints use `.sdcorejs/blueprints/<kebab>.json` and the shared-owned
`project-blueprint` kind; read-only discovery cannot grant write ownership.
For Product ticket snapshots, attachments and delivery receipts, including their
Git closure, read [ticket artifact rules](./ticket-artifact-lifecycle.md).

## Contents

- [Lifecycle Classes](#lifecycle-classes)
- [Canonical Artifact Roots](#canonical-artifact-roots)
- [Durable Metadata](#durable-artifact-metadata)
- [Runtime Context](#runtime-artifact_context)
- [Producer Rules](#producer-rules)
- [Summary Ownership](#summary-ownership)
- [Explicit Handoffs](#explicit-handoffs)
- [Artifact Closure](#sdcorejs-artifact-closure)
- [Push Rule](#push-rule)
- [Concurrency And Ownership](#concurrency-and-ownership)
- [Binary-Safe Discovery](#binary-safe-discovery)
- [Redaction](#redaction)

## Lifecycle Classes

| Lifecycle | Examples | Commit policy |
|---|---|---|
| Change-scoped durable | approved spec, approved architecture, approved plan, execution doc, product ledger, Product document, design handoff, Design spec/flow/decision/wireframe/export/reference, verified guide screenshot or documentation asset | `with-change` |
| Shared durable | project summary, persona, memory, living track backlog, convention rule and capture policy, project workspace config (`project-config`) and task breakdown (`task-breakdown`) | `conditional`, with an explicit owner |
| Explicit handoff | requested change-scoped handoff | `conditional` or `with-change` |
| Diagnostic/local | trace, video, raw report, coverage HTML, auth/storage state, failure screenshot or diagnostic screenshot, temp, cache, codegraph cache, legacy session checkpoint | `never` |
| Unknown | unclassified path or insufficient relationship metadata | never auto-stage; report ambiguity |

No mutable global artifact manifest is allowed. In particular, do not create a
"current change", active task, session index, per-thread session file, or other
shared current-state file.

## Canonical Artifact Roots

Canonical roots live once in `_refs/shared/system-registry.json` under
`artifact_roots` and are resolved through `_refs/shared/artifact-paths.mjs`. No
helper hardcodes them.

`project_workspaces` (`.sdcorejs/projects/<slug>/`) holds one folder per
project, because one repository can serve several projects. Inside it,
`project.md` and `task-breakdown.config.md` classify as `project-config` and
`tasks/<scope>.md` classifies as `task-breakdown`. Both kinds are shared
durable state owned by `sdcorejs-product` (task-breakdown mode); other skills
read them only. Slug and scope reuse the lowercase kebab-case pattern, stay at
most 63 characters and reject reserved device names.

| Root | Artifact kind | Contents |
|---|---|---|
| `.sdcorejs/specs/**` | `spec` | approved specs |
| `.sdcorejs/architecture/**` | `architecture` | immutable approved architecture snapshots |
| `.sdcorejs/plans/**` | `plan` | approved plans |
| `.sdcorejs/product/**` | `product-doc` | PRDs, user stories, acceptance criteria, UAT checklists, Product decisions |
| `.sdcorejs/docs/product/**` | `product-ledger` | Product traceability ledgers |
| `.sdcorejs/design/**` | `design-asset` | Design flows, specs, decisions, wireframes, PNG exports, screenshot references |
| `.sdcorejs/docs/design/**` | `design-handoff` | Design traceability ledgers |
| `.sdcorejs/docs/**` | `execution-doc` | remaining change execution records |
| `.sdcorejs/documentation/**` | `documentation-asset` | documentation layout entries and assets |
| `.sdcorejs/conventions/**` | `convention` | capture policy and one-rule-per-file project conventions |

`.sdcorejs/conventions/**` is classified by `_refs/shared/convention-paths.mjs`.
The path carries identity - scope directory, module segment, category, and rule
filename - so a path that fails validation is `unknown` and blocks closure, and a
`convention` kind claimed outside the root is a metadata/path contradiction that
fails closed. Module rules are owned by the module repository, repository rules
by that repository, and portal-composition rules by the portal or integration
repository. There is no portal fallback for a module-owned rule: an unavailable
or unwritable owner blocks persistence. See
`_refs/shared/convention-context.md`.

`.sdcorejs/product/**` and `.sdcorejs/design/**` are deterministically classified
from the path. They never fall through to `unknown` merely because they are not
ledgers. Category membership requires the declared file extension and the
declared path depth: `flows`, `specs`, and `decisions` address
`<feature>.md`, while `wireframes`, `exports/png`, and `references` address
`<feature>/<screen>.<ext>`. Anything else fails closed to `unknown`.

Documentation-layout promotion checks apply only inside
`.sdcorejs/documentation/**`. That scoping is not an escape hatch: a
`documentation-asset` kind claimed for a path outside the documentation root is a
metadata/path contradiction and fails closed.

Root-level `product/**` and `design/**` are legacy read-only compatibility
inputs. They are never write targets, never valid in new metadata, and are not
part of `.sdcorejs` artifact discovery. See `_refs/shared/product-ledger.md` and
`_refs/shared/design-handoff.md`.

`.sdcorejs/design/diagnostics/**`, `.sdcorejs/design/failures/**`, and
`.sdcorejs/design/tmp/**` are always `local_only`.

`.sdcorejs/tmp/**` is conversation-local runtime state and is always
`local_only` with `commit_policy: never`. This is an explicit rule, not an
incidental consequence of the ignore file. It covers
`.sdcorejs/tmp/visual-companion/**`, which holds Visual Companion session
directories: published screens, server records, event logs, session keys, ports,
and process ids. None of it may be staged, committed, read back as project
context, promoted to a Product or Design artifact, or quoted into a spec, plan,
handoff, or summary. Writing it requires
`local_runtime_writes_allowed_after_consent` from
`_refs/shared/project-context.md`; capability alone is never permission. To keep
a selected mockup, hand the confirmed result to the owning Design workflow.

## Durable Artifact Metadata

New or updated durable artifacts use top-level frontmatter when the format
supports it:

```yaml
artifact_id: <stable id>
artifact_kind: spec | architecture | plan | execution-doc | product-ledger | product-doc | design-handoff | design-asset | handoff | summary | task | memory | persona | documentation-asset | convention
change_ref: <logical change id or durable artifact path>
source_spec: <repo-relative path | none>
source_plan: <repo-relative path | none>
commit_policy: with-change | conditional | never
owner: <workflow or integration role>
```

A binary durable artifact cannot carry frontmatter. It inherits its change
relationship from runtime `artifact_context` or from the Product/Design ledger
that owns the same feature identity.

Use repository-relative paths. Do not bulk-rewrite historical artifacts only to
add metadata. For legacy artifacts, infer relationships conservatively from
frontmatter, source paths, the current diff, and explicit user scope. Ambiguity
remains ambiguity.

## Runtime `artifact_context`

Every workflow that creates or updates `.sdcorejs/**` builds and passes this
context to its exact consumer. User-facing output normally projects only
artifact paths/classification, closure blockers, and required action; it does
not echo the full structure.

```yaml
artifact_context:
  schema_version: 1
  change_ref: <id or durable artifact path>
  source_spec: <path | none>
  source_plan: <path | none>
  required_with_change:
    - path: .sdcorejs/specs/<track>/<file>.md
      kind: spec
      reason: approved scope
  shared_owned:
    - path: .sdcorejs/tasks/<track>.md
      kind: task
      reason: integration owner updated the durable backlog
  conditional:
    - path: .sdcorejs/summary.md
      kind: summary
      reason: architecture-level change invalidated the project index
  local_only:
    - path: <path>
      kind: diagnostic
      reason: runtime evidence or cache
  unrelated_observed: []
```

The producer passes this runtime block through the finish/tail chain to
`sdcorejs-ship`, which exposes it as `ship_context.artifact_context`.
`sdcorejs-git` consumes it. Do not persist the block in a global manifest.

When several producers run, merge contexts by `change_ref` and path:

- a stricter `never` policy wins;
- `required_with_change` wins over `conditional` only when relationship
  metadata proves the same change;
- shared ownership must name one workflow or integration role;
- runtime `required_with_change` or `shared_owned` never overrides a shared
  artifact's ownership requirement; normalize it to `shared_owned` only when
  ownership is proven, otherwise keep it `conditional`;
- unrelated and local-only observations never become required by merging.

Contradictory inclusion and exclusion buckets block closure through
`conflicting_context_paths`. Exclusion takes precedence while the conflict is
unresolved, so a required-path claim cannot promote local-only bytes.

## Producer Rules

- Approved specs, approved architectures, plans, execution docs, Product documents, product ledgers,
  Design artifacts, design handoffs, and approved documentation assets are
  normally `required_with_change`.
- A Product run emits every created or updated PRD, user-story, acceptance-
  criteria, UAT, and decision document plus its ledger. A Design run emits every
  created or updated spec, flow, decision log, editable wireframe, durable
  export, and approved screenshot reference plus its ledger. Emitting only the
  ledger is a contract violation.
- Summary, persona, memory, living track backlog, and convention writes are
  `shared_owned` only when the current workflow is the explicit owner;
  otherwise they remain `conditional`.
- Convention rules and the capture policy are written only by
  `sdcorejs-explore (conventions-sync-write-approved)` run by the sequential or
  fan-in integration owner. `sdcorejs-review` never writes them, a parallel
  worker never writes them, and `sdcorejs-git` never generates or updates them.
  An authorized same-change sync emits every created or updated convention file,
  not only the policy; a required convention artifact missing from that
  `artifact_context` blocks closure.
- A worker in a parallel write workflow creates only change-scoped artifacts
  inside its ownership boundary. It must not update shared artifacts.
- The integration/fan-in owner updates shared artifacts once after results are
  integrated.
- A handoff is created only on explicit request, blocked/deferred transfer, or
  a genuine recovery need. It is immutable/change-scoped and is not live
  progress.
- Local diagnostics, raw reports, coverage HTML, caches, browser/auth/storage
  state, traces, videos, temp files, and graph caches are always `local_only`.
- A verified guide screenshot is `required_with_change` only when its current
  UI capture is PII-safe, hashed, and passes the documentation-layout
  relationship. Failure/diagnostic screenshots remain `local_only`.
- A durable Design PNG is `required_with_change` only when it sits under
  `.sdcorejs/design/exports/png/**` or `.sdcorejs/design/references/**`, carries
  valid provenance from `_refs/shared/design-handoff.md`, and is bound to the
  current change through runtime `artifact_context` or the Design ledger for the
  same feature.
- Legacy `.sdcorejs/tasks/current-session.md` and
  `.sdcorejs/tasks/sessions/**` are `local_only`, ignored, never read as
  context, never updated, never staged, and never recreated.

## Summary Ownership

`.sdcorejs/summary.md` is shared durable state. It may be written only when:

- the user explicitly asks for a summary refresh;
- an approved project initialization creates the first project index;
- an architecture-level change invalidates the summary and the sequential
  workflow or integration owner owns the refresh; or
- a fan-in contract assigns the integration owner to update shared context.

Workers and `sdcorejs-git` never generate or edit the summary. Git may include
an already valid owned summary only when `artifact_context` or metadata proves
that ownership and the refresh condition.

## Explicit Handoffs

Use:

```text
.sdcorejs/handoffs/<track>/<timestamp>-<change-id>-handoff.md
```

The artifact must include the durable metadata above, a concise state/evidence
summary, exact next step, and known blockers. Do not include secrets,
credentials, PII, large diffs, raw logs, or full command output. Commit only
when the declared policy and user/workflow intent require the handoff to
survive.

## SDCoreJS Artifact Closure

Before verification of Git closure, staging, commit or push, load the
[closure rules and ledger](./artifact-closure.md#sdcorejs-artifact-closure).

## Push Rule

Apply the [push gate](./artifact-closure.md#push-rule) for push.

## Concurrency And Ownership

- Read-only threads may share a checkout.
- Write-capable threads should use separate branches/worktrees unless
  mechanical ownership and resource checks prove a safe exception.
- Workers edit assigned paths and create change-scoped artifacts only.
- Workers do not modify summary, persona, memory, or living track backlogs.
- The integration/fan-in owner updates shared artifacts once.
- `sdcorejs-git` runs only after fan-in for parallel write workflows.
- Session checkpoint files are never used for coordination.
- Removing a checkpoint file does not make concurrent writes to one checkout
  safe; workspace and ownership isolation still apply.

## Binary-Safe Discovery

Use the [binary-safe discovery rules](./artifact-closure.md#binary-safe-discovery)
when classifying paths and inspecting Git references.

## Redaction

Never store or print secret values, credentials, tokens, private keys,
Authorization headers, cookies, database URLs, production payloads, customer
PII, or raw sensitive logs. Report only the path, key/category, risk reason,
and `[REDACTED]`. A suspected secret in an included artifact blocks closure.

## Project memory ownership

The owner label on a note is shared across tasks. Pass exact task paths in
`ownedSharedPaths` and the corresponding `shared_owned` rows with read-back
`content_hash`. Missing, excluded, unreadable or changed expected notes block
closure. Pending additions, edits and deletions require the original receipt's
checkout and current source revision even after a partial commit. Recheck
pending observations on drift. A clean committed note can be verified from
its exact Git bytes. Keep other notes out. The explicit `.sdcorejs/memory-policy.json`
is a separate `project-config`. Screen actual staged bytes and pass the
host's known `customerNames` at both gates. Report only finding categories.
