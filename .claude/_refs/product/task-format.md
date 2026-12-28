# Task format

Every task produced by the `task-breakdown` mode uses this format, in this
order, for every role and every project. Validators check the keys in
`_refs/product/task-breakdown/task-format.mjs` (`TASK_SECTION_KEYS`,
`TASK_META_KEYS`); display labels are localized from `SECTION_LABELS`.

## Title

`<role prefix> <action> <object>`, for example `[FE] Show settlement status on
the contract list`. The role prefix comes from `task-breakdown.config.md`.

## Header meta

| Key | Content |
|---|---|
| `task_id` | `<project-slug>/<SOURCE-KEY>/<role>/<NN>`, stable across re-runs |
| `role` | Role id from the project config |
| `source_refs` | Story keys, PRD section ids, acceptance criteria covered |
| `size_points` | Fibonacci point from `_refs/product/sizing-rubric.md` |
| `confidence` | `verified` (code ref and date), `stale` (code ref and commits behind), or `none` (note why code was not read) |
| `suggested_assignee` | At G4 this may be absent or empty. At G6 use the suggested member's name or `"Unassigned"` with a documented `meta.unassigned_reason` for an explicitly unassigned task. |

## Sections

All twelve sections are always present. At G4 and G6, `work_items` describes
work the assignee can perform and `done_criteria` states a testable outcome.
Other sections with nothing to say use the localized None label (`noneLabel`).

| # | Key | What to write |
|---|---|---|
| 1 | `tldr` | Two or three sentences: what to build, for whom, the result |
| 2 | `context` | Only the PRD content this role needs, distilled, with a link to each source section |
| 3 | `scope` | In scope and out of scope for this task |
| 4 | `work_items` | Checklist by screen, route, file, component, endpoint, schema, or job; name existing files to change and files to create when code was read |
| 5 | `rules_data` | Table: display label, API field, type, rule, source |
| 6 | `done_criteria` | Testable acceptance criteria for this role, with their ids |
| 7 | `dependencies` | Table: item, type (API, other task, design, PRD, config or data), status (available, waiting, no owner), ticket, what can start before it is ready |
| 8 | `confirmations` | Table: question, who to ask, interim assumption, blocking or not |
| 9 | `risks` | Regression risk, shared components, missing PRD parts, residual risks |
| 10 | `estimate` | Points plus the rubric breakdown, and days only when velocity is configured |
| 11 | `sources` | What was read (PRD sections, API specification environment and date, code ref) and what could not be read |
| 12 | `traceability` | Stories, acceptance criteria, and related tickets |

