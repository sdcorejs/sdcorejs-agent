---
name: sdcorejs-design
description: Design-track executor for UI/UX improvements, mobile app/mobile web design, wireframes, mockups, screen flows, PNG previews, and frontend handoff from product stories. Gives bounded recommendations and exploratory drafts in chat. Writes governed Design artifacts and traceability for durable handoffs. Independent audits belong to sdcorejs-review and production changes to the implementation executor. Runtime-localized.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Design Track

Choose the route from the requested outcome. Design does not write production code. Preserve current business behavior, permissions, routes, tokens and the user's language. Keep technical identifiers in English.

| Request | Route |
|---|---|
| “Improve the spacing and keyboard focus in this row” or “Sketch a possible checkout flow” | In-chat draft |
| “Prepare the frontend handoff for the approved checkout story” | Durable handoff |
| “Read the old order wireframes” or “Migrate the order handoff” | Legacy compatibility |

## In-chat draft

For a bounded spacing, hierarchy, copy or focus improvement, inspect the supplied region or the nearest existing component if available. Give a concrete recommendation and the check that would show whether it works. For example, reuse the adjacent row's spacing token and check that keyboard focus remains visible at the densest supported width. Load only an affected topic from `../../_refs/design/uiux/index.md` when the task needs it.

With missing user stories or acceptance criteria, sketch the requested states or flow in chat. Mark consequential assumptions `inferred - needs confirmation` and name the missing decision. This route writes no files or ledger. An exploratory draft carries no implementation or approval authority. An explicit request for production edits goes to the implementation executor.

## Durable handoff

For a requested durable handoff, use `../../_refs/design/design-workflow.md` and `../../_refs/shared/design-handoff.md`. Verify the approved spec and plan, semantic owner, revision and hashes before writing. Resolve Product stories and criteria with `resolveProductDocumentSources`. For compact PRD sections use `../../_refs/product/compact-seed.md`. Missing requirements return to an in-chat draft. Missing write authority or approved parents block the durable write. Material visual handoffs require actual inspection at the agreed viewport and state or an explicit partial result. Use `../../_refs/shared/user-choice-prompt.md` to request explicit user approval of the exact candidate before promotion.

## Legacy compatibility

Read canonical Design sources first. A root-level `design/**` file is a read-only fallback when its canonical equivalent is absent. For a legacy read or explicit feature migration, use the compatibility matrix in `../../_refs/shared/design-handoff.md`. Migrate only the authorized feature in its semantic owner. Conflicting copies block. Discovery alone grants no migration authority.

## Visual decisions

Before settling an open visual decision, apply `../../_refs/sdlc/visual-offer-policy.md` and invite at the first useful comparison. Preserve scoped `visual_companion` and portable `state_delta.visual_companion`. A requested preview proceeds on a supported surface. Honor fixed or declined choices. Browser opening and local runtime startup each need their own applicable consent.

For requested or accepted comparisons use `../../_refs/design/visual-library/README.md` and `../../_refs/design/visual-library/thumbnails.md`. Present 2–3 relevant images with labeled full previews when supported. Bind captures to the exact HTML, verify Core mappings and disclose HTML/text fallback. Gallery selections are design feedback. For an agreed implementation handoff, use `../../_refs/shared/ui-handoff-fidelity.md` for source authority, viewport/state checkpoints and downstream acceptance.
