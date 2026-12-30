# Changelog

All notable changes to this repository should be documented here.

This project uses GitHub tags/releases for adopted versions. The private root
Node workspace is not distributed through npm.

## Unreleased

## 1.3.0 — 2026-12-30

- New Angular, Next.js and NestJS projects select compatible stable
  dependencies, respect explicit pins and record the installed versions.
  Existing applications keep their package identities and router. NestJS
  projects that need tenant isolation require the enterprise profile.
- Explore and Review distinguish approved Blueprint rules from proposals
  for the selected application. Next.js generation preserves existing
  routes, including JSX and TSX route handlers.
- Delivery checks reject stale and contradictory evidence. Ticket summaries
  match observations to the current checkout and source before reporting
  acceptance criteria as verified.
- Angular guidance separates draft edits from saved state, limits retries
  and handles late responses after a selection changes. Next.js guidance
  covers form submissions, private previews, localized links, structured
  data and responsive images.
- Cleanup groups storage by age and shows the exact files in each proposed
  batch. Removing a batch requires approval for that selection.
- The public catalog still contains 25 skills. The authoring workspace uses
  TypeScript 6.0.3.

### Verification

- **Local contracts.** The deterministic evaluation passed all 10 scenarios.
  Generated Angular and Next.js projects passed browser checks. Both NestJS
  profiles passed their tests, runtime checks and independent Blueprint checks.
- **Full E2E.** All eight Phase 4 tests, both NestJS project tests and the
  PostgreSQL and Keycloak integration test passed on Linux.
- **Live agents.** GPT-5.4 passed 34 read-only cases in OpenAI Agents SDK
  0.27.0. GPT-5.4 mini initially omitted the retry header in one of three
  cases. After the contact guidance changed, all nine Next.js cases on
  GPT-5.4 and all three follow-ups on GPT-5.4 mini passed.
- **Codex.** Angular and Next.js each passed 10 required checks. Angular
  activated in 7 of 8 relevant cases and Next.js in all 8. Two Next.js
  responses missed details about image alt text and form validation.
  The final Next.js comparison used a compatible retained baseline after
  two fresh control trials hit the budget limit. Each condition had one
  attempt per case. Other hosts and attached repositories remain untested.

## 1.2.1 — 2026-12-20

- Design now offers two or three options for an ops portal, dashboard or
  landing page. Compare layouts and themes with the same content, import
  brand tokens and inspect chart values in accessible tables.
- Export an editable HTML preview with design data, DTCG tokens, CSS,
  component candidates and state notes. Handoff checks bind the files to the
  selected screen and flag pending design work.
- Short brand scales retain usable layout sizes. Localized controls require
  labels, confirmation and undo notes follow their own actions, and funnel
  charts omit undefined conversion rates. The design review benchmark now
  checks strict rendering.
- **Upgrading from 1.2.0.** Previous selections report a stale library
  revision. Recreate the comparison from the original inputs, review the
  new previews and ask the user to confirm their choice again. Regenerate
  the selection, handoff files, hashes and dependent exports together.
  Keep the previous evidence for history. Never edit a revision or digest
  to bypass validation.

## 1.2.0 — 2026-12-18

- The Agentic Development Life Cycle (ADLC) connects each requested outcome
  to the work, tests, independent review and delivery evidence across 25 skills.
- For private drafts and other role-specific state, agents run a separate
  public API probe. Once the host declares that scope, completion automatically
  compares each observer's results against the expected views. Missing or
  contradictory evidence keeps delivery partial, including after UI repairs.
- Governed feature checks now record the checkout used for the test run and
  verify the cited test references. A conflicting run or a changed checkout
  blocks delivery until the evidence is refreshed. Ship and Git recheck
  the checkout when work changes hands.
- Windows CI exercises visibility, checkout and delivery checks on Node 24
  and 26.
- Eligible fixes and implementations in initialized projects now save up to
  three verified team notes within the task's file limits. The final response
  identifies each note, explains why and offers correction or undo. Ask to propose notes first or disable
  capture to change the project policy. Read-only work stays read-only.
- Memory lookup now crosses ticket IDs and recognizes accented search terms.
  Git requires exact current-task ownership and screens notes before staging.
- Changed or unknown memory evidence now carries a recheck label. Verified
  lessons can refresh proof without changing their meaning or scope.

## 1.1.8 — 2026-12-15

