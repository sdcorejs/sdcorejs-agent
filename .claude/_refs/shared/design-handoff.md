# Design Handoff Contract

For pattern-library feedback, optionally carry `visual_selection: {screen,
response, result}`. Produce `result` with `createVisualSelection` from
`_refs/design/visual-library/selection.mjs` against the current v2 screen.
Validation recomputes the result and rejects changed screen/library hashes or
altered authority. Keep the editable HTML hash in `editable_source`. Choice
feedback leaves existing artifact ownership and approval checks in force.
For this optional evidence, exactly one final option must match the HTML source
hash (`sha256:v1:` plus its `editable_preview_sha256`). A wrong layout/source
hash is `VISUAL_SELECTION_SOURCE_MISMATCH`. Verify the actual file at that path;
the pure validator validates supplied metadata and does not read the filesystem.

Use this contract for every durable Design handoff. Its deterministic helper is
`_refs/shared/design-handoff.mjs`. Resolve track/profile, artifact kind,
repository role, ownership scope, and canonical artifact roots from
`_refs/shared/system-registry.json` through `_refs/shared/artifact-paths.mjs`;
verify approved spec/plan parents through
`_refs/shared/approved-artifact.mjs`.

For source authority, implementation checkpoints and acceptance, use the
[UI fidelity reference](ui-handoff-fidelity.md).

## Canonical Layout

```text
<semantic-owner-repository>/.sdcorejs/design/flows/<kebab-feature>.md
<semantic-owner-repository>/.sdcorejs/design/specs/<kebab-feature>.md
<semantic-owner-repository>/.sdcorejs/design/decisions/<kebab-feature>.md
<semantic-owner-repository>/.sdcorejs/design/wireframes/<kebab-feature>/<screen>.html
<semantic-owner-repository>/.sdcorejs/design/wireframes/<kebab-feature>/<screen>.svg
<semantic-owner-repository>/.sdcorejs/design/exports/png/<kebab-feature>/<screen>.png
<semantic-owner-repository>/.sdcorejs/design/references/<kebab-feature>/<screen>.png
<semantic-owner-repository>/.sdcorejs/docs/design/<kebab-feature>.md
```

Design artifacts live under the `.sdcorejs/design` artifact root. The Design
ledger keeps its own `.sdcorejs/docs/design` ledger root. Root-level `design/**`
is never a write target. `.sdcorejs/design/diagnostics/**` is reserved for
`local_only` renderer diagnostics and failure captures.

## Authority And Ownership

Design translates approved requirements into editable design sources, written
handoffs, responsive rules, and evidence-aware component mapping. It does not
write production code, replace a spec/plan, mutate an approved artifact, invent
behavior beyond requirements, or create module code.

Module-specific handoffs live in the module's semantic owner repository. A
missing, ambiguous, unavailable, or unwritable module owner blocks the write;
portal fallback is forbidden. The portal owns only portal shell design,
composition design, and a true cross-module experience. A cross-module handoff
has one explicit portal/integration owner and references module handoffs by
durable repository/artifact/path/revision/hash identity. It never creates a
duplicate editable module handoff.

## Executable API

| Operation | Function |
| --- | --- |
| Resolve semantic owner and the complete canonical path bundle | `resolveDesignHandoffTarget` |
| Validate approved parents, source, images, responsive/component evidence, ownership, canonical paths, and hashes | `validateDesignHandoff` |
| Create a normalized handoff with `artifact_hash` | `createDesignHandoff` |
| Resolve canonical-first reads with an explicit legacy fallback | `resolveDesignArtifactSources` |
| Plan a scoped legacy-to-canonical migration | `planDesignArtifactMigration` |
| Build `artifact_context` closure entries for the whole Design bundle | `buildDesignArtifactContext` |

`resolveDesignHandoffTarget` returns `repository_relative_path` (the canonical
handoff spec), `ledger_relative_path`, `artifact_root`, `ledger_root`,
`flow_path`, `decisions_path`, `wireframe_directory`, `png_export_directory`,
`reference_directory`, and per-screen paths when `screens` is supplied. Callers
write the Design bundle from that result instead of rebuilding path strings.

## Path Gates

`validateDesignHandoff` fails closed unless every path is canonical:

| Field | Required prefix | Legacy rejection |
| --- | --- | --- |
| `metadata.repository_relative_path` | `.sdcorejs/design/specs/` | `INVALID_DESIGN_HANDOFF_PATH` plus `LEGACY_DESIGN_ARTIFACT_PATH` |
| `editable_source.path` | `.sdcorejs/design/wireframes/` | `INVALID_EDITABLE_SOURCE_PATH` plus `LEGACY_DESIGN_ARTIFACT_PATH` |
| `static_exports[].path` | `.sdcorejs/design/exports/png/` | `INVALID_STATIC_DESIGN_PROVENANCE` plus `LEGACY_DESIGN_ARTIFACT_PATH` |
| `product_screenshots[].path` | `.sdcorejs/design/references/` | `INVALID_PRODUCT_SCREENSHOT_PROVENANCE` plus `LEGACY_DESIGN_ARTIFACT_PATH` |
| `cross_repository_references[].repository_relative_path` | `.sdcorejs/design/specs/` | `INVALID_CROSS_REPOSITORY_DESIGN_REFERENCE` plus `LEGACY_DESIGN_ARTIFACT_PATH` |

