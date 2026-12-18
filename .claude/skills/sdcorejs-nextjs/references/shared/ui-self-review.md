# UI self-review

## Before editing

For changed controls, apply [project UI reuse](ui-reuse.md) before editing
and reconcile the actual result through the [source audit](validation-map.md#ui-reuse-evidence),
including fast fixes and direct generic work.

At material UI task entry, give the implementation session the [implementation brief](ui-implementation-brief.md) once. Hosts can load the same text with `sdcorejs-agent review-ui --guide`. It uses the project's authorized task and existing code and applies across models and editing tools.

Trace the change through routes, child components and shared styles. Review the running app for a new screen or flow step, or a material change to layout, hierarchy, rows, actions or states. This applies on direct and generic execution, even with a reused pattern. Check a local typo in place. Escalate if a longer label obscures a choice or a shared rule changes another screen. Backend, test and documentation work with no visible effect keeps its usual checks.

For each affected screen, identify the route, task, device, state, usable content width and what the person must see or distinguish. Honor device priority and explicit visual criteria, including on small changes. Resolve inspiration images and agreed handoffs using [implementation fidelity](ui-handoff-fidelity.md#implementation-fidelity).

For data-dependent layouts, use fictional records from a fixture or seeded factory. Run a typical fixture and at least one plausible boundary fixture. Record their IDs, expected observation and basis in field limits, allowed values, locale, permissions or coexisting states. Two valid item names differing only in their final size must be distinguishable before selection. Reserve out-of-contract inputs for applicable validation tests. [Test data lifecycle](test-data-lifecycle.md)

## First runnable change

Start the review as soon as the first changed screen can exercise the primary task. The executor starts this step during implementation on direct and planned work.

1. Open the approved route in the running application. Use the ordinary and plausible boundary fixtures identified above. Perform the primary task from start to finish. Look at the rendered choices and resulting records, including state after reload when persistence is required.
2. Feed the actual browser observations back into the **same implementation session**. Identify the affected fixture, visible symptom, expected outcome and locator or redacted capture. A host with browser, code and test callbacks drives `sdcorejs-agent review-ui` at this point. In an interactive agent, use its available browser, editor and test tools directly. [Observer and repair protocol](../harness/communication-economy.md#early-ui-review)
3. For a demonstrated in-scope defect and authorized edits, correct its cause, run the focused functional check, and **reopen the same route, device, state, fixture and content width** on the changed source. Allow at most two automatic repair rounds per task across early and final review. A passing first inspection needs no repair. Honor read-only scope, explicit deferral and user review preferences. If access or reliable observations are missing, record the blocker and keep the required target open.

## After implementation

1. Reconcile targets with the final diff and its consumers. Use the project's runner or a direct browser to open each route in the current app with the intended persona, fixture and state. Measure content width in CSS pixels after the sidebar or panel. Perform the primary task, including relevant hover, selection or expansion.
2. Describe what the user sees. With no accepted pattern, follow reading order, grouping, density and primary-action prominence. If the grouping misleads, name the heading or row and the mistaken association. A purely stylistic color or radius preference stays advisory. [Visual hierarchy](../design/uiux/visual.md)
3. Reuse observations only while they match the final source, targets and fixtures. Recheck a later change on the affected screen within the remaining repair allowance. Name remaining defects and their task impact.
4. Score the task regions with the [visual craft rubric](review-visual-craft.md). Without a browser, record measured probes as `NOT RUN`; a craft score is evidence, not a pass.

Select probes for the changed surface only.

- For a newly written control, Tab to it and capture keyboard focus. Check that the indicator follows the painted shape and bounds, including any icon inside. Record a mismatch as a visible defect. Exercise its other applicable [interaction states](../design/uiux/states.md#ux-state-interaction---complete-the-states-of-a-new-control).

- Place short and wrapping rows together. Match codes, amounts, units, statuses and actions to headers and row IDs. Compare the opened ID with the visible record. Try existing disclosure or scrolling for clipped values and actions. In forms, associate multiline errors with their fields, reach the next field by keyboard and correct the error with other values preserved. [Tables](../design/uiux/tables.md) · [Forms](../design/uiux/forms.md) · [Reflow](review-accessibility.md#ux-a11y-reflow---preserve-content-under-zoom-and-text-changes)
- Distinguish an empty collection, zero filtered results and a missing cell. Compare `0`, `false`, null and permitted empty strings with project formatting. Observe loading before the response, then empty, error or partial results as supported. Exercise permitted recovery such as clearing filters or retrying. [States](../design/uiux/states.md)
- Measure content insets and group gaps with wrapped labels against the handoff, accepted density or version-matched guide. Trace discrepancies through computed styles to the selector, including stacked padding or margin plus gap. [Visual hierarchy](../design/uiux/visual.md)
- Inspect changed CSS, including inline styles. Cite duplicate declarations and their equivalent loaded utility or token. Judge scoped layouts, global themes, resets and overlay exceptions by their purpose and reach. Use line count only to prioritize inspection. When a selector can match another route, open it and record the effect there.
- In confirmed Angular Core UI projects, inspect changed controls and services through children, wrappers, imports, injection and providers against the installed package/version. Plain Angular uses its installed conventions. [Core-first policy](../angular/write-code/input-analysis.md#core-first-implementation-policy) · [Styling](../angular/styling.md) · [Angular review](../angular/review-code.md#style-scope--global-styles)

## Evidence and handoff

For each fixture, cite a redacted screenshot or rendered DOM measurement and locator. Verify the capture's origin, build, route, persona, fixture and state. A mockup or login redirect leaves the screen unverified. Record checkpoint observations and a task critique. Inspect the entire task region for hierarchy. A click by accessible name can succeed while two labels look identical. Inspect their painted text and clipping. [Capture provenance](test-ui-evidence.md#implementation-observations) · [Validation map](validation-map.md#ui-self-review)

Report behavior, usability, agreed handoff fidelity and applicable source findings separately. A visible defect fails its UI target. Missing app access, fixture, state or current proof leaves that target unverified. Give the precise blocker and what ran. Preserve authorized `MANUAL` and `DEFERRED` dispositions. The implementer owns first inspection and repair even when independent Review is skipped. Test owns evidence, Review reports read-only findings at existing severity and Ship holds required UI acceptance open. Product owns authorized ticket updates. [Ticket evidence](ui-handoff-fidelity.md#ticket-evidence)

## Direct completion

At the final response for implementation work, use the outcome checked against the current code and evidence. The structured executor applies this when it projects a terminal result. In a shell-capable direct session, pipe the same [completion input](../harness/communication-economy.md#implementation-completion) to `sdcorejs-agent verify-ui`, or run `node <installed skill root>/_refs/harness/verify-ui.mjs` from the full pack. The command returns the status, UI verdict, blockers and evidence references. The observer supplies the actual changed paths, source identity and redacted browser measurements. Preserve approved targets and handoff criteria.

A passing click, a screenshot of navigation alone or a planned test leaves the user's visible task open. Repair an observed failure while authorized work remains, then check the same state on the new revision. If the host cannot run the command, use the same observable checkpoints with the available browser. Report the exact unverified part when a required check cannot run. Apply the existing proportional check to a local copy edit or a change with no UI impact.
