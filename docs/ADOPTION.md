# Adoption Guide

Use this guide when deciding whether to install or enforce `sdcorejs-agent` in a
team repository.

## When To Use This

This pack fits teams that want governed AI-assisted development with explicit
requirements, spec, plan, execution, verification, review, and release gates.
It is strongest when the target project uses one of the supported tracks:

- Angular portals using `@sdcorejs/angular`.
- NestJS + Postgres backends.
- Next.js public sites.
- Governed AI-agent application contracts/integration with one approved engine
  profile and one approved business capability profile.
- Product, design, and test-track evidence.
- Generic plans where a strict approval and verification harness is useful.

## When Not To Use This

Do not use the full workflow when:

- The task is pure Q&A with no file edits.
- The target repo is untrusted and has not been sandboxed.
- A team wants casual autocomplete-style suggestions instead of governed SDLC.
- The requested work is production SDLC expansion that has not been explicitly
  approved, such as CI/CD rollout, IaC, observability, SRE, compliance, incident
  response, or release governance.
- A target stack has stronger local project rules that conflict with this pack.

For unsupported stacks, use the generic harness only after the scope and
verification commands are explicit.

Do not adopt the AI-agent track as a turnkey hosted runtime. It ships
provider-portable contracts, two lifecycle profiles, twelve independent
capability profiles, an offline validator, deterministic fixtures, and SDLC
gates. The consuming application owns dependencies, credentials, runtime
deployment, trusted identity/tenant context, tools, data/state, and any
separately authorized live compatibility or behavioral verification.

## Behavior-Preserving Simplification

Use `sdcorejs-simplify` as a workflow utility, not a track, when the request
names recently changed executable source or an explicit file/function/path and
requires clarity or maintainability without behavior changes.

- `analyze-current-diff` and `analyze-explicit-scope` are read-only.
- `apply-current-diff` and `apply-explicit-scope` require a current green
  focused baseline and rerun the same commands afterward.
- Broad repository/architecture/public-contract refactors return to the normal
  brainstorming -> spec -> plan flow.
- Bugs, review findings, tests, documentation/prompts, performance, and
  dependency work retain their dedicated owners.
- Documentation, prompts, configuration, protected strings, tests/fixtures/
  snapshots, public contracts, dependencies, and framework or AI-agent
  contracts are excluded from direct simplification.
- The finish gate presents simplification as an opt-in choice after the test
  baseline; it never runs silently.

Focused tests provide coverage evidence, not proof that arbitrary
transformations are semantically identical. Record limited or unavailable
behavior verification explicitly.

## Fast-Fix Path

The fast-fix path exists for low-risk, one-topic changes. It reduces ceremony
without removing evidence discipline.

Allowed when all are true:

- The user explicitly asks for a small direct fix.
- The behavior and acceptance criteria are already explicit.
- The change is narrow, low risk, and has bounded owned paths.
- No new architecture, workflow, skill, or production SDLC surface is created.
- The agent can run targeted verification before reporting the result.

Required steps:

1. Run the project-context preflight if prior decisions may matter.
2. State the narrow task and the verification command.
3. Make the smallest scoped edit.
4. Run targeted verification and disclose any skipped broader checks.
5. Escalate to the full brainstorming -> spec -> plan flow if scope grows.

Fast-fix is not a bypass for security, destructive commands, hidden Unicode
hygiene, mojibake, or verification-before-done.

Pure Q&A does not enter fast-fix or the full SDLC: answer it directly. Security,
architecture, concurrency, flaky/root-cause, public-contract, ambiguous, or
cross-cutting work always uses the governed workflow. If a fast-fix discovers
one of those conditions, stop and escalate.

For approved plans, runtime attestation separates delegation from concurrency.
At least two safe independent units plus observed concurrency can use parallel
fresh workers; delegation without concurrency uses sequential fresh workers;
unavailable delegation falls back to parent execution. Ask for a mode only when
the approved `execution_policy` and observed capabilities leave a real choice.

## Governed Contract Layers