- Codex and Claude Code are the two hosts in scope for this release. The 25 public skills keep their existing permissions. Shorter descriptions leave room in both host catalogs.
- Cleanup returns JSON through Windows junctions and checks the physical Git root before inspecting worktrees. When ownership or use is unclear, it keeps the worktree and asks whether to leave it alone or recheck it read-only.
- On resume, Cleanup checks the GitLab merge request, head pipeline and target against the local checkout. A repeated observation reuses the assessment. Removal still needs separate authority and fresh evidence.
- UI work checks existing components and patterns before adding controls. Review connects each reuse decision to the affected states, viewports and running application.
- [Release checks and known limits](https://github.com/sdcorejs/sdcorejs-agent/issues/132) distinguish automated tests, Full E2E and live host observations. Other hosts are outside the live validation scope for 1.1.8.

## 1.1.7 — 2026-12-11

- Angular entity guides now describe each file's responsibilities and preserve existing route conventions. Guards authorize and load detail before routed detail/update entry. Services can share confirmed saves with retained lists, including across microfrontend boundaries where the host provides a shared scope.
- Angular drawer, form, portal and module examples follow the actual service, permission and Core UI version. A failed save preserves the draft. A failed transition after a successful save can retry against the persisted record.
- Independent design reviews distinguish observable frame defects, satisfied task criteria and interactions that still need a probe. A design export cannot serve as its own running-app evidence. Application routes inside documentation projects now require UI verification.
- Blind design review passed 9/18 fully supported cases with the released route and 4/18 with the previous guidance. All three arms passed 1/4 fresh confirmation cases. [Cases, evidence and measurement limits](https://github.com/sdcorejs/sdcorejs-agent/tree/7847c48d1eb9d89c332584aefb66a7811d388d6c/authoring/evals/design-review).
- Editable wizard previews preserve and display the current draft in both Review and Confirm. Browser regressions cover Back, clearing a value and text containing markup characters.

## 1.1.6 — 2026-12-11

- Product asks what outcome the user needs when a ticket reference is ambiguous. A summary, a source comparison and a task breakdown each have a distinct first step. The README reports routing scores from 288 live English and Vietnamese trials and links to the responses from all 18 summary cases. [Benchmark results](https://github.com/sdcorejs/sdcorejs-agent/blob/fc63cf00b5b72125fb2a54a2256caeede8903954/authoring/evals/product-routing/results/2026-12-10-final.json)

- A QC handoff can report a verified passing case and keep a failing case pending from the same test run. Final acceptance still requires passing evidence.

- Jira task previews flag ACs outside a confirmed assignment, including an explicitly empty assignment. A dependency that prevents work from starting stays visible alongside partial dependencies. Prerequisite tables display mention and issue-reference text literally.

- Test checks the requested assertion against the actual file before reporting an edit. Write-only requests leave test execution to the user.

- All 25 installed skills now identify the plugin publisher in their author metadata across Claude Code and Codex.

- Subtasks and QC handoffs show test prerequisites in the project language. An unfinished blocking preparation holds only its linked ACs. A checked-empty list is recorded separately from an unexamined ticket, and changed observations invalidate the approved update.

- Ticket delivery can prepare a signed QC handoff with environment, test steps, observations and proof for each AC. Fixture-only UI checks and honest failures stay pending. Proposed ACs stay outside totals, and final acceptance still requires current proof.

- Task drafts identify copied scope, missing source ACs and unspecific API or field work. Projects can opt into a work-first layout and readable Jira markers. Changing an existing marker needs a previewed update and matching readback.

- The shorter Product entry explains artifact context and ownership and labels the project-file examples by command. Jira intake, sizing, assignment and delivery remain discoverable.

- Test now asks for focus evidence on any newly written control. A browser fixture detects an unwanted inner ring and preserves the neighboring input. In six new GPT sessions, the complete state inventory remained absent from every handoff.

- Test distinguishes writing coverage, planning, UAT cases, running tests and diagnosing supplied output. Examples cover the ten actions, with evidence for the affected risk in the coverage guide.

- Design offers distinct routes for spacing fixes, exploration, full handoff and legacy migration. A rendered inspection and explicit user approval record what was actually seen and accepted.

- A single local unit run, supplied failure log or small code review opens only its relevant guidance. Test and Review still send complete, freshness-checked evidence to downstream consumers when a handoff is requested.

- Maintainers can run the startup-hook, tagged-archive and thumbnail-loader regression tests with Windows command paths and a supported Python launcher.

- Review exposes report creation separately from editing code in Claude Code. The report has one gate column and distinguishes the built-in Angular Core UI rubric from a project-defined rubric.

- Design keeps exploratory drafts in the conversation. It writes a handoff only when it can verify the approved Spec, Plan and their canonical paths.

## 1.1.5 — 2026-12-03

- When a control must be written from a single-state design, the UI guide asks for its interaction states and their sources in the handoff. It calls for a keyboard-focus capture in the running app so reviewers can check the ring around the whole control, including its icon.
- In a six-session trial of the initial guidance, two of three agents captured keyboard focus on their final implementation, up from zero of three on 1.1.4. All six fields passed the rendered-focus check. Every handoff omitted part of the state inventory, prompting the final clarification. [Trial method and results](https://github.com/sdcorejs/sdcorejs-agent/blob/b0d3747d7ba6f9a37c7c1bb054ee7a7801d9ac4f/authoring/evals/ui-self-review/search-control-results.json)

## 1.1.4 — 2026-12-02

- Compact Product drafts can be checked with `compact-preview -`. It verifies the observed owner, the four PRD sections and the independently agreed source references before showing a preview.

- Compact preview and save both require distinct, visible acceptance criterion IDs with positive numbers. When reopening an older PRD, Product checks the declared story and reads visible link labels when the story is given in prose.

- Product opens guidance for the requested output and carries confirmed project and source references across a handoff. Task drafts flag criteria that still need Spec acceptance, and child-ticket approval stays specific to the proposed operations.

- A tracker draft now identifies the missing write capability or atomic operation guard for the current connector. A submitted operation stays pending until independent readback verifies it.

- Task-breakdown opens the project-selection section directly in Claude Code and Codex. It asks the agent to confirm the project before requesting a PRD, sprint stories or existing task IDs. The Product guide now includes a read-only check for a proposed project file and explains how to correct an invalid YAML header.
- In the initial 1.1.4 routing pilot, three OpenAI models handled just the project in the first step on 15 of 18 runs across six task scenarios. [Release verification](https://github.com/sdcorejs/sdcorejs-agent/pull/100)

- Release tests use a smaller Git fixture for tagged install documentation and identify which checks require a checkout when maintainers run them from a source ZIP.

## 1.1.3 — 2026-12-02

- The shorter README and the Vietnamese and English documentation share installation commands and a first-session check. The docs now include a walkthrough, visual examples and source links for all 25 skills.

- The Claude plugin and GitHub marketplace now show the current stable release version. Maintainers see a preflight error if a source manifest would advertise a different stable version.
- Compact Product drafts start with one example and a read-only preview check. Product loads the save, expansion and artifact lifecycle instructions when a task reaches those operations.

## 1.1.2 — 2026-12-02

- Product checks ticket-derived acceptance criteria against the approved Spec for the same contract. Compact Seed checks that the visible PRD and ledger cover the same criteria. Conflicts that cite the decisions file can be read back after an append, and examples in that file stay out of the decision history.

- Jira task previews keep source references and decision links alongside blocking questions. Tracker verification checks application data inside Jira extensions, catches duplicate ticket mappings across task files, and respects the project's rich-text setting for new tickets. Existing unit-weight approvals still work when drafting again.

- File-backed Spec and Plan recovery reads indented Markdown context blocks and detects duplicate copies before execution. Examples nested inside lists stay outside the approval and Product evidence counts.

- User guides can be drafted directly in chat. The presentation CLI can render a procedure from inspected steps and verify the exact guide before delivery. It places a permanent consequence before its committing action and flags missing evidence or changed instructions. Jira previews keep the decision URL when a blocking flag uses a titled link.

- The installed Documentation, Spec, Plan, and Execute Plan skills now list SDCoreJS as their author.

- Opt in to evidence-based task layouts with `rendering.presentation: 1` and to delivery comments with `presentation: 1`. Task and delivery previews surface blockers, manual ACs and screen evidence with plain fallbacks. New requirement records, guides, technical docs and spec/plan drafts can use the same layout rules. `check presentation -` previews the blocks, and the context reader verifies the draft data wherever it appears. Approved snapshots keep their original bytes. Jira previews keep blocking questions and evidence links when tasks use standard Markdown tables and checklists.

- Compact Seed reads historical rows only after a visible Markdown paragraph boundary. Product Audit flags verified ticket delivery with missing Spec provenance or a provisional contract identity.

- Raw HTML examples cannot serve as the visible signed graph of a compact Product ledger. A separately visible valid graph can still close the same document.

- Compact expansion protects links in continued paragraphs and reference definitions. Compact closure requires a visible ledger graph in both supported v1 representations.

- Installed Product, Design and Review skills include the plugin publisher in their metadata for hosts and skill evaluators.

- A new unapproved draft can be saved with a stable provisional contract identity. Product Audit requires a real contract before claiming verified delivery.

- Reading a malformed Product ledger reports the affected traceability row or evidence reference so its owner can repair it.

- Task-breakdown respects per-person load limits when estimating relative capacity without velocity and explains which tasks remain unassigned.

- Product Audit now identifies supplied implementation, test and evidence references with missing or changed revisions on partially delivered rows.

- Grouped reports can select a v1 criterion stored as AC-1 with its canonical ID AC-001 and retain the hash of the original ledger.

- Seed and Task-breakdown accept stable repository IDs containing encoded spaces, including Azure DevOps project names.

- Splitting a compact PRD preserves resolvable links and flags ambiguous references before writing. Compact Seed verifies the graph and original hash from the ledger actually written.

- Claude Code plugin installs include a local changelog and a bug-report link. The mirror check and release build verify the same documentation shipped in the ZIP.

- Cross-repository Product reports group acceptance criteria by their verified source ledger, so modules can keep their local IDs and link several criteria from the same revision.

- Product can seed one confirmed low-risk story as a PRD and ledger. Design
  reads verified section anchors, and Product can expand to separate documents
  when the scope or consumer requires them.

- Task Breakdown uses the project's sizing weights through draft, proposal,
  tracker approval and later file reads. Existing v1 files without recorded
  weights keep their original unit-weight estimates.

- Task Breakdown shows the required stdin flags, rescans already masked credentials, and distinguishes missing child inventory and unverified drafts at the relevant gates.

- Product Intake and Refresh preserve requirement conflicts in the owning feature's decisions document. A later session can recover both sources, the effect and the recommendation from the original ticket snapshot and decision record.

- Product opens with one ledger template and points to the shared metadata and closure contract, reducing the instructions loaded for every mode.

- Product ledgers link to the owning PRD, stories, acceptance criteria, UAT and decisions. Full Seed checks all six writes. Update reports the files actually written and preserves historical ledger text.

- Task Breakdown binds tracker writes to the exact preview approved in the
  current session. Updates use the provider's version check. Creates reuse a
  stable key across retries and runs. A ticket mapping requires the provider
  acknowledgement and a matching read-back of the destination, fields and
  complete description.

- Product authors and reviewers can test a proposed criterion against an observable outcome, a boundary case and the selected project's accepted terminology.

- Task Breakdown checks drafts and proposals against the requirements and roles
  accepted at inventory. Each task needs concrete work and done criteria.
  Drafts can wait for availability, and proposals can retain an explicitly
  unassigned task with its reason.

- Task Breakdown verifies tracker read-back against the merge replayed from the
  approved ticket. A first text append accepts its own newline separator and
  detects edits to surrounding text, markers, task content and rich media.
  Text appends use the marker style approved for the operation.

- Product Audit checks each criterion against the current implementation, test and evidence revisions before reporting completion. Historical ledgers remain readable.

- Standalone projects can resolve their Product bundle and task workspace from the selected repository, including when an agent runs in a different repository.

- Product delivery reports a verified tracker sync only after the connector's
  versioned write matches the exact update observed on the target.

## 1.1.1 — 2026-12-01

- On new screens and substantial UI changes, the implementer checks the first
  runnable version with typical and plausible boundary data. It reopens the
  affected route and state after a repair and reports any outstanding visual
  check at delivery. Hosts can drive this flow with `sdcorejs-agent review-ui`
  and check completion against current evidence with `sdcorejs-agent verify-ui`.
- In Angular projects using Core UI, the implementer traces controls and services
  to the installed declarations. The guide covers visible fields and formatting
  when reusing or replacing a renderer, including zero, false and missing values.
- Delivery checks now retain a failing browser observation when another capture
  passes on the same revision, fixture and screen state.
- The matched native OpenAI benchmark compared two development previews. Both
  passed strict final acceptance on 8 of 9 tasks. Explicit final browser observations rose
  from 5 to 8 of 9. The Luna picker still omitted quantity and availability.
  [Benchmark results and scope](https://github.com/sdcorejs/sdcorejs-agent/blob/419efeaae4ccae008c060a191c8727ca5e756ea2/authoring/evals/ui-self-review/ui-field-transfer-results.md)
- GitHub Release downloads now include every file listed in `SHA256SUMS`.

## 1.1.0 — 2026-11-25

- Simplify guides ordinary coding before the first production edit. Trace callers,
  reuse compatible behavior at its existing owner, and preserve and rerun existing
  tests. Scoped refactors bind verification to the edited files and to the
  assertions or caller probes that actually ran.
- Install all 25 skills for OpenCode at project or user scope with the npm CLI.
  The installer registers the before-code instructions alongside existing project
  rules and records its own files for removal.
- Cleanup reports workspace and project storage by age, contents and scan
  coverage. Consumers can approve an exact batch, retain changed or protected
  items, and reconcile the results with measured free space.
- Approved UI handoffs now carry layout and interaction checks through design,
  Angular implementation, visual verification and delivery evidence.

## 1.0.0 — 2026-11-17

- Publish the npm skill assets as the public package `sdcorejs-agent`.
  Add an explicit Codex and Claude Code native installer with dry-run and removal.
  Derive npm and OpenAI/Claude artifact versions from bare SemVer Git tags:
  `1.0.0` builds version `1.0.0`; prereleases use npm's `next` channel. Require
  clean tagged commits on main and full CI before OIDC publication, with
  isolated archives, source hashes and checksums. Keep the authoring workspace
  private and OpenAI directory submission subject to its separate review.

- Block ticket snapshot/delivery closure when a required dependency is excluded,
  preserving local-only privacy instead of silently allowing an incomplete push.
  Normalize Windows relative targets for nested instruction discovery, and accept
  hash-bound session delegation in decision-coverage validation without claiming
  document review. Align active adoption/release guides with the 25-skill pack
  and update the showcase site's Astro dependency to 7.4.12 security fixes,
  with its Node.js minimum and CI runtime aligned at 22.23.4.

- Add a sourced visual library with 12 pattern families, six optional themes and
  six paired examples. Design/Brainstorming turn accepted preview requests into
  editable HTML through shared static/live rendering, responsive/state controls
  and local interactions. Schema-v2 choices bind to current screen/library hashes;
  v1 remains supported. Design handoff validates selection evidence while preserving
  ownership, approval and installed-Core compatibility checks.

- Record public SDCoreJS pack adoption and official missing-skill installation
  guidance in the approved AGENTS managed block. Existing-project onboarding
  exposes same-scope, hash-bound CLAUDE-to-AGENTS consolidation proposals while
  preserving human rules, Claude-specific settings and separate write/install
  authority. Read-only discovery never migrates instruction files.
- Show per-source guidance for unreadable task-breakdown sources: the read-only
  check CLI gains `check sources -`, which groups unreadable links by domain and
  kind id, redacts secret-shaped values, and returns a fixed connector, export or
  paste guidance table that G1 and G8 print verbatim. The CLI also answers
  `--help`, `-h` and `help` with the synopsis, stdin and purpose of every
  command, and an unknown command now points to `--help`.
- Fix `_refs/` resolution in the generated `plugin/` and `.claude/` skill
  mirrors: references are written as `../../_refs/...` relative to each
  `SKILL.md`, with a path-resolution line in the adapter header, and the
  session-start hook injects the bootstrap with absolute reference paths. Source
  skills, the codex mirror and `AGENTS.md` outputs are unchanged.
- Add the `task-breakdown` mode to `sdcorejs-product`: distill PRDs and user
  stories from any board, sprint, key list, link, export, or pasted source into
  role tasks with a fixed twelve-section format, Fibonacci rubric sizing,
  capacity-based assignee suggestions (25/50/75/100 % availability, balanced by
  total points), and per-task confidence when code cannot be read. Project
  context lives in the new `project_workspaces` root (`.sdcorejs/projects/<slug>/`)
  with shared `project-config` and `task-breakdown` artifact kinds. Add neutral
  `source.read` and `tracker.write` capability actions resolved only from
  host-observed connectors, with copy-paste fallback; tracker writes need an
  approved write plan of the same run, drift checks, owned-region updates, and
  read-back. Pure helpers live in `_refs/product/task-breakdown/`. The flow runs
  as mandatory gates G0..G8 with a stop point and cited evidence each, checked by
  the read-only CLI `_refs/product/task-breakdown/check.mjs`: a menu choice is
  never write-plan approval, whole-description overwrites are refused, rich
  tracker documents merge by marker nodes and keep media, and without the CLI
  tracker writes fall back to copy-paste. The pack keeps 23 public skills.
- Upgrade `sdcorejs-design` for focused improvements and existing-UI reuse, with
  shared UI/UX topic references for design, Angular, Next.js and read-only review.
  Preserve the 23 public skills, Core UI aliases, semantic artifact owners and
  existing baseline/feature decision paths. Add transparent offline no-match
  retrieval, scoped findings and deterministic authoring evidence.
- Add exact-version Core UI documentation lookup that rejects unresolved ranges
  and conflicting versions; consolidate accessibility criteria and separate
  project ergonomics from standards-based requirements.
- Resolve hoisted Core UI installations from the application context, select
  aliases from its manifest, and reject ambiguous identity. Route native mobile
  navigation to the existing mobile guidance; cover each review finding with
  regression fixtures.
- Refresh the site's Astro dependency group within the existing manifest range
  to resolve audit findings; no root dependency or manifest range changes.

- Make the Visual Companion live runtime reachable from the workflow. Add
  `_refs/sdlc/visual-companion/cli.mjs` with a machine-readable JSON contract,
  stable result/error codes, non-zero failure exits, and deterministic session
  path resolution, plus a shell-free cross-platform browser launcher.
- Give visual and non-visual decisions separate priority ladders so a spatial
  question is no longer shadowed by a native structured choice, and keep every
  approval on a non-visual surface.
- Add the `visual.session.start`, `visual.session.publish`,
  `visual.session.read`, and `visual.session.stop` semantic actions and the
  `live_visual_companion`, `visual_event_bridge`, `persistent_local_process`,
  and `browser_auto_open` capabilities across the capability contract, the four
  adapters, and the five generated harness manifests.
- Gate a live session on explicit consent through
  `local_runtime_writes_allowed_after_consent`, with browser auto-open as a
  second, separate consent. Capability alone is never permission.
- Classify `.sdcorejs/tmp/**`, including every Visual Companion session
  directory, as `local_only` by explicit rule rather than by an incidental
  ignore pattern.
- Migrate the static visual composer onto the single screen model in
  `_refs/sdlc/visual-companion/screen.mjs`, removing the duplicated schema and
  message bundle and raising option cardinality from 2-3 to 2-4 with optional
  renderable previews.
- Rewrite the brainstorming visual section and `_refs/sdlc/visual-companion.md`
  as an executable session contract and remove the two now-false prohibitions
  against a local server and event bridge.
- Add `npm run test:e2e:visual-companion` covering protocol, screen model,
  rendering, RFC 6455 framing, server security, event lifecycle, the command
  line, and process lifecycle.
- Resolve `bash -n` from an explicit override, `SHELL`, the well-known paths,
  and finally `PATH`, so `check:executable-references` also runs against a
  user-scoped Git installation.

## 0.8.0

- Add `sdcorejs-architecture` as the twenty-second public skill and a
  conditional approval gate for cross-repository, public-contract, security,
  data-ownership, and other architecture-significant changes. Small cohesive
  work keeps a concrete not-applicable bypass instead of paying a universal gate.
- Add executable architecture applicability, ownership, immutable
  spec-to-architecture-to-plan lineage, module-owner, and conformance contracts.
- Add canonical `A-*`, `D-*`, `R-*`, `AC-*`, and `INV-*` decision coverage plus
  a fail-closed goal-backward plan checker for task/path/evidence omissions.
- Add the shared validation map: planning owns the map, test emits its exact
  projection and current evidence IDs, and ship rejects unrelated, stale,
  deferred, or incomplete proof. Decision boundaries are bound to a verified
  approved-artifact body/hash so row-and-authority co-mutation fails closed.
- Add delivery convergence across approved intent, artifacts, executed
  task/path/symbol trace, validation, review conformance, ledgers, toolchain,
  source/module revisions, and artifact closure. Branch-ready and Git reject a
  missing, blocked, deferred, stale, vacuous, unreceipted, or source/plan-
  mismatched compact result; Git derives identity from repository topology and
  approved plans.
- Extend `sdcorejs-repair-loop` with external-review feedback verification,
  classification, evidence-backed pushback, migration protection, explicit
  tier-specific approval artifacts, intersected scopes, hash-bound change and
  evidence manifests, test-integrity comparison, and exact reverification.
- Add internal-only `sdcorejs-skill-authoring` under `authoring/**`, with a
  deterministic pressure harness, public-surface ceiling checks, honest
  telemetry, linked RED/GREEN/REFACTOR records, recursive distribution/provider
  scans, and a structured live matrix that remains `NOT RUN` without explicit
  authorization. It is not distributed or listed as a public skill.
- Keep conventions as an `sdcorejs-explore` action lifecycle rather than a new
  public skill; observed conventions remain advisory until separately accepted.
- Synchronize active repository, plugin, site, and inventory metadata at
  `0.8.0` and 22 public skills. Historical release evidence retains its
  historical counts.
- No tag, GitHub Release, npm publication, push, or pull request has occurred
  for `0.8.0`; the root workspace remains private and validation-only.

## 0.7.0

- **Breaking:** make track/profile, artifact identity, approval hash,
  repository ownership, and evidence identity executable shared contracts
  across all 21 skills.
- Add deterministic approved-artifact creation/verification with canonical
  SHA-256 hashing, protected metadata, mutation rejection, and cross-repository
  parent references.
- Make portal/module ownership semantic and repository-local across planning,
  execution, documentation, design handoff, testing, review, repair, simplify,
  Git closure, and ship readiness.
- Replace generated NestJS deny-all production authentication with tested
  OIDC/JWKS signature verification and adversarial token coverage.
- Validate executable/copy-ready Angular and Next.js references by language,
  and add generated Angular, NestJS, and Next.js production golden projects.
- Make Angular technical prototypes and admin/auth/account/role/permission
  surfaces explicit opt-ins; make Next.js i18n/contact/advanced SEO profile
  features approval-dependent.
- Add repository-local Git closure for concurrent worktrees, nested
  repositories, submodules, approved gitlinks, stale evidence, secrets, and
  durable `.sdcorejs/**` artifacts without singleton session state.
- Add a release-readiness evaluator that separates ship, commit, push, PR,
  release, and actual publication states and rejects stale/incomplete evidence.
- Synchronize repository/plugin/site metadata at `0.7.0`; no tag, publication,
  push, pull request, or GitHub Release is created by this change.
- Keep the root Node workspace private and validation-only; npm publication,
  `npx`, and the removed standalone entrypoint remain retired.
- Add provider-neutral semantic actions, tri-state adapter capabilities, hashed
  generated harness manifests, and native-interaction fallbacks for Codex,
  Claude Code, Cursor, and GitHub Copilot.
- Make direct Q&A and bounded fast-fix operational while retaining the full
  approval/verification/finish workflow for ambiguous or high-risk work.
- Auto-select sequential execution when there is no real parallel choice.
- Add role/model-tier delegation policy, bounded runtime task briefs/review
  packages, original-owner repair rounds, and deterministic fan-in rules.
- Add behavioral sentinel simulations and summary entrypoint
  deletion/rename mutation coverage.
- Add a closed-schema, escaped, accessible static visual composer with
  keyboard/copy interaction, restrictive CSP, and full Markdown fallback; a
  local server/event bridge remains out of scope, and the orphaned raw-HTML
  visual fragments are retired.
- Reduce repeated orchestration context through a just-in-time runtime protocol
  router while preserving artifact lifecycle and verification contracts.
- Add the Communication Economy Policy with `compact`, `standard`, and
  automatically escalated `detailed` projections while retaining complete
  professional prose and exact commands, paths, identifiers, hashes, errors,
  numbers, and verification evidence.
- Separate authoritative runtime context, user projection, and portable
  handoff; add provider-neutral `context.pass` and tri-state
  `runtime_context_channel` contracts with fail-closed consumer field coverage.
- Make progress event-driven, remove duplicated final progress summaries, and
  replace recency-based spec-style loading with deterministic relationship-based
  artifact selection.
- Add deterministic Communication Economy Policy scenarios and context-budget
  reporting bound to baseline schema surfaces; audit rendered semantic coverage,
  typed test/parallel handoffs, nested-body rejection, and numbered approval
  choices. The default report keeps unavailable telemetry explicit, while an
  opt-in report validates sanitized Codex/Claude live A/B evidence without
  invoking a provider. Token metrics remain evidence rather than a marketing
  claim.
- Reject artifact, diff, durable-context, and log bodies disguised inside
  portable string fields or user projections, and count both supported native
  context transfers and portable fallbacks in deterministic communication
  totals.
- Add Documentation Layout v2 with one directory per document, unit-local
  assets, canonical-first transitional discovery, conflict-aware idempotent
  migration, exact aggregate discovery/link rewriting, safe Pandoc argument
  plans, UI-evidence containment, lifecycle closure, and conditional
  single-pass aggregate rebuilds.

## 0.6.0

- **Breaking:** permanently remove the standalone skills
  `sdcorejs-auth`, `sdcorejs-dockerize`, `sdcorejs-run-guide`, and
  `sdcorejs-solution-builder` from canonical sources and every generated
  distribution.
- Recenter dispatch, documentation, and examples on developers and technical
  teams using the core engineering lifecycle and direct technical-track
  executors.
- Keep shared Angular/NestJS authentication, authorization, security, and
  container-test contracts while removing the obsolete standalone packaging
  templates.
- Update routing fixtures, catalogs, mirrors, validation expectations, and
  version metadata for the 21-skill public surface.

- Add `sdcorejs-simplify` as a first-class workflow utility for bounded
  current-diff or explicit executable-source analysis/refinement with preserved
  behavior, protected strings/prompts/config/contracts, green baseline and
  post-change verification, runtime-only `simplify_context`, and no Git or
  dependency mutation.
- Add visible opt-in simplification to the four-step finish gate between the
  test baseline and review, rerun affected focused tests after writes, and pass
  freshness evidence through test, review, repair, debug, ship, and Git owners.
- Add narrow deterministic routing, localized input fixtures, mutation guards,
  synchronized mirrors, and public catalog/adoption guidance.
- Add the first-class `sdcorejs-ai-agent` track with two independent lifecycle
  engines, twelve business capability profiles, application-owned trust/tool/
  approval/state/evidence/tracing/usage contracts, offline validation, golden
  and adversarial fixtures, and no bundled provider runtime or dependency.
- Route confirmed AI-agent architecture through the approved spec/plan flow
  while returning under-specified agent ideas to brainstorming and preserving
  test, review, debug, documentation, ship, and Git ownership.
- Publish the AI-agent boundary across entrypoints, adoption guidance, the
  public skill catalog, deterministic repository checks, and generated mirrors;
  report live provider verification separately from offline evidence.
- Complete the governed frontend architecture contract from planning through
  execution and review, including project-convention discovery, explicit
  component/state/service/provider/public-API decisions, and design handoff.
- Treat Angular list/detail pages as routed minimum boundaries rather than a
  fixed two-component model; support responsibility-derived feature-local
  components, conditional collaborators and `base-select`, private feature
  exports, and justified shared/Core UI reuse while preserving cohesive simple
  screens.
- Preserve feature-local one-off interactive Next.js components and minimal
  Client Component islands, remove the remaining fixed list/detail wording,
  strengthen scoped negative/positive mutation regressions, and add honest
  cross-tool live-agent validation scenarios.

## 0.5.1

- Add generated mirror ownership policy and pull request validation checklist.
- Add a 5-minute adoption path and release evidence status to clarify first-run
  expectations.
- Add release metadata guidance for positioning the project as a portable SDLC
  skill pack rather than a standalone runtime coding agent.
- Keep live `.sdcorejs/tasks/current-session.md` checkpoints out of committed
  source history.
- Require release validation evidence for Claude Code, Codex, Cursor, and
  GitHub Copilot before claiming full live-agent coverage.
- Add hidden/control/bidi Unicode scanner and wire it into npm scripts, CI,
  Full E2E, lefthook, and regression tests.
- Fix Full E2E Windows command execution by running `.cmd`/`.bat` shims through
  a shell while preserving direct execution for real binaries.
- Document validation tiers, including the boundary between deterministic tests,
  Full E2E, and real-agent transcript evidence.
- Add adoption guidance, compatibility evidence expectations, fast-fix rules,
  a worked example, troubleshooting, real-agent validation template, and release
  process checklist.
- Expand security guidance with trust boundaries and safe mode policy.
- Align package metadata and lockfile on npm as the canonical package manager.
- Add CI for skill validation, E2E tests, and Windows PowerShell sync checks.
- Add scheduled/manual full golden target-app E2E coverage.
- Harden skill sync validation for frontmatter shape, duplicate names,
  unsupported metadata, exact `_refs` references, and stale mirrors.
- Remove global response-style injection from generated Claude/plugin mirrors.
- Clarify English-only source policy and localization fixture carve-out.
- Add security guidance for prompt injection, secret handling, command
  execution, generated mirrors, and sandboxing expectations.

## 0.5.0

- Current public skill-pack baseline for Angular, NestJS, Next.js, product,
  design, test, documentation, review, repair, ship, git, Docker/auth/run-guide,
  and solution-builder workflows.
