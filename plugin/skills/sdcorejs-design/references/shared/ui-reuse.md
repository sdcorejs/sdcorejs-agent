# Project UI reuse first

Use for a changed control, interaction, layout or visual convention on any
stack. For a fast fix inspect just the control, its owner, one relevant peer
and its focused check. Keep the existing scope and authority. Skip unrelated
backend, documentation prose, test-only and copy-only work. Include product
routes in documentation apps. A design export cannot prove app behavior.

## Discover before design or code

1. Name the user's task, control jobs, states, target package and comparable
   routes. Look for the same workflow and audience. Separate technical demos
   from end-user tasks. Use current project instructions and accepted rules.
   Compare nearby healthy implementations, including the active migration
   boundary. A deprecated or merely frequent example can be wrong.
2. Use `project_context.ui_capabilities` from explicit UI files. For new UI
   give `assembleProjectContext` the intended paths and `ui.intents`. With just
   the scoped paths, run the read-only helper directly from the project root.
   Pass this kind of JSON on stdin to `node <installed _refs>/shared/ui-capabilities.mjs`.
   Omit irrelevant fields.

   ```json
   {
     "targets": ["src/orders/edit.html"],
     "intents": ["action", "secondary-actions", "code-display", "confirmation"],
     "evidence": ["src/common/controls.ts", "src/theme/tokens.css"],
     "peers": ["src/customers/edit.html"],
     "packages": ["@org/ui"]
   }
   ```

   Read only the relevant rows. The helper suggests locations, feature hints
   and possible duplicates. Use the project's parser, language service or
   targeted search for ambiguous matches, unsupported syntax or a limited scan.
   With file tools only, perform these same comparisons manually. Keep the
   result in current context. An empty result or a limit means investigate
   the specific gap. Neither proves absence. Work in one consuming package
   at a time, with at most 24 target files per map. Split large changes into
   independently verified scopes. A multiple-packages or target-budget limit
   requires a smaller request before decisions can pass. Never narrow a final diff to a sample or
   clear an uncovered change with another scope's decision.
3. Search by job across shared/common/base controls, design-system packages,
   hooks, composables, services, directives, pipes, templates and native
   widgets. Follow imports and workspace aliases to allowed public entries.
   Look for synonyms and parent APIs after a name miss. For secondary actions
   check MoreActions, ActionMenu, CommandMenu, overflow, split buttons, menu
   triggers and projected items/dividers. For code check viewer/editor, read-only
   mode, supported languages, copy and sizing. Inspect inputs, outputs, events,
   slots, render props, children, configuration, variants, tokens and states.
   Check built-in filtering, selection, paging and custom cells before adding
   table state. Trace each wrapper to its provider and business effects.
4. Prefer project guidance and current callers. Verify the consuming package,
   lockfile, installed metadata, exports and declarations against the actual
   version. Consult matching docs, stories, tests and permitted implementation
   source. On remote failure continue locally. Reject newer-only APIs, private
   deep imports and unapproved installs or upgrades. Record unresolved evidence
   and follow other verified options. Never infer an API or custom fallback
   from a failed lookup.

## Decide by contract

Keep observed behavior separate from proposed changes. A missing feature
in a proposed replacement says nothing about whether the current control
works. A search term is only a query. Never report it as an installed API.
When a contract is missing, state the narrow check that would resolve it.

Use verified project architecture first. Prefer a fitting approved project
owner, then its existing library, then composition, then supported extension
points, then justified custom UI. Preserve permission, audit, tracking,
validation, locale, accessibility, loading and error semantics. Keep business
composition local. Change a shared API only within authority. No wrapper for
forwarding alone. In vanilla projects retain suitable native conventions.

Map requirement → intent → public symbol and source → decision → proving test
in existing design, architecture, spec and plan sections when applicable. Keep
the compatible placement action in the frontend architecture plan. A composition
uses `reuse` with its constituent owners. Carry the selected map in
`ui_capabilities` and the reasons in `ui_reuse` or the caller's decisions and state delta.
For worker briefs pass scoped context references, candidate symbols, decision
and fingerprint. Reconcile against the integrated diff at fan-in. No durable
inventory. Refresh changed inputs, package, alias, convention, root or owner
before reuse. Rebuild on a changed source identity. Never reuse a summary
fingerprint alone as API proof.

### Action hierarchy

| Job | Compare against the relevant peer |
|---|---|
| Main task and frequent alternatives | Keep high-discovery actions visible. Compare primary emphasis, outline or text variants, alignment and size. |
| Related secondary actions | Consider a grouped menu with dividers for infrequent actions. Consider a supported split button for variants of one task. |
| Destructive action | Separate danger styling and appropriate confirmation, including cancel and focus return. |
| Row, selection or contextual action | Inline or row menu, bulk toolbar or contextual menu with equivalent keyboard access. |
| Mode, value, filter or navigation | Use tabs or segmented controls, a select/combobox, the project filter control or links respectively. Avoid substituting a command menu. |
| Icon only | Require an accessible name and appropriate tooltip. |

Compare frequency, priority, discoverability, risk and available space at
desktop, tablet and mobile widths. Button count alone never decides grouping.
For example, keep Save visible and evaluate Duplicate and Export in a shared
menu. Test keyboard opening, traversal, Escape, focus return and overflow.
Keep frequent actions direct when the extra step would hinder the task.

## Reconcile the diff

After generation and during Simplify and Review, repeat the inventory against
actual changes and consumers. Inspect all changed controls, even library ones.
Compare equivalent list/create/edit/detail screens for headings, breadcrumbs,
header/footer, nested cards, action order, filters, tables, paging, data and
currency formatting, dirty state, required markers, labels, helper and error
text, confirmation, empty/loading/error/retry/success feedback and overlays.
Check responsive reflow, translated labels, focus, icons, density, colors,
typography, borders, spacing, shadows and interaction states against loaded
tokens. Resolve whether a literal and a token actually serve the same role.

Simplify reports missed capabilities, redundant wrappers, event handlers,
state, service calls, validation, formatting, CSS and repeated layout even
when code differs. Name the alternative, removable logic, behavior delta and
focused regression. Moving actions into a menu, changing layout or introducing
throttling is observable. Recommend or hand off such changes within existing
authority. Never silently apply them as behavior-preserving edits.

Review uses the existing UI/UX finding schema. Cite both locators, current and
expected behavior, candidate and confidence, impact, smallest remedy, exception
and replacement risks. Classify against the accepted rule or demonstrated
functional or accessibility failure. Distinguish confirmed duplication from
optional UX advice. Keep exceptions such as native file pickers, terminal text,
intentional semantic demonstrations and unsuitable wrappers with the specific
reason. Do not widen a narrow review or replace unrelated instances.

## Verification and delivery

Run current caller checks before and after replacement. Exercise single and
rapid activation, debounce/throttle, async completion, double submission, event
propagation, form submit, validation, disabled/loading, keyboard and focus
restoration, permission visibility and audit counts, translation, binding,
state preservation and responsive layout as applicable. Compare observable
effects, including cancellation. Preserve assertions and cases. A larger
timeout or a green build alone cannot establish equivalence.

Before answering a UI question, check the decision against the current
control, the strongest alternative and the evidence. State the smallest
safe change, any proposal that needs approval, and the specific test that
could disprove equivalence. Do not infer a new requirement from a mockup
or turn a rejected alternative's limitation into a defect in the current UI.

For structured execution use the [source audit](validation-map.md#ui-reuse-evidence).
Ship rechecks applicable decisions against current sources. Keep a required
unverified outcome open. Report optional suggestions without blocking. Keep
source evidence separate from running-app and interaction proof.