The public pack contains 25 skills. `sdcorejs-architecture` is conditional:
use it for cross-repository ownership, public-contract, security/data-boundary,
or similarly architecture-significant scope. A simple cohesive change bypasses
the gate only with a concrete not-applicable reason.

Stable assumption/decision/requirement/acceptance/invariant IDs flow through
the approved artifacts. The plan-owned validation map selects the smallest
proving layer and exact evidence class; tests append real current runs and
cases. Verify-before-done evaluates convergence from approved intent through
executed task/path/symbol trace, test/review evidence, architecture/convention
conformance, ledgers, source/module identity, and artifact closure. Branch-ready
and Git verify its receipt and reject stale, vacuous, unreceipted, or
approved-change/mode-mismatched results. Decision-boundary authority likewise
matches a verified approved-artifact body/hash.

Conventions are observed, accepted, and persisted through explicit
`sdcorejs-explore` actions; there is no public conventions skill, and an
observed pattern is not a blocker or repair authority. External review feedback
stays inside repair-loop, where it is technically verified and classified
before a write. Evidence is revision/path/hash-bound; writes need typed tier
approval, intersected scopes, pre/post manifests, and test-integrity proof.
Unclear/conflicting or incorrect feedback may produce a decision request or
evidence-backed pushback instead of an edit.

`authoring/skills/sdcorejs-skill-authoring` is an internal authoring-repository
capability and must not be copied into an adopter's skill installation. The
public ceiling remains 25. Its inventory/routing evidence is repository-derived,
and linked RED/GREEN/REFACTOR records preserve behavior-contract hashes.
Repository deterministic tests, prepared Full E2E,
and separately authorized live-agent sessions are distinct evidence layers;
`NOT RUN` never means pass.

## Communication Economy Policy

The Communication Economy Policy improves visible-output and portable-handoff
efficiency by selecting only related context, keeping runtime state separate
from user-facing prose, and avoiding repeated summaries. Existing measurements
do not prove broad token or cost reduction. `compact` is the default for direct
answers, routine progress, successful fast-fix, verification, and handoff. It
still uses complete professional sentences. Use `standard` for normal
explanations, trade-offs, review findings, or partially skipped verification.

The resolver automatically selects `detailed` for spec or plan approval,
security warnings, destructive actions, ambiguous or high-impact decisions,
order-sensitive instructions, migrations or public-contract decisions,
verification failure, conflicting evidence, and unresolved blockers. These
clarity rules override a request for shorter output when consequence or approval
scope would otherwise become unclear.

Adopters can ask for `compact`, `standard`, `detailed`, or `full context`.
`full context` is an explicit diagnostic projection; it does not change the
authoritative state or workflow result. The profiles change explanation depth,
not decision, status, evidence, or acceptance outcome.

Do not force compact style onto approved specs, approved plans, architecture
documents, user guides, PR descriptions, release notes, security documents,
durable handoffs, test plans, or traceability artifacts. Those artifacts keep
their canonical templates and complete prose.

## Documentation Layout v2

SDCoreJS writes each project document as a documentation unit:

```text
.sdcorejs/documentation/user-guides/<module>/<module>.md
.sdcorejs/documentation/user-guides/<module>/images/<screen>.png
.sdcorejs/documentation/requirements/<TASKID>/<TASKID>.md
.sdcorejs/documentation/technical-docs/<doc-key>/<doc-key>.md
```

Existing flat entries remain readable during the transition. An update probes
the canonical exact path first and the legacy flat path second; it never creates
a duplicate merely because the legacy entry exists. Migration is an explicit
public-contract decision with a complete collision, ownership, containment,
reference-rewrite, and hash preflight. Authorization is scoped to exact
documentation units; approving one guide never migrates unrelated legacy
requirements or technical documents. Conflicting copies and orphan assets are
reported instead of guessed or overwritten.

All provider surfaces consume the same generated canonical contract. Layout v2
does not add an adapter capability or change `context.pass`; unsupported or
unknown runtime-context channels still carry bounded paths, hashes, lifecycle
state, blockers, and the exact consumer through the portable fallback.

