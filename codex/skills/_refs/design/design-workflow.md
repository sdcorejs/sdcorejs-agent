# Durable Design workflow

Use this workflow when the user requests a durable Design handoff. Bounded recommendations and exploratory drafts stay in chat. At governed handoff transitions use `_refs/shared/runtime-protocols.md`. Read `_refs/shared/artifact-lifecycle.md` before writes and `_refs/shared/design-handoff.md` for the executable contract, canonical paths and ledger closure.

## 1. Establish the source and owner

- Assemble read-only project context through `_refs/shared/project-context.md`. Reuse relevant summary sections. Make targeted reads of the affected UI, component code, tokens and conventions when the summary is stale or absent. Honor user attachments and surface conflicts with the approved requirements.
- Resolve the PRD, .sdcorejs/product/user-stories/, acceptance criteria and UAT sections with `resolveProductDocumentSources` in `_refs/shared/product-ledger.mjs`. Open the physical path and verified section anchor. For compact PRDs or a required split-file handoff, use `_refs/product/compact-seed.md`. Link real story and AC IDs. Keep missing requirements as an in-chat assumption.
- Verify approved spec and plan snapshots with `_refs/shared/approved-artifact.mjs`. Preserve their identities, revisions and approval hashes. Design must not mutate approved inputs or invent behavior. Use `_refs/shared/system-registry.json`, `_refs/shared/artifact-paths.mjs` and `_refs/shared/repository-contract.mjs` for registry values, paths and ownership.
- Call `resolveDesignHandoffTarget` with the experience scope, feature, screen IDs and semantic owner. Module design stays with the module. Portal shell and composition stay with the portal. An unavailable or unwritable module owner blocks the write. For cross-module work, one integration owner references the immutable module handoffs. Keep each module's editable source in its own repository.

## 2. Plan and critique the experience

Use `_refs/design/frontend-design.md` for the design plan and self-critique. Identify the subject, audience and primary task. Ground layout, type, tokens, copy, icons, motion, accessibility and interactions in the existing design system. Name each necessary deviation, its rationale and decision status. Use candidate values only for an evidenced missing role. Additional fonts, assets, UI libraries and dependencies require explicit authority.

Select relevant topics from `_refs/design/uiux/index.md`. For a mobile app, PWA, responsive mobile web or mobile-first flow, apply `_refs/design/mobile-design.md` for navigation, reachability, keyboard, safe areas, touch/gesture alternatives, zoom, reduced motion, interruption, offline and resumed states. For Core UI, preserve the shell and operational density. Check the installed package and exact version before confirming a component, its public API or tokens. Use `_refs/angular/core-docs-fetch.mjs` for Core UI component evidence.

For frontend implementation planning read `_refs/shared/frontend-architecture.md`. A greenfield design can identify candidate boundaries. Exact paths, providers and public exports require inspected repository/path/revision evidence. Keep unresolved mappings explicit.

## 3. Produce the editable source and handoff

Use the paths returned by the resolver. Record the plan, critique and justified feature deviations at `decisions_path`. Map the story and AC IDs to each screen, action and significant state at `flow_path`. Cover entry, create/edit/detail, loading, empty, failure and denied states as applicable. Include mobile and other agreed device states and the UAT scenarios they support.

At `repository_relative_path` record the source artifacts, routes, layout, authoritative localized copy, responsive behavior, keyboard/focus/error handling, accessibility, open issues and controlling decisions. Include both maps from the frontend design reference.

| Map | What it records |
|---|---|
| Implementation Component Map | Route/page, feature-local region, existing shared or design-system component, interactive island, state owner and evidence |
| Data and Interaction Map | Inputs, events, data source, loading/error owner and mapping status |

Use `confirmed`, `candidate`, `unknown` or `new`. Verify reuse and distinctive choices against the surrounding product before committing to them. The source precedence and agreed comparison rules live in `_refs/shared/ui-handoff-fidelity.md`.

For each important screen or state, produce editable HTML or SVG wireframes under the resolved screen paths or use the agreed editable design surface. Include realistic story labels, the important tables/forms/actions, responsive dimensions and interaction states. Annotate HTML or SVG with story/AC IDs. Reference any agreed Figma or FigJam source with its durable identity and content hash. Record the concrete limitation when the editable surface is unavailable.

## 4. Inspect the material visual result

Obtain the current visual scope from the approved plan or scoped user decision. For material visual work, inspect the actual editable preview or its current render at every agreed viewport and state, including alternate states in the same viewport. A documentation-only or path-only migration can record `not-applicable` when the host verifies the nonvisual scope against the exact candidate and supplies its rationale. Identify the source path/hash and revision, compare consequential layout and interaction details, and record the observation and evidence reference. The Design inspection covers the proposed design. The implementer uses `_refs/shared/ui-self-review.md` to inspect the running application. Independent findings belong to `sdcorejs-review`.

Use an available, authorized surface. Missing source, renderer, permission or an unchecked state leaves the affected checks unverified. Report the limitation and mark the handoff `partial`. A screenshot export is optional. Existing browser tooling and an explicit preview request do not grant permission to open a browser, start a local runtime or install a renderer.

For a partial result, name the missing targets and preserve evidence for each inspected view.

When a PNG is requested or useful, render the editable source, check that the output exists and is nonempty, and link the source hash and canonical export in the spec and ledger. Generated mockups and illustrations carry those classifications. Real product screenshot references require their own capture provenance. Exact labels belong to the editable source. Keep failure captures, traces and renderer diagnostics `local_only`. Resolve high-fidelity concept images only when requested.

## 5. Record the decision and close the bundle

- `draft` identifies an unapproved governed candidate. `reviewed` records the actual critique and material visual checks. `partial` identifies remaining limitations. None authorizes an approval or completion claim.
- Read the current canonical spec, applicable flow/decisions and editable files in the semantic owner. Set `content_manifest` with `buildDesignContentManifest`. Present the exact reviewed content, source revision, material observations and open limitations. Use `getDesignApprovalTarget` from the handoff helper for the candidate identity. Reuse a matching explicit user decision already in trusted conversation or artifact history. If absent, request approval of that candidate through `_refs/shared/user-choice-prompt.md`. A preview choice, capability, silence, or approved spec/plan supplies no Design approval.
- For `approved`, resolve the user's decision, signed parent graph and applicable visual scope/evidence independently of the candidate. Verify that its plan descends from the declared spec, through the signed architecture when required. Use `createDesignHandoff` for creation and `validateDesignHandoff` before a new completion claim. Both recheck the actual written sources against the approved manifest. For a cross-module approval verify each pinned module record in its current owner. Changed content, owner, revision or approval target requires a new decision. Keep the old snapshot immutable.
- Write the resolved `ledger_relative_path` with its lifecycle identity, owner, change, feature, `source_spec`, `source_plan`, story/AC paths and anchors, `commit_policy: with-change`, timestamp, status, approval reference/hash when applicable and artifact hash. Link created flows, specs, decisions, editable sources, exports, approved capture references, unresolved assumptions and frontend notes. Record story/AC-to-artifact traceability and editable-source status.
- Build `artifact_context` with `buildDesignArtifactContext` for every written document, source, durable image and ledger. Report canonical owner paths, legacy fallback reads, verified checks and outstanding limitations. Hand implementation to the owning Angular/Next.js or other frontend executor.
