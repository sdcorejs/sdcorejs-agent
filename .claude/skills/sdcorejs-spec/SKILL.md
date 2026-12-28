---
name: sdcorejs-spec
description: Spec authoring and approval gate. Use after brainstorming confirms requirements, or when the user asks to write/review/approve/change a spec or design doc. Writes a draft under .sdcorejs/docs, self-reviews, resolves explicit approval or scoped session delegation, then persists the approved snapshot under .sdcorejs/specs before plan. Applies across tracks. Runtime-localized.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# 02 - Spec

## Worked example

**Request** — “Write a specification for the confirmed CSV download. Include the permissions decision.”

**Expected response** — Link the confirmed source and define scope, excluded fields and observable acceptance cases. For example, an unauthorized caller receives no rows and a permitted caller gets exactly the visible columns. Self-review the draft and bind approval to the exact revision before planning.

### Troubleshooting

If the confirmed field list conflicts with a privacy rule, identify the disputed columns and request a decision. A material revision invalidates the old approval. Keep the draft separate and obtain a new approval before handing it to planning.


Read `../../_refs/shared/session-authority.md` before classification or any approval/finish transition. Reuse scoped session authority; preserve unresolved risk decisions.

## Shared Protocols

Load `../../_refs/shared/output-presentation.md` for a spec draft when the project requests presentation v1.

Read `../../_refs/shared/runtime-protocols.md`. Draft and approved spec artifacts apply `../../_refs/shared/artifact-lifecycle.md` and emit `artifact_context`. Resolve track/profile/repository semantics from `../../_refs/shared/system-registry.json`.
Create and verify every approval identity with the executable
`../../_refs/shared/approved-artifact.mjs` helper. Read
`../../_refs/shared/decision-coverage.md`, validate `decision_coverage` at the `spec`
stage with `../../_refs/shared/decision-coverage.mjs`, and preserve its stable IDs, revision history, blockers, and future planning gaps. Read `../../_refs/adlc/architecture.md` and classify the post-spec conditional gate
with `classifyArchitectureGate` from
`../../_refs/shared/architecture-contract.mjs`. The spec records the classification;
it does not author the architecture artifact.

Preserve `requirement_context.visual_companion` as runtime context through
`context.pass` (portable `state_delta.visual_companion`), including stable decision/thread identity, scoped responses,
actual surface and purpose-bound consent. Do not reset it when changing phase, persist runtime permission in approved artifacts, or reopen a settled visual choice. An unresolved choice returns to its owner under
`../../_refs/adlc/visual-offer-policy.md`; normal approval/change-control gates remain.

Run `node ../../_refs/harness/check.mjs decision-coverage --input spec-coverage.json` with the current workflow input. Use `decision-coverage --help` on the same CLI for its JSON shape.

## Purpose
Turn the confirmed requirement contract into a durable spec, resolve scoped authority, and persist the approved spec corpus inside the same skill.

A spec answers what and why. A plan answers which files and in what order.

For initialization or tracked work, apply `../../_refs/shared/governed-delivery.md`. Read relevant blueprint decisions and the exact Product snapshot path/hash.
Preserve external wording and provenance in the snapshot, accepted behavior here, and mappings in the Product ledger. Evaluate proposed additional AC and conflicts
explicitly; do not infer approval from source text or silently expand scope. After a source refresh changes meaning, reconcile affected decisions and produce
a superseding approved spec under the existing scoped authority before execution.

## Preconditions
- `sdcorejs-brainstorming` has confirmed the minimum blockers and emitted
  `requirement_context`, or the conversation already contains an equivalent
  complete requirement set with explicit decisions, assumptions, target root,
  target root kind, track, stack profile, and acceptance criteria seed.
- Target root and context/track are known.
- `owner_repository_id`, `owner_repository_role`, optional `owner_module_id`,
  and `execution_host_repository_id` are resolved from semantic topology rather
  than the current working directory.
- For non-trivial code/test generation, do not proceed from an unconfirmed idea.

If these are missing, route back to `sdcorejs-brainstorming`. If the semantic owner repository is unavailable or not writable, block. Do not write a module spec into the portal as a fallback.

For controls, map the requirement to a verified owner, composition or gap
using `../../_refs/shared/ui-reuse.md`. Carry decision and acceptance evidence.
For a row menu, require keyboard selection and focus return. Cite the trigger or record the unresolved owner.

