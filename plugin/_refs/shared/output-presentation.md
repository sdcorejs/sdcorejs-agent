# Output Presentation Reference

Use this reference for a reader-facing output when the project requests presentation v1. Tasks use the project configuration, delivery comments use the approved preview input, and document authors use the project's explicit rendering preference. The existing rendering path remains the default.

| Output | Owner | Renderer entrypoint |
|---|---|---|
| Task description | `sdcorejs-product` (task-breakdown) | `renderTask` in `_refs/product/task-breakdown/task-format.mjs` |
| Delivery comment | `sdcorejs-product` (ticket intake) | `createTicketUpdatePlan` in `_refs/product/ticket-intake.mjs` |
| Requirement record | `sdcorejs-documentation` (write-requirement) | `_refs/documentation/write-requirement.md` template |
| User guide | `sdcorejs-documentation` (write-user-guide) | sections returned by `selectDocumentationProfile` |
| Technical doc | `sdcorejs-documentation` (write-technical-doc) | doc type table in `_refs/documentation/write-technical-doc.md` |
| Plan | `sdcorejs-plan` | `_refs/sdlc/plan-template.md` |
| Spec | `sdcorejs-spec` | Draft template in `skills/shared/sdlc/02-spec.md` |

This reference changes presentation only. It grants no write, approval,
coverage or tracker authority, and it never changes data keys, section keys,
validation rules, approval flows or storage paths.

## Principles

1. **Fixed skeleton, data-driven blocks.** Each output has a fixed skeleton in a
   fixed order. Optional blocks are inserted at named slots between skeleton
   parts. Readers always find the summary and the completion criteria in the
   same place.
2. **Deterministic selection.** Blocks are chosen by a pure function of stored
   data and the rendering capabilities. The agent does not choose a layout by
   judgment. The same input always renders the same bytes.
3. **Data stays the source of truth.** Section keys (`TASK_SECTION_KEYS`),
   their stored order and `validateTask` are unchanged. Rendering may reorder,
   group or collapse sections; the data block keeps every key.
4. **GitHub-flavored Markdown is the baseline.** Every block that uses a
   callout, `<details>` or a Mermaid diagram declares a plain-Markdown fallback.
   With every capability off, the output is valid GFM with headings, lists,
   tables and code only.
5. **No invented content.** Blocks render existing evidence. Missing evidence
   becomes an "Unknown" line or an open question, never a filler section.
6. **Runtime-localized labels.** Block labels come from the runtime label table.
   Keys, ids, field names, paths and code stay in English.

## Rendering capabilities

Extend `rendering` in `task-breakdown.config.md` (and the equivalent
documentation preference) with three flags next to the existing `format`,
`checkbox_supported`, `media_strategy` and `marker_style`. The project workspace
merge keeps unknown fields, so older configs remain valid; a missing flag means
`false`:

| Flag | Meaning when true | Fallback when false |
|---|---|---|
| `callouts` | `> [!NOTE]`-style alerts, or the tracker's native panel | `**<Label>:** <text>` paragraph |
| `collapsible` | `<details>`, or the tracker's native expand | Content rendered open under a level-4 heading |
| `diagrams` | Mermaid fenced block, or an attached rendered image | The block's declared table or numbered list |

Defaults per surface. Confirm against the actual instance before relying on them:

| Surface | `callouts` | `collapsible` | `diagrams` | Native mapping |
|---|---|---|---|---|
| GitHub | true | true | true | — |
| GitLab | confirm per version | true | true | — |
| VS Code preview | confirm per version | true | false (extension needed) | — |
| Jira Cloud | true | true | false | panel, expand, marked status text, task list |
| Jira Server / Data Center | confirm | confirm | confirm | use only verified wiki capabilities |
| Confluence | confirm | confirm | confirm | verify macros for the instance |
| PDF / DOCX export | confirm | false | confirm | verify the exporter and diagram images |

When `diagrams` is false but the tracker accepts attachments, a host may
render the Mermaid source to an image and attach it. Until that step exists,
use the fallback.

## Shared conventions

### Status line

