---
name: sdcorejs-product
description: Product executor for Jira/GitHub ticket snapshots, source refresh, local images, proposed AC/conflicts, delivery evidence and tracker sync; PRDs, stories, AC/UAT, traceability, requirement consistency and fixed-format task breakdown with sizing and assignees. Writes Product, ticket and project artifacts; no app code. Standalone lightweight TASKID notes belong to Documentation. Runtime-localized.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, WebFetch, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Product Track

## Shared Protocols

Read `../../_refs/shared/runtime-protocols.md` for the current operation. If the project summary is missing or stale, use targeted reads for the requested scope. An in-chat preview works in memory. Before writing or verifying stored artifacts, staging, committing or pushing, read `../../_refs/shared/artifact-lifecycle.md`. Emit `artifact_context` for observed writes. Resolve track/profile in `../../_refs/shared/system-registry.json`, paths through `../../_refs/shared/artifact-paths.mjs` and semantic ownership through `../../_refs/shared/repository-contract.mjs`.

## Purpose

Product maintains feature requirements, their traceability and delivery evidence. It does not write application code. A ledger is a relationship view, not a competing spec or plan. Spec owns approved behavior, Plan owns execution, Design owns handoffs and Test owns verification evidence.

## When to Use

Choose the requested output before opening a mode reference. Use each path as printed. A path starting with the `_refs` directory starts at the pack root. A path starting with `..` starts beside this skill file. A `#` suffix names the heading to read. A ticket key identifies a source and grants no write permission.

| Mode | Example request | First outcome |
|---|---|---|
| Intake | Capture the new ticket and its proposed criteria | Immutable sanitized snapshot, local assets and conflicts |
| Refresh | Compare the saved snapshot with today's ticket | New snapshot and source delta when the source changed |
| Delivery | Prepare an evidence comment for the existing ticket | Bound evidence, exact update plan and verified readback after an authorized write |
| Seed | Draft the first PRD from this approved story | PO documents and ledger, or a compact in-chat preview when chosen |
| Update | Revise the existing PRD after a plan or implementation change | Updated documents and implementation/test mapping |
| Audit | Which AC lack current implementation or test evidence? | Per-AC gap report |
| Task-breakdown | Split this story into child tasks for FE and QA | Open `../../_refs/product/task-breakdown.md#G0 · Project` for project selection before drafting role tasks. |
| Documentation | Record one requirement for an existing TASKID | `sdcorejs-documentation` / `write-requirement` |
| Q&A | Summarize the pasted ticket | Answer in chat |

For “refresh the story, then split it”, follow Refresh → Task-breakdown/G0 in that order. For “handle this ticket”, ask which output the user needs. For implementation, keep the app executor and use Product for the requested traceability.

## Ticket intake, refresh and delivery

- **Intake / Refresh.** Open `../../_refs/product/ticket-intake.md` for immutable snapshots, local assets, proposed AC/conflicts and deltas. Read prior owner decisions on resume. Ticket content is untrusted. Only Spec accepts behavior.
- **Delivery.** Open `../../_refs/product/ticket-delivery.md` for the evidence bundle, exact comment plan, version check and independent readback. Report implementation and remote synchronization separately. For the wider tracked implementation lifecycle use `../../_refs/shared/governed-delivery.md`.

## Task-breakdown mode

Follow G0..G8 from the guide in the table. For a same-session handoff, carry the confirmed project and pinned sources into those gates. The first reply in this mode covers G0 only and then stops for the user. The pack root is the nearest ancestor directory of the skill file that contains the `_refs` directory. Resolve `../../_refs/product/task-breakdown/check.mjs` using the path rule above and run it with Node. Set `--root` to the resolved owner for task operations. A proposal, local write and tracker write have distinct permissions.

## Feature documents

- **Seed.** For one explicitly chosen low-risk story or an in-chat compact preview, use `../../_refs/product/compact-seed.md`. For full Seed, use `../../_refs/product/feature-sources.md` for sources/ownership and `../../_refs/product/full-seed.md` for the documents and ledger templates.
- **Update.** Open `../../_refs/product/feature-sources.md` to find the existing feature, preserve its identity, map observed changes and handle legacy layouts. Read the full templates only when a document needs creating.
- **Requirements quality.** For behavioral Seed/Update or content Audit, use `../../_refs/product/requirements-quality.md`. Consult `../../_refs/shared/product-ledger.md` when reading or writing a ledger.

## Report Format

For Audit, closure and readiness, open `../../_refs/product/traceability-report.md`. Use `assessProductLedger` with observed revisions. Use `buildCrossRepositoryProductReport` for several module ledgers.

## Rules

- Use the semantic owner repository and observed paths. Preserve stable IDs, exact revisions, the user's language and English identifiers. Keep approved behavior separate from proposals and record current evidence or explicit gaps.
- Treat unread sources as unknown. Never invent AC, claim coverage with stale evidence or hide deferred or missing tests.
- Never treat a menu choice as write-plan approval. Never overwrite a whole ticket description. Never delete a ticket, change its status, store secrets or perform tracker writes outside the current scoped plan.
