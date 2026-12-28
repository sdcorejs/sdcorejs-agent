# Full Product Seed

Resolve the owner, paths and observed writes through [Product feature sources](feature-sources.md). Use these templates for the full layout.

## Human-Readable Doc Templates

Every durable Product Markdown document carries lifecycle frontmatter using the
shared vocabulary from `_refs/shared/artifact-lifecycle.md`. Do not invent a
Product-only lifecycle vocabulary.

```yaml
---
artifact_id: product-doc:<kind>:<kebab-feature>
artifact_kind: product-doc
change_ref: <change id>
source_spec: <repo-relative path | none>
source_plan: <repo-relative path | none>
commit_policy: with-change
owner: sdcorejs-product
---
```

`<kind>` is `prd`, `user-stories`, `acceptance-criteria`, `uat-checklist`, or
`decisions`. Prepend this block to each template below.

### PRD

```markdown
# PRD - <Feature Title>

## Problem
<The user/business problem.>

## Goal
<Outcome the software should create.>

## Users
- <role> - <need>

## Scope
- <included capability>

## Out Of Scope
- <explicit non-goal>

## Success Criteria
- <observable result>
```

### User Stories

```markdown
# User Stories - <Feature Title>

| ID | As a | I want to | So that | Priority | Acceptance Criteria |
|---|---|---|---|---|---|
| US1 | <role> | <action> | <benefit> | Must | AC-001, AC-002 |
```

### Acceptance Criteria

```markdown
# Acceptance Criteria - <Feature Title>

| ID | User Story | Criterion | Verification | Status |
|---|---|---|---|---|
| AC-001 | US1 | <observable behavior> | unit / integration / e2e / UAT | agreed |
```

### UAT Checklist

```markdown
# UAT Checklist - <Feature Title>

| Scenario | Steps | Expected Result | Owner | Status |
|---|---|---|---|---|
| <scenario> | <manual steps> | <visible result> | PO / QC | pending |
```

### Decisions

```markdown
# Decisions - <Feature Title>

| Date | Decision | Reason | Impact |
|---|---|---|---|
| <date> | <decision> | <why> | <affected tracks> |
```

## Ledger Template

Link the Product source and its stable ID for goals, stories, AC, UAT and decisions. Edit the text in its owning document. On Update, preserve unique historical text in an existing ledger. Report conflicts to Spec or the owning document author before reconciling either copy. Keep the existing ledger identity and links.

```markdown
---
schema_version: 1
artifact_id: product-ledger:<feature>
artifact_kind: product-ledger
contract_id: <contract id>
requirement_id: <requirement id>
change_ref: <change id>
feature: <kebab-feature>
status: draft | planned | implemented | verified | partial
track: <canonical registry track>
stack_profile: <canonical registry profile>
owner_repository_id: <stable repository id>
owner_repository_role: <registry repository role>
owner_module_id: <module id | null>
ownership_scope: <registry ownership scope>
repository_relative_path: .sdcorejs/docs/product/<kebab-feature>.md
source_revision: <40-character Git revision>
parent_references: []
supersedes: <artifact id | null>
approval_hash: <sha256:v1 hash when applicable | null>
artifact_hash: <sha256:v1 hash>
source_spec: <relative path or none>
source_plan: <relative path or none>
prd_path: .sdcorejs/product/prds/<kebab-feature>.md
user_stories_path: .sdcorejs/product/user-stories/<kebab-feature>.md
acceptance_criteria_path: .sdcorejs/product/acceptance-criteria/<kebab-feature>.md
uat_checklist_path: .sdcorejs/product/uat-checklists/<kebab-feature>.md
decisions_path: .sdcorejs/product/decisions/<kebab-feature>.md
updated_at: <ISO-8601 timestamp>
commit_policy: with-change
owner: sdcorejs-product
---

# Product Feature Ledger - <Title>

## Traceability Map
| Requirement | AC | Design | Plan | Implementation | Test | Evidence | Delivery |
|---|---|---|---|---|---|---|---|
| <requirement id/ref> | AC-001 | <handoff ref or missing> | <plan ref or missing> | <repository/path/revision or missing> | <test ref or missing> | <class/result/revision or missing> | draft / planned / implemented / verified / partial / stale / blocked / deferred |

## Gap Review
- Requirement gaps:
- Design gaps:
- Plan gaps:
- Implementation gaps:
- Test gaps:
- Evidence freshness gaps:
- Ambiguities:

## Open Questions
- <question or "None">

## Related Docs
- PRD: .sdcorejs/product/prds/<kebab-feature>.md
- User stories: .sdcorejs/product/user-stories/<kebab-feature>.md
- Acceptance criteria: .sdcorejs/product/acceptance-criteria/<kebab-feature>.md
- UAT scenario ref: .sdcorejs/product/uat-checklists/<kebab-feature>.md#<scenario-id>
- Decisions: .sdcorejs/product/decisions/<kebab-feature>.md
- Design handoff: .sdcorejs/design/specs/<kebab-feature>.md
- Spec: <path>
- Plan: <path>
- Change execution records: <path>
```
