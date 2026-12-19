---
name: sdcorejs-design
description: Use for UI/UX design, mobile app and web flows, wireframes, mockups, PNG previews or frontend handoff from product stories. Route an independent audit to sdcorejs-review and code to the executor.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Design Track

## Worked example

**Request** — “Design a mobile invoice form with a file picker and a primary submit action.”

**Expected response** — Reuse the project spacing scale and form layout. Keep the labelled platform picker when its accessibility behavior is required and the library cannot provide it. Show empty, uploading, failed and completed states, focus return and a reachable submit action on a narrow screen.

### Related requests

- “Review this supplied frame only.” Use the brief and visible states. Report the missing focus treatment as unverified when no interactive evidence is available.
- “Give me a wireframe for sign-in.” Map the form, recovery action and error state at the requested fidelity. Leave implementation to the code owner.

### Troubleshooting

- If the source frame opens without its components, identify the missing variant and request the matching library revision or a permitted export. Keep the provisional frame separate until its states match.
- If narrow text overlaps a control, inspect its minimum width, wrapping and focus outline. Recheck the longest supported label at the target width and zoom level. Keep the collision open when no render is available.
- If the prototype and brief disagree on navigation after submit, list both destinations and get the intended one before completing the flow.

Design delivers UI advice, exploratory drafts and editable frontend handoffs. It does not write production code. Use the user's language for copy and keep identifiers, routes and permission codes in English.

## Choose the route

| Mode | Use when | First action |
| --- | --- | --- |
| Bounded advice | A question targets a spacing or focus adjustment in an existing screen | Inspect the affected control and its project conventions. Answer in the conversation. |
| Exploratory draft | The user is exploring a direction, or required Product stories or AC are missing | Sketch affected screens in the conversation and name missing inputs. |
| Durable handoff | The user or approved plan needs editable, implementation-ready deliverables | Follow the sequence below with `../../_refs/shared/design-handoff.md` and `../../_refs/shared/artifact-lifecycle.md`. |
| Legacy migration | The resolver finds a legacy source and the requested change affects it | Open `../../_refs/design/legacy-layout.md` for the read and feature-scoped migration rules. |

Apply `../../_refs/shared/runtime-protocols.md` for the actions on the selected route. Reuse current project evidence and valid read-only `project_context` sections. Missing or stale summaries call for targeted reads. In a greenfield project, label unverified components as candidates. Surface conflicts between current instructions, approved sources and repository evidence.

## Bounded advice

Inspect the actual region, installed component, token and neighboring pattern. If a rule is needed, select the affected topic in `../../_refs/design/uiux/index.md`. Give a specific recommendation and one observable check for the requested state or viewport, with no Design artifact or ledger. A request to change application code goes to the implementation executor with that scope. An independent audit or findings report belongs to `sdcorejs-review`.

## Design inputs

Apply `../../_refs/shared/ui-reuse.md` before settling action hierarchy and responsive behavior. Trace project wrappers, public library capabilities and peer screens. Mark unverified fits as candidates.

For example, compare a sparse new list wireframe with the list family.
Map its frame, primary command, filters, grid and pager. Include empty,
pending, failure and retry states. Account for missing states explicitly
before treating the omission as a new convention.

For a draft or durable handoff, read the governing brief, handoff and affected existing UI. Use `../../_refs/design/frontend-design.md` for the design plan and self-critique. Reuse the project's design system, copy and interaction conventions. When a Product story or AC is relevant, run `resolveProductDocumentSources` from `../../_refs/shared/product-ledger.mjs` and open its physical source. Read canonical split stories under `.sdcorejs/product/user-stories/` or their verified compact PRD section anchors. Use `../../_refs/product/compact-seed.md` only for requested expansion. Ticket criteria remain proposed until approved.

Before settling an open visual decision, use `../../_refs/adlc/visual-offer-policy.md`. Carry `state_delta.visual_companion` and its scoped consent through handoffs. A fixed design stays settled. For a requested or accepted preview, follow `../../_refs/design/visual-library/README.md`: brief, two or three options from `recommendDesignOptions`, theme swap on one layout, brand tokens, then the handoff package. A selected preview is feedback.
Craft loop for previews and handoff: render each screen, probe it with `collectCraftRecords`, score it with the [visual craft rubric](references/shared/review-visual-craft.md) against the [craft rules](references/design/uiux/craft.md), then fix the weakest dimension as Pass 2 of `../../_refs/design/frontend-design.md` details. The score is self-review evidence and never approval.

### Exploratory draft

If either the story or its acceptance criteria are missing, keep the draft in the current conversation. Mark tentative requirements `inferred - needs confirmation` and list the missing inputs. Create no files or ledger. Do not invent IDs, revisions, parents or hashes. Stop before constructing a handoff, emitting artifact context or routing to implementation. If a durable handoff was requested, explain what must be supplied.

## Durable handoff

1. Verify the physical Product sources and reopen the approved Spec and Plan snapshots. Verify their parent graph with `../../_refs/shared/approved-artifact.mjs` under the handoff contract. Missing, stale or conflicting inputs block durable output.
2. Resolve the semantic owner and path bundle with `resolveDesignHandoffTarget` in `../../_refs/shared/design-handoff.mjs`. Use `../../_refs/shared/system-registry.json` and `../../_refs/shared/artifact-paths.mjs` for registered values. Use `resolveDesignArtifactSources` for canonical-first reads. Never reconstruct an output path.
3. Apply the design plan and critique to the approved scope. Ground the **Implementation Component Map** and **Data and Interaction Map** in repository evidence using `../../_refs/shared/frontend-architecture.md`. Only for mobile apps, PWAs or responsive mobile work in scope, add `../../_refs/design/mobile-design.md`. Only for a control written for this change, include the [New Component States](references/design/frontend-design.md#new-component-states) table.
4. Map the story and AC to screens, actions and states. Write the flow, spec, decisions and editable source, including the `buildHandoffPackage` files. Use `../../_refs/shared/ui-handoff-fidelity.md` to identify what implementation must preserve. Apply the contract's **Inspect the rendered handoff** and **Ledger status** sections before reporting readiness.
5. Record source identities, outputs, actual observations, decision and limitations in the ledger. Validate the handoff and emit its complete closure via `buildDesignArtifactContext`. Route the handoff and outstanding checks to the frontend executor and Test. The implementer owns running-screen self-review.

The resolver places flows in `.sdcorejs/design/flows/`, specs in `.sdcorejs/design/specs/`, decisions in `.sdcorejs/design/decisions/`, editable sources in `.sdcorejs/design/wireframes/`, optional exports in `.sdcorejs/design/exports/png/`, real screenshot references in `.sdcorejs/design/references/` and the ledger in `.sdcorejs/docs/design/`.