Write in the project language from `project.md` (default: the user's language).
Keys, ids, field names, and code stay as they are.

## Authoring checks at G4 and G6

Name the assignee's change, its boundary with sibling work, and the outcome a tester can observe. Copy assigned AC IDs, fields or display columns, and method plus path from the accepted specification. When a source is unavailable, record the specific decision, owner and work that can start in this task. G8 reports the shared read failure once.

For example, “Implement the screen. Check desktop and mobile” omits the affected control and its expected result. “Show `reviewedAt` after the request number. Table 2 assigns `GET /example/requests`. C-02: an absent timestamp shows an em dash. The separate export belongs to EX-3” gives the assignee a boundary and a reproducible check.

Supply optional G2 evidence on the staged command's independent `inventory`, outside the proposed artifact. `task_sources[task_id]` takes a `source_ref` and the known `fields`, `api_operations` or the complete assigned `criteria` list (arrays of exact strings). An explicit empty assignment stays empty. Omit an unknown list to inherit the accepted criteria of covered requirements. A draft, proposed or stale source supplies no confirmed facts. `shared_checks` holds confirmed common sentences and `unread_sources` holds run-wide read failures.

Review `result.warnings` by task and section. They flag an echoed section or title, a generic action, siblings claiming the same work and boundary in one role, and a scope or work sentence of eight or more words repeated on three tasks. Confirmed shared checks can be reused. Missing sourced AC IDs, fields and operations prompt a check. An explicit AC row that contradicts the source assignment is an error. Resolve warnings or explain a justified exception at G4.

## Test prerequisites

A task may have a top-level `test_prerequisites` array alongside its twelve sections. Use the shared `_refs/product/test-prerequisites.mjs` contract. Each row records `type` (permission, config, data, job, version, migration or other), `content`, `env`, `owner`, `status` (ready, pending or unknown), `blocks_test` and `ac_refs`. Include only safe identifiers and instructions suitable for the tracker. Identify the test role or fixture without including credentials.

Use the current diff, route or guard, PRD, project configuration and pinned ticket context to identify preparation. For a new menu, route, action or API, record a confirmed permission impact as `permission_required: true` on the independent G2 `task_sources[task_id]` record with its `source_ref`. If an existing grant suffices, keep the observed reason as `permission_exemption`. Use the assigned `criteria` list, or the accepted criteria of covered requirements when no task-specific list exists. Ticket proposals do not become approved criteria here.

A pending job might name the sandbox, its owner and the exact AC it blocks. For unverified preparation leave the relevant status or owner unconfirmed and add a concrete question to the localized `confirmations` section. Review `PREREQ_MISSING` and `PREREQ_UNOWNED` at G4 and G6. `PREREQ_INVALID` or `PREREQ_SECRET` stops the preview.

Present populated rows immediately after confirmations, in the project language, for both text and rich task bodies. When a check establishes that no preparation is needed, store `[]` and show the checked-none note in references. Preserve an absent field on historical tasks.

## API status in `dependencies`

For each API the task needs, record the method and path (and operation id when
an API specification is available) and whether it already exists. When the
specification and the PRD disagree, follow the specification for names and
types, keep the PRD for business meaning, and add a confirmation row for the
backend owner. A missing API or field is a dependency row with status
`waiting` and the backend ticket when one exists.

## Rendering on a tracker

Rendering rules come from `task-breakdown.config.md` (`rendering`), never from a
provider-specific default:

- `format`: the tracker's native rich-text format or Markdown.
- `checkbox_supported`: when false, render checklists as plain bullets, because
  some trackers turn Markdown checkboxes into literal text.
- `media_strategy`: `append` when rewriting the description in Markdown would
  drop existing images or attachments; the skill then appends its owned
  section in the native format instead of replacing the description.
- Owned regions are wrapped in begin and end markers that carry the task id
  (`mergeOwnedRegion` in `_refs/product/task-breakdown/identity.mjs`). Use the
  `text` marker style when the tracker strips HTML comments.

The persisted `tasks/<scope>.md` file always keeps the full Markdown version,
which is the source of truth when a ticket is edited by hand.

## Optional task evidence and layout

A task may carry `states`, an array of `{ id, transitions: [{ from, to }], source_refs }`. Name the source for each state model and record only its documented transitions, including its initial state when known. Source references must be nonempty. Leave prose-only guesses out of this field.

With `rendering.presentation: 1`, `check tasks -` stores the computed `presentation` on each task. It records version, kind, layout, ordered blocks, callouts and plain fallbacks. Regenerate it after an edit. The renderer uses the whole scope and the stored ticket mapping to identify downstream tasks in the workspace and on the tracker. The data block and approved plans share one machine-data section, collapsed only when the destination supports it. Removing the opt-in and rendering again restores the legacy document.

For new drafts, setting `rendering.task_layout: work-first` alongside `presentation: 1` places the goal and work before the AC checks, then dependencies, confirmations and explicit exclusions. The staged preview records explicitly labeled, source-linked checks in the existing Markdown section so the native tracker preview can reproduce the table after reopening. Free-form notes and existing tables retain their wording. References collapse when supported. In the dependency table, `None` in the last column means work cannot start. A concrete action there names partial work. A blank or dash leaves its impact unknown. Reserve a warning panel for a dependency that prevents the task from starting. Existing selections keep their layout. To reformat an existing task, request a fresh G4 presentation and approve the changed native preview before a tracker write.

## Data block and rendered document

`tasks/<scope>.md` is generated, not hand-written. A `json sdcorejs-task-breakdown`
fenced block holds the data: `schema_version`, `project_slug`, `scope`,
`language`, `title`, `updated_at`, `redaction_applied`, an optional
`preamble`, `tasks` (meta, title, the twelve keyed sections, the rubric
`breakdown`, `covers`, `waiting_on`), `coverage`, `tombstones`, and
`tickets` (task id to ticket key and read-back result).

- New proposals also carry `rubric_weights`, the six effective G4 weights for
  this project and scope. Saved files use that rubric even after a project
  configuration change. Historical v1 files without the field use unit weights.
  A G4 rerun that explicitly records those six unit weights can retain a
  historical plan and its original hash. The new proposal uses its own G4
  proof until a new write plan binds that snapshot.
- The readable task text is `renderTask` of each task in the project language.
  `check tasks` compares the rendered task sections byte for byte with the data
  block, so edit the data and render again instead of editing the text.
- `renderTask(task, {format: rich-json})` renders the same content as a
  minimal node tree (paragraph, heading, bullet list, table, code) for trackers
  that store rich documents; `check merge` uses it for those tickets.
- Each approved write plan is a `json sdcorejs-write-plan` block, one per run id.
  Its protected metadata binds the run rubric. Historical approvals retain
  their original unit rubric. Adding a plan or updating `tickets` keeps the document valid.
- Get the whole document from `check tasks -` (`result.document`) and write it
  exactly.