## Lifecycle Identity

Each handoff uses:

```yaml
schema_version: 1
artifact_id: design-handoff:<feature>
artifact_kind: design-handoff
contract_id: <approved contract id>
requirement_id: <requirement id>
change_ref: <change id>
track: design
stack_profile: design
experience_scope: module | portal-shell | portal-composition | cross-module
owner_repository_id: <stable repository id>
owner_repository_role: module | portal
owner_module_id: <module id | null>
ownership_scope: module | portal-composition | cross-repository-aggregate
repository_relative_path: .sdcorejs/design/specs/<feature>.md
source_revision: <40-character Git revision>
parent_references:
  - <approved spec reference>
  - <approved plan reference>
supersedes: <artifact id | null>
approval_hash: <sha256:v1 identity when applicable | null>
artifact_hash: sha256:v1:<64 lowercase hex>
```

Reopen the approved Spec, Plan and their referenced parents. Use
`verifyApprovedArtifactGraph(plan, parents)` from `approved-artifact.mjs` with
the actual Spec snapshot and any other parent artifacts. Check the handoff's
spec/plan IDs, revisions and approval hashes against those snapshots. A
missing or stale parent blocks durable output. Shape checks in
`createDesignHandoff` and `validateDesignHandoff` do not establish approval.
Design must not mutate approved inputs or silently expand their scope.

## Editable Source And Visual Provenance

Produce editable source before PNG. Hash the durable HTML or SVG rendition under
`.sdcorejs/design/wireframes/<feature>/`, including when the originating editor
is Figma or FigJam. Every generated static PNG lives under
`.sdcorejs/design/exports/png/`, links that hash, and is explicitly classified as
`generated-mockup` or `illustration`.

A real application capture is separately classified as
`real-product-screenshot`, lives under `.sdcorejs/design/references/`, and carries
repository ID, source revision, app revision, evidence ID, capture timestamp, and
content hash. Generated images must never be presented as real product
screenshots.

Durable images are binary artifacts. Artifact discovery reads genuinely opaque
bytes as bytes: it never parses them as Markdown frontmatter and never prints
their content. A file whose extension looks binary but whose bytes decode as text
is still screened for secrets, so a credential cannot ride along inside an export
directory. Classification comes from the canonical path, runtime
`artifact_context`, the Design ledger relationship for the same feature, the
content hash, and the declared provenance above.

Canonical membership is a gate, not a prefix check. `wireframes`, `exports/png`,
and `references` address `<feature>/<screen>.<ext>` with the declared extension
(`.html`/`.svg` for wireframes, `.png` for exports and references). A flat file,
a wrong extension, or an extra directory level fails closed.

Failure screenshots, traces, videos, auth state, storage state, caches, and
temporary renderer output stay `local_only` and belong under
`.sdcorejs/design/diagnostics/**`. A filename such as `failure-state.png` inside
an approved export or wireframe directory is a designed state and stays durable.

If the target editable surface is unavailable, record
`editable_source.status: unavailable` with the concrete limitation. Report the
handoff as limited/blocked; do not claim editable-source pass and do not treat a
PNG as the source of truth.

## Inspect the rendered handoff

Before handing off a screen, use an available renderer to display the actual
editable source. Open and inspect the rendered result. When reusing an earlier
inspection, match its editable-source hash, screen, state and viewport to the
current deliverable. Inspect the required design states at the agreed widths,
starting with the user's priority device. Record a concrete observation for
each checked state, including the available content width after sidebars or
panels. For example, report whether a long row still keeps its action beside
its label. Fix an observed mismatch and inspect the revised bytes.

A successful render command, a non-empty PNG or a DOM assertion alone does
not establish that anyone saw the design. An export is optional. When an
export is requested, link the actual file and its source hash. Use a capture
of the running application for product evidence. An observed wireframe remains
a mockup. If the renderer, editable surface or required state is inaccessible,
record `NOT RUN`, the screen/state, reason and remaining check. Mark the handoff
`partial`. Request a new dependency only when the user wants that option.

## Ledger status

Use the existing Markdown ledger's `status`. Record the covered revision or
artifact hash, reviewer/owner and evidence in its handoff notes.