Before drafting, apply `../../_refs/shared/project-context.md` with:

```text
caller_context: sdcorejs-spec
context_mode: summary-read
side_effects_allowed: true
```

Spec writes are allowed only for the draft/approved spec artifacts owned by this
skill. Missing or stale summary is not permission to refresh context. Use
targeted reads instead unless the user explicitly approved a summary refresh.

## Process

### 1. Load guidance and related artifacts
Read the relevant guidance:

- angular / nestjs / nextjs: `../../_refs/adlc/<track>.md`
- ai-agent: `../../_refs/adlc/ai-agent.md` plus
  `../../_refs/ai-agent/{manifest.json,profile-contract.json,profiles/common.md}`
- test: `../../_refs/shared/testing-philosophy.md` plus the target stack test ref if known
- product: product ledgers related to the same requirement or module
- generic harness: the canonical template plus available project scripts
- package manager evidence: `packageManager`, lockfiles, workspace files, and
  `package.json` scripts, only to set verification expectations. Do not invent
  scripts or hardcode `npm`, `npx`, or `tsc` as universal commands.

Select prior artifacts by relationship, in this order:

1. same `contract_id`;
2. same `change_ref`;
3. an explicit `supersedes` relationship;
4. same requirement or exact module;
5. an artifact selected by the user;
6. the canonical template, frontmatter, and headings.

Recency may break a tie only within the same relationship. If the purpose is
style, read the canonical template or only the frontmatter and headings of one
related artifact. Read a prior body only when its content is a real dependency
of the current change. Do not load unrelated recent specs merely to mirror
style.

Apply `../../_refs/shared/project-context.md#selective-memory-retrieval` once and read any provided
`requirement_context`. Preserve `contract_id`, `requirement_id`,
`target_root`, `target_root_kind`, `track`, `stack_profile`,
`profile_confidence`, owner repository/role/module, execution host repository,
explicit decisions, inferred/defaulted assumptions, unresolved blockers, and
redaction status. Preserve `decision_coverage` and `goal_backward_review`
without renumbering records or hiding future task/evidence gaps. Validate
track/profile against the central registry.

Cross-repository parent references must carry exact `repository_id`,
`artifact_id`, `artifact_kind`, 40-character `revision`, and `approval_hash`.
Reject a stale, missing, or mutated parent reference before drafting.

If the user asks to revise an approved spec, do not mutate the approved
snapshot. Create a new revision with `supersedes` and `change_reason`. If a
draft references stale requirement context, stop and return to brainstorming or
ask for an updated requirement contract.

### 2. Write the draft spec file
Write the editable draft to:

```text
<semantic-owner-root>/.sdcorejs/docs/<track>/<YYYY-MM-DD-HH-mm>-<kebab-topic>-spec.md
```

Use the following layout for a new draft when the project explicitly requests
presentation v1. Without that preference, keep the canonical headings below,
the AC list, and the unwrapped YAML block immediately after the title. Leave
existing approved snapshots untouched when the project changes its preference.

Before rendering a v1 draft, run `check presentation -` with `kind: spec` and
the project's rendering capabilities and thresholds. Supply the classified
`architecture_gate.status` as `architecture_gate_status`, `supersedes` and
the two criterion counts from `spec_context`. Count low-confidence assumption
records in the current decision coverage for `low_confidence_assumptions`.
Count lines from Problem & Goals through Out of scope (deferred) for
`body_lines`, excluding the summary, alerts and YAML block. Recompute from the
revised draft when these inputs change.

Keep the canonical section headings in English and localize the prose. Before
Problem & Goals, render the selected alerts in CAUTION, WARNING, IMPORTANT,
NOTE order, combining notes of the same severity. Name the actual blockers,
assumptions, gate signals, superseded path and reason, or manual AC IDs behind
the returned blocks. Suggest a split only when that block is selected.
With callouts off, use bold-labelled paragraphs.
Reuse the six facts from the approval summary in step 4.

````markdown
# Spec - <Title> - <YYYY-MM-DD HH:mm>

`draft` · revision <change_control.revision> · <acceptance_criteria_count> AC (<manual_criteria_count> manual) · architecture <architecture_gate.status> · track `<track>`