For a portal with separate module repositories, module docs stay editable only
in their semantic owner repositories. The portal may keep portal/integration
docs and a generated aggregate that links revision-pinned module sources or
consumes versioned exports with repository/revision/hash provenance. Missing or
unwritable module owners block the write; portal fallback is forbidden.

Repository/project summaries, code maps, trace flow, environment setup, and
recovery context belong to `sdcorejs-explore`, not
`sdcorejs-documentation`. Use documentation only to summarize an explicitly
named existing document.

## Reader-facing documents and Jira updates

Enable task presentation per project in the frontmatter of `.sdcorejs/projects/<slug>/task-breakdown.config.md`. This example is for a Jira Cloud instance where native panels, disclosures and checklists have been verified.

```yaml
rendering:
  format: rich-json
  checkbox_supported: true
  marker_style: text
  presentation: 1
  callouts: true
  collapsible: true
  diagrams: false
  thresholds:
    compact_points: 2
```

Omit `presentation` to use the existing task format. Omitted capability flags default to false. For GitHub Markdown, enable callouts, disclosures and diagrams when supported. For Jira Cloud ADF, use native panel, expand and task-list support and an open table or list for diagrams. Explicitly approve `ignore_attrs: ["localId"]` only for an instance that regenerates those IDs. Confirm callouts for the team's GitLab or VS Code version and check Mermaid support in the installed preview. Verify Jira Server/Data Center wiki, Confluence macros and PDF/DOCX rendering on the actual destination. An unsupported capability uses the block's plain fallback.

Use the current scope's data and write-plan blocks as input to `check tasks - --slug <slug> --scope <scope> --root <target-root>`. Review its `result.document`, write the exact bytes, then run `check tasks <tasks-file> --root <target-root>`. The first opt-in run proposes updates for every mapped ticket in the selected scope through the normal G7 write-plan preview. Review the exact operations, authorize the plan, check for drift and read back the result. To roll back, remove `rendering.presentation`, run `check tasks -` on the same data and plans, then review the regenerated legacy document and any new tracker preview.

Delivery comments have a separate opt-in on `createTicketUpdatePlan`. Pass `presentation: 1`, optional `language: 'en' | 'vi'` and the capabilities supported by the comment surface. The marker moves to the last line. Preview and authorize the resulting payload hash for that particular comment. Older plans and receipts retain their recorded payloads.

For agent-written requirement records, user guides, technical docs and spec/plan drafts, request presentation v1 in the project instructions or for the current output. For example, “Use presentation v1 for new guides and draft plans. Use open sections for our PDF export.” Only authorized draft or managed content updates adopt the layout. On approval, the helper preserves the reviewed content and layout, converting line endings to LF and Unicode to NFC. Existing approved snapshots retain their original bytes and approval hash. The selectors, full CLI invocation and fallback table are in `_refs/shared/output-presentation.md`.


## Portable Interaction And Delegation

Canonical skills request semantic actions rather than vendor tool names.
`_refs/harness/capability-contract.json` declares each adapter capability as
`supported`, `unsupported`, or `unknown`; unknown uses the portable fallback.

Choice priority is supported native structured interaction, a typed visual
surface for visual decisions, the static visual composer when only HTML is
available, then numbered Markdown. The written main-conversation response is
authoritative, and visual selection never approves implementation.

The provider-neutral `context.pass` action uses the tri-state
`runtime_context_channel` capability. A `supported` host may pass full typed
authoritative runtime context without echoing it to the user. `unsupported` and
`unknown` use a portable handoff with consumer-required fields, IDs, paths,
hashes, freshness, evidence references, artifact closure, blockers, and the
exact next consumer/action. Missing authoritative fields fail closed; model
conversation memory alone is not evidence of a supported channel. Field shape,
approved artifact identity, independent test status/evidence, parallel
ownership/fan-in state, and nested artifact-body exclusion are validated before
the fallback can be emitted.

