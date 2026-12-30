---
name: sdcorejs-nextjs
description: Use when answering Next.js questions, including read-only advice on basic brochure sites, starter scope and what to defer, contact route regressions, POSTs, honeypots, validation order, rate limits and provider handover. Covers mobile layout, navigation, image priority and alt text, localized URLs, SEO, social card previews and JSON-LD. Build approved responsive sites with theme, ISR, CMS and analytics. Basic sites omit i18n and contact unless approved.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, WebFetch, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Next.js App Router guidance and implementation

Handle App Router implementation, contact form validation and caching questions here. Route audits to
`sdcorejs-review`. A question about an optional feature does not authorize it.

For read-only advice, answer with the relevant [checks](#read-only-answers).
Start with the applicable checks and expected results, including any
approval needed. Keep them together before links, code or file lists.

For mobile layout advice, lead with the image fix. Show `alt`, `sizes` and
loading on the same `next/image` element, even in a short answer. For example,
a full-width gallery card that spans half the viewport from 768px up:

```tsx
<Image src={photo} width={800} height={600} alt="Backpack with the side pocket open"
  className="w-full h-auto" sizes="(min-width: 768px) 50vw, 100vw" loading="lazy" />
```

Use `alt=""` for decoration. Describe what the photo adds without repeating
the caption. Reserve priority for the hero. Include a keyboard menu test,
text zoom, reflow and tap targets in the phone checks.

## Read-only answers

Cover only the relevant cases. Label unrun checks as proposed.

- **Basic site.** Ship the approved pages, theme and responsive layout. Defer a mailing form, analytics and extra languages until approved. Skip their dependencies, provider accounts and credentials.
- **Contact test plan.** In the first bullet, state what capture proves and what still needs approval. Keep the real route, adapter and renderer with synthetic contacts. Replace only the provider SDK with local capture and disable webhooks. Capture proves construction only. Live delivery requires explicit approval for the destination and the send. Check the reply address, rendered plain text (`Please send A & B`) and escaped HTML (`Please send A &amp; B`). Force capture to fail and expect a generic HTTP 500 without provider details.
- **Contact handover.** Show `.env.example` with the empty assignment `RESEND_API_KEY=` before listing files. The owner supplies private values at server runtime, never in `NEXT_PUBLIC_` or client code. For offline QA, submit a synthetic contact such as `tester@example.test` to local capture with no provider calls or webhooks. See [site setup](references/nextjs/build-website/write-code/init-site.md).
- **Contact outcomes.** First explain the order within one request. Rate limit before reading the body → decode JSON → check the string honeypot → strict validation → delivery. Include the status, `Retry-After` when limited and delivery count even in brief answers. Use separate test windows. Admitted trap and invalid POSTs consume slots before validation.
  - **Direct POST, filled string trap** → `200 · 0 deliveries · before strict validation`, even with an invalid email.
  - **Browser** → keep strict client validation against the shared schema before POST. A filled trap or invalid email blocks submission → no HTTP response · 0 deliveries.
  - **Direct POST, invalid email with empty trap** → `400 · 0 deliveries`.
  - **Valid requests in a fresh window** → for a limit of five, the first five return 200 with one delivery each. The sixth returns `429 · Retry-After: <seconds> · 0 deliveries`. Round remaining time up to whole seconds for the header. The body reports minutes. Use the configured limit and interval.
- **Mobile layout.** Pair `next/image` slot-based `sizes` and contextual `alt` (`alt=""` for decorative images) with priority for the hero alone. Lazy-load the gallery. Describe a distinguishing detail in context without repeating the caption. Find and fix the overflowing child at the failing width. Avoid clipping the body. Keep a keyboard-accessible mobile menu.
  - **Phone test.** At the reported phone width, check readability at 200% text zoom. Separately verify narrow-screen reflow without clipping or horizontal scrolling. Press each menu item and check that tap targets work without triggering adjacent links. Verify keyboard focus, image descriptions and actual image requests.
- **JSON-LD implementation.** Start with the [SSR check](references/nextjs/build-website/write-code/seo.md#verify-rendered-json-ld). Parse the rendered script's `textContent` with `JSON.parse` and deep-compare the result with the original records, including literal `<` and Unicode. Then show how to serialize the validated array with `JSON.stringify`, escape each `<` as `\u003c` and render one script text child.
- **Metadata diagnostics.** Apply the [development checks](references/nextjs/build-website/write-code/content-quality.md) to each field, including in preview questions. Warn if `fullTitle.length < 30` or `fullTitle.length > 60`. For a supplied description, warn if `description.length < 120` or `description.length > 160`. Report the field, direction and measured length only, never the content or private URL.
- **Social preview.** Verify the card and JSON-LD in the initial HTML. Check the absolute image URL, decoded pixels and declared dimensions locally (1200×630). Private staging stays local even with approval. Send only an approved public URL to a [debugger](references/nextjs/build-website/write-code/og-preview.md#step-5--verify-the-preview) with explicit permission for the external action and destination.
  - **Structured data.** Normalize each locale’s page URL for the canonical link, social tags and JSON-LD page references. Preserve the organization’s site URL. Serialize both validated records as an array, escape `<` as `\u003c` and render one script text child. In the initial HTML, verify that single child, run `JSON.parse(script.textContent)` and compare both objects to the originals, including literal `<` and Unicode.
- **Localized links.** Use the site origin and any base path, excluding query and fragment. Drop an empty trailing `?` before adding the locale. Normalize separators in the path only. Compare canonical and alternate URLs with the sitemap for every locale and route, including home. For JSON-LD also give the SSR round-trip check above.

## Worked example

**Request** — “Add a sortable customer table with a per-row action menu in the approved App Router page.”

**Expected response** — Keep data access in the existing server path. Use the project table and compose its action cell with the existing button and dropdown. Let the menu own its open state, focus return and Escape behavior. Verify sorting, permissions and hydration on the rendered page.

### Related requests

- “Add French metadata to the product route.” Resolve the current locale and canonical route in the server metadata path. Test alternates for both locales.
- “Why does a client import break the build?” Send the concrete failure to Debug with the import trace. Keep the server-only dependency out of the browser bundle.

### Troubleshooting

For a hydration mismatch, compare server markup and the initial client render before changing the boundary. If a menu API is missing, verify the installed exports and inspect a peer before choosing a fallback. Avoid a second state machine.


For unresolved visual decisions, apply `../../_refs/adlc/visual-offer-policy.md`.
Use the context.pass action to forward `requirement_context.visual_companion`
to the owning workflow. The portable field is `state_delta.visual_companion`.

Read `../../_refs/shared/session-authority.md` before classification or any approval/finish
transition. Reuse scoped session authority; preserve unresolved risk decisions.

## Shared Protocols

Read `../../_refs/shared/runtime-protocols.md` and `../../_refs/shared/artifact-lifecycle.md`; merge producer `artifact_context` through the finishing tail.

## Purpose
Single entry point for generating approved Next.js website code. This skill is the
dispatch layer between an approved plan from `sdcorejs-execute-plan` and the
focused REFERENCE PACKS that hold the per-concern generation rules. It does NOT
inline those rules — it reads the right pack on demand. The ten packs under
`../../_refs/nextjs/build-website/write-code/` were standalone sub-skills before they
were consolidated here so the track exposes one orchestrator instead of eleven.

Bounded low-risk corrections to existing code use the shared generic fast-fix
path with targeted references, installed dependencies and focused verification.
The plan and generation-pack gates below apply to non-trivial track generation;
permission, tenant and public-contract changes cannot use this exception.

## When invoked
Answer read-only questions about site behavior, metadata and local verification
without a generation plan. Use the checks in [Read-only answers](#read-only-answers).
For generation, start only in one of these cases.

- After `sdcorejs-execute-plan` dispatches an approved Next.js plan
- After `sdcorejs-explore (recovery mode)` and the user explicitly resumes the
  same approved plan

Do not start generation when any of these conditions apply.
- No plan exists or plan is unapproved -> go back to `sdcorejs-brainstorming` / `sdcorejs-spec` / `sdcorejs-plan`
- Scope changed since plan was approved -> re-plan with `sdcorejs-plan`
- The user wants to AUDIT an existing site (not generate) → `sdcorejs-review`

## Step 0 — Read-oriented project context

Before reading the plan or dispatching, assemble read-only `project_context`.
Use valid summary sections when available. For an existing site with a missing,
legacy, unknown, or stale summary, continue with targeted reads and use a scoped
code map only for unresolved cross-component relationships. Do not refresh
merely because summary is absent. A brand-new approved `init-site` may create
summary v2 after scaffolding; an architecture-level refresh belongs only to the
sequential workflow or integration owner.

Before generating any non-trivial page, section, interactive block, form, or
frontend data boundary, read `../../_refs/shared/frontend-architecture.md`. Require the
approved plan dispatched by `sdcorejs-execute-plan` to contain a completed
`frontend_architecture` contract. This executor must not create or self-approve a
missing contract. Stop and return to `sdcorejs-plan` through
`sdcorejs-execute-plan` when the gate is missing, incomplete, or contradicted by
current code evidence.

Before dispatch, call `../../_refs/nextjs/execution-contract.mjs` with the central
registry identity, semantic site/module/portal-composition owner, requested
features, approved requirement features, and any explicitly approved website
profile. An existing site can use a requirement's feature approvals on their own. Stop on
an unresolved owner or unapproved feature. A module/site artifact never falls
back to the portal repository; portal ownership exists only for explicit
portal-composition scope.

Before adding a helper to the target project, read `../../_refs/shared/sdcorejs-utils.md` and reuse `@sdcorejs/utils` when it covers the behavior. This includes formatters, validators, mappers, paging, filters, random IDs, query parameters, uploads, downloads, clipboard and browser helpers, API routes, hooks and shared utilities. Keep `next-intl` only when `i18n` is approved. Use `@sdcorejs/utils` for shared pure helper behavior. The package must be a direct target-project dependency before generated code imports it.

Run `node ../../_refs/harness/check.mjs nextjs-execution --input site-execution.json` with the current workflow input. Use `nextjs-execution --help` on the same CLI for its JSON shape.

## Dispatch table

Apply `../../_refs/shared/ui-reuse.md` to local UI exports, compound components,
hooks and tokens within the appropriate Server/Client boundary.

For example, render row commands through the shared table's cell API.
Compose the existing trigger and menu. Confirm who owns open state,
positioning, dismissal and focus before adding client code. Leave out
duplicate state and document listeners. If the menu contract is unclear,
inspect a working caller before building a fallback.

For approved UI work, read `../../_refs/design/uiux/index.md` and select only the
surface/topics being implemented. Load the material UI brief in `../../_refs/shared/ui-self-review.md`
before editing and review the first runnable change, including direct invocation.
Respect approved design and content, current
tokens/components/icons and the detected Next.js/router/package versions.
Use actual framework docs/source for version-dependent APIs and preserve
Server/Client boundaries. UI/UX guidance cannot add fields/features, alter APIs
or architecture, install dependencies, or impose Core UI conventions.

Read the approved plan and the resolved `approved_features`. Match only those
work items to reference packs and read each pack on demand. Requirement,
approved spec, approved plan, or an explicit approved website profile may
authorize a feature; the existence of a "full build" sequence does not.

| User intent / plan item | Reference pack to read | Phase |
|---|---|---|
| Approved new-site baseline | the approved subset of the sequence below | Profile build |
| "Init project only" | [`../../_refs/nextjs/build-website/write-code/init-site.md`](references/nextjs/build-website/write-code/init-site.md) | Bootstrap |
| "Pick / change theme" | [`../../_refs/nextjs/build-website/write-code/theme.md`](references/nextjs/build-website/write-code/theme.md) | Tokens |
| "Add a page" / "add page X" / "add hero / testimonials block" / localized equivalents | [`../../_refs/nextjs/build-website/write-code/pages-and-blocks.md`](references/nextjs/build-website/write-code/pages-and-blocks.md) | Composition |
| "Set up SEO" / "fix meta tags" | [`../../_refs/nextjs/build-website/write-code/seo.md`](references/nextjs/build-website/write-code/seo.md) | SEO |
| "OG preview broken" / "social preview image missing" | [`../../_refs/nextjs/build-website/write-code/og-preview.md`](references/nextjs/build-website/write-code/og-preview.md) | OG |
| "Add English" / "add EN" | [`../../_refs/nextjs/build-website/write-code/i18n.md`](references/nextjs/build-website/write-code/i18n.md) | i18n |
| "Cache duration is too long/short", "ISR settings" | [`../../_refs/nextjs/build-website/write-code/caching.md`](references/nextjs/build-website/write-code/caching.md) | Cache |
| "Responsive layout broken on mobile" | [`../../_refs/nextjs/build-website/write-code/responsive.md`](references/nextjs/build-website/write-code/responsive.md) | Responsive |
| "Contact form does not send email" / "real form" | [`../../_refs/nextjs/build-website/write-code/contact-form.md`](references/nextjs/build-website/write-code/contact-form.md) | Form |
| "Thin content" / "review content" / "language parity" / "Article schema" / localized equivalents | [`../../_refs/nextjs/build-website/write-code/content-quality.md`](references/nextjs/build-website/write-code/content-quality.md) | Content |

Read ON DEMAND only — load the one pack for the step you are executing. Each pack further links to track-level reference data under `../../_refs/nextjs/build-website/`.

## Approved-feature execution sequence

For a new site, apply only approved features in dependency order:

```
1. init-site.md          ← only when `init-site` is approved
2. theme.md              ← only when `theme` is approved
3. i18n.md               ← optional `i18n`; before localized pages
4. pages-and-blocks.md   ← only approved pages/blocks
5. seo.md                ← optional `seo-basic` / `seo-advanced`
6. og-preview.md         ← optional `og-preview`
7. caching.md            ← optional `caching`
8. responsive.md         ← approved responsive verification
9. contact-form.md       ← optional `contact-form`
10. content-quality.md   ← optional `content-quality`
11. analytics/CMS pack  ← only an explicitly approved integration contract
```

The `basic` website profile does not include `i18n`, `contact-form`,
`seo-advanced`, `analytics`, or `cms-integration`. Never add them merely because
the site is new. The `standard` and `full` profiles authorize their declared
sets only after explicit profile approval; an approved requirement may add an
individual feature without changing the whole profile.

When `sdcorejs-parallel-dispatch` validates protocol-v2 dependency, path,
resource, runtime, isolation, and fan-in contracts, the orchestrator may fan out
two or more worthwhile independent units or plan-derived DAG waves, typically:
- Section components (hero, features, testimonials, …) can be generated in parallel
- SEO + OG + sitemap can run in parallel after pages exist
- i18n message extraction can fan out across content/<page>.json files

Execute only real dependency edges. An approved i18n feature precedes localized
pages; an unapproved i18n feature creates no step or dependency. SEO/OG/caching
may fan out after their approved page inputs exist.

## After all dispatched packs complete

### MANDATORY FINISH GATE (always — standalone trigger OR full ADLC flow)

Apply `../../_refs/shared/finish-gate.md` after every code-generation run, including standalone requests. Resolve existing session authority and saved choices first; ask only for unresolved optional actions. Mandatory assessment is proportional to risk and preserves required verification and review.

Then run the tail-call chain, honoring the gate's answers (skip = omit that step; everything not skipped runs):

Documentation supplement: immediately after the Finish Gate test decision, run
`sdcorejs-documentation (documentation-gate mode)` and read
`../../_refs/documentation/gate.md`. This gate asks or loads saved project
preferences from `<target>/.sdcorejs/documentation/preferences.md` for
`user-guide` and `technical-doc` only. Ask before creating missing docs only when existing scoped session authority
does not cover that creation.
`code-documentation` is automatic for touched source files and is not controlled
by this approval gate.

```
FINISH GATE (always, unconditional) ← surfaces the choices below
   ↓
sdcorejs-test  (if Tests not skipped)  ← happy-path tests for each generated page
   ↓
sdcorejs-review (if Review not skipped) ← convention check; Critical / Important / Minor findings
   |
sdcorejs-repair-loop (if repair is authorized) - apply findings, iterate to clean
   |
sdcorejs-documentation (code-documentation mode) - automatic source-code documentation for touched source files; no approval ASK; rules in ../../_refs/documentation/code-documentation.md
   |
sdcorejs-product (when user-visible feature traceability is needed) - update .sdcorejs/docs/product/ ledger
   |
sdcorejs-documentation (write-technical-doc mode, if Technical doc approved) - create/update the approved technical doc from source evidence
   |
../../_refs/orchestration/tail/auto-docs.md (always) - change-scoped execution record to .sdcorejs/docs/nextjs/
   |
sdcorejs-documentation (write-user-guide mode, if User guide approved) - create/update touched module's .sdcorejs/documentation/user-guides/<module>/<module>.md only when approved by the documentation gate or explicitly requested
   |
../../_refs/orchestration/tail/auto-task-tracker.md (integration/sequential owner only) - reconcile durable backlog, never live progress
   |
`sdcorejs-explore (memories-write-approved)` for guarded capture under `../../_refs/shared/explore-memory-actions.md`
   |
sdcorejs-ship verify-before-done mode (always) - BLOCK "done" until acceptance criteria from selected scope are verified or deferred
   |
sdcorejs-ship (branch-ready mode) (always) - final read-only gate over the final diff before any Git artifact handoff. No writes after branch-ready unless branch-ready is run again.
```

The finish assessment is mandatory. `Run review only` never authorizes repair.
`Defer` stops the remaining tail, including durable writes and Ship, with a
concise status and no completion claim. Otherwise run only applicable,
authorized steps; preserve acceptance verification and final read-only
branch-ready before any authorized Git artifact. Memory persistence requires
its separate action authority; backlog reconciliation requires owner authority.


## Data Contract & View Model Rules

- Treat server action/API route/fetcher/service input/output types as the public contract consumed by pages and components, not as a required 1:1 copy of the raw upstream API or third-party service response.
- A server-side mapper may normalize, derive, add, rename, or omit fields. Every public model field exposed to React components must be accepted, processed, returned, or guaranteed by that route/action/fetcher/mapper.
- Keep raw upstream payload types internal to the server boundary (for example `CrmLeadApiRes`, `CmsPostRaw`, `ContactProviderRes`) and map them into public page/component data types.
- Client components must not mutate server DTOs with UI-only fields such as `checked`, `selected`, `expanded`, `children`, `disabled`, `label`, `displayName`, `color`, or `icon`.
- If UI needs extra fields, either derive them in the server mapper as part of the public contract, or define a local component ViewModel/state type and map DTO -> VM.
- During generation and review, label ambiguous fields by layer: `Upstream API field`, `Route/action/fetcher output field`, `Component ViewModel field`, or `UI state field`.

## Rules

### MUST DO
- Create visible runtime progress at the start of generation with the
  progress.create action. Include one item per planned unit and the finishing steps (tests, optional behavior-preserving simplification, review, code-documentation, technical-doc, user-guide).
  Keep one item `in_progress`, call progress.update after each unit, and never
  mirror live progress to a repository file.
- Present the **MANDATORY FINISH GATE** ([`../../_refs/shared/finish-gate.md`](references/shared/finish-gate.md)) after EVERY code-gen — standalone trigger or full ADLC flow. It surfaces tests / user-guide / technical-doc / behavior-preserving simplification / review so the user always knows these exist. NEVER silently end after generating code, and NEVER skip the gate because the request was a one-liner.
- Read the approved plan BEFORE dispatching — never invent scope
- Resolve `approved_features`, artifact identity, and semantic owner with
  `../../_refs/nextjs/execution-contract.mjs`; consume
  `../../_refs/shared/system-registry.json` and block portal fallback for site/module
  artifacts
- Apply `../../_refs/shared/frontend-architecture.md` before non-trivial frontend
  generation and derive page, feature-local, shared, client-island, data-boundary,
  registration/export, and test files from the approved architecture contract
- Dispatch only approved packs in dependency order; i18n/contact/advanced
  SEO/analytics/CMS are absent when not approved
- Pass the `sdcorejs-brainstorming` requirement contract to each pack as context
- Use parallel dispatch only when `parallel-dispatch` decision tree allows
- Run the applicable authorized tail; honor Defer and read-only review
- Report progress after each pack is applied (1 line per pack)
- Invoke `sdcorejs-test` for affected testable logic using the agreed TDD/post-hoc strategy. TDD runs the failing test first; post-hoc verifies after implementation.
- Run the `@sdcorejs/utils` reuse preflight before adding helper logic in `src/lib`, API routes, hooks, forms, content mappers, or client components; report reused utilities and justify any custom helper.
- Keep raw API/provider payloads behind typed server mappers; expose truthful page/component data contracts only.
- Keep route pages as Server Component composition/data boundaries where
  practical. Extract a cohesive or interactive one-off block as a feature-local
  component when justified; single use neither forces inline markup nor promotes
  the block into the cross-page section library.
- Keep Client Components at the smallest meaningful interactive boundary. Do not
  split one cohesive interaction into arbitrary client wrappers.
- Follow existing site placement/alias/export conventions. Keep feature-local
  blocks private and expose shared sections/UI only through their owning public
  boundary when real external consumers exist.

### Documentation Gate Rule

- Inside the mandatory finish gate, run `../../_refs/documentation/gate.md` immediately after the test decision. It owns user-guide / technical-doc creation or update approval. `code-documentation` is automatic and is not controlled by this gate.

### MUST NOT
- Generate code from memory when a pack covers the concern — read the pack
- Generate i18n, contact, advanced SEO, analytics, CMS, or another integration
  merely because a new/basic site is being built
- When `contact-form` is approved, ship a fake `setTimeout` form instead of its
  real validated provider boundary
- Skip `sdcorejs-ship (verify-before-done mode)` because tests passed — acceptance criteria are independent
- Apply packs out of order (e.g. pages before theme)
- Mark "done" before `sdcorejs-ship (verify-before-done mode)` returns green
- Skip meaningful verification for changed logic or silently replace the agreed TDD/post-hoc strategy
- Recreate helper behavior already covered by `@sdcorejs/utils`, deep-import from `@sdcorejs/utils/dist/*`, or import `BrowserUtilities` from server components, route handlers, metadata, sitemap, or other server-only code
- Add UI-only fields to server DTOs or upstream payload types unless the mapper explicitly derives and guarantees them.
- Force a meaningful one-off interactive block into a monolithic page
  component, promote it globally merely because it was extracted, or split
  trivial static markup only to reduce line count.

## Anti-patterns
- Generating pages before their approved theme/i18n dependencies
- Treating optional technical SEO, OG, contact, analytics, or CMS as approved
  simply because a pack exists
- Treating an unapproved contact form as a baseline website requirement
- Re-implementing OG image per page manually instead of using `@vercel/og` factory from `og-preview.md`
- Bypassing the tail-call chain because "it's a small change" — small changes compound into untracked drift
- Treating third-party/CMS/API response types as mutable client ViewModels.
- Treating "used once" as a complete placement decision; cohesion, interaction,
  accessibility, testability, data ownership, and Server/Client boundaries are
  the decision criteria.

## Cross-references
- Inputs: approved plan from `sdcorejs-plan` / `sdcorejs-execute-plan` + `sdcorejs-brainstorming` outputs
- Reference packs: `../../_refs/nextjs/build-website/write-code/{init-site,theme,pages-and-blocks,seo,og-preview,i18n,caching,responsive,contact-form,content-quality}.md`
- Audit an existing site (separate entry, read-only): `sdcorejs-review`
- Tail-call chain: see CLAUDE.md workflow chart
- Parallel execution: `sdcorejs-parallel-dispatch`
- Shared frontend architecture gate: `../../_refs/shared/frontend-architecture.md`

## Check the answer before sending

For **rendering JSON-LD**, state the expected SSR result before showing code.
Pair the component with its assertion even in a short answer. When the page
has a locale prefix, keep page URLs distinct from shared organization URLs.

**Server component** (validated records)
```tsx
const records = [organizationJsonLd(), localBusinessJsonLd()];
const text = JSON.stringify(records).replace(/</g, '\\u003c');
return <script type="application/ld+json">{text}</script>;
```

**SSR test** (initial HTML)
```ts
const script = page.querySelector('script[type="application/ld+json"]')!;
assert.deepStrictEqual(JSON.parse(script.textContent!), records);
```

Adapt the objects to the user's page. Keep the assertion in short answers.