<Selected document alerts or their plain fallbacks>

**Summary**

- **Goal:** <intended outcome>
- **Scope:** <affected area>
- **Files:** <number to create and edit>
- **Acceptance:** <criterion count and manual count>
- **Non-goals:** <explicit exclusions>
- **Risks:** <recorded risks>

## Problem & Goals
<What problem this solves, who it serves, and what success looks like.>

## Requirements
- R-001 - <Observable or contractual requirement, source, status, and semantic owner>

## Decisions
- D-001 - <Question, selected value, source, status, scope, owner, rationale, and supersession>

## Assumptions
- A-001 - <Source, confidence, status, blocking flag, evidence, consequence, validation method, and owner>

## Architecture gate classification
- Status: required | not-applicable
- Signals: <canonical signals or none>
- Rationale/bypass: <concrete reason>

## Non-goals
- <Explicit out-of-scope item>

## Architecture
<How this fits the project, including context/track-specific conventions.>

## Stack profile and technology assumptions
- Track: <track>
- Stack profile: <stack_profile>
- Profile evidence: <short list>
- Technology assumptions: <explicit, inferred, defaulted, or unknown>

## File structure
- `<path>` - <create/edit intent>

## Acceptance criteria
- AC-001 - <Concrete, testable criterion>

## Risks & mitigations
- **Risk:** <risk> -> **Mitigation:** <mitigation>

## Out of scope (deferred)
- <Deferred item> - defer until <trigger>

<details>
<summary>spec_context</summary>

```yaml
spec_context:
  source: sdcorejs-spec
  decision_coverage:
    schema_version: 1
    revision: <integer>
    records: []
    history: []
  goal_backward_review:
    schema_version: 1
    mode: "sdcorejs-plan:goal-backward"
    stage: spec
    future_gaps: []
  architecture_gate:
    valid: true | false
    required: true | false | null
    status: required | not-applicable | blocked
    signals: []
    bypass: null # or { kind: <canonical bypass>, rationale: <concrete reason> }
    rationale: <required-signal rationale, bypass rationale, or null>
  contract_id: <from requirement_context or newly created>
  requirement_id: <from requirement_context when present>
  approved_spec_path: <empty until approved>
  approved_spec_hash: <empty until approved>
  supersedes: <prior approved spec path or null>
  target_root: <target root>
  target_root_kind: target-project | sdcorejs-agent-authoring-repo | skill-pack-authoring-repo | unknown
  owner_repository_id: <stable owner repository id>
  owner_repository_role: standalone | portal | module | library | service | documentation
  owner_module_id: <module id or null>
  execution_host_repository_id: <stable execution host repository id>
  track: <track>
  stack_profile: <stack profile>
  profile_confidence: high | medium | low
  source_requirement_context: <requirement_context id or embedded summary>
  acceptance_criteria_count: <number>
  manual_criteria_count: <number>
  non_goals:
    - <item>
  risks:
    - <item>
  assumptions:
    - <item>
  redaction_applied: true | false
  approval:
    approved: false
    approved_at: null
    approval_source: explicit-user-choice | delegated-session-scope
    instruction_reference: <real scoped instruction reference or null>
    document_review_performed: false
  change_control:
    revision: <integer>
    supersedes: <prior approved spec path or null>
    change_reason: <reason or null>
```

</details>
````

For `ac-table` (more than three criteria by default), replace the AC list
with one row per criterion:

| ID | Criterion | Verification |
|---|---|---|
| <stable AC id> | <observable criterion> | <automated, manual or deferred, with reason and owner when recorded> |

In an open list, carry the same IDs and verification information. When
collapsing is off, place the same YAML fence under a final `## Machine data`
heading.

For test-track specs, "File structure" may describe test files, fixtures, page objects, or harness files. For product-track specs, it may describe product ledgers, UAT checklists, traceability matrices, and source artifacts. For generic harness specs, it may describe the files/commands the harness is allowed to touch.

For `track: ai-agent`, the Architecture section must resolve one engine profile
and one independent capability profile, and specify runtime ownership, target
paths, trust/tenancy/data boundaries, provider storage posture,
business-shaped tool contracts, guardrails, approvals, session/state,
evidence, tracing/audit/usage, limits, reliability, deterministic evals,
separate live-verification evidence, rollout, rollback, and non-goals. Apply
`../../_refs/adlc/ai-agent.md`; fail closed when any security or ownership decision is
unresolved.

