# Approved Plan Artifact

Read this reference after explicit approval of an `sdcorejs-plan` draft or
after self-review under current scoped session delegation. Apply
`_refs/shared/session-authority.md`; missing authority still blocks snapshots.

## Contents

- [Path And Hash](#path-and-hash)
- [Repository Ownership](#repository-ownership)
- [Conditional Parent Graph](#conditional-parent-graph)
- [Frontmatter](#frontmatter)
- [Body](#body)
- [Handoff](#handoff)

## Path And Hash

Write an immutable snapshot:

```text
<semantic-owner-root>/.sdcorejs/plans/<track>/<YYYY-MM-DD-HH-mm>-<kebab-topic>.md
```

Create and verify the immutable identity with
`_refs/shared/approved-artifact.mjs`. Its versioned `sha256:v1`
canonicalization covers the body and protected metadata. The helper stores
the approved body with LF line endings and Unicode NFC. Hash calculation
sorts metadata fields, excludes `approval_hash` and the exact matching self-hash projection, and excludes absolute
checkout paths. `approved_plan_hash` is the compatibility projection of
canonical `approval_hash`; verification rejects a mismatched alias. A parent
`approved_spec_hash` remains protected metadata.

## Repository Ownership

Write a repository-local plan in its semantic owner repository. A module-owned
plan is never written to the portal. Multi-repository work uses exact
parent/child references and one Git root per mutable step; the parent contains
integration order and references, not editable copies of child plans.

At plan approval, read `git rev-parse HEAD` in each participating repository.
Record one `repository_revision_baseline` row per spec, required architecture,
plan, task/step and integration owner in the protected plan metadata. Keep the
plan owner's row equal to its `source_revision`. Earlier artifact revisions
stay in their immutable parent references. If an owner baseline changes,
review the change and create a superseding approved plan.

## Conditional Parent Graph

Use one exact immutable parent for each plan snapshot:

- when `architecture_gate.required` is true, the graph is approved spec ->
  approved architecture -> approved plan, so the plan parent is the approved
  architecture;
- when the gate is explicitly not applicable, the graph is approved spec ->
  approved plan, so the plan parent is the approved spec.

Validate the graph with `validateArchitecturePlanHandoff`. Never infer a
not-applicable result from a missing architecture artifact.

## Frontmatter

```yaml
---
artifact_id: plan-<contract-id>-r<revision>
artifact_kind: plan
schema_version: 1
change_ref: <contract id>
source_spec: .sdcorejs/specs/<track>/<timestamp>-<topic>.md
source_architecture: .sdcorejs/architecture/<track>/<timestamp>-<topic>.md | none
source_plan: none
commit_policy: with-change
owner: sdcorejs-plan
name: <kebab-topic>
description: <one-line future-loading hook>
contract_id: <contract id>
requirement_id: <requirement id>
approved_at: <ISO-8601 UTC timestamp>
approved_by: <safe session identity or null>
approval_source: explicit-user-choice | delegated-session-scope
instruction_reference: <real scoped instruction reference or null>
document_review_performed: true | false
track: <canonical track from _refs/shared/system-registry.json>
sourceSpecPath: .sdcorejs/specs/<track>/<timestamp>-<topic>.md
approved_spec_reference:
  repository_id: <stable spec owner repository id>
  repository_relative_path: .sdcorejs/specs/<track>/<timestamp>-<topic>.md
  artifact_id: <approved spec artifact id>
  revision: <exact 40-character owner-repository revision>
  approval_hash: <exact spec sha256:v1 hash>
approved_architecture_reference: null | <exact immutable architecture reference>
parent_repository_id: <integration/parent repository id or null>
parent_references:
  - repository_id: <stable parent repository id>
    artifact_id: <exact parent artifact id>
    artifact_kind: architecture | spec | plan
    revision: <exact 40-character repository revision>
    approval_hash: <exact sha256:v1 hash>
owner_repository_id: <stable plan owner repository id>
owner_repository_role: standalone | portal | module | library | service | documentation
owner_module_id: <module id or null>
execution_host_repository_id: <stable execution host repository id>
integration_owner_repository_id: <stable integration owner repository id>
repository_relative_path: .sdcorejs/plans/<track>/<timestamp>-<topic>.md
source_revision: <40-character owner-repository revision>
repository_revision_baseline:
  - repository_id: <stable participating repository id>
    revision: <quoted 40-character Git revision at plan approval>
dependency_order:
  - <repository-local unit id>
gitlink_updates_in_scope: true | false
task_count: <N>
phase_count: <M>
target_root_kind: target-project | sdcorejs-agent-authoring-repo | skill-pack-authoring-repo | unknown
stack_profile: <stack profile>
approved_spec_hash: <same exact hash as approved_spec_reference.approval_hash>
approved_architecture_hash: <exact architecture hash when required, otherwise null>
allowed_paths:
  - <path or glob>
prohibited_paths:
  - <path or glob>
dependency_changes:
  required: true | false
  approval_required: true | false
env_changes:
  required: true | false
  approval_required: true | false
migration_changes:
  required: true | false
  approval_required: true | false
verification_strategy:
  package_manager: <detected manager or unknown>
  commands_planned:
    - <actual command/script>
approval_hash: <sha256:v1 hash created by approved-artifact helper>
approved_plan_hash: <same value as approval_hash for compatibility>
supersedes: <prior approved plan path or null>
change_control:
  revision: <integer>
  supersedes: <prior approved plan path or null>
  change_reason: <reason or null>
---
```

For `delegated-session-scope`, retain the real instruction reference and set
`document_review_performed: false` and `approved_by: null`. For an existing
approved snapshot, verify and reuse its original source and hash. A complete
external draft still requires explicit approval or scoped delegation.

## Body

Keep exactly one machine-readable `plan_context` in the reviewed body.
Serialize its concrete values using the block YAML subset accepted by
`parseApprovedFrontmatter` from `_refs/shared/approved-artifact.mjs`.
Use block mappings and sequences, plain identifier keys, and double quotes
for strings containing YAML punctuation. Expand template shorthand and
verify that the parsed data equals the prepared context before approval.
The final handoff fills the draft's empty self path/hash and approval slots
from the verified snapshot. Keep every other field identical.

```markdown
# <Title> - Approved Plan

> Immutable contract authorized by the recorded approval source. Delegated authority does not mean the user reviewed this document. Re-author through `sdcorejs-plan` if the contract changes.

## Approved contract
<reviewed draft content and layout>

## Authority and review provenance
- <real instruction/decision reference, scope, and whether user document review occurred>
- <self-review decisions; user review decisions only when observed>

## Skill provenance
sdcorejs-plan (self-review attempt <N> / 3; authority: <recorded approval source>)
```

## Handoff

Emit the approved spec, any required approved architecture, the draft plan, and
the approved plan under `artifact_context.required_with_change`; set
`source_plan` to the approved snapshot. Return final `plan_context` with the
exact `architecture_gate`, nullable `architecture_context`, artifact hashes,
write scope, verification/package-manager evidence, parallel candidates,
dependency/env/migration boundaries, and change control. Handoff to
`sdcorejs-execute-plan` only after the snapshot write and conditional graph
validation succeed.