The first line under the title is one paragraph of `·`-separated items: the
stable id or status code in inline code first, then counts, then the items that
need attention in bold.

```markdown
`contracts/CTR-412/fe/01` · **3 points** · **Waiting on API** · Suggested assignee: <name>
`draft` · v0.1.0 · **no owner** · updated 2026-12-01
`pending approval` · revision 1 · 6 tasks · 3 phases · track nestjs
```

### Callout severity

| Callout | Use for | Examples |
|---|---|---|
| `CAUTION` | Blocks work, cannot be undone, or high regression risk | blocking question, irreversible step, `regression_risk` ≥ 2, source changed after approval |
| `WARNING` | Waiting on someone, or a known deviation | `waiting_on`, remaining UI differences |
| `IMPORTANT` | A human decision or approval is needed | separate approval in a plan, `MANUAL` delivery result |
| `NOTE` | Context or a limitation the reader must know | stale confidence, coverage gap, read-only view, unverified sections, not ready for spec |
| `TIP` | Successful outcome | `PASS` delivery result |

Each block has a placement:

| Placement | Where it renders | Blocks |
|---|---|---|
| `document` | the alert stack right after the summary paragraph, ordered CAUTION, WARNING, IMPORTANT, NOTE, TIP | blocking question, risk, waiting, confidence, source changed, read-only view, not ready, separate approval, remaining differences, harvest incomplete |
| `result` | the first line of a delivery comment, before the alert stack | delivery result |
| `slot` | its own skeleton slot | coverage gap (coverage section), not verified (before open questions) |
| `step` | immediately before the step it concerns | irreversible step |

In the document alert stack, group items of the same severity in one callout. Keep each irreversible action’s warning immediately before its own step.

### Empty and unknown content

Two different meanings, never mixed:

| Line | Meaning | Source |
|---|---|---|
| `**Checked, none:** risks, dependencies` | The section was checked and is empty | sections whose stored content is the `noneLabel` |
| `**Unknown:** design, permissions` | No evidence yet | template fields with no value |

Both lines go in the reference footer. An empty section never gets its own
heading.

### Reference footer

Provenance-type sections (estimate, assignee reason, confidence, sources,
traceability, empty-section summary) go after a `---` rule as a bold-label list.
In the `lanes` layout, or when the footer exceeds six items and `collapsible`
is true, wrap it in `<details>` titled with the "Reference" label.

### Machine data blocks