### 3. Self-review before showing the user

Read `../../_refs/adlc/spec-review-and-approval.md` and pass its complete checklist
before presenting the draft. Reopen the saved draft and require exactly one
`spec_context` YAML block with `extractContextBlock(markdown, 'spec_context')` from
`../../_refs/shared/context-block.mjs`. Parse the extracted YAML and compare its
full draft-stage values with the prepared draft context. A missing,
duplicate, malformed or mismatched block must be corrected before approval.
On later read-back, apply the file/handoff checks in `sdcorejs-execute-plan`.
Verify the approved artifact and parent graph before resolving approval-only
fields from their producer. Preserve every other contract value.

### 4. Present the approval gate

Resolve scoped authority using `../../_refs/shared/session-authority.md` and apply
the approval gate in `../../_refs/adlc/spec-review-and-approval.md`.
With scoped delegation, record the actual instruction and
review provenance. Otherwise present its localized summary and wait for the
explicit choice. Silence is not approval.

### 5. Persist authorized decisions or handle user response

Explicit Approve or current scoped delegation:

1. Write an immutable approved-spec snapshot under:

```text
<semantic-owner-root>/.sdcorejs/specs/<track>/<YYYY-MM-DD-HH-mm>-<kebab-topic>.md
```

Build the approved body and protected metadata as UTF-8, then call
`createApprovedArtifact` (or CLI `create`) from
`../../_refs/shared/approved-artifact.mjs`. Immediately call
`verifyApprovedArtifact` (or CLI `verify`) before persisting/handoff. Include
the reviewed draft in the approved body layout below. The helper returns the
body with LF line endings and Unicode NFC. Its `sha256:v1` algorithm sorts
protected metadata fields and excludes the self-referential `approval_hash`,
its compatibility projection and absolute checkout paths.
Supply the approved contract body excluding frontmatter and the hash field as the helper body input.
A non-zero/invalid result blocks the workflow.

2. Include frontmatter:

```yaml
---
artifact_id: spec-<contract-id>-r<revision>
artifact_kind: spec
schema_version: 1
change_ref: <contract id>
source_spec: none
source_plan: none
commit_policy: with-change
owner: sdcorejs-spec
name: <kebab-topic>
description: <one-line future-loading hook>
contract_id: <contract id>
requirement_id: <requirement id>
owner_repository_id: <stable semantic owner repository id>
owner_repository_role: standalone | portal | module | library | service | documentation
owner_module_id: <module id or null>
repository_relative_path: .sdcorejs/specs/<track>/<timestamp>-<topic>.md
source_revision: <40-character Git revision belonging to the owner repository>
parent_repository_id: <stable parent repository id or null>
parent_references:
  - repository_id: <stable repository id>
    artifact_id: <exact parent artifact id>
    artifact_kind: <registry artifact kind>
    revision: <exact 40-character repository revision>
    approval_hash: <exact sha256:v1 hash>
approved_at: <ISO-8601 UTC timestamp>
approved_by: <safe session identity or null>
approval_source: explicit-user-choice | delegated-session-scope
instruction_reference: <real scoped instruction reference or null>
document_review_performed: true | false
track: <canonical registry track>
target_root_kind: target-project | sdcorejs-agent-authoring-repo | skill-pack-authoring-repo | unknown
stack_profile: <stack profile>
profile_confidence: high | medium | low
sourceDraftPath: .sdcorejs/docs/<track>/<timestamp>-<topic>-spec.md
approval_hash: <sha256:v1 hash created by approved-artifact helper>
approved_spec_hash: <same value, compatibility projection for spec_context>
acceptance_criteria_count: <N>
manual_criteria_count: <N>
redaction_applied: true | false
supersedes: <prior approved spec path or null>
change_control:
  revision: <integer>
  supersedes: <prior approved spec path or null>
  change_reason: <reason or null>
---
```

3. Emit both the draft and approved snapshot in
   `artifact_context.required_with_change`; set `source_spec` to the approved
   snapshot path for downstream producers.

3. Body format:

```markdown
# <Title> - Approved Spec

> Immutable contract authorized by the recorded approval source. Delegated authority does not mean the user reviewed this document. Re-author through `sdcorejs-spec` if the contract changes.

## Approved contract
<reviewed draft content and layout>

## Authority and review provenance
- <real instruction/decision reference, scope, and whether user document review occurred>
- <self-review decisions; user review decisions only when observed>

## Skill provenance
sdcorejs-spec (self-review attempt <N> / 3; authority: <recorded approval source>)
```

4. Build the final `spec_context` from the stored body for the handoff. Include the
   `approved_spec_path`, canonical `approval_hash`, compatibility
   `approved_spec_hash`, approval metadata,
   `change_control`, and source `requirement_context` reference.
5. Only after the approved snapshot succeeds, preserve the exact
   `architecture_gate`. When it is `required`, hand off to
   `sdcorejs-architecture`; when it is concretely `not-applicable`, hand off
   directly to `sdcorejs-plan`. Never treat `blocked` or ambiguous as bypass.
   Pass the draft spec path, approved snapshot path, and `spec_context`. Pass the
   full context through `context.pass`; if the channel is unsupported or
   unknown, use the validated portable handoff. Do not repeat the approved spec
   body in the runtime handoff or final user projection.

Change request:

1. Edit the spec in place.
2. Re-run the self-review checklist.
3. Re-present the summary.
4. Cap at 3 revision rounds, then suggest returning to `sdcorejs-brainstorming`.

Abort:

1. Leave the spec file in place.
2. Do not write an approved snapshot.
3. Stop the workflow.

## Rules

### Must do
- Write draft and approved snapshots in the semantic owner repository. If the
  authoring repo itself is the explicit target, an `sdcorejs-agent-authoring-repo`
  or `skill-pack-authoring-repo` artifact is allowed after explicit confirmation.
- When a module-owned spec is coordinated from a portal, keep the full editable
  spec in the module repository. A portal index may contain only a durable
  reference with exact repository/artifact/revision/hash identity.
- Require explicit approval unless current scoped delegation covers the spec; never infer it from silence or self-review.
- Route required architecture through `sdcorejs-architecture` before planning;
  route not-applicable architecture directly to `sdcorejs-plan` only with the
  concrete classifier reason.
- Create a new approved snapshot every time; snapshots are immutable history.
- Treat approved specs as immutable snapshots. If requirements change after
  approval, create a new spec revision with `supersedes` and `change_reason`.
- Preserve `contract_id`, `target_root_kind`, `stack_profile`, profile evidence,
  explicit decisions, inferred/defaulted assumptions, non-goals, risks, and
  redaction status.
- Include problem statement, goals, non-goals, users/personas when relevant,
  functional requirements, non-functional requirements when relevant, data/API/
  security/permission implications when relevant, UI/UX constraints when
  relevant, acceptance criteria with stable IDs, manual/deferred criteria,
  risks/open questions, migration/dependency changes if requested, and
  test/verification expectations.
- Redact secrets and PII. Never persist credential values, tokens, API keys,
  database URLs, JWTs, cookies, customer PII, production payloads, sensitive
  logs, or raw stack traces containing secrets. Record env key names only.
- Capture review decisions honestly; never leave the section blank.
- Treat silence, "thanks", and follow-up questions as not approved.
- Preserve the user's language in prose.
- Use English identifiers and route paths.

### Must not
- Mix implementation order into the spec.
- Invent approval or user document review; delegated authority must name the real scoped user instruction.
- Skip approved snapshot writing on approval.
- Proceed to `sdcorejs-plan` before the SPEC snapshot is written.
- Skip a required architecture gate or fabricate a not-applicable reason.
- Overwrite an old approved snapshot.
- Mutate an approved snapshot in place.
- Treat stale/missing context as permission to write or refresh `.sdcorejs`
  summary artifacts.
- Add migration or dependency adoption scope unless the requirement context
  explicitly approved it.
- Copy a full module spec into the portal or use the execution host as an owner
  fallback.
- Compute, accept, or describe an approval hash without running the shared
  create and verify helper.

## Cross-references
- `sdcorejs-brainstorming` - requirement contract input
- `sdcorejs-architecture` - conditional approved-spec architecture gate
- `sdcorejs-plan` - consumes the approved spec