Delegation uses the roles `explorer`, `test_writer`, `docs_writer`, `reviewer`,
and `implementation_worker` plus semantic tiers `fast`, `balanced`, and `deep`.
Fast workers may handle only bounded docs or confirmed test scaffolding with an
already-selected layer and disjoint owned paths. They do not decide behavior.
Security, architecture, concurrency, flaky/root-cause, integration, and
public-contract work stays balanced/deep. If model override is unavailable,
workers inherit the parent model.

## Compatibility Matrix

Record exact tool versions in release notes when validating an adopted release.
This matrix tracks supported surfaces and the evidence expected for each.

| Tool surface | Reads from | Repository validation | Release evidence to capture |
|---|---|---|---|
| Claude Code plugin | `plugin/skills/**`, `plugin/_refs/**`, `plugin/sdcorejs-harness.json` | `npm run check:skills` verifies generated mirrors, derived tool allowlists, capabilities, and hashes. | Plugin dispatch plus native-choice/Markdown fallback evidence. |
| Claude Code direct repo | `CLAUDE.md`, `.claude/skills/**`, `.claude/_refs/**`, `.claude/sdcorejs-harness.json` | Mirror sync plus entrypoint and behavioral sentinel tests. | Direct session showing entry-gate, approval, and fallback behavior. |
| Codex attached/native | `AGENTS.md`, `codex/skills/**`, `codex/sdcorejs-harness.json` | Entrypoint, mirror, and behavioral sentinel tests. | Codex session transcript with model/harness/source commit recorded. |
| Cursor | `AGENTS.md`, `.cursor/rules/sdcorejs-agent.mdc`, `.cursor/sdcorejs-harness.json` | Generated rule/manifest drift checks and entrypoint tests. | Cursor session showing Markdown fallback and governed execution. |
| GitHub Copilot | `.github/copilot-instructions.md`, `.github/chatmodes/sdcorejs.chatmode.md`, `.github/sdcorejs-harness.json` | Manifest and entrypoint/behavioral checks. | Copilot transcript for direct Q&A, fast-fix, and one governed task. |
| Shared Documentation Layout v2 | Canonical `_refs/shared/documentation-layout.*` through each generated ref mirror | `npm run test:e2e:documentation-layout` plus `npm run check:skills`; no provider capability or action changes. | One canonical nested write and, when legacy data exists, the authorized migration/conflict result with path/hash evidence. |

## Toolchain Boundary

Root repository tooling requires Node.js
`^22.22.3 || ^24.15.0 || >=26.0.0`. The Node.js `18.20.8` compatibility exception is limited to the standalone Visual Companion built-ins-only tests. Run those two files directly
without `npm ci` or a root dependency install:

```bash
node --test test/e2e/visual-companion-runtime.test.mjs test/e2e/static-visual-composer.test.mjs
```

This exception does not extend the supported root toolchain.

## Adoption Checklist

- Use Node.js `^22.22.3 || ^24.15.0 || >=26.0.0` for root repository tooling
  and Node.js `>=22.23.4` for the Astro showcase under `site/`.
- Choose install mode: plugin, direct repo, submodule, or copied native skills.
- Confirm the installed public inventory has 25 skills and excludes the
  internal authoring capability.
- Run `npm ci`, `npm run check:text-hygiene`, `npm run check:skills`, and
  `npm run test:e2e` at the source commit.
- Read `SECURITY.md` and decide whether the team needs safe mode.
- Link `docs/TROUBLESHOOTING.md` from team onboarding docs.
- Pin a Git tag or GitHub release instead of a floating branch.
- Capture real-agent transcript evidence for every tool surface claimed by the
  release. For full coverage, validate Claude Code, Codex, Cursor, and GitHub
  Copilot.
- For AI-agent adoption, confirm provider storage defaults off, generic raw
  tools are absent, mutation approval/state/evidence/tracing/limits are
  application-owned, and offline results are not presented as live evidence.
- For simplification adoption, confirm the current-diff/explicit-scope boundary,
  protected content, green baseline, post-change evidence, and
  `simplify_context` freshness are enforced.
