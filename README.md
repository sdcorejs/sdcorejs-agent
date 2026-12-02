<p align="center">
  <img src="site/public/logo-text.png" width="300" alt="SDCoreJS">
</p>

<h1 align="center">SDCoreJS Agent</h1>

<p align="center">
  A portable skill pack for taking AI-assisted work from a clear brief to verified changes.
</p>

<p align="center">
  <a href="#5-minute-adoption">Get started</a> ·
  <a href="#choose-your-starting-point">Try a workflow</a> ·
  <a href="#design-before-implementation">See design previews</a> ·
  <a href="docs/ADOPTION.md">Adoption guide</a>
</p>

[![CI](https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/ci.yml)
[![Full E2E](https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/full-e2e.yml/badge.svg)](https://github.com/sdcorejs/sdcorejs-agent/actions/workflows/full-e2e.yml)
[MIT license](LICENSE)

**25 skills for Claude Code, Codex, Cursor and GitHub Copilot.** Clarify
requirements, compare designs, implement through the right technical track,
and review the evidence before shipping. Small fixes stay small; substantial
changes carry their decisions and verification through the workflow.

The pack consists of Markdown skills, shared references and local helpers.
Your coding agent provides the model and tools. Available capabilities vary by
host; the pack keeps explicit fallbacks and reports verification limits.

## What you can do

| Start with | Get to |
|---|---|
| An unfamiliar repository | Scoped instruction discovery, project context and a proposed setup that preserves existing rules. |
| A feature brief or tracked ticket | Requirements, acceptance criteria, design decisions and an approved implementation plan. |
| A UI decision | Editable HTML alternatives for business screens or websites, using the project's existing components and tokens. |
| An approved plan | Angular, NestJS, Next.js or AI-agent implementation; Product, Design and Test work; a generic fallback for other stacks. |
| A diff or failing behavior | Focused diagnosis, evidence-backed review and explicitly authorized repairs. |
| A delivery candidate | Test evidence, documentation, artifact checks and a clear merge/release readiness verdict. |

`sdcorejs-content` also supports personal and product editorial work. Drafting
content does not authorize posting, scheduling or messaging.

## 5-Minute Adoption

Choose one installation path, restart the agent, then try the read-only smoke
prompt below. Install the public pack; the authoring tools are for maintainers.

### Claude Code Plugin

Run in Claude Code:

```text
/plugin marketplace add sdcorejs/sdcorejs-agent
/plugin install sdcorejs-agent@sdcorejs
```

The plugin contains its generated skills, shared references and session hook.
For an exact release, download its Claude ZIP from [GitHub Releases](https://github.com/sdcorejs/sdcorejs-agent/releases). The original Git source tag `1.1.2` reports `0.8.0` to Claude Code. Its release ZIP reports `1.1.2`.

### Native Skills from npm

Run from the target project directory:

```sh
npx sdcorejs-agent@latest install --agent codex --scope project --dry-run
npx sdcorejs-agent@latest install --agent codex --scope project
```

Use `--agent opencode` for OpenCode with automatic before-code instructions,
`--agent claude-code` for Claude Code native skills, or `--scope user` for
all local projects. The command installs 25 skills with their shared references.
On Windows, use `npx.cmd` in PowerShell or Command Prompt. See the
[installation guide](docs/INSTALLATION.md) for destinations, removal, collisions,
and the difference between native skills and plugins.

### Versioned Plugin Archives

GitHub Releases provides separate OpenAI and Claude Code ZIPs, with SHA-256
checksums. See [local testing and directory submission](docs/PLUGIN_SUBMISSION.md)
for the OpenAI artifact. The OpenAI directory listing requires a verified
developer identity and OpenAI review.

### Attached Repo / Submodule

For project-scoped adoption, add a pinned checkout alongside your project:

```bash
git submodule add https://github.com/sdcorejs/sdcorejs-agent.git .sdcorejs-agent
```

Connect the appropriate entrypoint through your host's project instructions.
Preserve the project's existing `AGENTS.md`, `CLAUDE.md`, rules and skill folders;
merge a reviewed reference instead of replacing them with symlinks.

| Host | Project entrypoint / packaged surface |
|---|---|
| Codex attached repository | `AGENTS.md` with the canonical skills and references available. |
| Claude Code direct | `CLAUDE.md` and `.claude/skills/`. |
| Cursor | `AGENTS.md` and `.cursor/rules/sdcorejs-agent.mdc`. |
| GitHub Copilot | `.github/copilot-instructions.md` or `.github/chatmodes/sdcorejs.chatmode.md`. |

An available entrypoint is not proof that a host loaded it. Confirm activation
in a fresh session with:

```text
Use sdcorejs-explore to summarize this repository and its verification commands.
Stay read-only and report anything you cannot verify.
```

For existing projects, Explore can propose a bounded `AGENTS.md` block that
records SDCoreJS use and offers installation when skills are missing. It can
also propose consolidating shared `CLAUDE.md` instructions into same-scope
`AGENTS.md`, preserving human rules and Claude-specific settings. Installation
and instruction-file writes require their own scoped authorization.

For reproducible adoption, pin a reviewed commit or an available published tag.
See [adoption and compatibility](docs/ADOPTION.md) and
[troubleshooting](docs/TROUBLESHOOTING.md).

## Choose your starting point

You can name a skill directly or describe the task in your own language.

| Intent | Example prompt |
|---|---|
| Clarify a feature | `Use sdcorejs-brainstorming to clarify the request approval flow before planning.` |
| Compare a layout | `Use sdcorejs-design to show two HTML layouts for this work queue. Preserve our tokens and actions.` |
| Implement a plan | `Use sdcorejs-execute-plan to implement the approved plan and verify the affected behavior.` |
| Diagnose a failure | `Use sdcorejs-debug to reproduce this failure and identify its cause before proposing a fix.` |
| Review a change | `Use sdcorejs-review to inspect this diff. Report evidence and risks without editing code.` |
| Check readiness | `Use sdcorejs-ship to assess merge readiness and distinguish passed, failed and unrun checks.` |

## How work flows

```mermaid
flowchart LR
  A[Clarify] --> B[Specify]
  B --> C{Architecture needed?}
  C -->|Yes| D[Architecture]
  C -->|No| E[Plan]
  D --> E
  E --> F[Implement]
  F --> G[Test and review]
  G --> H[Verify readiness]
```

Spec and plan approval may be explicit or covered by a scoped delegation from
the user. Architecture is conditional. Execution selects the appropriate track;
parallel workers require observed host support and independent work. Git and
publication actions retain their own authorization.

Pure questions are answered directly. Bounded, low-risk fixes use targeted
context, a small edit, focused verification and concise review. A larger risk or
scope returns to the governed workflow.

## Design before implementation

The [visual library](_refs/design/visual-library/README.md) includes 22 layout
families (14 business screens and eight website layouts), 42 variants, six optional
themes and 12 paired comparisons. Core, Portal, Meta Astryx and licensed design
references inform the original HTML compositions. These previews help choose
structure; final design still follows the project's content, tokens and components.
The [thumbnail workflow](_refs/design/visual-library/thumbnails.md) provides a
searchable offline gallery, compact comparison cards and verified PNG paths for
in-chat image display on supported hosts. Customized previews can capture their
own thumbnails using an existing browser capability.

<table>
  <tr>
    <td width="50%"><img src="docs/images/preview-workspace.png" alt="Illustrative work queue with list and record details"></td>
    <td width="50%"><img src="docs/images/preview-product.png" alt="Illustrative product landing page with a split hero"></td>
  </tr>
  <tr>
    <td>Business workspace: keep the list and record context visible.</td>
    <td>Product website: compare content hierarchy and reading order.</td>
  </tr>
</table>

These are **layout and visual-direction references**, not final project designs.
The project still supplies its brand, real content, business states and verified
component mappings. Selecting a preview is design feedback, not spec/plan approval.

Static HTML works without a server. The optional local Visual Companion adds
interactive comparison with separate runtime and browser-opening consent.

## Documentation and evidence

| Need | Read |
|---|---|
| Decide how to adopt the pack | [Adoption guide](docs/ADOPTION.md) |
| Follow a complete example | [Worked example](docs/WORKED_EXAMPLE.md) |
| Resolve installation or verification issues | [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Understand source and generated mirrors | [Mirror policy](MIRROR_POLICY.md) |
| Inspect test strategy and recorded results | [Testing](TESTING.md) · [Validation](VALIDATION.md) |
| Review changes and release requirements | [Changelog](CHANGELOG.md) · [Release process](docs/RELEASE_PROCESS.md) |
| Record real tool activation and behavior | [Real-agent validation](docs/REAL_AGENT_VALIDATION.md) |

Deterministic tests, real-browser checks, Full E2E and live-agent evaluations are
separate evidence layers. A CI badge describes a particular remote revision;
it does not certify uncommitted changes or every host. Skipped, stale and
incomplete evidence is never presented as a pass.

## Contributing

The root repository tooling manifest defines a **private Node workspace**;
release tags produce a **separately assembled npm** package and versioned plugin
archives. The private workspace itself is never published. See the
[tag release process](docs/RELEASE_PROCESS.md) for setup and verification.

Root tooling requires Node.js `^22.22.3 || ^24.15.0 || >=26.0.0` and npm.
The showcase site requires Node.js `>=22.23.4`. Before changing the skill pack,
follow the [authoring prerequisites](authoring/prerequisites.md), including the
installed authoring skills and independent audit. Consumers do not need those
maintainer dependencies.

```bash
npm ci
npm run check:authoring-prerequisites
npm run check:text-hygiene
npm run sync:skills
npm run check:skills
npm test
```

Keep reusable skill sources in English; generated project output follows the
user's language. Preserve existing dirty work, generated-source ownership and
historical evaluation reports. See the detailed contracts below when extending
a workflow.

---

<details>
<summary><strong>Workflow and governance reference</strong></summary>

## Workflow

```text
Request
  -> sdcorejs-brainstorming
       Explore if needed, then confirm blockers.
  -> sdcorejs-spec
       Write spec, ask for approval, and persist approved spec.
  -> sdcorejs-architecture (conditional)
       Approve architecture only for architecture-significant scope.
  -> sdcorejs-plan
       Write numbered plan, ask for approval, and persist approved plan.
  -> sdcorejs-execute-plan
       Detect track; compile execution opportunities from the approved plan.
  -> sdcorejs-subagent-driven-development (when delegation is available)
       Run fresh workers in dependency waves with bounded concurrency.
  -> executor
       ai-agent | angular | nestjs | nextjs | product | design | test | generic harness
  -> finish gate and tail chain
       sdcorejs-test -> optional sdcorejs-simplify -> affected focused tests
       -> sdcorejs-review / repair-loop, including verified external feedback
       write-producing docs/task/memory artifacts first
       -> authorized current-task cleanup -> affected verification
       -> sdcorejs-ship (validation-map and convergence verification)
       -> sdcorejs-ship (branch-ready mode as the final read-only gate)
```

The two approval gates and approved snapshot writes live inside `sdcorejs-spec`
and `sdcorejs-plan`. `sdcorejs-execute-plan` owns track detection,
AI-agent/product/design/test routing, generic fallback, and execution-policy
resolution. `sdcorejs-subagent-driven-development` owns the delegated lifecycle;
`sdcorejs-parallel-dispatch` remains its low-level scheduler. The runtime first
attests delegation, concurrency, cancellation, result-reference, and workspace
isolation capabilities, then selects parallel fresh workers, sequential fresh
workers, or parent execution without treating static adapter metadata as proof.
No write-producing step may run after final branch-ready unless branch-ready is
run again before Git artifacts.

Ordinary debug, review, and exploration requests also check for substantial
independent work after initial scoped reads; you do not need to name a parallel
skill. For example, unrelated failure groups can be investigated concurrently
and returned as one evidence-backed diagnosis. Shared causes, small tasks,
unknown independence, and sequential/no-agent requests stay with the owner.
Read-only investigation never grants fix permission; parallel implementation
still follows the approved-plan lifecycle and current host capabilities.

## Governance Contracts

- Decision coverage preserves current assumptions, decisions, requirements,
  acceptance criteria, and invariants as stable `A-*`, `D-*`, `R-*`, `AC-*`,
  and `INV-*` identities. Goal-backward checking rejects plans that omit the
  task, path, or evidence needed to prove an approved outcome.
- `sdcorejs-architecture` remains a conditional gate, not mandatory ceremony.
  Cross-repository ownership, public contracts, security boundaries, and other
  architecture-significant work require an approved architecture artifact; a
  small cohesive change records a concrete not-applicable reason.
- `sdcorejs-subagent-driven-development` is the twenty-third public skill. It
  turns an approved plan into dependency-aware worker waves, while preserving
  `sdcorejs-parallel-dispatch` as the reusable low-level scheduling contract.
- `plan_context.validation_map` is the planning authority. Test preserves its
  exact coverage projection, appends actual runs/cases, and emits only current
  approved evidence IDs. A green but unrelated command cannot satisfy an AC.
- The convergence evaluator joins approved intent/artifacts to executed
  task-path-symbol trace, current test/review evidence, architecture and
  convention conformance, required ledgers, source/module identity, and artifact
  closure. Verify-before-done evaluates it; branch-ready and Git recheck the
  compact result plus its hash-verified receipt against approved change/mode
  and current state. Git derives identity from repositories and approved plans.
- Conventions remain an `sdcorejs-explore` action lifecycle, not a public
  `sdcorejs-conventions` skill. Observed patterns are advisory; only a separately
  authorized conventions-sync action persists accepted rules.
- External review feedback is handled inside `sdcorejs-repair-loop`: it is
  re-read, technically verified, classified, and either repaired within explicit
  tiered authority or answered with revision/path/hash-bound pushback. Writes
  stay inside intersected scopes and carry pre/post hashes plus test-integrity
  proof. Unclear/conflicting feedback and unapproved API migrations do not write.
- Internal `sdcorejs-skill-authoring` lives under `authoring/**` and is excluded
  from public inventories, mirrors, manifests, and the site. The public ceiling
  is 25 skills after the authorized Content addition. Its gate derives inventory/routing hashes from the repo and
  validates linked RED/GREEN/REFACTOR records and complete live-matrix schemas.
- Deterministic contract tests, prepared-environment Full E2E, and authorized
  live-agent evidence are separate layers. A deterministic pass never implies a
  Full E2E or live-agent pass, and unavailable live validation is `NOT RUN`.

Pure Q&A answers directly. Small, explicit, low-risk fixes use targeted context,
the smallest edit, focused verification, and concise review; they escalate to
the full workflow if scope, risk, ownership, or behavior grows.

Canonical skills declare provider-neutral `required-actions`.
`_refs/harness/capability-contract.json` maps those actions and tri-state
capabilities for Codex, Claude Code, Cursor, and Copilot. Unsupported or unknown
capabilities retain numbered Markdown, static visual, and sequential parent
fallbacks.

## Communication Economy Policy

The Communication Economy Policy improves visible-output and portable-handoff
efficiency through just-in-time context and fewer repeated blocks. Current
evidence does not establish broad token or cost reduction. The policy does not
optimize output length in isolation or turn responses into fragments. Compact
output remains localized, grammatical, and written in complete professional
sentences.

Runtime communication has three distinct layers:

- Authoritative runtime context retains the typed fields required by the next
  consumer for routing, approval, security, verification, and artifact closure.
- User projection reports only the outcome, material evidence, risk, blocker,
  and next decision that the user needs.
- Portable handoff carries required IDs, paths, hashes, state deltas, evidence
  references, and the exact next consumer when a structured runtime context
  channel is unsupported or unknown. Its shape-aware matrix also preserves
  independent test lifecycle/evidence and parallel ownership/fan-in state, and
  rejects missing approval identity or embedded spec/plan/diff/log bodies.

The default profile is `compact`; normal technical explanation and review
findings use `standard`; approval, security, destructive action, ambiguity,
order-sensitive work, public-contract decisions, failed verification, and
unresolved blockers automatically use `detailed`. A user may request `compact`,
`standard`, `detailed`, or `full context`, but a shorter request cannot obscure
an approval scope or safety consequence. Code, commands, paths, identifiers,
hashes, errors, numbers, and verification results remain exact.

Detailed policy is loaded just in time from
`_refs/harness/communication-economy.md`. This is a communication contract, not
a workflow gate or a new `sdcorejs-caveman` skill.

## Review consistency and project bootstrap

Review now records evidence coverage for semantic naming/routes, effective
permissions/owner/tenant protection, list/detail/form patterns and hardcoded
assumptions. Complete-data consumers must account for continuation and server
limits: pageSize 1000 does not prove that 1,001 records were loaded. Findings
include a trigger, source location, impact and the missing proving test.
Calendar dates, timestamps, durations, maps and irregular plurals are classified
by meaning; accepted public aliases and scoped exceptions are preserved.

Small fixes retain a proportional baseline. Optional project AGENTS setup is
owned by Explore and described in [_refs/shared/project-bootstrap.md](_refs/shared/project-bootstrap.md).
It defaults to disabled. Manual setup needs explicit authority; standing sync
needs a trusted policy and completed convention sync. Human text outside the
managed block is preserved. If safe writer ownership cannot be established,
Explore returns a patch proposal. Disable stops future sync without deleting rules.

Legacy review contexts report unknown coverage. New contexts cannot claim a
complete baseline with missing/stale evidence. Run the focused regression suites
with npm run test:e2e:review-behavior and npm run test:e2e:project-bootstrap.
The internal npm run eval:review:offline checks fixtures, routing and contracts;
it does not prove that a language model detects defects. Real fresh-reviewer
captures and adjudication remain a separate capability acceptance step.

</details>

<details>
<summary><strong>Design, documentation and artifact reference</strong></summary>

## Visual Companion

Before an open choice is settled, Brainstorming and Design (including direct
entry) assess whether seeing alternatives will help the user choose. They
proactively offer a short comparison at the first useful visual decision, such
as sidebar navigation, mobile selection/actions, wizard flow or dashboard
hierarchy. A direct preview request proceeds without another invitation. Typos,
fixed spacing, approved layouts and delegated choices need no offer.

For example, ask: "Improve the three-level sidebar; I am unsure how to arrange
navigation." Once real alternatives are clear, the agent offers to show their
mockups side by side. To try it directly, ask: "Show me two mobile card mockups
with different selection and action placement." Invitations and screen labels
follow the user's language. A refusal carries across skills/phases in its visual
thread (or whole session if requested); an explicit narrow re-enable changes
only the requested scope.

Visual surfaces, best first: supported live companion with scoped runtime
consent, native visual, static HTML, then numbered Markdown. Text decisions and
approvals use native structured choice, then numbered Markdown. A text picker
can collect preview preference but cannot replace the requested preview. Unknown
browser auto-open means manual opening, not loss of visual capability. Failures
fall through the same ladder with the original decision/options intact.

The live runtime is `_refs/sdlc/visual-companion/`: a zero-dependency Node
server on a loopback origin with an RFC 6455 event channel, a browser client
pinned by CSP hash, server-owned screen revisions that make stale-click
rejection possible, and a bounded event log. Drive it through
`_refs/sdlc/visual-companion/cli.mjs`, which prints one JSON object per command
and exits non-zero on failure.

The Node.js `18.20.8` compatibility exception is limited to the standalone Visual Companion built-ins-only tests. Run the evidence command directly
without `npm ci` or a root dependency install:

```bash
node --test test/e2e/visual-companion-runtime.test.mjs test/e2e/static-visual-composer.test.mjs
```

This exception does not extend the supported root toolchain.

Two independent gates: `live_visual_companion` plus `persistent_local_process`
must be `supported`, and the user must consent to local runtime writes.
Auto-opening a browser needs its own separate consent. Reuse grants only within
the same conversation session, scope and purpose. Session state lives under
the execution host's `.sdcorejs/tmp/visual-companion/`, which is `local_only`:
never staged, never committed, never read back as project context. Every
browser event is stamped `authority: supporting-feedback` by the server and
asserted on read, so a click can never carry workflow approval.

Recognition: `_refs/sdlc/visual-offer-policy.md`. Runtime contract:
`_refs/sdlc/visual-companion.md`. Natural-language/multi-turn eval commands and
honest live-evidence limitations: [visual offer evals](authoring/evals/visual-offer/README.md). Security model and attribution:
`_refs/sdlc/visual-companion/README.md`.

## Documentation Layout v2

Project documentation below `.sdcorejs/documentation/` uses one directory per
document:

```text
user-guides/<module>/<module>.md
user-guides/<module>/images/<screen>.png
requirements/<TASKID>/<TASKID>.md
technical-docs/<doc-key>/<doc-key>.md
```

Unit-local links stay concise, for example `images/list.png`. `_shared` is used
only when at least two exact documentation units are proven owners. New writes
always use v2; canonical-first discovery can read transitional flat entries,
but migration requires an authorized, collision-free, idempotent preflight.
Canonical/legacy conflicts block migration, aggregate build, and export.

The aggregate remains `.sdcorejs/documentation/sdcorejs-user-guide.md`. Its
builder discovers exact entry shapes, rewrites unit-local links relative to the
documentation root, and validates emitted links. DOCX and PDF are separate
approved capabilities; neither is reported as passing without a non-empty
parseable output and embedded-image verification. The full contract and pure
deterministic helper are loaded just in time from
`_refs/shared/documentation-layout.md` and
`_refs/shared/documentation-layout.mjs`, so unrelated Q&A bootstrap does not
grow.

In a multi-repository system, each module repository owns its module guides,
requirements, technical docs, and assets. The portal owns only
portal/integration docs and generated aggregates. An aggregate links pinned
module sources or consumes versioned exports with repository/revision/hash
provenance; it is not a second editable source of module documentation.

## Product And Design Artifact Layout

Shared UI/UX knowledge is available through
[`_refs/design/uiux/index.md`](_refs/design/uiux/index.md). Design, Angular,
Next.js and independent review select only the relevant surface and topic.
Existing components, tokens, icons and approved behavior remain the starting
point; bounded fixes do not require a complete design system. The optional Node
selector works offline, and the Markdown index is the fallback.

Examples (runtime output follows the user's language):

- `sdcorejs-design: Improve this existing three-level Core UI sidebar. Preserve routes, permissions, tokens and icon family; focus on expansion, active state and keyboard behavior.`
- `sdcorejs-design: Design mobile cards for this data table. Preserve item identity, selection scope, row actions and opening behavior; show the desktop/mobile parity decisions.`
- `sdcorejs-design: Design a new landing page from these approved requirements. Use the existing brand and explain content hierarchy, responsive behavior and states.`
- `sdcorejs-review: Review this UI from source only. Separate functional/accessibility defects, accepted-convention drift and aesthetic suggestions; give evidence, severity and verification without editing code.`

Implementation still uses the approved track workflow. Core UI documentation
lookup supports `--exact-version` for either installed package name; unavailable
exact documentation requires local API evidence or an explicit limitation.
Baseline references and feature exceptions use the existing design decisions,
handoff and ledger; no new public skill or root-level artifact directory.

Product and Design artifacts live under the target repository's `.sdcorejs/`
directory:

```text
.sdcorejs/product/prds/<feature>.md
.sdcorejs/product/user-stories/<feature>.md
.sdcorejs/product/acceptance-criteria/<feature>.md
.sdcorejs/product/uat-checklists/<feature>.md
.sdcorejs/product/decisions/<feature>.md
.sdcorejs/docs/product/<feature>.md

.sdcorejs/design/flows/<feature>.md
.sdcorejs/design/specs/<feature>.md
.sdcorejs/design/decisions/<feature>.md
.sdcorejs/design/wireframes/<feature>/<screen>.html
.sdcorejs/design/wireframes/<feature>/<screen>.svg
.sdcorejs/design/exports/png/<feature>/<screen>.png
.sdcorejs/design/references/<feature>/<screen>.png
.sdcorejs/docs/design/<feature>.md
```

Canonical roots are declared once as `artifact_roots` in
`_refs/shared/system-registry.json` and resolved through
`_refs/shared/artifact-paths.mjs`. Root-level `product/**` and `design/**` are
legacy read-only compatibility inputs for older target projects: canonical
locations always win on read, a legacy path is read only when no canonical
equivalent exists, updating a legacy-only artifact migrates that feature bundle
to the canonical location in the same approved change, and a conflicting
canonical/legacy pair blocks instead of merging. No skill creates or updates a
root-level Product or Design path.

Durable Design PNG exports and screenshot references participate in Git artifact
closure as binary artifacts. Discovery hashes them, never parses them as
Markdown, never text-scans them for secrets, and never prints their bytes.

The AI-agent track is an approved-plan-only authoring surface, not a bundled
agent runtime. It selects one lifecycle engine (`openai-responses` or
`openai-agents-sdk`) independently from one of twelve business capability
profiles. Its contracts default provider storage off, prohibit generic raw
tools, require trusted server identity and tenant scope, bind approvals to exact
inputs/versions, separate application state, require evidence and redacted
tracing/audit/usage data, and run offline deterministic evals. Live engine/model
verification is always reported separately.

The Claude plugin injects Simplify's coding rule at session start and resume.
Native skills expose the rule in the skill description when the host supplies
its catalog to the model. Managed project instructions also carry it. For an
ordinary coding request the executor applies the [before-code guidance](_refs/simplify/before-writing-code.md)
before its first production edit, including on a bounded fix. The owner reads related
callers and tests, looks for compatible existing behavior and chooses the
smallest complete implementation. A separate Simplify request or finish choice
analyzes or applies bounded refinements to recently changed executable
source or an explicit source scope while preserving observable behavior.
Apply mode requires a green focused baseline and reruns the same verification;
analyze mode is read-only. Prompts, docs, configuration, strings, tests,
fixtures, snapshots, public contracts, dependencies, and framework/AI-agent
contracts are protected. The finish gate presents simplification as a visible
opt-in step; it never auto-runs, and current tests are evidence rather than a
general semantic-equivalence proof.

</details>

<details>
<summary><strong>Utilities, source layout and maintainer reference</strong></summary>

## Cleanup workflow utility

`sdcorejs-cleanup` keeps a bounded repository/workspace scope clean after
AI-assisted development and provides explicit read-only `storage-audit` for
disk usage, cache/dependency footprints and local machine inspection.
Storage inventory uses metadata instead of the bounded content-hashing engine;
see [_refs/cleanup/storage-audit.md](_refs/cleanup/storage-audit.md) for the CLI,
selected existing Python runtime, coverage and provider/recovery boundaries.
Its `analyze` and `plan` actions are read-only;
`apply`, `restore` and `task-tail-cleanup` use the shared cleanup engine.
The separate `post-merge-cleanup` mode retires proven task resources after
completion and verified merge: disposable worktrees including their
`node_modules`, exact local task branches, and exclusive stopped Docker
containers/images. Its helper plans and revalidates read-only; the skill uses
exact authorized native Git/Docker commands and verifies each result. A scoped
task-resource grant can be reused without repeated prompts. Active/dirty or
unknown worktrees, shared caches, standalone dependency trees, remote branches
and Docker volumes remain held. See
[_refs/cleanup/post-merge.md](_refs/cleanup/post-merge.md) for evidence, authority,
recovery limits and the CLI. This mode never runs as part of the pre-merge tail.
Analyze/plan are portable. Windows local-drive apply/restore uses the existing PowerShell
native backend. Linux/macOS mutation requires a selected existing trusted
CPython executable, a frozen native profile and explicitly approved cooperative
maintenance; initial profiles are Linux local ext4 and macOS local APFS.
Missing runtime, native or filesystem evidence blocks mutation. No runtime
installation or existing permission change is performed. Native acceptance must be verified on the actual supported host/filesystem;
consult `VALIDATION.md` for recorded coverage and limits.
Automatic analysis is not automatic deletion, accepting an offer is not
mutation approval, and `local_only` is not disposable.

Only an approved task policy can automatically remove LOW-risk artifacts:
current-task owned, reproducible, finished producer and no longer needed as
review/debug/recovery evidence. Other MEDIUM actions need bounded batch
approval; HIGH actions need explicit file/group approval. Active/modified
files, unknown owners, unsafe paths and unreliable recovery are blocked.
Age, `.gitignore`, equal hashes or missing imports never grant authority.
Public assets, immutable approved artifacts, unique historical docs, reference
screenshots/baselines, brand copies, fixtures and mirrors stay protected or
require conservative review. Source-code refinement remains with Simplify.

Explore and other workflows may emit significant hygiene signals after their
primary result. One coordinator offers bounded analysis once, groups related
findings and honors decline/session disable across workflows. It creates no
persistent global queue or background scan. Task-tail cleanup examines only
current-task outputs after durable artifacts finish and before affected
verification, convergence and final branch-ready. Later mutations invalidate
readiness. Quarantine is recoverable but needs mutation authority and does not
reclaim space on the same filesystem; restore never overwrites an occupied
path. Receipts distinguish removed active paths, held bytes, reclaimed bytes
and partial failures.

See [Cleanup](skills/shared/workflow/cleanup.md) for modes and authority,
and [_refs/cleanup/workflow.md](_refs/cleanup/workflow.md) for engine calls,
offer handoff and task-tail integration. Storage-audit may observe declared
dependency/global-cache and Docker/WSL metadata. Git history/worktree deletion,
dependency pruning, Docker/database/cloud mutation and source refactors remain
outside the filesystem mutation engine. Broad inspection never widens prior
folder deletion authority or the automatic task-tail scope.

## Repo Layout

```text
skills/                 source skills, 25 dispatchable skill files
_refs/                  source reference docs
_refs/harness/          actions, capabilities, model roles, runtime envelopes
.claude/skills/         generated Claude mirror
plugin/skills/          generated Claude plugin mirror
codex/skills/           generated Codex-native mirror
.cursor/rules/          generated Cursor rule
scripts/sync-skills.mjs cross-platform mirror generator
*/sdcorejs-harness.json generated adapter capability/action metadata
```

Run after editing source skills, refs, or `AGENTS.md`:

```bash
npm run sync:skills
npm run check:skills
```

See `MIRROR_POLICY.md` for canonical source ownership and generated mirror
review rules.

## Release Discipline

- Keep `CHANGELOG.md` updated for user-visible skill, ref, workflow, or
  validation changes.
- Create GitHub releases and tags for adopted versions; follow
  `docs/RELEASE_PROCESS.md` and include validation commands, CI run links, Full
  E2E evidence, and real-agent transcript evidence for Claude Code, Codex,
  Cursor, and GitHub Copilot in release notes.
- Treat generated mirrors as supported distribution artifacts. Any source
  change to `skills/`, `_refs/`, or `AGENTS.md` must be followed by
  `npm run sync:skills` and `npm run check:skills`.
- For upgrades, compare the previous tag to the new tag and review
  `CHANGELOG.md`, `VALIDATION.md`, and `docs/ADOPTION.md`.
- Keep repository metadata aligned with this positioning: this is a portable
  SDLC skill pack, not a standalone runtime coding agent.

## Mandatory Behavior

- Runtime-localized output: respond in the user's language and preserve locale-specific marks.
- Non-trivial skills apply the read-only `_refs/shared/project-context.md`.
  Valid summary sections help orientation; missing or stale summary falls back
  to targeted reads or a scoped code map and never blocks work.
- Non-trivial execution tasks use `_refs/shared/tasklist.md`: create visible
  outcome-based progress when work starts, then update only for a meaningful
  outcome, scope change, blocker, verification event, required decision, or
  explicit status request. Disclose skipped verification, blockers, and risks
  without duplicating the final response.
- Live progress remains in the current thread/harness. Durable handoffs are
  explicit and change-scoped; repository files never mirror live checkbox
  state.
- `.sdcorejs/**` producers emit runtime `artifact_context`. Git artifact
  closure automatically includes required same-change specs/plans/docs while
  excluding unrelated and local-only artifacts.
- Requirements before code: use `sdcorejs-brainstorming` until blockers are confirmed.
- Pure Q&A answers directly without entering the SDLC.
- For explicitly small low-risk edits, use the fast-fix path in
  `docs/ADOPTION.md`; escalate to the full workflow if scope grows.
- Spec/plan approval follows explicit user decisions or recorded scoped session delegation.
- Approved plans execute through `sdcorejs-execute-plan`.
- `sdcorejs-execute-plan` asks sequential versus parallel only for two or more
  independent units when both modes are actually feasible.
- Supported native structured interaction may be used for real decisions;
  static visual and numbered Markdown fallbacks keep the workflow portable.
- Product/PO docs, user stories, acceptance criteria, UAT, and traceability use the `sdcorejs-product` track.
- UI/UX design, FE handoff specs, wireframes, and PNG previews use the `sdcorejs-design` track.
- Test-only plans use the `sdcorejs-test` track.
- Confirmed AI-agent implementations use `sdcorejs-ai-agent`; under-specified
  AI-agent ideas return to brainstorming, while test, review, and debug requests
  keep their dedicated owners.
- Existing-project onboarding, scoped rule discovery, summaries, flow tracing,
  and local runtime checks/startup use `sdcorejs-explore`. Read-only orientation
  never starts services; authorized implementation/test work verifies and reuses
  or starts the required local runtime. See the
  [onboarding contract](_refs/shared/existing-project-onboarding.md).
- Bounded behavior-preserving refinement of recently changed or explicitly
  scoped executable source uses `sdcorejs-simplify`; broad refactors return to
  planning.
- Final gate, acceptance verification, branch readiness, dependency-update delivery, ready-to-merge, and release readiness use `sdcorejs-ship`.
- Commit, PR, changelog, release notes, and Git artifact creation use `sdcorejs-git`.
- Unknown stacks can still run through the generic harness fallback.
- Authentication, authorization, security, and container-based test guidance
  remain embedded in the technical tracks that own those concerns; they are
  not standalone end-to-end packaging workflows.
- Every code-generation run presents the finish gate before tail steps.
- Never claim pass, built, fixed, or done without current verification output.

## Social content

`sdcorejs-content` serves personal brands and product marketing with brief,
strategy, research, drafting/editing, repurposing, editorial review and real
feedback. Facebook/TikTok, formats and tech/marketing/travel references load
independently. A caption needs no engineering workflow. Personal and product
voices stay separate; claims need evidence. Drafting never authorizes posting,
scheduling, messaging or persistent voice-profile changes.

</details>

## License

[MIT](LICENSE). Adapted visual-library references retain their [source provenance and notices](_refs/design/visual-library/sources.json).
