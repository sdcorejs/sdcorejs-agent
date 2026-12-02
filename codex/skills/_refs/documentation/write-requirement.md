# Write Requirement Reference

Internal reference loaded by `sdcorejs-documentation` in `write-requirement`
mode. This file is not a dispatchable skill.
Load `_refs/shared/documentation-layout.md` before resolving the output path.

## Purpose

Capture a lightweight task-level requirement record under the documentation
folder when the user gives a `TASKID` or wants the requirement saved for later
implementation, review, or handoff.

This is not a replacement for the product track. Use `sdcorejs-product` for
full PRDs, user stories, acceptance criteria, UAT checklists, traceability
matrices, and requirement/implementation/test consistency reviews.

## Tracked source ownership

When the TASKID identifies an external ticket being implemented, use Product's
`_refs/product/ticket-intake.md` intake/refresh first. The immutable snapshot owns
source provenance and the approved spec owns accepted behavior. This record is
an optional reader view with exact snapshot/spec path and hash references;
do not copy an editable competing set of requirements or overwrite either source.
New AC discovered while documenting are proposals for Product/Spec reconciliation.
Standalone lightweight records retain the workflow below.

## Output Path

Write exactly one file per task id:

```text
<target>/.sdcorejs/documentation/requirements/<TASKID>/<TASKID>.md
```

Resolve `<target>` as the semantic owner repository before writing. A
module-scoped requirement belongs in that module repository; portal/integration
requirements belong in the portal only when their scope is explicitly
portal-composition. Record stable `repository_id`, `repository_role`, optional
`module_id`, and source spec/plan identity. A missing, ambiguous, unavailable,
or unwritable module owner blocks the write; portal fallback is forbidden.

Preserve the supplied `TASKID` case and allow only letters, digits, `_`, and
`-`. Reject empty/dot values, separators, absolute paths, drive prefixes,
trailing dot/space, Windows reserved names, and case-insensitive collisions.
Do not invent or rewrite the TASKID. Examples:
`TASK-001/TASK-001.md`, `JIRA-123/JIRA-123.md`, and
`REQ_AUTH_LOGIN/REQ_AUTH_LOGIN.md`.

## When To Run

Run this reference when:

- The user includes an explicit `TASKID`, task id, ticket id, or issue id and
  provides requirement/context text.
- The user asks to "record requirement", "save requirement", "write requirement
  doc", or localized equivalents.
- A code/test track documentation gate asks whether to record the requirement
  and the user answers yes with a `TASKID`.

If the user wants to record a requirement but did not provide a `TASKID`, ask
for it before writing. Do not invent one.

If the user did not ask to record a requirement and no `TASKID` is present,
ask once after code/test documentation gate for user-visible requirement work:

```text
Do you want to record this requirement under
.sdcorejs/documentation/requirements/<TASKID>/<TASKID>.md? If yes, please provide TASKID.
```

If they decline or do not provide a `TASKID`, skip this reference and report
that requirement recording was skipped.

## Template

Use the user's language for prose and labels. Preserve ids, URLs, paths,
permission codes and symbols. With no explicit project preference for
presentation v1, keep the standard numbered outline: 1. Context, 2. Goal,
3. Scope, 4. Functional Requirements, 5. Acceptance Checks, 6. UX / API /
Data Notes, 7. Dependencies And Risks, 8. Open Questions, 9. Traceability.
Populate it from the evidence and retain relevant existing content on updates.

