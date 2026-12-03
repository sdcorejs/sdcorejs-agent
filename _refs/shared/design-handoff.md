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

Use this contract for a governed durable Design handoff or an explicit legacy
read or migration. A bounded or exploratory in-chat draft has no ledger,
validator call or write target. The durable workflow lives in
`_refs/design/design-workflow.md`. The deterministic helper is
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
| Read a historical v1 handoff and check any supplied integrity hash | `readDesignHandoff(record)` |
| Fingerprint the written spec, related documents and editable sources in their semantic owner | `buildDesignContentManifest(candidate, options)` |
| Produce the exact target to present for a Design approval | `getDesignApprovalTarget(candidate)` |
| Seal a new record after checking its status and evidence | `createDesignHandoff(candidate, options)` |
| Check a stored record for a new claim, including authority for an approved handoff | `validateDesignHandoff(record, options)` |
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
approval_ref: <independent user decision reference when approved>
approval_hash: <candidate hash explicitly approved by the user | null>
artifact_hash: sha256:v1:<64 lowercase hex>
```

The handoff must verify an approved spec and approved plan. It reads those
artifacts; it must not mutate approved inputs or silently expand their scope.

## Historical reads, new writes and user approval

Use `readDesignHandoff` for inspection or compatibility. It preserves records
with an absent or null `artifact_hash`, older status values such as
`ready-for-implementation`, and historical screenshot identities. It checks
an existing integrity hash. A readable record returns `verification: unverified`
and `completion_authorized: false`. Never rewrite historical records to make
them satisfy a new claim.

New records use a top-level `status` of `draft`, `reviewed`, `partial` or
`approved`. Copy that status to the ledger. Every new durable record, including an
unapproved draft or a partial result, requires the independently loaded
`options.approved_parents`. Both the creator and the strict validator verify
the exact spec → plan or spec → architecture → plan graph before accepting it.
A historical read needs no parent lookup. An exploratory in-chat draft uses
neither the creator nor the ledger.
A material design with an unchecked visual result can be delivered as
`partial` with its specific limitation. Only a successful strict check of an
`approved` record returns `completion_authorized: true`.

1. Before presenting the candidate, set `candidate.content_manifest` to
   `buildDesignContentManifest(candidate, { readDesignBundle })`. Use the
   current bytes in the semantic owner for the canonical spec, every applicable
   written flow and decision, and each editable source. The host reader below
   limits the read to this feature. Present these contents and the resulting
   `getDesignApprovalTarget(candidate)`. Use an existing explicit user
   decision when it covers those exact contents, owner and revision.
2. Keep the independent decision's `kind: design-handoff-approval`,
   `owner_repository_id`, `artifact_id`, `source_revision`, and `candidate_hash`
   from the presented target, together with `evidence_ref`, `actor_role: user`,
   `decision: approved` and the actual nonblank `actor_id` when the host exposes it. Gate the resolver
   on the host's trusted conversation or decision history. An assistant-authored
   object inside the handoff, a gallery choice or a parent approval cannot
   provide this decision.
3. Set `status` to `approved`, `metadata.approval_ref` to the trusted reference,
   and `metadata.approval_hash` to that target's candidate hash.
   Call `createDesignHandoff` or strict `validateDesignHandoff` with
   `{ approved_parents, agreed_visual_scope, resolveEvidence, readDesignBundle }`. Supply the
   independently loaded, signed spec and plan from the handoff contract.
   Verify their exact revision/hash relationship through
   `verifyApprovedArtifactGraph`. When the plan's parent is architecture,
   include that signed snapshot to verify the full spec → architecture → plan
   chain. `resolveEvidence(ref)` synchronously returns
   the actual host record under that reference. It must not construct records
   from the candidate or accept an untrusted file as a decision store.
   An unavailable lookup leaves the claim unverified.
4. At promotion and each new completion claim, reread the bounded owner bundle
   and compare it to the approved manifest. Edits, newly applicable files and
   deletions invalidate the old evidence even at the same Git revision.
   Recheck the sealed artifact hash and current witnesses. Pass observed owner revisions in `repository_revisions` when checking
   a claim against the current checkout. The candidate hash covers its proposed approved content, including
   the parent references, source, visual targets and revisions. It excludes
   only the handoff's own integrity hash and approval bookkeeping. The final
   artifact hash includes that bookkeeping. A changed candidate requires a
   fresh user decision. Keep prior signed inputs and approved revisions intact.

### Reading the current Design sources

Implement `readDesignBundle({ owner_repository_id, source_revision, feature,
document_paths, wireframe_directory })` using the independently resolved owner
root and observed revision. Read the named canonical spec and any written flow
and decision from `document_paths`, plus the applicable editable files in
`wireframe_directory`. Inventory those bounded paths directly. A candidate's
file list, an unreadable source or an old cache cannot establish completeness.
Check real paths against the authorized owner to prevent symlink escapes.
Return `{ owner_repository_id, source_revision, files }` reflecting what was
actually read. Each file supplies its canonical `path` and `bytes` as a
Uint8Array or a current independent raw SHA-256 digest in `sha256`.
If both are supplied they must agree. The helper records a sorted
`[{path, sha256}]` manifest. The ledger containing the approval proof is
outside this input. The helper performs no network access or browser startup.

For HTML or SVG the editable format must match the canonical wireframe file
extension and its hash must match the observed bytes. For Figma or FigJam,
retain the canonical local HTML/SVG reference plus the exact native
`editable_source.surface_ref` and native content hash. The same host lookup can
reuse already verified evidence for that surface through
`editable_surface: { format, surface_ref, sha256 }`. No PNG export or new
external session is necessary.

## Visual inspection of a material handoff

For a `reviewed` or `approved` handoff, obtain the independent
`agreed_visual_scope` from the host. The host reads the applicable approved
plan or current explicit user decision. For an agreed UI handoff, carry its
validation-map target identities, viewport or usable content width, and states.
The scope names its actual `evidence_ref`, the `owner_repository_id`,
`artifact_id`, `source_revision`, signed `plan_hash`, materiality and targets.
Keep the agreed scope outside the candidate. The handoff records the matching
`visual_inspection.scope_ref`.

- For `material: true`, each agreed target has a unique `id`, `viewport` and
  `state`. Inspect the actual editable preview or its current render at all
  agreed targets. Record `visual_inspection.status: inspected` and each target's
  `id`, `viewport`, `state` and `evidence_ref`. Resolve every witness through
  the host evidence lookup. It supplies `kind: design-source-inspection`,
  `method: editable-preview | rendered-preview`, the `target_id`, owner
  repository ID, source revision, source path/hash, viewport, state,
  evidence reference and concrete observation. Verify the actual editable bytes
  in their semantic owner. A missing, duplicated, stale or substituted target
  blocks a complete claim.
- For `material: false`, a nonvisual documentation change or legacy relocation
  may use `visual_inspection.status: not-applicable`. The host supplies the
  concrete `rationale`, empty `targets` and the exact `candidate_hash` after
  checking the scoped change. A flag or exemption in the handoff cannot
  establish that scope. An authenticated user decision is still required for
  promotion to approved.
- When the renderer, source, scope or consent is unavailable, record
  `visual_inspection.status: unverified`, the specific `limitation`, the
  missing viewport/states and a `partial` handoff. Verified observations for
  a subset may be included in `targets`. Each positive observation still
  requires its independent witness.

PNG export is optional. Generating HTML, checking a file is nonempty or
selecting a gallery image supplies no visual inspection. Browser opening,
local runtime startup and dependency installation each need authority for that
effect. Use a supported authorized surface or disclose the limitation. The
pure helper checks host evidence and never opens a browser or project file.

## Editable Source And Visual Provenance

Produce editable source before PNG. Valid editable formats are HTML, SVG,
Figma, or FigJam and carry a durable artifact hash. Editable source lives under
`.sdcorejs/design/wireframes/`. Every generated static PNG lives under
`.sdcorejs/design/exports/png/`, links that hash, and is explicitly classified as
`generated-mockup` or `illustration`.

A real application capture is separately classified as
`real-product-screenshot`, lives under `.sdcorejs/design/references/`, and carries
nonblank repository ID, source revision, app revision, nonblank evidence ID,
capture timestamp and content hash. Generated images must never be presented as real product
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
For an approved composition pass `repository_revisions` for the owner and
every referenced repository, and `resolveModuleHandoff(reference)` to read
each current immutable record by its module repository, artifact, path and
revision. Resolve repositories through the trusted module map. Verify the
module's own artifact hash, path and role, and require at least two distinct
module and repository identities. The reference identifies source content and
does not promote the referenced module's recorded status.

## Legacy Layout Compatibility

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
`migration-required`, or `blocked` with the exact moves. Only an explicitly authorized update or migration moves the requested
feature bundle; unrelated historical artifacts are never bulk rewritten.
Portal fallback stays forbidden, and repository ownership, artifact identity,
source revisions, approval hashes, artifact hashes, image provenance, and
`supersedes` semantics are preserved across the move. A legacy path is never valid
in newly generated metadata.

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