Fenced data blocks (`json sdcorejs-task-breakdown`, `json sdcorejs-write-plan`,
`yaml plan_context`) render after all human content. With `collapsible` true,
wrap each in `<details><summary>`; otherwise put them under a "Machine data"
heading with one line saying the block is generated. Parsers that slice the
rendered text before the data block must ignore the wrapper lines. See [Rendering and verification](#rendering-and-verification).

### Values and symbols

- Status words instead of icons: Met / Partial / Missing, `PASS` / `MANUAL`.
- Long hashes in prose show the first 8 and last 8 characters joined by `…`
  only when the full value is stored in a data block, plan or receipt. Paths a
  reader must open stay complete.
- Diagrams come only from evidence with a declared trigger. No decorative
  diagrams.

### Draft layout and approved snapshots

Apply presentation when writing a **draft**. Include the reviewed draft content
and layout in the approved contract. At approval `createApprovedArtifact`
stores the approved body with LF line endings and Unicode NFC. Its `sha256:v1`
`approval_hash` covers that body and the protected metadata. Keep every existing approved snapshot's bytes
and hash intact when preferences change. Adopting a new layout for a task or
managed document follows its normal write-plan or update approval.

## Task description

Skeleton: Title · Status line · TL;DR · [alerts] · Done when · [content blocks]
· Work items · [scope, non-blocking question] · Reference.

| Block id | Enabled when | Renders | Fallback |
|---|---|---|---|
| `compact` | `size_points` ≤ `thresholds.compact_points` (2), no dependencies, no confirmations | Scope and context folded into TL;DR; no Scope heading | — |
| `confidence-note` | `confidence.level` is `stale` or `none` | NOTE with ref and commits behind, or the note | bold line |
| `blocking-question` | a confirmation row is blocking | CAUTION "Decide before starting" with whom to ask and what changes | bold line |
| `waiting-alert` | `waiting_on`, or any dependency `waiting` / `no owner` | WARNING naming tickets and what can start meanwhile | bold line |
| `risk-alert` | `breakdown.regression_risk` ≥ 2 | CAUTION naming shared contracts or components | "Risks" heading |
| `state-diagram` | optional `task.states` entries with transitions and source refs | Mermaid `stateDiagram-v2` plus value table | value table with a transitions column |
| `dependency-graph` | ≥ 2 distinct waiting tickets, or another task in the document lists this task in its dependencies | Mermaid flowchart, dashed edges for waiting | dependency table |
| `open-question` | only non-blocking confirmations | one bold line after Scope | — |
| `lanes` | `size_points` ≥ `thresholds.lanes_points` (8) or more than `thresholds.lanes_work_items` (8) checklist lines in `work_items` | Sections grouped by reader (below) | — |
| `empty-summary` | always | "Checked, none" line in the footer | — |

Layout: `compact` when `compact` is enabled, `lanes` when `lanes` is enabled,
otherwise `standard`.

Lane mapping for `lanes`:

| Lane | Section keys |
|---|---|
| Overview · PO, management | `tldr`, `context`, `scope`, `confirmations` |
| Implementation · Dev | `dependencies`, `rules_data`, `work_items` |
| Testing · QA | `done_criteria` as a table. Include a test layer only when the stored criteria or the applicable recorded policy supplies it. |
| Reference | `estimate`, `sources`, `traceability`, `risks` (when not promoted) |

In `lanes`, "Done when" becomes the Testing table and "Work items" moves into
Implementation; both remain present.

Rich tracker output (`format: rich-json`) uses native panels, expands, checklists and rules when supported. Keep linked evidence and source list order. Tables may omit their outer pipes. With checkboxes disabled, show plain bullet or numbered items. Status stays readable as marked text.

## Delivery comment

Skeleton: Result line · [remaining differences] · Summary · [screens] · AC
table · Sources and evidence · marker.

| Block id | Enabled when | Renders | Fallback |
|---|---|---|---|
| `result-callout` | always | `PASS` → TIP, `MANUAL` → IMPORTANT with the reason | bold result line |
| `remaining-differences` | current reviewed UI evidence explicitly lists public differences from the agreed design | WARNING with each difference attributed to the verified screen and state | bold line plus list |
| `manual-first` | any AC is `MANUAL` | `MANUAL` rows first in the AC table | — |
| `collapse-ac` | at least one applicable AC and all applicable ACs are `PASS` with automated evidence | AC table inside `<details>` titled with count and layer | open table |
| `screens-table` | visual evidence exists | table of route, state, result (or comparison), evidence; collapsed above `thresholds.screens_open` (3) | list |
| `collapse-sources` | always | code ref, run, revision, snapshot inside `<details>` | open list |

An explicitly nonapplicable AC keeps its ID and rationale in the validation trace. Exclude it from the scored count. When all accepted criteria are nonapplicable, state that outcome in the verdict.

No comment is rendered for `FAIL` or blocked results; `createTicketUpdatePlan`
returns no payload and the agent reports in chat. Select blocks before building
`payload`: `payload_hash` covers the rendered body, so a layout change is a new
delivery identity. Place the marker on the last line; `matchingUpdates` finds it
anywhere in the body and the plan check requires exactly one occurrence.

## Requirement record

Skeleton: Title · Status line · Goal · [alerts, open questions, traceability] ·
Requirements · Acceptance checks · [proposals] · Reference.

| Block id | Enabled when | Renders | Fallback |
|---|---|---|---|
| `source-changed` | `compareTicketSnapshots` returns `requires_spec_review: true` | CAUTION with old and new revision, the change, and the decision Product must make | bold line |
| `read-only-view` | the record references a ticket snapshot | NOTE naming the snapshot and approved spec as the authority | paragraph |
| `not-ready` | no owner, or ≥ `thresholds.requirement_unknowns` (3) unknown fields | NOTE listing what is missing for a spec | bold line |
| `questions-first` | `status: draft` with open questions | Open questions right after the alerts | — |
| `trace-diagram` | at least one artifact after the requirement exists | Mermaid flowchart, done and pending nodes styled; changed source marked | traceability table |
| `proposals` | `proposed_acceptance_criteria` not yet approved | separate "Proposed, not approved" table with source refs | — |
| `compact` | `status: done` and no open questions | requirements and scope inside `<details>` | open sections |
| `empty-summary` | always | "Unknown" line in the footer | — |

Remove the template prompt lines ("Prompts to fill") and empty fields from the
output. Leave acceptance checks empty with an open question when evidence is
missing; never invent them. Delivery results shown in a record carry the
receipt date, because a receipt is an observation at that time.

## User guide

Skeleton: Title · Audience and prerequisites · [scope content] · [errors] ·
Requirement coverage · [missing images].

| Block id | Enabled when | Renders | Fallback |
|---|---|---|---|
| `numbered-steps` | `tasks` or `journeys` evidence with ≥ 2 steps | numbered steps with the result after the last step | — |
| `irreversible-step` | a step performs an action that cannot be undone | step-scoped CAUTION before that step | bold line |
| `inline-image` | a `real-ui` capture verified in this run's `ui_capture_context` | image right after its step | — |
| `missing-images` | a required image is missing, stale or blocked | checklist at the end, no image link | — |
| `error-table` | user-visible error messages in code | message, cause, action | — |
| `role-table` | scope `role` | role, allowed tasks, permission codes | — |
| `coverage-compact` | `coverage.status: selected` | one summary line, AC table inside `<details>` | open table |
| `coverage-gap` | `coverage.status` is `gap` or `conflict` | NOTE stating the reason, followed by the observed-behavior table | bold line |
| `harvest-incomplete` | Mode 3 lacks facts for the selected scope | WARNING (existing notice) | bold line |

Profile selection stays with `selectDocumentationProfile`; these blocks only
decide how the returned sections render.

### Guide render and readback

The installed presentation command accepts an optional `guide` for one
source-backed procedure. Supply the complete surrounding Markdown with one
`{{guide_steps}}` alone between blank lines, visibly in the procedure
section. Put the result and any error, coverage or source information outside
the slot. Copy the ordered facts and counts from the original inspection.

```json
{
  "kind": "user-guide",
  "data": {"scope": "task", "coverage_status": "gap", "steps": 2, "irreversible_steps": 1},
  "rendering": {"callouts": false},
  "guide": {
    "stage": "render",
    "language": "en",
    "actions": [
      {"instruction": "Review the period.", "effect": "reversible", "source_ref": "ui/review.ts"},
      {"instruction": "Select **Close period**.", "effect": "irreversible", "source_ref": "ui/close.ts", "consequence": "Closing permanently locks the entries against edits."}
    ],
    "template": "# Close a period\n\n{{guide_steps}}\n\n**Result:** The period shows **Closed**."
  }
}
```

Run `node <pack-root>/_refs/product/task-breakdown/check.mjs presentation - --root <target-root>`
with that JSON on stdin. Use single-line reader text for instructions and
consequences. Optional `action.image` is one Markdown image already verified
for that step under the guide's capture rules. The renderer attaches a
CAUTION to each committing instruction and uses a localized bold label on a
plain Markdown surface.

Render returns `result.guide.status: "rendered"` with the entire guide in
`result.guide.markdown`. Retain this request and the original source facts.
Set `guide.stage` to `"verify"` and `guide.markdown` to the actual complete
outgoing guide or file readback. Require `valid: true` and
`result.guide.status: "verified"`. A missing fact, ambiguous slot or changed
document returns a pending verdict with no deliverable Markdown. A selector
call without `guide` returns layout metadata only.

## Technical doc

Skeleton: Title · Opening paragraph · [type blocks] · [not verified] · Open
questions.

| Block id | Enabled when | Renders | Fallback |
|---|---|---|---|
| `endpoint-table` | API reference with ≥ 2 endpoints | method, path, permission, purpose at the top | — |
| `examples` | schema, DTO or sample payload in code | request and response code blocks per endpoint | — |
| `error-table` | error codes or exceptions per endpoint | code and condition per endpoint | — |
| `not-verified` | a required section for the doc type has no evidence | NOTE listing those sections | bold line |
| `decision-first` | architecture note | one-sentence decision under the title | — |
| `flow-diagram` | architecture or integration with ≥ 3 components in the flow | Mermaid sequence or flowchart | numbered steps |
| `inference-label` | a statement not proven by code | inline bold "Inference" label | — |
| `component-table` | technical audience with `frameworks` evidence | unit, role, inspected source | — |
| `toc` | more than `thresholds.toc_headings` (8) level-2 headings | short table of contents | — |

The required sections per doc type stay as listed in
`write-technical-doc.md`; a required section without evidence moves into
`not-verified` instead of an empty heading.

## Plan

Skeleton: Title · Status line · [separate approval] · Scope · [task diagram] ·
Tasks · [AC matrix] · Verification · `plan_context`.

| Block id | Enabled when | Renders | Fallback |
|---|---|---|---|
| `separate-approval` | `dependency_changes`, `env_changes` or `migration_changes` has `approval_required: true` | IMPORTANT listing each item | bold line |
| `task-diagram` | `phase_count` ≥ 2, or a dependency crosses phases | Mermaid flowchart with one subgraph per phase | tasks listed per phase |
| `ac-matrix` | `task_count` > `thresholds.ac_matrix_tasks` (3) | AC rows × task columns | — |
| `ac-inline` | `task_count` ≤ 3 | AC ids at the end of each task line | — |
| `parallel-mark` | `parallel_candidates.allowed` | parallel tasks marked on the diagram | note after the task list |
| `collapse-context` | always | `plan_context` last, inside `<details>` | "Machine data" heading |

The status line reads `approval`, `change_control.revision`, `task_count`,
`phase_count` and `track`.

## Spec

Skeleton: Title · Status line · [alerts] · Summary · every template section of
`02-spec.md` in template order · `spec_context`.

Self-review requires every template section to be present and populated, so
spec drafts keep all sections and their canonical headings; only prose is
localized. Blocks add structure around them:

| Block id | Enabled when | Renders | Fallback |
|---|---|---|---|
| `summary-first` | always | the approval-gate summary (goal, scope, files, acceptance, non-goals, risks) under the alerts | — |
| `gate-blocked` | `architecture_gate.status: blocked` | CAUTION; the spec cannot be approved | bold line |
| `low-confidence-assumptions` | assumptions with low confidence | WARNING listing them | bold line |
| `architecture-required` | `architecture_gate.status: required` | IMPORTANT naming the signals | bold line |
| `revision-note` | `supersedes` is set | NOTE with the superseded path and `change_reason` | bold line |
| `manual-criteria` | `manual_criteria_count` > 0 | NOTE naming manual criteria | bold line |
| `split-suggestion` | body exceeds `thresholds.spec_split_lines` (120) | NOTE suggesting a split | bold line |
| `ac-table` | more than `thresholds.spec_ac_table` (3) criteria | AC table with a manual column | list |
| `collapse-context` | always | `spec_context` last, inside `<details>` | "Machine data" heading |

Locate `spec_context` and `plan_context` by content with
`extractContextBlock` from `context-block.mjs`, never by position.

## Selector contract

One pure helper per output, following the `selectDocumentationProfile` pattern:

Implemented in `output-presentation.mjs` next to this file:

```js
selectPresentation({ kind, data, rendering, thresholds }) → {
  version,       // PRESENTATION_VERSION
  kind,          // 'task' | 'delivery' | 'requirement' | 'user-guide' | 'technical-doc' | 'plan' | 'spec'
  layout,        // 'compact' | 'lanes' | 'standard'
  blocks: [{ id, reason, placement, callout }], // in render order
  callouts: [{ severity, blocks }],             // document alert stack, merged per severity
  fallbacks: [{ id, capability }],              // blocks rendered without their capability
}
taskPresentationData(task, { siblings, ticket_key }) // selector input for a stored task
deriveTaskSignals(task, { siblings, ticket_key })    // counts read from the stored sections
presentationDrift(stored, input)                     // { current, expected, code: 'PRESENTATION_STALE' | null }
```

`deriveTaskSignals` reads the dependency and confirmation tables by the column
order fixed in `task-format.md` (status is the third dependency column, blocking
the fourth confirmation column) and treats the `noneLabel` as empty. A state
diagram needs structured `task.states` entries with source refs; markdown text
alone never produces one.

- No file, network or tracker access. Unknown `kind` or malformed input throws
  `TypeError`. Validate supplied counts, flags and labels before choosing blocks, even when another signal already selects the layout. In a delivery preview, the overall result must match its unique applicable criteria.
- `reason` cites the triggering field and value, for example
  `waiting_on = BE-CTR-415`.
- Tasks: store the result as `presentation` on each task in the data block.
  `renderTask` renders from the stored value, `check tasks` keeps its byte
  comparison, and a new `presentationDrift` check reports `PRESENTATION_STALE`
  when data or thresholds changed since the last render.
- Delivery comments: do not add fields to the plan record (its shape is checked
  strictly). Select at plan time; the rendered `payload.body` is the record.
- Documents: select at render time from the profile result and inspected
  evidence; the managed-block hashes already capture the rendered output.
- Thresholds live in `task-breakdown.config.md` (`rendering.thresholds`) with the
  defaults shown in parentheses above.

## Localized labels

Use the selected locale in `_refs/shared/output-presentation-labels.json` for document labels. The table includes both English and Vietnamese. Task and delivery renderers use their runtime label tables.

## Rendering and verification

Use the installed directory containing `_refs/` as `<pack-root>` and the resolved consuming repository as `<target-root>`. Pass a JSON object on stdin, for example `{"kind":"plan","data":{"task_count":3,"phase_count":1}}`.

```sh
node <pack-root>/_refs/product/task-breakdown/check.mjs presentation - --root <target-root>
```

- Run `check presentation -` for the selected kind before composing a document. Use only the selected blocks and their fallbacks with evidence available for that document. The command is read-only.
- Render a task document through `check tasks -`. Reopen it with `check tasks <file>`. A stale stored presentation requires a fresh preview before any approved tracker update. The document and ticket use the same task, siblings, ticket identity and rendering settings.
- Use the native tracker write plan and read-back for a ticket change. The exact delivery marker begins a legacy comment and ends a v1 comment. Payload and evidence hashes are still required in both cases.
- For a rich tracker that regenerates task-list IDs, explicitly approve ignoring the `localId` attribute only. Compare the surrounding content, formatting and receipt as usual.
- Read draft context back with `extractContextBlock` from `_refs/shared/context-block.mjs`. Require one real context block and compare it with the handoff before execution.

## Examples

The localized rendered samples in the repository at `docs/output-presentation/examples/` show each layout with the same CTR data:

| File | Output | Layout or case |
|---|---|---|
| `task-compact.md` | Task | `compact`, stale confidence |
| `task-blocked.md` | Task | `standard`, blocking question and waiting |
| `task-stateful.md` | Task | `standard`, state diagram |
| `task-lanes.md` | Task | `lanes`, dependency graph, risk |
| `delivery-pass.md` | Delivery | `PASS` |
| `delivery-manual.md` | Delivery | `MANUAL` |
| `delivery-ui-diff.md` | Delivery | `PASS` with remaining differences |
| `requirement-draft.md` | Requirement | draft, not ready |
| `requirement-source-changed.md` | Requirement | source changed after approval |
| `requirement-done.md` | Requirement | done, compact |
| `guide-task.md` | User guide | scope `task` |
| `guide-role.md` | User guide | scope `role`, coverage gap |
| `tech-api.md` | Technical doc | API reference |
| `tech-architecture.md` | Technical doc | architecture note |
| `plan-large.md` | Plan | separate approval, task diagram |
| `plan-small.md` | Plan | three tasks |
| `spec-draft.md` | Spec | architecture required, manual criterion |