For presentation v1, follow the [Requirement record block table](../shared/output-presentation.md#requirement-record).
Run `check presentation -` for `kind: requirement` with the current status,
owner, questions, unknown fields, snapshot comparison, downstream artifacts
and proposals. Use the returned blocks and fallbacks in the slots below.
The template shows English labels. Replace its placeholders with confirmed
values. Omit empty sections, table rows and footer fields.

````markdown
---
id: <TASKID>
title: <Task title>
status: draft
version: 0.1.0
owner: <owner or "">
created_at: <YYYY-MM-DD>
updated_at: <YYYY-MM-DD>
sources:
  - type: <source type>
    name: <known name>
    path_or_url: <known path or URL>
---

# <TASKID> · <Title>

`<status>` · v<version> · <owner or **no owner**> · updated <YYYY-MM-DD>

**Goal** — As <persona>, I want <capability>, so that <outcome>.

> [!CAUTION]
> **Source changed.** <old revision> → <new revision>. <Material change and decision Product needs to make.>

> [!NOTE]
> **Read-only view.** <Immutable ticket snapshot reference and approved spec reference, when available.>
> **Not ready for spec.** <Missing evidence or owner.>

### Open questions

- [ ] <Unresolved question> — <known decision owner>

<Selected trace diagram or traceability table>

## Requirements

| ID | Requirement | Priority |
|---|---|---|
| <requirement id> | <source-backed requirement> | <recorded priority> |

## Acceptance checks

| ID | Check | Verification |
|---|---|---|
| <criterion id> | <observable check> | <evidenced method or dated delivery result> |

## Proposed, not approved

| ID | Proposal | Source |
|---|---|---|
| <proposal id> | <proposed change> | <source reference> |

## Scope

- **In:** <known inclusions>
- **Out:** <known exclusions>

## Technical notes

<Relevant UX, API, data or permission facts>

---

- **Sources:** <identified sources>
- **Traceability:** <linked artifacts or a statement that none exist yet>
- **Unknown:** <material fields with no evidence>
````

- Keep the frontmatter keys. Include a source entry only if a name or a path
  is known. Omit its missing optional field. Use `sources: []` when there are
  no identified sources. The reader sees **no owner** when the owner is unset.
- Render `source-changed` from `compareTicketSnapshots`. Show both revisions,
  what changed and the pending Product decision. Put the caution before the
  notes. Merge `read-only-view` and `not-ready` into one NOTE when both apply.
  With callouts off, use labelled paragraphs in the same order. Include the
  full snapshot and approval identities in the references.
- For `questions-first`, put the draft's open questions after the alerts. In
  other states, retain unresolved questions after the known scope and notes.
  Name a decision owner only when identified. For `trace-diagram`, draw the
  evidenced PRD or ticket → record → spec → plan → code → test relationships;
  distinguish existing, pending and changed sources. With diagrams off, list
  artifact, status and reference in a table. Cite actual downstream paths.
- For a tracked ticket, show accepted checks only from the current approved
  spec. Keep snapshot proposals in the selected `proposals` table, including
  the originating comment or source. If checks lack evidence, replace the
  table with one sentence and retain the open question. A delivery grade
  needs the corresponding verified receipt date next to the result.
- In `compact` (done, no open questions), put Acceptance checks first and
  group the known Requirements and Scope below them in one `<details>` titled
  **Requirements and scope**. With collapsing off, use an open heading. Keep
  design notes, dependencies, risks and assumptions that affect the recorded
  scope. List material missing facts under **Unknown** once.

## Update Rules

- Probe the canonical exact entry
  `requirements/<TASKID>/<TASKID>.md` first, then the transitional legacy flat
  entry `requirements/<TASKID>.md`.
- If the canonical entry exists, read it first and update in place.
- Treat a legacy entry as existing. Do not create a duplicate canonical record.
  For an authorized update, build and validate the complete migration plan
  before moving it. A canonical/legacy conflict blocks the write.
- Coverage discovery accepts only those two exact shapes; never use a broad
  glob that can include unit attachments or examples.
- Preserve confirmed facts, source links, decisions, and open questions.
- Update `updated_at` on every edit. Keep `created_at` unchanged.
- Increment `version` only when a meaningful requirement changes; use patch
  increments (`0.1.0` -> `0.1.1`) unless the user provides a version.
- Keep status as `draft` unless the user explicitly says approved, active,
  blocked, done, or superseded.
- Do not invent acceptance checks when evidence is missing; add open questions.

## Verification

- Run `git diff --check` after writing.
- Manually verify the output path stays under
  `.sdcorejs/documentation/requirements/<TASKID>/` for new writes.
- Report whether a `TASKID` was provided, asked for, or skipped.