| Status | When to record it |
| --- | --- |
| `draft` | Governed work is in progress with verified inputs. The exploratory conversation has no ledger. |
| `partial` | A required screen, render, check or editable source remains unavailable or has an unresolved mismatch. Name the gap and its impact. |
| `reviewed` | The recorded reviewer actually inspected the covered revision and its required states. Identify author self-review as such. |
| `approved` | An explicit decision by the authorized owner covers this exact revision or hash and scope. Link the existing decision. |

An updated source makes the old inspection and approval stale. Reinspect the
affected scope and retain the prior decision as history. A previous approval of
requirements, a preview selection or a passing validator cannot approve a new
design. If a decision was requested, present the inspected version and remaining
limitations to the owner and record the response. Otherwise report the current
status and do not add an approval gate to handoff.

Keep the existing ledger's source links, `source_spec`, `source_plan`,
`commit_policy`, `owner`, `feature`, `sourceUserStories`,
`sourceAcceptanceCriteria`, `updatedAt` and `editable_source_status` alongside
its lifecycle identity. Include the output links, story/AC traceability,
frontend and applicable mobile decisions, and remaining questions in the body.

## Responsive, Components, And Existing Design System

The handoff preserves desktop, tablet, and mobile behavior, including mobile
touch/keyboard/safe-area/zoom/reduced-motion considerations. Inspect the
existing design system before proposing components, tokens, copy patterns, or
new dependencies. A `confirmed` component mapping requires repository/path/
revision evidence; otherwise use `candidate`, `unknown`, or `new`.

Existing design-system reuse and deviations are explicit. Responsive coverage,
component evidence, and reuse inspection are gates, not prose-only claims.

## Shared Baseline And Feature Exceptions

Use the existing handoff fields and decision/spec documents; no new artifact
kind, root, global editable master or token-value registry is introduced.
`design_system_reuse.evidence_refs` identifies actual token/style/component
sources with repository/path/revision. Relevant accepted/observed conventions
are read through `convention_context`. Reference existing values rather than
copying them into a parallel palette or `design-system/MASTER.md`.

Record feature differences only in the resolver's `decisions_path`, summarize
them in the handoff spec and `design_system_reuse.deviations`, and include these
documents in `buildDesignArtifactContext` closure and the existing Design ledger.
Use a compact decision table within those documents:

| Decision ID | Baseline source/revision | Screen/region scope | Difference | Rationale | Status and decision reference | Verification |
|---|---|---|---|---|---|---|
| <existing decision identity> | <repo:path@revision> | <feature/screen> | <delta only> | <task benefit> | <candidate or approved decision reference> | <check/result or NOT RUN> |

Keep vocabulary in its owning schema: source observations are `observed`
conventions (advisory), proposed design/component choices are `candidate`, and
an `approved` design decision needs the actual approved artifact identity/hash.
The convention schema calls an enforceable rule `accepted`, not `approved`;
never add a new convention status or promote a candidate automatically.
Component mapping still uses `confirmed | candidate | unknown | new`, with
`confirmed` requiring source evidence rather than aesthetic approval.

An exception cannot relax mandatory accessibility or an approved invariant.
When code, stored design and approved decisions disagree, name the conflicting
sources and unresolved decision; do not silently overwrite or treat current
code as permission to violate an approved contract. Follow the existing stale
convention classification where source evidence has changed. Persistence of
project conventions remains owned by authorized `sdcorejs-explore`, never design
or review. Upstream suggestions remain reference data.

Module baselines/exceptions stay with the module semantic owner. Portal shell
and integration may reference them through existing immutable provenance;
cross-module composition never duplicates editable module design. Missing module
ownership blocks the write even for a small exception. Every durable output
uses the existing resolver/lifecycle; root-level design/product/design-system
directories are not output targets.

## Cross-Repository References

True cross-module experience references use:

```yaml
repository_id:
module_id:
artifact_id:
artifact_kind: design-handoff
repository_relative_path:
revision:
artifact_hash:
editable: false
```

At least two distinct module sources are required. Every
`repository_relative_path` must be a canonical `.sdcorejs/design/specs/` path.
Duplicate identities, editable copies, malformed hashes, legacy root-level paths,
and revisions that do not match the current repository revision map fail closed.

For a read-only compatibility source reported by the resolver, open the
[legacy migration rules](../design/legacy-layout.md) before changing that feature.

## Artifact Closure

`buildDesignArtifactContext` emits specs, flows, decision logs, editable
wireframes, durable exports, approved screenshot references, and the ledger in
`artifact_context.required_with_change`. Generated diagnostics that are not part
of an approved durable handoff stay `local_only`. Emitting only the ledger is a
contract violation.

It fails loudly rather than silently dropping work: an unknown document category,
a non-canonical or wrong-extension artifact path, and a diagnostic outside
`.sdcorejs/design/{diagnostics,failures,tmp}/` all throw. A typo must not remove
an approved handoff document from the commit closure, and a diagnostic entry must
not mark a durable export never-commit.
